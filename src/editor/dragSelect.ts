// Bôi đen bằng chuột khi con trỏ ra khỏi tờ giấy (vùng xám, phía trên/dưới, thước kẻ...):
// trình duyệt không xác định được vị trí nên bôi sai. Ta quy toạ độ chuột về điểm gần nhất
// bên trong vùng chữ rồi đặt lại vùng chọn — giống Word.
import { Extension } from '@tiptap/react';
import { Plugin, TextSelection } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';

function clampedPos(view: EditorView, x: number, y: number) {
  const dom = view.dom as HTMLElement;
  const r = dom.getBoundingClientRect();
  const cs = getComputedStyle(dom);
  const scale = r.width / dom.offsetWidth || 1; // trang đang thu phóng bằng transform
  const padL = (parseFloat(cs.paddingLeft) || 0) * scale;
  const padR = (parseFloat(cs.paddingRight) || 0) * scale;
  const left = Math.min(Math.max(x, r.left + padL + 1), r.right - padR - 1);
  const top = Math.min(Math.max(y, r.top + 1), r.bottom - 1);
  return view.posAtCoords({ left, top })?.pos ?? null;
}

export const DragSelect = Extension.create({
  name: 'dragSelect',
  addProseMirrorPlugins() {
    return [
      new Plugin({
        view(view) {
          let dragging = false;
          let anchor: number | null = null;
          let raf = 0;
          let last = { x: 0, y: 0 };

          const outside = (x: number, y: number) => {
            const r = view.dom.getBoundingClientRect();
            return x < r.left || x > r.right || y < r.top || y > r.bottom;
          };
          const apply = () => {
            raf = 0;
            if (!dragging || anchor == null || !outside(last.x, last.y)) return;
            const head = clampedPos(view, last.x, last.y);
            if (head == null) return;
            const sel = view.state.selection;
            if (sel.anchor === anchor && sel.head === head) return;
            const doc = view.state.doc;
            const a = Math.min(anchor, doc.content.size);
            view.dispatch(view.state.tr.setSelection(TextSelection.between(doc.resolve(a), doc.resolve(head))));
          };
          const onMove = (e: MouseEvent) => {
            if (!dragging) return;
            if (!(e.buttons & 1)) return stop();
            // Neo của vùng chọn: vị trí bấm chuột ban đầu (đã được trình duyệt/ProseMirror cập nhật).
            anchor ??= view.state.selection.anchor;
            last = { x: e.clientX, y: e.clientY };
            // Chạy sau khi trình duyệt tự cập nhật vùng chọn để ghi đè kết quả sai của nó.
            if (!raf) raf = requestAnimationFrame(apply);
          };
          const stop = () => {
            if (dragging && outside(last.x, last.y)) apply();
            dragging = false;
            anchor = null;
          };
          const onDown = (e: MouseEvent) => {
            if (e.button !== 0 || e.detail > 1) return; // bỏ qua nhấp đúp/ba (chọn từ/đoạn)
            const t = e.target as HTMLElement;
            if (t.closest('img, .column-resize-handle')) return;
            dragging = true;
            anchor = e.shiftKey ? view.state.selection.anchor : null;
            last = { x: e.clientX, y: e.clientY };
          };
          const onUp = (e: MouseEvent) => {
            last = { x: e.clientX, y: e.clientY };
            stop();
          };

          view.dom.addEventListener('mousedown', onDown);
          window.addEventListener('mousemove', onMove);
          window.addEventListener('mouseup', onUp);
          return {
            destroy() {
              cancelAnimationFrame(raf);
              view.dom.removeEventListener('mousedown', onDown);
              window.removeEventListener('mousemove', onMove);
              window.removeEventListener('mouseup', onUp);
            },
          };
        },
      }),
    ];
  },
});
