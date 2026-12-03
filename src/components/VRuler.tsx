// Thước dọc bên trái: hiển thị theo trang đang chứa con trỏ, kéo để đổi lề trên/dưới.
import { useEffect, useReducer, type MouseEvent as RMouseEvent, type ReactNode, type RefObject } from 'react';
import { CM, PAGE_GAP } from '../lib/page';
import { useT } from '../i18n';

interface Props {
  heightCm: number;
  zoom: number;
  top: number; // lề trên (cm)
  bottom: number; // lề dưới (cm)
  page: number; // trang chứa con trỏ (1-based)
  pages: number;
  stackRef: RefObject<HTMLDivElement | null>;
  scrollRef: RefObject<HTMLDivElement | null>;
  onMargins: (top: number, bottom: number) => void;
  /** Nội dung ở góc giao với thước ngang (ô chọn loại tab). */
  corner?: ReactNode;
}

/** Chiều cao thước ngang (thước dọc bắt đầu ngay bên dưới). */
const HRULER = 29;

export function VRuler({ heightCm, zoom, top, bottom, page, pages, stackRef, scrollRef, onMargins, corner }: Props) {
  const t = useT();
  const [, redraw] = useReducer((n: number) => n + 1, 0);

  // Vẽ lại khi cuộn / đổi kích thước cửa sổ để thước bám theo trang.
  useEffect(() => {
    const ws = scrollRef.current;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(redraw);
    };
    ws?.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      cancelAnimationFrame(raf);
      ws?.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [scrollRef]);

  const px = (cm: number) => cm * CM * zoom;
  const stack = stackRef.current;
  const ws = scrollRef.current;
  if (!stack || !ws) return <div className="vruler-col">{corner && <div className="vruler-corner">{corner}</div>}</div>;
  // Toạ độ (so với mép trên vùng thước) của đầu trang thứ p.
  const base = stack.getBoundingClientRect().top - ws.getBoundingClientRect().top - HRULER;
  const step = (heightCm * CM + PAGE_GAP) * zoom;
  const topOf = (p: number) => base + (p - 1) * step;
  const viewH = ws.clientHeight - HRULER;
  // Trang chứa con trỏ nếu đang nhìn thấy; nếu không thì trang ở giữa màn hình.
  let shown = page;
  if (topOf(page) > viewH || topOf(page) + px(heightCm) < 0) {
    shown = Math.min(pages, Math.max(1, Math.floor((viewH / 2 - base) / step) + 1));
  }
  const offset = topOf(shown);

  const ticks: { y: number; kind: 'n' | 'h' | 'q'; label?: number }[] = [];
  // Từ 30% trở xuống: chỉ đánh số 2, 4, 6… (như Word).
  const dense = zoom <= 0.3;
  for (let q = -Math.floor(top * 4); q <= Math.floor((heightCm - top) * 4); q++) {
    if (dense && q % 4 !== 0) continue;
    const cm = q / 4;
    const y = px(top + cm);
    if (y < 0 || y > px(heightCm)) continue;
    if (dense) ticks.push(cm % 2 === 0 ? { y, kind: 'n', label: Math.abs(cm) } : { y, kind: 'h' });
    else if (q % 4 === 0) ticks.push({ y, kind: 'n', label: Math.abs(cm) });
    else ticks.push({ y, kind: q % 2 === 0 ? 'h' : 'q' });
  }

  const drag = (side: 'top' | 'bottom') => (e: RMouseEvent) => {
    e.preventDefault();
    const startY = e.clientY;
    const start = side === 'top' ? top : bottom;
    const move = (ev: MouseEvent) => {
      const d = (ev.clientY - startY) / (CM * zoom);
      let v = Math.round((side === 'top' ? start + d : start - d) * 20) / 20;
      const other = side === 'top' ? bottom : top;
      v = Math.max(0, Math.min(heightCm - other - 2, v));
      if (side === 'top') onMargins(v, bottom);
      else onMargins(top, v);
    };
    const up = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      document.body.style.cursor = '';
    };
    document.body.style.cursor = 'ns-resize';
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };

  return (
    <div className="vruler-col">
      {corner && <div className="vruler-corner">{corner}</div>}
      <div className="vruler-clip">
      <div className="vruler" style={{ top: offset, height: px(heightCm) }}>
        <div className="vruler-margin" style={{ top: 0, height: px(top) }} />
        <div className="vruler-margin" style={{ bottom: 0, height: px(bottom) }} />
        {ticks.map((tk, i) =>
          tk.kind === 'n' ? (
            tk.label ? (
              <span key={i} className="vr-num" style={{ top: tk.y }}>
                {tk.label}
              </span>
            ) : null
          ) : (
            <span key={i} className={`vr-tick ${tk.kind}`} style={{ top: tk.y }} />
          ),
        )}
        <span className="vr-handle" style={{ top: px(top) }} title={t('ruler.top', { v: top })} onMouseDown={drag('top')} />
        <span className="vr-handle" style={{ top: px(heightCm - bottom) }} title={t('ruler.bottom', { v: bottom })} onMouseDown={drag('bottom')} />
      </div>
      </div>
    </div>
  );
}
