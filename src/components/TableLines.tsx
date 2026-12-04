// Đường kẻ bảng trên màn hình: vẽ ở lớp riêng không bị scale theo zoom và bám đúng lưới điểm ảnh thiết bị,
// nên luôn sắc và mảnh (như Word) ở mọi mức thu phóng / tỉ lệ màn hình. Khi in vẫn dùng đường kẻ của ô (doc.css).
import { useEffect, useLayoutEffect, useState, type RefObject } from 'react';
import type { Editor } from '@tiptap/react';

interface Seg {
  /** ngang: y, x1..x2; dọc: x, y1..y2 (px màn hình, tính từ góc lớp vẽ) */
  h: boolean;
  a: number;
  b1: number;
  b2: number;
}

export function TableLines({ editor, outerRef, zoom }: { editor: Editor; outerRef: RefObject<HTMLDivElement | null>; zoom: number }) {
  const [segs, setSegs] = useState<Seg[]>([]);
  const [box, setBox] = useState({ w: 0, h: 0, ox: 0, oy: 0 });
  const dpr = window.devicePixelRatio || 1;

  useLayoutEffect(() => {
    let raf = 0;
    const measure = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const outer = outerRef.current;
        if (!outer || editor.isDestroyed) return;
        const o = outer.getBoundingClientRect();
        const out: Seg[] = [];
        for (const table of Array.from(editor.view.dom.querySelectorAll('table'))) {
          const t = table.getBoundingClientRect();
          if (!t.width) continue;
          // Bảng rộng quá mép giấy: phần vượt bị che (vùng bọc bảng cắt tại mép giấy) — đường kẻ cũng cắt theo.
          const wrap = table.parentElement?.classList.contains('tableWrapper') ? table.parentElement.getBoundingClientRect() : null;
          const maxX = (wrap ? Math.min(wrap.right, t.right) : t.right) - o.left;
          const H = (a: number, b1: number, b2: number) => b1 < maxX && out.push({ h: true, a, b1, b2: Math.min(b2, maxX) });
          const V = (a: number, b1: number, b2: number) => a <= maxX + 0.5 && out.push({ h: false, a, b1, b2 });
          for (const row of Array.from(table.rows)) {
            for (const cell of Array.from(row.cells)) {
              const r = cell.getBoundingClientRect();
              H(r.top - o.top, r.left - o.left, r.right - o.left); // cạnh trên
              V(r.left - o.left, r.top - o.top, r.bottom - o.top); // cạnh trái
            }
          }
          H(t.bottom - o.top, t.left - o.left, t.right - o.left); // mép dưới
          V(t.right - o.left, t.top - o.top, t.bottom - o.top); // mép phải (bỏ nếu đã vượt mép giấy)
        }
        // Phần lẻ (điểm ảnh thiết bị) của góc lớp vẽ, để đặt lớp vẽ đúng lưới điểm ảnh.
        const frac = (v: number) => ((v * dpr) % 1 + 1) % 1;
        setBox({ w: o.width, h: o.height, ox: frac(o.left), oy: frac(o.top) });
        setSegs(out);
      });
    };
    measure();
    editor.on('transaction', measure);
    const ro = new ResizeObserver(measure);
    ro.observe(editor.view.dom);
    const scroller = outerRef.current?.closest('.workspace');
    scroller?.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', measure);
    editor.view.dom.addEventListener('load', measure, true);
    return () => {
      cancelAnimationFrame(raf);
      editor.off('transaction', measure);
      ro.disconnect();
      scroller?.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
      editor.view.dom.removeEventListener('load', measure, true);
    };
  }, [editor, outerRef, zoom, dpr]);

  // Như Word: rê vào đường kẻ cột chỉ đổi con trỏ chuột; chỉ khi đang kéo mới hiện đường gạch dóng cột.
  useEffect(() => {
    const dom = editor.view.dom;
    const down = () => {
      if (dom.classList.contains('resize-cursor')) dom.classList.add('col-dragging');
    };
    const up = () => dom.classList.remove('col-dragging');
    dom.addEventListener('mousedown', down, true);
    window.addEventListener('mouseup', up);
    return () => {
      dom.removeEventListener('mousedown', down, true);
      window.removeEventListener('mouseup', up);
    };
  }, [editor]);

  // Ô bảng mới vừa vẽ ra thì đo lại lần nữa (sau khi trình duyệt dàn trang xong).
  useEffect(() => {
    const id = window.setTimeout(() => editor.view.dispatch(editor.state.tr.setMeta('tableLines', true)), 0);
    return () => window.clearTimeout(id);
  }, [editor, zoom]);

  if (!segs.length) return null;
  // Nét ½ pt như Word, không mảnh hơn 1 điểm ảnh thiết bị; luôn là số nguyên điểm ảnh → sắc.
  const n = Math.max(1, Math.round(((0.5 * 4) / 3) * zoom * dpr));
  const w = n / dpr;
  const half = n % 2 ? 0.5 : 0;
  // Toạ độ màn hình → toạ độ trên lớp vẽ, bám lưới điểm ảnh.
  const snap = (v: number, f: number) => (Math.round(v * dpr + f) + half) / dpr;
  const edge = (v: number, f: number) => Math.round(v * dpr + f) / dpr;
  let d = '';
  for (const s of segs) {
    if (s.h) d += `M${edge(s.b1, box.ox)} ${snap(s.a, box.oy)}H${edge(s.b2, box.ox) + w}`;
    else d += `M${snap(s.a, box.ox)} ${edge(s.b1, box.oy)}V${edge(s.b2, box.oy) + w}`;
  }
  return (
    <svg className="table-lines" style={{ left: -box.ox / dpr, top: -box.oy / dpr }} width={box.w + 2} height={box.h + 2} aria-hidden>
      <path d={d} stroke="#000" strokeWidth={w} fill="none" shapeRendering="crispEdges" />
    </svg>
  );
}
