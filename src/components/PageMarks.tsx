// Dấu góc lề (crop marks) và đường viền vùng văn bản, vẽ ở lớp riêng KHÔNG bị scale theo mức thu phóng
// và làm tròn vào đúng điểm ảnh thật của màn hình → nét 1 px luôn sắc, không bị nhòe ở mọi mức zoom / tỉ lệ màn hình.
// (Vẽ trong .page-stack có transform: scale thì vị trí lề ra số lẻ, nét bị khử răng cưa thành vệt xám mờ.)
import { useLayoutEffect, useState, type RefObject } from 'react';
import { CM, PAGE_GAP, layoutMargins, mirrorShift, type PageSettings } from '../lib/page';

const MARK = 22; // độ dài mỗi nhánh dấu góc (px ở 100%)

export function PageMarks({
  outerRef,
  scrollRef,
  pages,
  W,
  H,
  gridW,
  gridH,
  sheetPos,
  zoom,
  page,
  cropMarks,
  bounds,
}: {
  outerRef: RefObject<HTMLDivElement | null>;
  scrollRef: RefObject<HTMLDivElement | null>;
  pages: number;
  W: number;
  H: number;
  /** Kích thước cả lưới trang và vị trí từng trang (chế độ nhiều trang). */
  gridW: number;
  gridH: number;
  sheetPos: (i: number) => { left: number; top: number };
  zoom: number;
  page: PageSettings;
  cropMarks: boolean;
  bounds: boolean;
}) {
  const dpr = window.devicePixelRatio || 1;
  // Phần lẻ (theo điểm ảnh thiết bị) của góc trên-trái lớp vẽ, để làm tròn nét vào lưới điểm ảnh.
  const [off, setOff] = useState({ x: 0, y: 0 });
  useLayoutEffect(() => {
    const measure = () => {
      const r = outerRef.current?.getBoundingClientRect();
      if (!r) return;
      const frac = (v: number) => ((v * dpr) % 1 + 1) % 1;
      const x = frac(r.left);
      const y = frac(r.top);
      setOff((o) => (Math.abs(o.x - x) < 0.01 && Math.abs(o.y - y) < 0.01 ? o : { x, y }));
    };
    measure();
    const sc = scrollRef.current;
    sc?.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', measure);
    return () => {
      sc?.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
    };
  });

  // Lớp vẽ được dời ngược phần lẻ để góc của nó nằm đúng trên lưới điểm ảnh thiết bị;
  // khi đó toạ độ (n + 0.5) điểm ảnh thiết bị là tâm một điểm ảnh → nét 1 px sắc gọn.
  const sx = (v: number) => (Math.floor(v * zoom * dpr + off.x) + 0.5) / dpr;
  const sy = (v: number) => (Math.floor(v * zoom * dpr + off.y) + 0.5) / dpr;
  const m = layoutMargins(page);
  const len = Math.round(MARK * zoom * dpr) / dpr; // độ dài tròn điểm ảnh → đầu nét không bị nhạt
  const crop: string[] = [];
  const rects: string[] = [];
  // Viền mép tờ giấy (như Word): nét xám 1 điểm ảnh ngay bên ngoài mép trang, bám lưới điểm ảnh → luôn sắc.
  const outlines: string[] = [];
  const outLo = (v: number, o: number) => (Math.round(v * zoom * dpr + o) - 0.5) / dpr;
  const outHi = (v: number, o: number) => (Math.round(v * zoom * dpr + o) + 0.5) / dpr;
  for (let i = 0; i < pages; i++) {
    const shift = mirrorShift(page, i);
    const [l, r] = shift ? [m.right, m.left] : [m.left, m.right];
    const { left: px, top } = sheetPos(i);
    const x1 = sx(px + shift + l * CM);
    const x2 = sx(px + shift + W - r * CM);
    const y1 = sy(top + m.top * CM);
    const y2 = sy(top + H - m.bottom * CM);
    if (cropMarks) {
      crop.push(
        `M${x1 - len} ${y1}H${x1}V${y1 - len}`,
        `M${x2 + len} ${y1}H${x2}V${y1 - len}`,
        `M${x1 - len} ${y2}H${x1}V${y2 + len}`,
        `M${x2 + len} ${y2}H${x2}V${y2 + len}`,
      );
    }
    if (bounds) rects.push(`M${x1} ${y1}H${x2}V${y2}H${x1}Z`);
    const L = outLo(px + shift, off.x);
    const R = outHi(px + shift + W, off.x);
    const T = outLo(top, off.y);
    const B = outHi(top + H, off.y);
    outlines.push(`M${L} ${T}H${R}V${B}H${L}Z`);
  }
  const hair = 1 / dpr;
  return (
    <svg
      className="page-marks"
      style={{ left: -off.x / dpr, top: -off.y / dpr }}
      width={gridW * zoom + 2}
      height={gridH * zoom + 2}
      aria-hidden
    >
      <path d={outlines.join('')} fill="none" stroke="#c6c6c6" strokeWidth={hair} />
      {crop.length > 0 && <path d={crop.join('')} fill="none" stroke="#a9ada9" strokeWidth={hair} />}
      {rects.length > 0 && <path d={rects.join('')} fill="none" stroke="#b4b8b4" strokeWidth={hair} strokeDasharray={`${3 / dpr} ${3 / dpr}`} />}
    </svg>
  );
}
