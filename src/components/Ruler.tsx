// Thước ngang: lề trang (kéo mép vùng xám) và các mốc thụt lề của đoạn hiện tại (kéo như Word):
//  ▽ trên  = thụt dòng đầu · △ dưới = thụt treo · ▭ dưới △ = thụt trái (cả đoạn) · △ phải = thụt phải.
import { useRef, useState, type MouseEvent as RMouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CM } from '../lib/page';
import { useT } from '../i18n';

export interface Indent {
  left: number; // cm, các dòng sau dòng đầu
  right: number; // cm
  first: number; // cm, so với left (âm = treo)
}

interface Props {
  widthCm: number;
  zoom: number;
  left: number; // lề trang trái (cm)
  right: number; // lề trang phải (cm)
  /** Thụt lề của đoạn hiện tại. */
  indent: Indent;
  onMargins: (left: number, right: number) => void;
  onIndent: (indent: Indent) => void;
  onOpenParagraph: () => void;
}

type Kind = 'first' | 'hanging' | 'left' | 'right';

const r2 = (n: number) => Math.round(n * 100) / 100;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Hình "ngôi nhà" của mốc thụt lề: mũi nhọn hướng xuống (dòng đầu) hoặc lên (treo/phải). */
const House = ({ down }: { down?: boolean }) => (
  <svg width="11" height="8" viewBox="0 0 11 8" aria-hidden>
    <path d={down ? 'M0.5 0.5h10v3.5L5.5 7.5 0.5 4z' : 'M0.5 7.5h10V4L5.5 0.5 0.5 4z'} fill="#fff" stroke="#5f6561" />
  </svg>
);

export function Ruler({ widthCm, zoom, left, right, indent, onMargins, onIndent, onOpenParagraph }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const t = useT();
  const [preview, setPreview] = useState<Indent | null>(null);
  const [guide, setGuide] = useState<{ x: number; top: number } | null>(null);
  const px = (cm: number) => cm * CM * zoom;
  const ind = preview ?? indent;
  const contentW = widthCm - left - right;

  const ticks: { x: number; kind: 'n' | 'h' | 'q'; label?: number }[] = [];
  for (let q = -Math.floor(left * 4); q <= Math.floor((widthCm - left) * 4); q++) {
    const cm = q / 4;
    const x = px(left + cm);
    if (x < 0 || x > px(widthCm)) continue;
    if (q % 4 === 0) ticks.push({ x, kind: 'n', label: Math.abs(cm) });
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
      const raw = (clientX - rect.left) / (CM * zoom) - left;
      return clamp(fine ? r2(raw) : Math.round(raw * 4) / 4, -left, contentW + right);
    };
    const move = (ev: MouseEvent) => {
      const p = posAt(ev.clientX, ev.altKey);
      const maxLeft = contentW - base.right - 1; // giữ tối thiểu ~1 cm cho chữ
      switch (kind) {
        case 'first':
          cur = { ...base, first: r2(clamp(p, -left, maxLeft) - base.left) };
          break;
        case 'hanging': {
          const firstPos = base.left + base.first; // dòng đầu đứng yên
          const l = clamp(p, -left, maxLeft);
          cur = { ...base, left: r2(l), first: r2(firstPos - l) };
          break;
        }
        case 'left': {
          const l = clamp(p, -left - Math.min(0, base.first), maxLeft - Math.max(0, base.first));
          cur = { ...base, left: r2(l) };
          break;
        }
        case 'right':
          cur = { ...base, right: r2(clamp(contentW - p, -right, contentW - Math.max(base.left, base.left + base.first) - 1)) };
          break;
      }
      setPreview(cur);
      const markerCm = kind === 'first' ? left + cur.left + cur.first : kind === 'right' ? widthCm - right - cur.right : left + cur.left;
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

  const marker = (kind: Kind, x: number, cls: string, title: string, shape: ReactNode) => (
    <span
      className={`r-mark ${cls}`}
      style={{ left: x }}
      title={title}
      onMouseDown={dragIndent(kind)}
      onDoubleClick={onOpenParagraph}
    >
      {shape}
    </span>
  );

  return (
    <div className="ruler-wrap">
      <div ref={ref} className="ruler" style={{ width: px(widthCm) }}>
        <div className="ruler-margin" style={{ left: 0, width: px(left) }} />
        <div className="ruler-margin" style={{ right: 0, width: px(right) }} />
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

        {marker('first', px(left + ind.left + ind.first), 'r-first', t('ruler.first'), <House down />)}
        {marker('hanging', px(left + ind.left), 'r-hanging', t('ruler.hanging'), <House />)}
        {marker('left', px(left + ind.left), 'r-leftbox', t('ruler.indent'), <svg width="11" height="5" viewBox="0 0 11 5" aria-hidden><rect x="0.5" y="0.5" width="10" height="4" fill="#fff" stroke="#5f6561" /></svg>)}
        {marker('right', px(widthCm - right - ind.right), 'r-right', t('ruler.indentRight'), <House />)}
      </div>
      {guide &&
        createPortal(<div className="ruler-guide" style={{ left: Math.round(guide.x), top: guide.top }} />, document.body)}
    </div>
  );
}
