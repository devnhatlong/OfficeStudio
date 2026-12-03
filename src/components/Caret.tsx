// Con trỏ nhập chữ tự vẽ: luôn mảnh đúng 1 điểm ảnh màn hình ở mọi mức thu phóng.
// (Con trỏ gốc của trình duyệt nằm trong trang bị scale theo zoom nên dày lên khi phóng to — CSS không chỉnh được độ dày.)
import { useEffect, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import type { Editor } from '@tiptap/react';

const BLINK = 530; // ms, như Windows

export function Caret({ editor, clipRef }: { editor: Editor | null; clipRef: RefObject<HTMLElement | null> }) {
  const [pos, setPos] = useState<{ x: number; y: number; h: number; n: number } | null>(null);
  const [on, setOn] = useState(true);

  useEffect(() => {
    if (!editor) return;
    let raf = 0;
    let n = 0;
    const update = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        if (editor.isDestroyed) return setPos(null);
        const v = editor.view;
        const sel = editor.state.selection;
        if (!v.hasFocus() || !sel.empty) return setPos(null);
        try {
          const c = v.coordsAtPos(sel.head);
          const ws = clipRef.current;
          const clip = ws?.getBoundingClientRect();
          // Vùng tài liệu nhìn thấy = vùng cuộn trừ thước ngang dính ở trên (chữ cuộn xuống dưới thước thì bị che,
          // con trỏ cũng phải bị che y như vậy) và trừ thanh cuộn ngang ở dưới.
          const ruler = ws?.querySelector(':scope > .ruler-wrap')?.getBoundingClientRect();
          const top = Math.max(clip?.top ?? -Infinity, ruler ? ruler.bottom : -Infinity);
          const bottom = clip && ws ? clip.top + ws.clientHeight : Infinity;
          const y1 = Math.max(c.top, top);
          const y2 = Math.min(c.bottom, bottom);
          if (y2 - y1 < 1 || (clip && (c.left < clip.left || c.left > clip.left + (ws?.clientWidth ?? 0)))) return setPos(null);
          setPos({ x: c.left, y: y1, h: y2 - y1, n: ++n });
          setOn(true);
        } catch {
          setPos(null);
        }
      });
    };
    editor.on('selectionUpdate', update);
    editor.on('transaction', update);
    editor.on('focus', update);
    editor.on('blur', update);
    const clip = clipRef.current;
    clip?.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
    return () => {
      cancelAnimationFrame(raf);
      editor.off('selectionUpdate', update);
      editor.off('transaction', update);
      editor.off('focus', update);
      editor.off('blur', update);
      clip?.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [editor, clipRef]);

  // Nhấp nháy; mỗi lần con trỏ di chuyển thì hiện liền lại rồi mới nhấp nháy tiếp.
  useEffect(() => {
    if (!pos) return;
    const id = window.setInterval(() => setOn((o) => !o), BLINK);
    return () => window.clearInterval(id);
  }, [pos?.n]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!pos) return null;
  const dpr = window.devicePixelRatio || 1;
  const w = Math.max(1, Math.round(dpr)) / dpr; // đúng 1 điểm ảnh thiết bị (2 ở màn hình 200%)
  const x = Math.round(pos.x * dpr) / dpr; // bám lưới điểm ảnh → nét sắc, không nhòe
  return createPortal(<div className="os-caret" style={{ left: x, top: pos.y, height: pos.h, width: w, opacity: on ? 1 : 0 }} />, document.body);
}
