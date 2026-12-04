// Thước ngang: lề trang (kéo mép vùng xám) và các mốc thụt lề của đoạn hiện tại (kéo như Word):
//  ▽ trên  = thụt dòng đầu · △ dưới = thụt treo · ▭ dưới △ = thụt trái (cả đoạn) · △ phải = thụt phải.
import { useEffect, useRef, useState, type MouseEvent as RMouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CM } from '../lib/page';
import { useT, type TKey } from '../i18n';
import { sortTabs, type TabAlign, type TabStop } from '../editor/tabs';
import { cmTo, UNIT_LABEL, useOptions } from '../lib/options';

export interface Indent {
  left: number; // cm, các dòng sau dòng đầu
  right: number; // cm
  first: number; // cm, so với left (âm = treo)
}

interface Props {
  widthCm: number;
  zoom: number;
  /** Nhiều trang: bề rộng (px) của cả lưới trang; thước đặt ở mép trái của khung này (trên trang đầu). */
  spanWidth?: number;
  left: number; // lề trang trái (cm)
  right: number; // lề trang phải (cm)
  /** Thụt lề của đoạn hiện tại. */
  indent: Indent;
  /** Tab stop của đoạn hiện tại và khoảng tab mặc định (cm). */
  tabs: TabStop[];
  defaultTab: number;
  onMargins: (left: number, right: number) => void;
  onIndent: (indent: Indent) => void;
  onTabs: (tabs: TabStop[]) => void;
  onOpenParagraph: () => void;
  onOpenTabs: () => void;
  /** Loại tab đang chọn ở ô góc thước (TabSelector). */
  tabType: TabAlign;
  /** Con trỏ trong bảng: mép các cột (cm, tính từ lề trái) để hiện dấu cột trên thước như Word. */
  columns?: {
    edges: number[];
    /** Khoảng đệm trái / phải của ô (cm): vùng xám hai bên dấu cột. */
    pad: [number, number];
    /** Cột chứa con trỏ: các mốc thụt lề / tab tính theo phần chữ của ô này. */
    current: number | null;
    onMove: (i: number, edgeCm: number) => void;
  } | null;
}

const TAB_TYPES: TabAlign[] = ['left', 'center', 'right', 'decimal', 'bar'];

/** Ô chọn loại tab ở góc giao nhau của thước ngang và thước dọc (như Word): bấm để đổi loại. */
export function TabSelector({ value, onChange }: { value: TabAlign; onChange: (v: TabAlign) => void }) {
  const t = useT();
  return (
    <button
      type="button"
      className="tab-selector"
      title={t('tabs.selector', { type: t(`tabs.align.${value}` as TKey) })}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => onChange(TAB_TYPES[(TAB_TYPES.indexOf(value) + 1) % TAB_TYPES.length])}
    >
      <TabMark align={value} color="#5f6561" />
    </button>
  );
}

/** Hình dấu tab trên thước, giống Word: └ ┴ ┘ ┴· | */
export const TabMark = ({ align, color = '#2b2b2b' }: { align: TabAlign; color?: string }) => (
  <svg width="9" height="9" viewBox="0 0 9 9" aria-hidden>
    {align === 'left' && <path d="M1.5 0.5v7h6" stroke={color} strokeWidth="1.6" fill="none" />}
    {align === 'right' && <path d="M7.5 0.5v7h-6" stroke={color} strokeWidth="1.6" fill="none" />}
    {(align === 'center' || align === 'decimal') && <path d="M4.5 0.5v7M0.5 7.5h8" stroke={color} strokeWidth="1.6" fill="none" />}
    {align === 'decimal' && <rect x="6.6" y="3.2" width="1.8" height="1.8" fill={color} />}
    {align === 'bar' && <path d="M4.5 0v9" stroke={color} strokeWidth="1.6" />}
  </svg>
);

type Kind = 'first' | 'hanging' | 'left' | 'right';

const r2 = (n: number) => Math.round(n * 100) / 100;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Hình "ngôi nhà" của mốc thụt lề: mũi nhọn hướng xuống (dòng đầu) hoặc lên (treo/phải). */
// Viền đúng 1 điểm ảnh thiết bị ở mọi tỉ lệ màn hình (100%, 125%, 150%…) → không nhòe, không dày lên.
const hair = () => 1 / (window.devicePixelRatio || 1);
// Cạnh thẳng vẽ sắc (crispEdges), cạnh xiên khử răng cưa cho mượt — như mốc thước của Word.
const House = ({ down }: { down?: boolean }) => {
  const w = hair();
  return (
    <svg width="11" height="8" viewBox="0 0 11 8" aria-hidden>
      <path className="r-fill" d={down ? 'M0.5 0.5h10v3.5L5.5 7.5 0.5 4z' : 'M0.5 7.5h10V4L5.5 0.5 0.5 4z'} fill="#fff" stroke="none" />
      <path d={down ? 'M0.5 4V0.5h10V4' : 'M0.5 4v3.5h10V4'} fill="none" stroke="#5f6561" strokeWidth={w} shapeRendering="crispEdges" />
      <path d={down ? 'M0.5 4L5.5 7.5 10.5 4' : 'M0.5 4L5.5 0.5 10.5 4'} fill="none" stroke="#5f6561" strokeWidth={Math.max(w, 0.9)} shapeRendering="geometricPrecision" strokeLinejoin="round" />
    </svg>
  );
};

export function Ruler({ widthCm, zoom, left, right, indent, tabs, defaultTab, onMargins, onIndent, onTabs, onOpenParagraph, onOpenTabs, tabType, spanWidth, columns }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const t = useT();
  const { units } = useOptions();
  const [preview, setPreview] = useState<Indent | null>(null);
  /** Danh sách tab đang kéo (xem trước); removing = đang kéo xuống khỏi thước để xóa. */
  const [tabPreview, setTabPreview] = useState<{ tabs: TabStop[]; removing: number | null } | null>(null);
  const shownTabs = tabPreview?.tabs ?? tabs;
  const [guide, setGuide] = useState<{ x: number; top: number } | null>(null);
  const px = (cm: number) => cm * CM * zoom;
  const ind = preview ?? indent;
  const contentW = widthCm - left - right;
  // Khung tính mốc thụt lề và tab: lề trang; trong bảng là phần chữ của ô đang đứng (như Word).
  const cell = columns?.current != null ? columns.current : -1;
  const fl = cell >= 0 && columns ? left + columns.edges[cell] + columns.pad[0] : left;
  const fr = cell >= 0 && columns ? widthCm - (left + columns.edges[cell + 1] - columns.pad[1]) : right;
  const fw = widthCm - fl - fr;

  // ---- Kéo dấu cột của bảng (như Word) ----
  const [colDrag, setColDrag] = useState<{ i: number; cm: number } | null>(null);
  // Đang kéo dấu cột ra ngoài trang: thước tạm nối dài theo con trỏ (như Word).
  const extL = colDrag ? Math.min(0, Math.floor(left + colDrag.cm - 1)) : 0;
  const extR = colDrag ? Math.max(widthCm, Math.ceil(left + colDrag.cm + 1)) : widthCm;

  // Giữ Alt trong lúc kéo đường cột (trên thước hoặc ngay trong bảng): thước thay vạch số bằng số đo mọi khoảng (như Word).
  const [alt, setAlt] = useState(false);
  const tableDragging = !!columns && (colDrag != null || document.body.classList.contains('col-resizing'));
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Alt') return;
      setAlt(e.type === 'keydown');
      // Đang kéo cột: Alt chỉ để đo, không để trình duyệt / cửa sổ dùng phím Alt.
      if (document.body.classList.contains('col-resizing') || document.body.classList.contains('ruler-col-drag')) e.preventDefault();
    };
    const mouse = (e: MouseEvent) => setAlt(e.altKey);
    window.addEventListener('keydown', key, true);
    window.addEventListener('keyup', key, true);
    window.addEventListener('mousemove', mouse, true);
    window.addEventListener('mousedown', mouse, true);
    return () => {
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('keyup', key, true);
      window.removeEventListener('mousemove', mouse, true);
      window.removeEventListener('mousedown', mouse, true);
    };
  }, []);
  const measuring = tableDragging && alt;
  const measureStops = columns
    ? [0, ...columns.edges.map((cm, i) => left + (colDrag?.i === i ? colDrag.cm : cm)), widthCm]
    : [];

  const ticks: { x: number; kind: 'n' | 'h' | 'q'; label?: number }[] = [];
  // Thu nhỏ từ 30% trở xuống (như Word): chỉ đánh số 2, 4, 6…, bỏ vạch phần tư cho đỡ dày.
  const dense = zoom <= 0.3;
  if (!measuring) for (let q = Math.floor((extL - left) * 4); q <= Math.floor((extR - left) * 4); q++) {
    if (dense && q % 4 !== 0) continue;
    const cm = q / 4;
    const x = px(left + cm);
    if (x < px(extL) || x > px(extR)) continue;
    if (dense) ticks.push(cm % 2 === 0 ? { x, kind: 'n', label: Math.abs(cm) } : { x, kind: 'h' });
    else if (q % 4 === 0) ticks.push({ x, kind: 'n', label: Math.abs(cm) });
    else ticks.push({ x, kind: q % 2 === 0 ? 'h' : 'q' });
  }

  // ---- Kéo lề trang ----
  const dragMargin = (side: 'left' | 'right') => (e: RMouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const start = side === 'left' ? left : right;
    const move = (ev: MouseEvent) => {
      const d = (ev.clientX - startX) / (CM * zoom);
      let v = Math.round((side === 'left' ? start + d : start - d) * 20) / 20;
      const other = side === 'left' ? right : left;
      v = clamp(v, 0, widthCm - other - 2);
      if (side === 'left') onMargins(v, right);
      else onMargins(left, v);
    };
    const up = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      document.body.style.cursor = '';
    };
    document.body.style.cursor = 'ew-resize';
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };

  // Dấu giữa: đổi bề rộng hai cột hai bên (tổng giữ nguyên); mép ngoài: dời mép bảng.
  const dragCol = (i: number) => (e: RMouseEvent) => {
    if (!columns || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const start = columns.edges[i];
    const last = columns.edges.length - 1;
    // Mép ngoài: kéo thoải mái như Word — trái tới mép giấy, phải vượt cả mép giấy (phần vượt bị che).
    const lo = i > 0 ? columns.edges[i - 1] + 0.3 : -left;
    const hi = i < last ? columns.edges[i + 1] - 0.3 : widthCm - left + 30;
    let cur = start;
    setColDrag({ i, cm: cur }); // giữ Alt ngay khi bấm cũng hiện số đo
    document.body.classList.add('ruler-col-drag');
    const move = (ev: MouseEvent) => {
      // Bắt nấc 0,05 cm; giữ Alt thì chỉnh mịn (như Word).
      const raw = start + (ev.clientX - startX) / (CM * zoom);
      cur = clamp(ev.altKey ? r2(raw) : Math.round(raw * 20) / 20, lo, hi);
      setColDrag({ i, cm: cur });
      // Đường dóng chấm chạy dọc trang tại mép cột đang kéo (như Word).
      const rect = ref.current?.getBoundingClientRect();
      if (rect) setGuide({ x: rect.left + px(left + cur), top: rect.bottom });
    };
    const up = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      document.body.style.cursor = '';
      document.body.classList.remove('ruler-col-drag');
      setColDrag(null);
      setGuide(null);
      if (Math.abs(cur - start) > 0.01) columns.onMove(i, cur);
    };
    document.body.style.cursor = 'col-resize';
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };

  // ---- Kéo mốc thụt lề (xem trước khi kéo, áp dụng khi thả) ----
  const dragIndent = (kind: Kind) => (e: RMouseEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const rect = ref.current!.getBoundingClientRect();
    const base = { ...indent };
    let cur = base;
    // Vị trí (cm) tính từ lề trái trang, bắt nấc 0,25 cm (giữ Alt để chỉnh mịn).
    const posAt = (clientX: number, fine: boolean) => {
      const raw = (clientX - rect.left) / (CM * zoom) - fl;
      return clamp(fine ? r2(raw) : Math.round(raw * 4) / 4, -fl, fw + fr);
    };
    const move = (ev: MouseEvent) => {
      const p = posAt(ev.clientX, ev.altKey);
      const maxLeft = fw - base.right - 1; // giữ tối thiểu ~1 cm cho chữ
      switch (kind) {
        case 'first':
          cur = { ...base, first: r2(clamp(p, -fl, maxLeft) - base.left) };
          break;
        case 'hanging': {
          const firstPos = base.left + base.first; // dòng đầu đứng yên
          const l = clamp(p, -fl, maxLeft);
          cur = { ...base, left: r2(l), first: r2(firstPos - l) };
          break;
        }
        case 'left': {
          const l = clamp(p, -fl - Math.min(0, base.first), maxLeft - Math.max(0, base.first));
          cur = { ...base, left: r2(l) };
          break;
        }
        case 'right':
          cur = { ...base, right: r2(clamp(fw - p, -fr, fw - Math.max(base.left, base.left + base.first) - 1)) };
          break;
      }
      setPreview(cur);
      const markerCm = kind === 'first' ? fl + cur.left + cur.first : kind === 'right' ? widthCm - fr - cur.right : fl + cur.left;
      setGuide({ x: rect.left + px(markerCm), top: rect.bottom });
    };
    const up = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      setPreview(null);
      setGuide(null);
      if (cur.left !== base.left || cur.right !== base.right || cur.first !== base.first) onIndent(cur);
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };

  // ---- Tab stop: bấm lên thước để đặt, kéo dấu để dời, kéo xuống khỏi thước để xóa ----
  const dragTab = (index: number | null) => (e: RMouseEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const rect = ref.current!.getBoundingClientRect();
    const posAt = (clientX: number, fine: boolean) => {
      const raw = (clientX - rect.left) / (CM * zoom) - fl;
      return fine ? r2(raw) : Math.round(raw * 4) / 4;
    };
    const p0 = posAt(e.clientX, e.altKey);
    // Bấm vào vùng trống: chỉ đặt tab trong vùng chữ (giữa hai lề).
    if (index === null && (p0 <= 0 || p0 >= fw)) return;
    let list = sortTabs(tabs);
    let i = index;
    if (i === null) {
      list = sortTabs([...list.filter((s) => Math.abs(s.pos - p0) > 0.01), { pos: p0, align: tabType, leader: 'none' }]);
      i = list.findIndex((s) => Math.abs(s.pos - p0) < 0.01);
    }
    const dragged = list[i];
    let cur = list;
    let removing = false;
    const move = (ev: MouseEvent) => {
      removing = ev.clientY > rect.bottom + 18 || ev.clientY < rect.top - 18;
      const p = clamp(posAt(ev.clientX, ev.altKey), 0, fw);
      const others = list.filter((s) => s !== dragged);
      cur = removing ? others : sortTabs([...others.filter((s) => Math.abs(s.pos - p) > 0.01), { ...dragged, pos: p }]);
      setTabPreview({ tabs: cur, removing: removing ? p : null });
      setGuide(removing ? null : { x: rect.left + px(fl + p), top: rect.bottom });
    };
    const up = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      setTabPreview(null);
      setGuide(null);
      if (JSON.stringify(cur) !== JSON.stringify(sortTabs(tabs))) onTabs(cur);
    };
    setTabPreview({ tabs: cur, removing: null });
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };

  // Tab mặc định (dấu nhỏ ở mép dưới) sau tab stop riêng cuối cùng.
  const lastReal = Math.max(0, ...shownTabs.filter((s) => s.align !== 'bar').map((s) => s.pos));
  const defaults: number[] = [];
  const step = Math.max(0.1, defaultTab);
  for (let p = (Math.floor(lastReal / step + 1e-6) + 1) * step; p < fw - 0.01 && defaults.length < 200; p += step) defaults.push(p);

  const marker = (kind: Kind, x: number, cls: string, title: string, shape: ReactNode) => (
    <span
      className={`r-mark ${cls}`}
      style={{ left: Math.round(x) }}
      title={title}
      onMouseDown={dragIndent(kind)}
      onDoubleClick={onOpenParagraph}
    >
      {shape}
    </span>
  );

  return (
    <div className="ruler-wrap">
      {/* Nhiều trang: khung rộng bằng cả lưới trang, thước nằm sát trái = trùng trang đầu (như Word). */}
      <div className="ruler-span" style={spanWidth ? { width: spanWidth } : undefined}>
      <div ref={ref} className="ruler" style={{ width: px(widthCm) }} onMouseDown={dragTab(null)} title={t('tabs.clickToSet')}>
        {(extL < 0 || extR > widthCm) && <div className="r-ext" style={{ left: px(extL) - 1, width: px(extR - extL) }} />}
        <div className="ruler-margin" style={{ left: 0, width: px(left) }} />
        <div className="ruler-margin" style={{ right: 0, width: px(right) }} />
        {/* Mỗi cột có điểm đầu / điểm cuối riêng như Word: khoảng đệm ô hai bên dấu cột tô xám. */}
        {columns?.edges.map((cm, i) => {
          const at = colDrag?.i === i ? colDrag.cm : cm;
          const a = i > 0 ? at - columns.pad[1] : at;
          const b = i < columns.edges.length - 1 ? at + columns.pad[0] : at;
          return <div key={`cg${i}`} className="ruler-margin r-colgap" style={{ left: px(left + a), width: px(b - a) }} />;
        })}
        {ticks.map((tk, i) =>
          tk.kind === 'n' ? (
            tk.label ? (
              <span key={i} className="r-num" style={{ left: tk.x }}>
                {tk.label}
              </span>
            ) : null
          ) : (
            <span key={i} className={`r-tick ${tk.kind}`} style={{ left: tk.x }} />
          ),
        )}
        <span className="r-handle" style={{ left: px(left) }} title={t('ruler.left', { v: left })} onMouseDown={dragMargin('left')} />
        <span className="r-handle" style={{ left: px(widthCm - right) }} title={t('ruler.right', { v: right })} onMouseDown={dragMargin('right')} />

        {marker('first', px(fl + ind.left + ind.first), 'r-first', t('ruler.first'), <House down />)}
        {marker('hanging', px(fl + ind.left), 'r-hanging', t('ruler.hanging'), <House />)}
        {marker('left', px(fl + ind.left), 'r-leftbox', t('ruler.indent'), <svg width="11" height="5" viewBox="0 0 11 5" aria-hidden><rect x="0.5" y="0.5" width="10" height="4" fill="#fff" stroke="#5f6561" strokeWidth={hair()} /></svg>)}
        {marker('right', px(widthCm - fr - ind.right), 'r-right', t('ruler.indentRight'), <House />)}

        {defaults.map((p) => (
          <span key={`d${p}`} className="r-deftab" style={{ left: px(fl + p) }} />
        ))}
        {shownTabs.map((s, i) => (
          <span
            key={`t${i}-${s.pos}`}
            className="r-tab"
            style={{ left: px(fl + s.pos) }}
            title={`${t(`tabs.align.${s.align}` as TKey)}: ${s.pos} cm`}
            onMouseDown={dragTab(i)}
            onDoubleClick={(e) => {
              e.stopPropagation();
              onOpenTabs();
            }}
          >
            <TabMark align={s.align} />
          </span>
        ))}
        {tabPreview?.removing != null && <span className="r-tab removing" style={{ left: px(fl + tabPreview.removing) }} />}
        {/* Dấu cột của bảng (con trỏ đang trong bảng): kéo được mọi dấu, kể cả hai mép ngoài (như Word). */}
        {columns?.edges.map((cm, i) => (
          <span
            key={`col${i}`}
            className="r-col movable"
            style={{ left: px(left + (colDrag?.i === i ? colDrag.cm : cm)) }}
            title={t('ruler.column')}
            onMouseDown={dragCol(i)}
          />
        ))}
        {/* Đang kéo đường cột và giữ Alt (như Word): hiện mọi khoảng đo ◄ 2.92 cm ► — mép giấy → bảng, từng cột, bảng → mép giấy. */}
        {measuring &&
          measureStops.slice(1).map((b, k) => {
            const a = measureStops[k];
            if (b - a < 0.05) return null;
            return (
              <span key={`m${k}`} className="r-measure" style={{ left: px(a), width: px(b - a) }}>
                <span>{`${Number(cmTo(b - a, units).toFixed(2))} ${UNIT_LABEL[units]}`}</span>
              </span>
            );
          })}
      </div>
      </div>
      {guide &&
        createPortal(<div className="ruler-guide" style={{ left: Math.round(guide.x), top: guide.top }} />, document.body)}
    </div>
  );
}
