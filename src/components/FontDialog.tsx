// Hộp thoại Phông chữ kiểu Word: tab "Phông chữ" (phông / kiểu / cỡ, màu, gạch chân, hiệu ứng) và "Nâng cao"
// (khoảng cách ký tự, vị trí, kerning, tính năng OpenType). Chỉ áp những gì người dùng đã đổi (như Word).
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Editor } from '@tiptap/react';
import type { AppApi } from '../appTypes';
import { Modal, Select, SpinField } from './ui';
import { ColorButton } from './ColorPicker';
import { useT, type TKey } from '../i18n';
import { FONT_SIZES, currentFontFamily, currentFontSize, setFontSize } from '../editor/format';
import {
  UNDERLINE_STYLES, clean, fxCss, fxOf, parseFx, reactStyle, useFonts,
  type FontFx, type Ligatures, type NumForms, type NumSpacing, type UnderlineStyle,
} from '../editor/fontFx';
import { BASE_PARA_DEFAULTS } from '../lib/paraDefaults';

type FontStyle = 'regular' | 'italic' | 'bold' | 'boldItalic';
const STYLES: FontStyle[] = ['regular', 'italic', 'bold', 'boldItalic'];

interface State {
  font: string;
  style: FontStyle;
  size: string;
  color: string | null;
  u: UnderlineStyle | 'none';
  uc: string | null;
  strike: boolean;
  dstrike: boolean;
  sup: boolean;
  sub: boolean;
  caps: 'small' | 'all' | null;
  hidden: boolean;
  spMode: 'normal' | 'expanded' | 'condensed';
  sp: number;
  posMode: 'normal' | 'raised' | 'lowered';
  pos: number;
  kernOn: boolean;
  kern: number;
  lig: Ligatures;
  nsp: NumSpacing | 'default';
  nform: NumForms | 'default';
  ss: number;
  calt: boolean;
}

function read(editor: Editor): State {
  const fx = fxOf(editor);
  const bold = editor.isActive('bold');
  const italic = editor.isActive('italic');
  const ul = editor.isActive('underline');
  return {
    font: currentFontFamily(editor),
    style: bold && italic ? 'boldItalic' : bold ? 'bold' : italic ? 'italic' : 'regular',
    size: String(currentFontSize(editor)),
    color: editor.getAttributes('textStyle').color ?? null,
    u: fx.u ?? (ul ? 'single' : 'none'),
    uc: fx.uc ?? null,
    strike: editor.isActive('strike'),
    dstrike: !!fx.dstrike,
    sup: editor.isActive('superscript'),
    sub: editor.isActive('subscript'),
    caps: fx.caps ?? null,
    hidden: !!fx.hidden,
    spMode: !fx.sp ? 'normal' : fx.sp > 0 ? 'expanded' : 'condensed',
    sp: Math.abs(fx.sp ?? 0) || 1,
    posMode: !fx.pos ? 'normal' : fx.pos > 0 ? 'raised' : 'lowered',
    pos: Math.abs(fx.pos ?? 0) || 3,
    kernOn: !!fx.kern,
    kern: fx.kern ?? 1,
    lig: fx.lig ?? 'none',
    nsp: fx.nsp ?? 'default',
    nform: fx.nform ?? 'default',
    ss: fx.ss ?? 0,
    calt: !!fx.calt,
  };
}

/** Hiệu ứng (phần fx) suy ra từ trạng thái hộp thoại. */
function fxFrom(s: State): FontFx {
  return clean({
    u: s.u !== 'none' && (s.u !== 'single' || s.uc) ? s.u : undefined,
    uc: s.uc ?? undefined,
    dstrike: s.dstrike,
    caps: s.caps ?? undefined,
    hidden: s.hidden,
    sp: s.spMode === 'normal' ? 0 : s.spMode === 'expanded' ? s.sp : -s.sp,
    pos: s.posMode === 'normal' ? 0 : s.posMode === 'raised' ? s.pos : -s.pos,
    kern: s.kernOn ? s.kern : 0,
    lig: s.lig,
    nsp: s.nsp === 'default' ? undefined : s.nsp,
    nform: s.nform === 'default' ? undefined : s.nform,
    ss: s.ss,
    calt: s.calt,
  });
}

/** Ghép các khoá fx đã đổi vào fx sẵn có của từng đoạn chữ trong vùng chọn. */
function applyFxPatch(editor: Editor, patch: Partial<Record<keyof FontFx, unknown>>) {
  const keys = Object.keys(patch) as (keyof FontFx)[];
  if (!keys.length) return;
  const { state } = editor;
  const type = state.schema.marks.textStyle;
  const { from, to, empty } = state.selection;
  const merge = (old: unknown) => {
    const fx = clean({ ...(parseFx(old) ?? {}), ...patch } as FontFx);
    return Object.keys(fx).length ? fx : null;
  };
  const tr = state.tr;
  if (empty) {
    const cur = type.isInSet(state.storedMarks ?? state.selection.$from.marks());
    tr.addStoredMark(type.create({ ...(cur?.attrs ?? {}), fx: merge(cur?.attrs.fx) }));
  } else {
    state.doc.nodesBetween(from, to, (node, pos) => {
      if (!node.isText) return;
      const cur = type.isInSet(node.marks);
      tr.addMark(Math.max(from, pos), Math.min(to, pos + node.nodeSize), type.create({ ...(cur?.attrs ?? {}), fx: merge(cur?.attrs.fx) }));
    });
  }
  editor.view.dispatch(tr);
}

/** Ô nhập + danh sách cuộn bên dưới (ô Phông chữ / Kiểu phông / Cỡ của Word). */
function PickList({ value, items, onChange, label, rows = 5, display }: { value: string; items: string[]; onChange: (v: string) => void; label: string; rows?: number; display?: (v: string) => string }) {
  const list = useRef<HTMLDivElement>(null);
  const show = display ?? ((v: string) => v);
  const [text, setText] = useState(show(value));
  useEffect(() => setText(show(value)), [value]); // eslint-disable-line react-hooks/exhaustive-deps
  // Mục khớp với chữ đang gõ (bằng nhau, nếu không thì bắt đầu bằng).
  const t = text.trim().toLowerCase();
  const exact = items.findIndex((i) => show(i).toLowerCase() === t);
  const hit = exact >= 0 ? exact : t ? items.findIndex((i) => show(i).toLowerCase().startsWith(t)) : -1;
  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-i="${hit}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [hit]);
  const pick = (i: number) => {
    if (i < 0 || i >= items.length) return;
    setText(show(items[i]));
    onChange(items[i]);
  };
  return (
    <div className="fd-pick">
      <input
        aria-label={label}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          const v = e.target.value.trim().toLowerCase();
          const i = items.findIndex((x) => show(x).toLowerCase() === v);
          onChange(i >= 0 ? items[i] : e.target.value);
        }}
        onFocus={(e) => e.target.select()}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            pick(Math.min(items.length - 1, Math.max(0, (hit < 0 ? -1 : hit) + (e.key === 'ArrowDown' ? 1 : -1))));
          } else if (e.key === 'Tab' && hit >= 0 && exact < 0) pick(hit); // hoàn tất tên đang gõ
        }}
      />
      <div ref={list} className="fd-list" role="listbox" aria-label={label} style={{ height: rows * 20 + 2 }}>
        {items.map((i, k) => (
          <div key={i} data-i={k} role="option" aria-selected={k === hit} className={`fd-item ${k === hit ? 'on' : ''}`} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(k)}>
            {show(i)}
          </div>
        ))}
      </div>
    </div>
  );
}

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="pd-section">
    <div className="pd-title">{title}</div>
    {children}
  </section>
);

/** Mẫu nét gạch chân trong danh sách "Kiểu gạch chân". */
function UnderlineSample({ u }: { u: UnderlineStyle }) {
  const dash = { dotted: '1.5 2', dashed: '5 3' } as Record<string, string>;
  return (
    <svg width="120" height="10" viewBox="0 0 120 10" aria-hidden className="fd-usample">
      {u === 'wave' ? (
        <path d="M0 6 q3 -4 6 0 t6 0 t6 0 t6 0 t6 0 t6 0 t6 0 t6 0 t6 0 t6 0 t6 0 t6 0 t6 0 t6 0 t6 0 t6 0 t6 0 t6 0 t6 0 t6 0" fill="none" stroke="currentColor" strokeWidth="1" />
      ) : u === 'double' ? (
        <>
          <line x1="0" y1="3.5" x2="120" y2="3.5" stroke="currentColor" strokeWidth="1" />
          <line x1="0" y1="6.5" x2="120" y2="6.5" stroke="currentColor" strokeWidth="1" />
        </>
      ) : (
        <line x1="0" y1="5" x2="120" y2="5" stroke="currentColor" strokeWidth={u === 'thick' ? 2.4 : 1.2} strokeDasharray={dash[u]} />
      )}
    </svg>
  );
}

export function FontDialog({ app, close }: { app: AppApi; close: () => void }) {
  const t = useT();
  const { editor } = app;
  const fonts = useFonts();
  const init = useMemo(() => read(editor), [editor]);
  const [s, setS] = useState<State>(init);
  const set = <K extends keyof State>(k: K, v: State[K]) => setS((x) => ({ ...x, [k]: v }));
  const [tab, setTab] = useState<'font' | 'advanced'>('font');
  const [error, setError] = useState('');
  const [askDefault, setAskDefault] = useState(false);
  const [scope, setScope] = useState<'doc' | 'all'>('doc');

  const sizeNum = parseFloat(s.size.replace(',', '.'));
  const sizeOk = sizeNum >= 1 && sizeNum <= 1638;
  const installed = useMemo(() => fonts.some((f) => f.toLowerCase() === s.font.trim().toLowerCase()), [fonts, s.font]);

  // Đoạn chữ xem trước: chữ đang chọn (tối đa 40 ký tự) hoặc tên phông như Word.
  const sample = useMemo(() => {
    const { from, to, empty } = editor.state.selection;
    const txt = empty ? '' : editor.state.doc.textBetween(from, to, ' ').trim().slice(0, 40);
    return txt;
  }, [editor]);

  const ok = () => {
    if (!sizeOk) {
      setTab('font');
      setError(t('fd.sizeError'));
      return;
    }
    const c = editor.chain().focus();
    const font = s.font.trim();
    if (font && font !== init.font) c.setFontFamily(font.includes(' ') ? `'${font}'` : font);
    if (s.color !== init.color) (s.color ? c.setColor(s.color) : c.unsetColor());
    if (s.style !== init.style) {
      const b = s.style === 'bold' || s.style === 'boldItalic';
      const i = s.style === 'italic' || s.style === 'boldItalic';
      (b ? c.setMark('bold') : c.unsetMark('bold'));
      (i ? c.setMark('italic') : c.unsetMark('italic'));
    }
    if (s.u !== init.u || s.uc !== init.uc) (s.u === 'single' && !s.uc ? c.setMark('underline') : c.unsetMark('underline'));
    if (s.strike !== init.strike) (s.strike ? c.setMark('strike') : c.unsetMark('strike'));
    if (s.sup !== init.sup) (s.sup ? c.setMark('superscript') : c.unsetMark('superscript'));
    if (s.sub !== init.sub) (s.sub ? c.setMark('subscript') : c.unsetMark('subscript'));
    c.run();
    // Hiệu ứng: chỉ các khoá đã đổi.
    const before = fxFrom(init);
    const after = fxFrom(s);
    const patch: Partial<Record<keyof FontFx, unknown>> = {};
    for (const k of new Set([...Object.keys(before), ...Object.keys(after)]) as Set<keyof FontFx>)
      if (JSON.stringify(before[k]) !== JSON.stringify(after[k])) patch[k] = after[k];
    applyFxPatch(editor, patch);
    if (sizeNum !== parseFloat(init.size)) setFontSize(editor, Math.round(sizeNum * 2) / 2);
    close();
  };

  const styleLabel = (v: string) => t(`fd.style.${v}` as TKey);
  const previewStyle = {
    fontFamily: `'${s.font}'`,
    fontSize: `${Math.min(sizeOk ? sizeNum : 13, 40)}pt`,
    fontWeight: s.style === 'bold' || s.style === 'boldItalic' ? 700 : 400,
    fontStyle: s.style === 'italic' || s.style === 'boldItalic' ? 'italic' : 'normal',
    color: s.color ?? '#000',
    ...(s.strike ? { textDecoration: 'line-through' } : {}),
    ...(s.u === 'single' && !s.uc ? { textDecoration: `underline${s.strike ? ' line-through' : ''}` } : {}),
    ...reactStyle(fxCss({ ...fxFrom(s), hidden: false })),
    ...(s.sup ? { verticalAlign: 'super', fontSize: '0.7em' } : s.sub ? { verticalAlign: 'sub', fontSize: '0.7em' } : {}),
  };
  const preview = (
    <Section title={t('para.preview')}>
      <div className="fd-preview">
        <span className="fd-pline" />
        <span className="fd-ptext" style={previewStyle}>
          {sample || s.font || ' '}
        </span>
        <span className="fd-pline" />
      </div>
      <div className="fd-note">{installed ? t('fd.noteInstalled') : t('fd.noteMissing')}</div>
    </Section>
  );

  const check = (label: TKey, on: boolean, onChange: (v: boolean) => void) => (
    <label className="pd-check">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} /> {t(label)}
    </label>
  );

  return (
    <Modal
      title={t('dlg.font')}
      onClose={close}
      width={540}
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={() => sizeOk && setAskDefault(true)}>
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
        <button type="button" role="tab" className={tab === 'font' ? 'active' : ''} onClick={() => setTab('font')}>
          {t('fd.tabFont')}
        </button>
        <button type="button" role="tab" className={tab === 'advanced' ? 'active' : ''} onClick={() => setTab('advanced')}>
          {t('fd.tabAdvanced')}
        </button>
      </div>

      <div className="pd-panel fd-panel">
        {tab === 'font' ? (
          <>
            <div className="fd-top">
              <div className="fd-col fd-font">
                <span>{t('dlg.font')}:</span>
                <PickList label={t('dlg.font')} value={s.font} items={fonts} onChange={(v) => set('font', v)} />
              </div>
              <div className="fd-col fd-style">
                <span>{t('fd.fontStyle')}</span>
                <PickList label={t('fd.fontStyle')} value={s.style} items={STYLES} display={styleLabel} rows={5} onChange={(v) => STYLES.includes(v as FontStyle) && set('style', v as FontStyle)} />
              </div>
              <div className="fd-col fd-size">
                <span>{t('dlg.size')}:</span>
                <PickList
                  label={t('dlg.size')}
                  value={s.size}
                  items={FONT_SIZES.map(String)}
                  onChange={(v) => {
                    set('size', v);
                    setError('');
                  }}
                />
              </div>
            </div>
            {error && <p className="error small">{error}</p>}

            <div className="fd-row3">
              <div className="fd-col">
                <span>{t('dlg.fontColor')}:</span>
                <ColorButton value={s.color} onChange={(c) => set('color', c)} />
              </div>
              <div className="fd-col">
                <span>{t('fd.underline')}</span>
                <Select<UnderlineStyle | 'none'>
                  width="100%"
                  value={s.u}
                  onChange={(v) => set('u', v)}
                  options={[{ value: 'none', label: t('fd.none') }, ...UNDERLINE_STYLES.map((u) => ({ value: u, label: <UnderlineSample u={u} /> }))]}
                />
              </div>
              <div className={`fd-col ${s.u === 'none' ? 'disabled' : ''}`}>
                <span>{t('fd.underlineColor')}</span>
                <ColorButton value={s.uc} disabled={s.u === 'none'} onChange={(c) => set('uc', c)} />
              </div>
            </div>

            <Section title={t('dlg.effects')}>
              <div className="fd-effects">
                <div>
                  {check('dlg.eStrike', s.strike, (v) => setS((x) => ({ ...x, strike: v, dstrike: v ? false : x.dstrike })))}
                  {check('fd.dstrike', s.dstrike, (v) => setS((x) => ({ ...x, dstrike: v, strike: v ? false : x.strike })))}
                  {check('dlg.eSup', s.sup, (v) => setS((x) => ({ ...x, sup: v, sub: v ? false : x.sub })))}
                  {check('dlg.eSub', s.sub, (v) => setS((x) => ({ ...x, sub: v, sup: v ? false : x.sup })))}
                </div>
                <div>
                  {check('fd.smallCaps', s.caps === 'small', (v) => set('caps', v ? 'small' : null))}
                  {check('fd.allCaps', s.caps === 'all', (v) => set('caps', v ? 'all' : null))}
                  {check('fd.hidden', s.hidden, (v) => set('hidden', v))}
                </div>
              </div>
            </Section>
            {preview}
          </>
        ) : (
          <>
            <Section title={t('fd.charSpacing')}>
              <div className="fd-adv">
                <label>{t('fd.scale')}</label>
                <Select value={100} width={200} disabled title={t('fd.scaleNA')} onChange={() => {}} options={[{ value: 100, label: '100%' }]} />
                <span />
                <span />
                <label>{t('fd.spacing')}</label>
                <Select<State['spMode']>
                  width={200}
                  value={s.spMode}
                  onChange={(v) => set('spMode', v)}
                  options={(['normal', 'expanded', 'condensed'] as const).map((v) => ({ value: v, label: t(`fd.sp.${v}` as TKey) }))}
                />
                <label className="fd-by">{t('para.by')}</label>
                <SpinField value={s.spMode === 'normal' ? null : s.sp} unit="pt" step={0.1} min={0} max={1584} disabled={s.spMode === 'normal'} onChange={(v) => set('sp', v)} width={100} />
                <label>{t('fd.position')}</label>
                <Select<State['posMode']>
                  width={140}
                  value={s.posMode}
                  onChange={(v) => set('posMode', v)}
                  options={(['normal', 'raised', 'lowered'] as const).map((v) => ({ value: v, label: t(`fd.pos.${v}` as TKey) }))}
                />
                <label className="fd-by">{t('para.by')}</label>
                <SpinField value={s.posMode === 'normal' ? null : s.pos} unit="pt" step={0.5} min={0} max={1584} disabled={s.posMode === 'normal'} onChange={(v) => set('pos', v)} width={100} />
              </div>
              <div className="fd-kern">
                <label className="pd-check">
                  <input type="checkbox" checked={s.kernOn} onChange={(e) => set('kernOn', e.target.checked)} /> {t('fd.kerning')}
                </label>
                <SpinField value={s.kern} unit="" step={0.5} min={1} max={1638} disabled={!s.kernOn} onChange={(v) => set('kern', v)} width={90} />
                <span className={s.kernOn ? '' : 'muted'}>{t('fd.ptAbove')}</span>
              </div>
            </Section>
            <Section title={t('fd.opentype')}>
              <div className="fd-ot">
                <label>{t('fd.ligatures')}</label>
                <Select<Ligatures>
                  width={260}
                  value={s.lig}
                  onChange={(v) => set('lig', v)}
                  options={(['none', 'standard', 'contextual', 'historical', 'all'] as const).map((v) => ({ value: v, label: t(`fd.lig.${v}` as TKey) }))}
                />
                <label>{t('fd.numSpacing')}</label>
                <Select<State['nsp']>
                  width={260}
                  value={s.nsp}
                  onChange={(v) => set('nsp', v)}
                  options={(['default', 'proportional', 'tabular'] as const).map((v) => ({ value: v, label: t(`fd.nsp.${v}` as TKey) }))}
                />
                <label>{t('fd.numForms')}</label>
                <Select<State['nform']>
                  width={260}
                  value={s.nform}
                  onChange={(v) => set('nform', v)}
                  options={(['default', 'lining', 'oldstyle'] as const).map((v) => ({ value: v, label: t(`fd.nform.${v}` as TKey) }))}
                />
                <label>{t('fd.stylisticSets')}</label>
                <Select<number>
                  width={260}
                  value={s.ss}
                  onChange={(v) => set('ss', v)}
                  options={[{ value: 0, label: t('fd.default') }, ...Array.from({ length: 20 }, (_, i) => ({ value: i + 1, label: String(i + 1) }))]}
                />
              </div>
              {check('fd.calt', s.calt, (v) => set('calt', v))}
            </Section>
            {preview}
          </>
        )}
      </div>

      {askDefault && (
        <Modal
          title={t('app.name')}
          onClose={() => setAskDefault(false)}
          width={460}
          footer={
            <>
              <span className="flex" />
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  app.setParaDefaults({ ...(app.paraDefaults ?? BASE_PARA_DEFAULTS), fontFamily: s.font.trim() || null, fontSize: Math.round(sizeNum * 2) / 2 }, scope);
                  close();
                }}
              >
                {t('common.ok')}
              </button>
              <button type="button" className="btn-secondary" onClick={() => setAskDefault(false)}>
                {t('common.cancel')}
              </button>
            </>
          }
        >
          <p className="pd-confirm-q">{t('fd.defaultQ', { font: s.font.trim(), size: s.size })}</p>
          <label className="radio">
            <input type="radio" name="fd-scope" checked={scope === 'doc'} onChange={() => setScope('doc')} /> {t('para.thisDoc')}
          </label>
          <label className="radio">
            <input type="radio" name="fd-scope" checked={scope === 'all'} onChange={() => setScope('all')} /> {t('para.allDocs')}
          </label>
        </Modal>
      )}
    </Modal>
  );
}
