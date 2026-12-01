// Thước kẻ ngang: hiển thị lề trang & thụt lề, kéo để đổi lề trái/phải.
import { useRef, type MouseEvent as RMouseEvent } from 'react';
import { CM } from '../lib/page';
import { useT } from '../i18n';

interface Props {
  widthCm: number;
  zoom: number;
  left: number;
  right: number;
  /** Thụt lề của đoạn hiện tại (cm): trái, phải, dòng đầu (âm = treo). */
  indent: { left: number; right: number; first: number };
  onMargins: (left: number, right: number) => void;
}

export function Ruler({ widthCm, zoom, left, right, indent, onMargins }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const t = useT();
  const px = (cm: number) => cm * CM * zoom;
  const ticks: { x: number; kind: 'n' | 'h' | 'q'; label?: number }[] = [];
  for (let q = -Math.floor(left * 4); q <= Math.floor((widthCm - left) * 4); q++) {
    const cm = q / 4;
    const x = px(left + cm);
    if (x < 0 || x > px(widthCm)) continue;
    if (q % 4 === 0) ticks.push({ x, kind: 'n', label: Math.abs(cm) });
    else ticks.push({ x, kind: q % 2 === 0 ? 'h' : 'q' });
  }

  const drag = (side: 'left' | 'right') => (e: RMouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const start = side === 'left' ? left : right;
    const move = (ev: MouseEvent) => {
      const d = (ev.clientX - startX) / (CM * zoom);
      let v = Math.round((side === 'left' ? start + d : start - d) * 20) / 20;
      const other = side === 'left' ? right : left;
      v = Math.max(0, Math.min(widthCm - other - 2, v));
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

  return (
    <div className="ruler-wrap">
      <div ref={ref} className="ruler" style={{ width: px(widthCm) }}>
        <div className="ruler-margin" style={{ left: 0, width: px(left) }} />
        <div className="ruler-margin" style={{ right: 0, width: px(right) }} />
        {ticks.map((t, i) =>
          t.kind === 'n' ? (
            t.label ? (
              <span key={i} className="r-num" style={{ left: t.x }}>
                {t.label}
              </span>
            ) : null
          ) : (
            <span key={i} className={`r-tick ${t.kind}`} style={{ left: t.x }} />
          ),
        )}
        <span className="r-handle" style={{ left: px(left) }} title={t('ruler.left', { v: left })} onMouseDown={drag('left')} />
        <span className="r-handle" style={{ left: px(widthCm - right) }} title={t('ruler.right', { v: right })} onMouseDown={drag('right')} />
        <span className="r-first" style={{ left: px(left + indent.left + indent.first) }} title={t('ruler.first')} />
        <span className="r-indent" style={{ left: px(left + indent.left) }} title={t('ruler.indent')} />
        <span className="r-indent" style={{ left: px(widthCm - right - indent.right) }} title={t('ruler.indentRight')} />
      </div>
    </div>
  );
}
