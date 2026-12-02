// Hộp thoại danh sách & sắp xếp: Định nghĩa dấu đầu dòng / định dạng số / danh sách nhiều cấp mới,
// Đặt giá trị đánh số, Sắp xếp văn bản (+ Tùy chọn sắp xếp).
import { useMemo, useState, type ReactNode } from 'react';
import type { Editor } from '@tiptap/react';
import { Modal, Select } from './ui';
import { useI18n, useT, type TKey } from '../i18n';
import {
  BULLET_SYMBOLS, MAX_LEVELS, NUM_STYLES, applyFamily, applyListStyle, bulletChar, currentFamily, familyLevels,
  levelLabel, nearestList, previousOrderedList, setNumberingValue, type LevelDef, type NumStyle,
} from '../editor/lists';
import { applySort, fieldCount, fieldsOf, sortTarget, type SortKey, type SortOptions, type SortType } from '../editor/sort';

function Footer({ onOk, close, left, okDisabled }: { onOk: () => void; close: () => void; left?: ReactNode; okDisabled?: boolean }) {
  const t = useT();
  return (
    <>
      {left}
      <span className="flex" />
      <button type="button" className="btn-primary" disabled={okDisabled} onClick={onOk}>
        {t('common.ok')}
      </button>
      <button type="button" className="btn-secondary" onClick={close}>
        {t('common.cancel')}
      </button>
    </>
  );
}

/** Tiêu đề mục kèm đường kẻ ngang như hộp thoại Word. */
const Sec = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="wsec">
    <div className="wsec-title">
      <span>{title}</span>
    </div>
    <div className="wsec-body">{children}</div>
  </div>
);

/** Xem trước: vài dòng văn bản giả có nhãn danh sách. */
function Preview({ rows }: { rows: { label: string; indent?: number; strong?: boolean }[] }) {
  return (
    <div className="lst-preview">
      {rows.map((r, i) => (
        <div key={i} className={`lst-prow ${r.strong ? 'strong' : ''}`} style={{ paddingLeft: 10 + (r.indent ?? 0) }}>
          <span>{r.label}</span>
          <i />
        </div>
      ))}
    </div>
  );
}

const styleKey = (s: NumStyle | 'bullet') => `num.style.${s}` as TKey;

/** Ô định dạng số: [chữ trước][số mẫu][chữ sau] trong một khung như ô "Number format" của Word. */
function FormatField({ def, onChange }: { def: LevelDef; onChange: (d: LevelDef) => void }) {
  const t = useT();
  if (def.style === 'bullet')
    return (
      <div className="numfmt">
        <input className="numfmt-bul" value={def.pre} maxLength={2} onChange={(e) => onChange({ ...def, pre: e.target.value })} aria-label={t('list.bulletChar')} />
      </div>
    );
  return (
    <div className="numfmt">
      <input value={def.pre} onChange={(e) => onChange({ ...def, pre: e.target.value })} aria-label={t('num.before')} title={t('num.before')} style={{ width: `${Math.max(1, def.pre.length) + 1}ch` }} />
      <span className="numfmt-num" title={t('num.number')}>{levelLabel({ ...def, pre: '', suf: '' }, [1])}</span>
      <input value={def.suf} onChange={(e) => onChange({ ...def, suf: e.target.value })} aria-label={t('num.after')} title={t('num.after')} className="grow" />
    </div>
  );
}

function StyleSelect({ value, onChange, bullet }: { value: NumStyle | 'bullet'; onChange: (s: NumStyle | 'bullet') => void; bullet?: boolean }) {
  const t = useT();
  return (
    <Select<NumStyle | 'bullet'>
      value={value}
      onChange={onChange}
      options={[...NUM_STYLES, ...(bullet ? (['bullet'] as const) : [])].map((s) => ({ value: s, label: t(styleKey(s)) }))}
    />
  );
}

// ---------- Định nghĩa dấu đầu dòng mới ----------
export function DefineBulletDialog({ editor, close }: { editor: Editor; close: () => void }) {
  const t = useT();
  const near = nearestList(editor.state);
  const [ch, setCh] = useState(() => (near?.node.type.name === 'bulletList' && bulletChar(near.node.attrs.listStyle)) || '•');
  const ok = () => {
    if (!ch.trim()) return;
    const id = ({ '•': 'disc', '◦': 'circle', '▪': 'square' } as Record<string, string>)[ch] ?? `sym:${ch.trim()}`;
    applyListStyle(editor, 'bulletList', { listStyle: id });
    close();
  };
  return (
    <Modal title={t('list.defineBulletTitle')} onClose={close} width={430} footer={<Footer onOk={ok} close={close} />}>
      <Sec title={t('list.bulletChar')}>
        <div className="sym-grid">
          {BULLET_SYMBOLS.map((s) => (
            <button key={s} type="button" className={`sym-cell ${s === ch ? 'on' : ''}`} onClick={() => setCh(s)} title={`U+${s.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`}>
              {s}
            </button>
          ))}
        </div>
        <label className="field inline">
          {t('list.otherChar')}
          <input className="sym-input" value={ch} maxLength={2} onChange={(e) => setCh(e.target.value)} />
        </label>
      </Sec>
      <Sec title={t('list.preview')}>
        <Preview rows={[{ label: ch }, { label: ch }, { label: ch }]} />
      </Sec>
    </Modal>
  );
}

// ---------- Định nghĩa định dạng số mới ----------
export function DefineNumberDialog({ editor, close }: { editor: Editor; close: () => void }) {
  const t = useT();
  const [def, setDef] = useState<LevelDef>(() => {
    const near = nearestList(editor.state);
    const d = near?.node.type.name === 'orderedList' ? familyLevels('orderedList', near.node.attrs)[0] : null;
    return d && d.style !== 'bullet' && !d.legal ? d : { style: 'decimal', pre: '', suf: '.' };
  });
  const ok = () => {
    applyListStyle(editor, 'orderedList', { levels: JSON.stringify([def]) });
    close();
  };
  return (
    <Modal title={t('list.defineNumberTitle')} onClose={close} width={400} footer={<Footer onOk={ok} close={close} />}>
      <Sec title={t('num.format')}>
        <label className="field">
          {t('num.style')}
          <StyleSelect value={def.style} onChange={(s) => setDef({ ...def, style: s })} />
        </label>
        <label className="field">
          {t('num.formatText')}
          <FormatField def={def} onChange={setDef} />
        </label>
      </Sec>
      <Sec title={t('list.preview')}>
        <Preview rows={[1, 2, 3].map((n) => ({ label: levelLabel(def, [n]) }))} />
      </Sec>
    </Modal>
  );
}

// ---------- Đặt giá trị đánh số ----------
export function NumberingValueDialog({ editor, close }: { editor: Editor; close: () => void }) {
  const t = useT();
  const near = nearestList(editor.state);
  const prev = previousOrderedList(editor.state);
  const [mode, setMode] = useState<'new' | 'continue'>('new');
  const [value, setValue] = useState<number>(near?.node.attrs.start ?? 1);
  const def = near ? familyLevels('orderedList', near.node.attrs)[0] : ({ style: 'decimal', pre: '', suf: '.' } as LevelDef);
  const shown = mode === 'continue' && prev ? (prev.node.attrs.start ?? 1) + prev.node.childCount : value;
  const ok = () => {
    setNumberingValue(editor, mode, value);
    close();
  };
  return (
    <Modal title={t('list.setValueTitle')} onClose={close} width={340} footer={<Footer onOk={ok} close={close} />}>
      <label className="radio">
        <input type="radio" checked={mode === 'new'} onChange={() => setMode('new')} /> {t('list.startNew')}
      </label>
      <label className={`radio ${prev ? '' : 'disabled'}`}>
        <input type="radio" disabled={!prev} checked={mode === 'continue'} onChange={() => setMode('continue')} /> {t('list.continue')}
      </label>
      <label className="field">
        {t('list.setValueTo')}
        <input type="number" min={0} max={32767} value={value} disabled={mode === 'continue'} onChange={(e) => setValue(Math.max(0, parseInt(e.target.value || '0', 10)))} />
      </label>
      <div className="muted small">
        {t('list.preview')}: <b>{levelLabel(def, [Math.max(0, shown)])}</b>
      </div>
    </Modal>
  );
}

// ---------- Định nghĩa danh sách nhiều cấp mới ----------
export function DefineMultilevelDialog({ editor, close }: { editor: Editor; close: () => void }) {
  const t = useT();
  const [levels, setLevels] = useState<LevelDef[]>(() => {
    const fam = currentFamily(editor.state);
    const lv = fam?.type === 'orderedList' ? fam.levels : familyLevels('orderedList', {});
    return lv.map((d) => (d.legal ? { style: d.style, pre: '', suf: '.' } : d));
  });
  const [sel, setSel] = useState(0);
  const set = (d: LevelDef) => setLevels(levels.map((x, i) => (i === sel ? d : x)));
  const ok = () => {
    applyFamily(editor, 'orderedList', { levels: JSON.stringify(levels) });
    close();
  };
  return (
    <Modal title={t('ml.defineTitle')} onClose={close} width={560} footer={<Footer onOk={ok} close={close} />}>
      <div className="mld">
        <div className="mld-levels">
          <div className="mld-cap">{t('ml.clickLevel')}</div>
          {Array.from({ length: MAX_LEVELS }, (_, i) => (
            <button key={i} type="button" className={sel === i ? 'on' : ''} onClick={() => setSel(i)}>
              {i + 1}
            </button>
          ))}
        </div>
        <Preview
          rows={levels.map((d, i) => ({ label: levelLabel(d, Array(i + 1).fill(1)), indent: i * 16, strong: i === sel }))}
        />
      </div>
      <Sec title={t('num.format')}>
        <div className="grid2">
          <label className="field">
            {t('num.style')}
            <StyleSelect
              bullet
              value={levels[sel].style}
              onChange={(s) => set(s === 'bullet' ? { style: 'bullet', pre: '•', suf: '' } : { ...levels[sel], style: s, pre: levels[sel].style === 'bullet' ? '' : levels[sel].pre, suf: levels[sel].style === 'bullet' ? '.' : levels[sel].suf })}
            />
          </label>
          <label className="field">
            {t('num.formatText')}
            <FormatField def={levels[sel]} onChange={set} />
          </label>
        </div>
      </Sec>
    </Modal>
  );
}

// ---------- Sắp xếp văn bản ----------
let lastSort: Omit<SortOptions, 'keys'> | null = null;

export function SortDialog({ editor, close }: { editor: Editor; close: () => void }) {
  const { t, lang } = useI18n();
  const target = useMemo(() => sortTarget(editor.state), [editor]);
  const [opts, setOpts] = useState<Omit<SortOptions, 'keys'>>(() => lastSort ?? { header: false, sep: '\t', caseSensitive: false, lang: lang === 'vi' ? 'vi' : 'en' });
  const [keys, setKeys] = useState<(SortKey | null)[]>(() => [{ field: target?.kind === 'table' ? 1 : 0, type: 'text', desc: false }, null, null]);
  const [showOpts, setShowOpts] = useState(false);
  const count = target ? fieldCount(target, opts.sep) : 0;

  // Tên trường: "Đoạn văn", "Trường 1.." hoặc "Cột 1.." (hàng tiêu đề thì lấy chữ trong ô).
  const headerCells = target && opts.header ? fieldsOf(target.items[0], target.kind, opts.sep) : [];
  const fieldOptions: { v: number; label: string }[] = [];
  if (target?.kind !== 'table') fieldOptions.push({ v: 0, label: t('sort.paragraphs') });
  if (target?.kind === 'table' || count > 1)
    for (let i = 1; i <= count; i++)
      fieldOptions.push({ v: i, label: headerCells[i - 1]?.trim() || t(target?.kind === 'table' ? 'sort.column' : 'sort.field', { n: i }) });
  const multi = fieldOptions.length > 1;

  const setKey = (i: number, k: SortKey | null) => setKeys(keys.map((x, j) => (j === i ? k : x)));
  const ok = () => {
    lastSort = opts;
    applySort(editor, { ...opts, keys: keys.filter((k): k is SortKey => !!k) });
    close();
  };

  const keyRow = (i: number) => {
    const k = keys[i];
    const enabled = i === 0 || (multi && !!keys[i - 1]);
    return (
      <Sec key={i} title={t(i === 0 ? 'sort.by' : 'sort.thenBy')}>
        <div className={`sort-row ${enabled ? '' : 'disabled'}`}>
          <Select<number>
            width={190}
            disabled={!enabled}
            value={k ? k.field : -1}
            onChange={(v) => setKey(i, v < 0 ? null : { field: v, type: k?.type ?? 'text', desc: k?.desc ?? false })}
            options={[...(i > 0 ? [{ value: -1, label: t('sort.none') }] : []), ...fieldOptions.map((f) => ({ value: f.v, label: f.label }))]}
          />
          <span className="sort-type">{t('sort.type')}</span>
          <Select<SortType>
            width={112}
            disabled={!enabled || !k}
            value={k?.type ?? 'text'}
            onChange={(v) => k && setKey(i, { ...k, type: v })}
            options={[
              { value: 'text', label: t('sort.text') },
              { value: 'number', label: t('sort.number') },
              { value: 'date', label: t('sort.date') },
            ]}
          />
          <div className="sort-dir">
            <label className="radio">
              <input type="radio" disabled={!enabled || !k} checked={!k?.desc} onChange={() => k && setKey(i, { ...k, desc: false })} /> {t('sort.asc')}
            </label>
            <label className="radio">
              <input type="radio" disabled={!enabled || !k} checked={!!k?.desc} onChange={() => k && setKey(i, { ...k, desc: true })} /> {t('sort.desc')}
            </label>
          </div>
        </div>
      </Sec>
    );
  };

  return (
    <>
      <Modal
        title={t('sort.title')}
        onClose={close}
        width={560}
        footer={
          <Footer
            onOk={ok}
            close={close}
            okDisabled={!target || target.items.length < 2}
            left={
              <button type="button" className="btn-secondary" onClick={() => setShowOpts(true)}>
                {t('sort.options')}
              </button>
            }
          />
        }
      >
        {[0, 1, 2].map(keyRow)}
        <Sec title={t('sort.listHas')}>
          <div className="sort-header">
            <label className="radio">
              <input type="radio" checked={opts.header} onChange={() => setOpts({ ...opts, header: true })} /> {t('sort.headerRow')}
            </label>
            <label className="radio">
              <input type="radio" checked={!opts.header} onChange={() => setOpts({ ...opts, header: false })} /> {t('sort.noHeaderRow')}
            </label>
          </div>
        </Sec>
      </Modal>
      {showOpts && (
        <SortOptionsDialog
          value={opts}
          table={target?.kind === 'table'}
          close={() => setShowOpts(false)}
          onOk={(o) => {
            setOpts(o);
            // Đổi dấu phân cách có thể làm mất trường đang chọn.
            setKeys(keys.map((k) => (k && target?.kind !== 'table' && k.field > fieldCount(target!, o.sep) ? { ...k, field: 0 } : k)));
            setShowOpts(false);
          }}
        />
      )}
    </>
  );
}

function SortOptionsDialog({ value, table, close, onOk }: { value: Omit<SortOptions, 'keys'>; table: boolean; close: () => void; onOk: (o: Omit<SortOptions, 'keys'>) => void }) {
  const t = useT();
  const [o, setO] = useState(value);
  const kind = o.sep === '\t' ? 'tab' : o.sep === ',' ? 'comma' : 'other';
  const [other, setOther] = useState(kind === 'other' ? o.sep : '-');
  return (
    <Modal title={t('sort.optionsTitle')} onClose={close} width={440} footer={<Footer onOk={() => onOk(o)} close={close} />}>
      <Sec title={t('sort.separate')}>
        <div className={`sort-seps ${table ? 'disabled' : ''}`}>
          <label className="radio">
            <input type="radio" disabled={table} checked={kind === 'tab'} onChange={() => setO({ ...o, sep: '\t' })} /> {t('sort.tabs')}
          </label>
          <label className="radio">
            <input type="radio" disabled={table} checked={kind === 'comma'} onChange={() => setO({ ...o, sep: ',' })} /> {t('sort.commas')}
          </label>
          <label className="radio">
            <input type="radio" disabled={table} checked={kind === 'other'} onChange={() => setO({ ...o, sep: other || '-' })} /> {t('sort.other')}
            <input
              className="sort-other"
              maxLength={1}
              disabled={table}
              value={other}
              onChange={(e) => {
                setOther(e.target.value);
                if (e.target.value) setO({ ...o, sep: e.target.value });
              }}
            />
          </label>
        </div>
      </Sec>
      <Sec title={t('sort.sortOptions')}>
        <label className="check disabled">
          <input type="checkbox" disabled /> {t('sort.columnOnly')}
        </label>
        <label className="check">
          <input type="checkbox" checked={o.caseSensitive} onChange={(e) => setO({ ...o, caseSensitive: e.target.checked })} /> {t('sort.case')}
        </label>
      </Sec>
      <Sec title={t('sort.language')}>
        <Select<'vi' | 'en'>
          width="100%"
          value={o.lang}
          onChange={(v) => setO({ ...o, lang: v })}
          options={[
            { value: 'vi', label: 'Tiếng Việt' },
            { value: 'en', label: 'English (United States)' },
          ]}
        />
      </Sec>
    </Modal>
  );
}
