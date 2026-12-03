// Hộp thoại Đoạn văn theo bố cục quen thuộc: 2 tab "Thụt lề và Giãn cách" / "Ngắt Dòng và Trang".
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import type { Editor } from '@tiptap/react';
import { Modal, Select, SpinField } from './ui';
import { useT, type TFn } from '../i18n';
import { pickDefaults, type ParaDefaults } from '../lib/paraDefaults';
import { CM } from '../lib/page';

type LineMode = 'single' | 'oneHalf' | 'double' | 'atLeast' | 'exact' | 'multiple';
type Special = 'none' | 'first' | 'hanging';

interface Form {
  textAlign: string;
  outlineLevel: number | null;
  indentLeft: number;
  indentRight: number;
  special: Special;
  by: number | null;
  spaceBefore: number;
  spaceAfter: number;
  lineMode: LineMode;
  lineAt: number | null;
  contextual: boolean;
  widowControl: boolean;
  keepNext: boolean;
  keepLines: boolean;
  pageBreakBefore: boolean;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Đọc định dạng của đoạn chứa con trỏ; giá trị mặc định lấy từ CSS đang hiển thị. */
function readForm(editor: Editor): { form: Form; heading: number | null; text: string } {
  const { $from } = editor.state.selection;
  const node = $from.parent;
  const a = node.attrs;
  let dom: HTMLElement | null = null;
  try {
    dom = editor.view.nodeDOM($from.before($from.depth)) as HTMLElement | null;
  } catch {
    dom = null;
  }
  const cs = dom && dom.nodeType === 1 ? getComputedStyle(dom) : null;
  const ptFromCss = (v: string | undefined) => (v ? r2(parseFloat(v) * 0.75) : 0);

  let lineMode: LineMode = 'multiple';
  let lineAt: number | null = null;
  if ((a.lineRule === 'exact' || a.lineRule === 'atLeast') && a.linePt) {
    lineMode = a.lineRule;
    lineAt = a.linePt;
  } else {
    let lh = a.lineHeight ? parseFloat(a.lineHeight) : NaN;
    if (Number.isNaN(lh) && cs) lh = parseFloat(cs.lineHeight) / parseFloat(cs.fontSize);
    if (Number.isNaN(lh)) lh = 1.15;
    lh = r2(lh);
    if (lh === 1) lineMode = 'single';
    else if (lh === 1.5) lineMode = 'oneHalf';
    else if (lh === 2) lineMode = 'double';
    else lineAt = lh;
  }

  // Chưa đặt trực tiếp: lấy thụt đầu dòng đang hiển thị (từ định dạng mặc định của tài liệu).
  const first = a.indentFirst != null ? (a.indentFirst as number) : cs ? r2(parseFloat(cs.textIndent) / CM) || 0 : 0;
  return {
    heading: node.type.name === 'heading' ? (a.level as number) : null,
    text: node.textContent.trim(),
    form: {
      textAlign: a.textAlign ?? 'left',
      outlineLevel: a.outlineLevel ?? null,
      indentLeft: a.indentLeft || 0,
      indentRight: a.indentRight || 0,
      special: first > 0 ? 'first' : first < 0 ? 'hanging' : 'none',
      by: first ? Math.abs(first) : null,
      spaceBefore: a.spaceBefore ?? ptFromCss(cs?.marginTop),
      spaceAfter: a.spaceAfter ?? ptFromCss(cs?.marginBottom),
      lineMode,
      lineAt,
      contextual: !!a.contextual,
      widowControl: a.widowControl !== false,
      keepNext: !!a.keepNext,
      keepLines: !!a.keepLines,
      pageBreakBefore: !!a.pageBreakBefore,
    },
  };
}

/** Form -> thuộc tính của node. */
function toAttrs(f: Form): Record<string, unknown> {
  const line =
    f.lineMode === 'exact' || f.lineMode === 'atLeast'
      ? { lineHeight: null, lineRule: f.lineMode, linePt: f.lineAt ?? 12 }
      : {
          lineHeight: { single: '1', oneHalf: '1.5', double: '2', multiple: String(f.lineAt ?? 1.15) }[f.lineMode],
          lineRule: null,
          linePt: null,
        };
  return {
    textAlign: f.textAlign,
    outlineLevel: f.outlineLevel,
    indentLeft: f.indentLeft,
    indentRight: f.indentRight,
    indentFirst: f.special === 'first' ? f.by ?? 0 : f.special === 'hanging' ? -(f.by ?? 0) : 0,
    spaceBefore: f.spaceBefore,
    spaceAfter: f.spaceAfter,
    ...line,
    contextual: f.contextual,
    widowControl: f.widowControl,
    keepNext: f.keepNext,
    keepLines: f.keepLines,
    pageBreakBefore: f.pageBreakBefore,
  };
}

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="pd-section">
    <div className="pd-title">{title}</div>
    {children}
  </section>
);

export function ParagraphDialog({
  editor,
  close,
  onSetDefault,
  onTabs,
}: {
  editor: Editor;
  close: () => void;
  onSetDefault: (d: ParaDefaults, scope: 'doc' | 'all') => void;
  /** Mở hộp thoại Tabs (nút "Tabs..." như Word). */
  onTabs: () => void;
}) {
  const t = useT();
  const initial = useMemo(() => readForm(editor), [editor]);
  const [f, setF] = useState<Form>(initial.form);
  const [tab, setTab] = useState<'indents' | 'breaks'>('indents');
  const [confirmDefault, setConfirmDefault] = useState(false);
  const [scope, setScope] = useState<'doc' | 'all'>('doc');
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((s) => ({ ...s, [k]: v }));

  const ok = () => {
    // Chỉ áp dụng những gì người dùng đã thay đổi (giữ nguyên khác biệt giữa các đoạn được chọn).
    const before = toAttrs(initial.form);
    const after = toAttrs(f);
    const patch: Record<string, unknown> = {};
    for (const k of Object.keys(after)) if (JSON.stringify(after[k]) !== JSON.stringify(before[k])) patch[k] = after[k];
    if ('lineHeight' in patch || 'lineRule' in patch || 'linePt' in patch) Object.assign(patch, { lineHeight: after.lineHeight, lineRule: after.lineRule, linePt: after.linePt });
    const { textAlign, ...rest } = patch;
    const c = editor.chain().focus();
    if (textAlign) c.setTextAlign(textAlign as string);
    if (Object.keys(rest).length) c.setParagraphFormat(rest);
    c.run();
    close();
  };

  const atDisabled = f.lineMode === 'single' || f.lineMode === 'oneHalf' || f.lineMode === 'double';
  const atUnit = f.lineMode === 'exact' || f.lineMode === 'atLeast' ? 'pt' : '';
  const changeLineMode = (m: LineMode) =>
    setF((s) => ({
      ...s,
      lineMode: m,
      lineAt: m === 'exact' || m === 'atLeast' ? (s.lineMode === m ? s.lineAt : 12) : m === 'multiple' ? (s.lineMode === 'multiple' ? s.lineAt : 3) : null,
    }));

  return (
    <Modal
      title={t('dlg.paragraph')}
      onClose={close}
      width={600}
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onTabs}>
            {t('tabs.button')}
          </button>
          <button type="button" className="btn-secondary" onClick={() => setConfirmDefault(true)}>
            {t('para.setDefault')}
          </button>
          <span className="flex" />
          <button type="button" className="btn-primary" onClick={ok}>
            {t('common.ok')}
          </button>
          <button type="button" className="btn-secondary" onClick={close}>
            {t('common.cancel')}
          </button>
        </>
      }
    >
      <div className="pd-tabs" role="tablist">
        <button type="button" role="tab" className={tab === 'indents' ? 'active' : ''} onClick={() => setTab('indents')}>
          {t('para.tabIndents')}
        </button>
        <button type="button" role="tab" className={tab === 'breaks' ? 'active' : ''} onClick={() => setTab('breaks')}>
          {t('para.tabBreaks')}
        </button>
      </div>

      <div className="pd-panel">
        {tab === 'indents' ? (
          <>
            <Section title={t('para.general')}>
              <div className="pd-grid">
                <label>{t('para.alignment')}</label>
                <Select
                  value={f.textAlign}
                  onChange={(v) => set('textAlign', v)}
                  options={[
                    { value: 'left', label: t('dlg.alLeft') },
                    { value: 'center', label: t('dlg.alCenter') },
                    { value: 'right', label: t('dlg.alRight') },
                    { value: 'justify', label: t('dlg.alJustify') },
                  ]}
                />
                <span />
                <label>{t('para.outline')}</label>
                {initial.heading ? (
                  <Select value={initial.heading} disabled onChange={() => {}} options={[{ value: initial.heading, label: t('para.level', { n: initial.heading }) }]} />
                ) : (
                  <Select
                    value={f.outlineLevel ?? 0}
                    onChange={(v) => set('outlineLevel', v || null)}
                    options={[{ value: 0, label: t('para.bodyText') }, ...Array.from({ length: 9 }, (_, i) => ({ value: i + 1, label: t('para.level', { n: i + 1 }) }))]}
                  />
                )}
                <label className="pd-check disabled">
                  <input type="checkbox" disabled /> {t('para.collapsed')}
                </label>
              </div>
            </Section>

            <Section title={t('para.indentation')}>
              <div className="pd-grid4">
                <label>{t('para.left')}</label>
                <SpinField value={f.indentLeft} unit="cm" step={0.1} min={-10} max={30} onChange={(v) => set('indentLeft', v)} />
                <label className="pd-head">{t('para.special')}</label>
                <label className="pd-head">{t('para.by')}</label>

                <label>{t('para.right')}</label>
                <SpinField value={f.indentRight} unit="cm" step={0.1} min={-10} max={30} onChange={(v) => set('indentRight', v)} />
                <Select<Special>
                  value={f.special}
                  onChange={(sp) => setF((s) => ({ ...s, special: sp, by: sp === 'none' ? null : s.by ?? 1.27 }))}
                  options={[
                    { value: 'none', label: t('para.none') },
                    { value: 'first', label: t('para.firstLine') },
                    { value: 'hanging', label: t('para.hanging') },
                  ]}
                />
                <SpinField value={f.by} unit="cm" step={0.1} min={0} max={30} disabled={f.special === 'none'} onChange={(v) => set('by', v)} width={90} />
              </div>
              <label className="pd-check disabled">
                <input type="checkbox" disabled /> {t('para.mirror')}
              </label>
            </Section>

            <Section title={t('para.spacing')}>
              <div className="pd-grid4">
                <label>{t('para.before')}</label>
                <SpinField value={f.spaceBefore} unit="pt" step={6} min={0} max={1584} onChange={(v) => set('spaceBefore', v)} />
                <label className="pd-head">{t('para.lineSpacing')}</label>
                <label className="pd-head">{t('para.at')}</label>

                <label>{t('para.after')}</label>
                <SpinField value={f.spaceAfter} unit="pt" step={6} min={0} max={1584} onChange={(v) => set('spaceAfter', v)} />
                <Select<LineMode>
                  value={f.lineMode}
                  onChange={changeLineMode}
                  options={[
                    { value: 'single', label: t('para.single') },
                    { value: 'oneHalf', label: t('para.oneHalf') },
                    { value: 'double', label: t('para.double') },
                    { value: 'atLeast', label: t('para.atLeast') },
                    { value: 'exact', label: t('para.exactly') },
                    { value: 'multiple', label: t('para.multiple') },
                  ]}
                />
                <SpinField
                  value={atDisabled ? null : f.lineAt}
                  unit={atUnit}
                  step={atUnit ? 1 : 0.5}
                  min={atUnit ? 1 : 0.06}
                  max={atUnit ? 1584 : 132}
                  disabled={atDisabled}
                  onChange={(v) => set('lineAt', v)}
                  width={90}
                />
              </div>
              <label className="pd-check">
                <input type="checkbox" checked={f.contextual} onChange={(e) => set('contextual', e.target.checked)} /> {t('para.contextual')}
              </label>
            </Section>
          </>
        ) : (
          <Section title={t('para.pagination')}>
            <div className="pd-checks">
              <label className="pd-check">
                <input type="checkbox" checked={f.widowControl} onChange={(e) => set('widowControl', e.target.checked)} /> {t('para.widow')}
              </label>
              <label className="pd-check">
                <input type="checkbox" checked={f.keepNext} onChange={(e) => set('keepNext', e.target.checked)} /> {t('para.keepNext')}
              </label>
              <label className="pd-check">
                <input type="checkbox" checked={f.keepLines} onChange={(e) => set('keepLines', e.target.checked)} /> {t('para.keepLines')}
              </label>
              <label className="pd-check">
                <input type="checkbox" checked={f.pageBreakBefore} onChange={(e) => set('pageBreakBefore', e.target.checked)} /> {t('para.pageBreakBefore')}
              </label>
            </div>
          </Section>
        )}

        <Section title={t('para.preview')}>
          <Preview form={f} text={initial.text || t('para.sample')} prev={t('para.prevPara')} next={t('para.nextPara')} />
        </Section>
      </div>

      {confirmDefault && (
        <Modal
          title={t('app.name')}
          onClose={() => setConfirmDefault(false)}
          width={460}
          footer={
            <>
              <span className="flex" />
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  onSetDefault(pickDefaults(toAttrs(f)), scope);
                  close();
                }}
              >
                {t('common.ok')}
              </button>
              <button type="button" className="btn-secondary" onClick={() => setConfirmDefault(false)}>
                {t('common.cancel')}
              </button>
            </>
          }
        >
          <p className="pd-confirm-q">{t('para.defaultQ')}</p>
          <p className="pd-confirm-sum">{summary(f, t)}</p>
          <label className="radio">
            <input type="radio" name="pd-scope" checked={scope === 'doc'} onChange={() => setScope('doc')} /> {t('para.thisDoc')}
          </label>
          <label className="radio">
            <input type="radio" name="pd-scope" checked={scope === 'all'} onChange={() => setScope('all')} /> {t('para.allDocs')}
          </label>
        </Modal>
      )}
    </Modal>
  );
}

/** Mô tả ngắn định dạng sẽ đặt làm mặc định (giống phần tóm tắt của Word). */
function summary(f: Form, t: TFn) {
  const align = { left: t('dlg.alLeft'), center: t('dlg.alCenter'), right: t('dlg.alRight'), justify: t('dlg.alJustify') }[f.textAlign] ?? f.textAlign;
  const parts = [`${t('para.alignment')} ${align}`];
  if (f.indentLeft || f.indentRight) parts.push(`${t('para.left')} ${f.indentLeft} cm, ${t('para.right')} ${f.indentRight} cm`);
  if (f.special !== 'none' && f.by) parts.push(`${f.special === 'first' ? t('para.firstLine') : t('para.hanging')}: ${f.by} cm`);
  const line =
    f.lineMode === 'exact' || f.lineMode === 'atLeast'
      ? `${f.lineMode === 'exact' ? t('para.exactly') : t('para.atLeast')} ${f.lineAt ?? 12} pt`
      : f.lineMode === 'multiple'
        ? `${t('para.multiple')} ${f.lineAt ?? 1.15}`
        : t(`para.${f.lineMode}`);
  parts.push(`${t('para.lineSpacing')} ${line}`);
  parts.push(`${t('para.before')} ${f.spaceBefore} pt, ${t('para.after')} ${f.spaceAfter} pt`);
  if (f.contextual) parts.push(t('para.contextual'));
  return parts.join('; ');
}

/** Ô xem trước thu nhỏ: đoạn trước / đoạn đang sửa / đoạn sau. */
function Preview({ form: f, text, prev, next }: { form: Form; text: string; prev: string; next: string }) {
  const CM = 11; // px trên 1 cm trong ô xem trước
  const PT = 0.5; // px trên 1 pt
  const filler = (w: string) => Array.from({ length: 14 }, () => w).join(' ');
  const first = f.special === 'first' ? f.by ?? 0 : f.special === 'hanging' ? -(f.by ?? 0) : 0;
  const lineHeight =
    f.lineMode === 'exact' || f.lineMode === 'atLeast'
      ? `${Math.max(4, (f.lineAt ?? 12) * PT)}px`
      : { single: 1, oneHalf: 1.5, double: 2, multiple: f.lineAt ?? 1.15 }[f.lineMode];
  const style: CSSProperties = {
    textAlign: f.textAlign as CSSProperties['textAlign'],
    marginLeft: Math.max(0, f.indentLeft) * CM,
    marginRight: Math.max(0, f.indentRight) * CM,
    textIndent: first * CM,
    marginTop: f.spaceBefore * PT,
    marginBottom: f.spaceAfter * PT,
    lineHeight,
  };
  return (
    <div className="pd-preview">
      <p className="pv-other">{filler(prev)}</p>
      <p className="pv-current" style={style}>
        {text.length > 420 ? text.slice(0, 420) + '…' : text}
      </p>
      <p className="pv-other">{filler(next)}</p>
    </div>
  );
}
