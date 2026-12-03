// Khung nổi ngoài cửa sổ (như menu / bảng sổ xuống của Office): khi một khung nổi không vừa trong cửa sổ ứng dụng,
// nó được vẽ trong một cửa sổ nổi riêng, không viền, nằm đè lên cả viền khung ngoài của ứng dụng.
// Cửa sổ nổi là trang about:blank cùng tiến trình (React vẽ vào bằng portal), chép sẵn toàn bộ CSS của ứng dụng.
import { desktop } from './desktop';

/** Lề trong suốt quanh khung nổi để vẽ bóng đổ. */
export const PAD = 24;
/** Chỗ trong suốt chừa thêm bên phải / phía dưới cho menu con mở từ trong khung nổi. */
const SUBMENU_ROOM = 320;

export interface ExtPopup {
  name: string;
  win: Window;
  /** Phần tử chứa (portal) trong cửa sổ nổi. */
  root: HTMLElement;
  /** Góc trên-trái của vùng nội dung cửa sổ nổi trên màn hình. */
  origin: { x: number; y: number };
}

let mainOrigin: { x: number; y: number } | null = null;
if (desktop?.contentBounds) {
  void desktop.contentBounds().then((b) => b && (mainOrigin = { x: b.x, y: b.y }));
  desktop.onContentBounds?.((b) => (mainOrigin = { x: b.x, y: b.y }));
}

export const canExternal = () => !!(desktop?.popupShow && mainOrigin);

/** Các khung nổi ngoài đang mở (để biết focus có đang nằm trong một khung nổi của mình không). */
export const openPopups = new Set<ExtPopup>();
/** Lúc vừa xin focus cho một khung nổi: cửa sổ chính mất focus trước khi khung nổi kịp nhận. */
let focusingAt = 0;
export const focusInPopup = () => Date.now() - focusingAt < 600 || [...openPopups].some((p) => !p.win.closed && p.win.document.hasFocus());

/** Toạ độ màn hình của góc trên-trái vùng nội dung chứa tài liệu `doc` (cửa sổ chính hoặc một khung nổi). */
export function screenOrigin(doc: Document): { x: number; y: number } | null {
  if (doc === document) return mainOrigin;
  for (const p of openPopups) if (p.win.document === doc) return p.origin;
  return null;
}

let seq = 0;
export function openExternal(): ExtPopup | null {
  const name = `os-popup-${++seq}`;
  const w = window.open('about:blank', name);
  if (!w) return null;
  const d = w.document;
  d.documentElement.lang = document.documentElement.lang;
  // Chép CSS của ứng dụng (thẻ <style> do Vite chèn và <link> khi đã đóng gói).
  for (const n of document.head.querySelectorAll('style, link[rel="stylesheet"]')) d.head.appendChild(d.importNode(n, true));
  const base = d.createElement('style');
  base.textContent = `html,body{margin:0;background:transparent!important;overflow:hidden}body{font:13px 'Segoe UI',system-ui,sans-serif;color:#1f1f1f}`;
  d.head.appendChild(base);
  const root = d.createElement('div');
  root.className = 'ext-popup-root';
  d.body.appendChild(root);
  const p: ExtPopup = { name, win: w, root, origin: { x: 0, y: 0 } };
  openPopups.add(p);
  // Chuột trên phần trong suốt (bóng đổ, chỗ chừa cho menu con) đi xuyên xuống ứng dụng bên dưới.
  let through = true;
  d.addEventListener('mousemove', (e) => {
    const over = !!(e.target as Element).closest?.('.popup');
    if (over === through) {
      through = !over;
      void desktop?.popupIgnore?.(name, through);
    }
  });
  // Bấm vào ô nhập trong khung nổi: cho cửa sổ nổi nhận phím (mặc định không lấy focus để tài liệu giữ con trỏ).
  d.addEventListener(
    'mousedown',
    (e) => {
      const el = e.target as HTMLElement;
      if (el.closest('input, textarea, [contenteditable="true"]')) {
        focusingAt = Date.now();
        void desktop?.popupFocus?.(name);
      }
    },
    true,
  );
  return p;
}

/** Đặt khung nổi: (x, y) là góc mong muốn của khung (không tính lề bóng) trên màn hình. */
export async function placeExternal(p: ExtPopup, x: number, y: number, w: number, h: number, flipY?: number) {
  const r = await desktop?.popupShow?.(p.name, {
    x: x - PAD,
    y: y - PAD,
    w: w + 2 * PAD,
    h: h + 2 * PAD,
    flipY: flipY != null ? flipY - PAD : undefined,
    extraRight: SUBMENU_ROOM,
    extraBottom: SUBMENU_ROOM,
  });
  if (r) p.origin = { x: r.x, y: r.y };
}

export function closeExternal(p: ExtPopup) {
  openPopups.delete(p);
  if (!p.win.closed) p.win.close();
}
