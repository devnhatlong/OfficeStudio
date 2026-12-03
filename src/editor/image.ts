// Ảnh kiểu Word: nằm trong đoạn văn (như ký tự) với 7 kiểu bố trí — Cùng dòng với chữ, Vuông, Khít, Xuyên qua,
// Trên và Dưới, Sau chữ, Trước chữ — kèm xoay, lật, khoảng cách tới chữ, "Di chuyển cùng chữ / Cố định trên trang".
import { Image } from '@tiptap/extension-image';
import type { Editor, JSONContent } from '@tiptap/react';
import { NodeSelection, Plugin } from '@tiptap/pm/state';
import { wrapGapsPlugin } from './wrapGaps';

export type WrapMode = 'inline' | 'square' | 'tight' | 'through' | 'topBottom' | 'behind' | 'front';
export const WRAP_MODES: WrapMode[] = ['inline', 'square', 'tight', 'through', 'topBottom', 'behind', 'front'];
export type WrapSide = 'both' | 'left' | 'right' | 'largest';
/** Khoảng cách tới chữ (cm). */
export interface WrapDist {
  t: number;
  b: number;
  l: number;
  r: number;
}
const CM = 96 / 2.54;
export const DEFAULT_DIST: WrapDist = { t: 0, b: 0, l: 0.32, r: 0.32 };

export const isFloating = (w: WrapMode) => w !== 'inline';
export const isAbsolute = (w: WrapMode) => w === 'behind' || w === 'front';
/** Hình vuông / Khít / Xuyên qua với chữ "Cả hai bên": ảnh đặt theo toạ độ, chữ chia hai phía (wrapGaps.ts). */
export const usesGaps = (a: { wrap: WrapMode; side?: WrapSide | null }) =>
  (a.wrap === 'square' || a.wrap === 'tight' || a.wrap === 'through') && (a.side ?? 'both') === 'both';
/** Ảnh đặt theo toạ độ x, y (Phía sau / Phía trước Văn bản, hoặc ngắt dòng cả hai bên). */
export const isPositioned = (a: { wrap: WrapMode; side?: WrapSide | null }) => isAbsolute(a.wrap) || usesGaps(a);

/** Cài đặt "Bố trí ▸ Vị trí" (như Word). Toạ độ thực tế (x, y) được tính lại từ đây khi bấm OK. */
export type HRel = 'margin' | 'page' | 'column' | 'character' | 'leftMargin' | 'rightMargin' | 'insideMargin' | 'outsideMargin';
export type VRel = 'margin' | 'page' | 'paragraph' | 'line' | 'topMargin' | 'bottomMargin' | 'insideMargin' | 'outsideMargin';
export interface ImageLayout {
  h: { mode: 'align' | 'book' | 'abs' | 'rel'; align: 'left' | 'center' | 'right'; book: 'inside' | 'outside'; bookRel: 'margin' | 'page'; value: number; pct: number; rel: HRel; fromRight?: number };
  v: { mode: 'align' | 'abs' | 'rel'; align: 'top' | 'center' | 'bottom' | 'inside' | 'outside'; value: number; pct: number; rel: VRel };
  lockAnchor: boolean;
  allowOverlap: boolean;
}
export const DEFAULT_LAYOUT: ImageLayout = {
  h: { mode: 'align', align: 'left', book: 'inside', bookRel: 'margin', value: 0, pct: 0, rel: 'margin' },
  v: { mode: 'abs', align: 'top', value: 0, pct: 0, rel: 'paragraph' },
  lockAnchor: false,
  allowOverlap: true,
};

export interface ImageAttrs {
  src: string;
  width: string | null;
  height: string | null;
  align: 'left' | 'center' | 'right';
  wrap: WrapMode;
  side: WrapSide;
  /** 'move' = di chuyển cùng chữ (gắn với đoạn), 'fixed' = cố định trên trang. */
  pos: 'move' | 'fixed';
  x: number;
  y: number;
  rotate: number;
  flipH: boolean;
  flipV: boolean;
  dist: WrapDist | null;
  lock: boolean;
  layout: ImageLayout | null;
  /** Phần bị cắt ở mỗi cạnh (tỉ lệ 0–1 của ảnh gốc). */
  crop: { t: number; r: number; b: number; l: number } | null;
  /** Kiểu ảnh (khung, bo góc, đổ bóng...). */
  pstyle: string | null;
  /** Thứ tự lớp giữa các ảnh Phía sau / Phía trước Văn bản. */
  z: number;
  alt: string | null;
}

const num = (v: string | null | undefined, d = 0) => {
  const n = parseFloat(v ?? '');
  return Number.isFinite(n) ? n : d;
};
const px = (v: string) => (/^\d+(\.\d+)?$/.test(v) ? v + 'px' : v);

/** Kiểu ảnh (Định dạng Ảnh ▸ Kiểu) — vẽ bằng CSS. */
export const PICTURE_STYLES: { id: string; css: string }[] = [
  { id: 'none', css: '' },
  { id: 'frameWhite', css: 'border:7px solid #fff;box-shadow:0 1px 5px rgba(0,0,0,.45)' },
  { id: 'beveledMatte', css: 'border:12px outset #dedad2;box-shadow:0 0 0 1px #8f8b82,4px 5px 10px rgba(0,0,0,.35)' },
  { id: 'metalFrame', css: 'border:8px ridge #b9bcbf;box-shadow:2px 3px 6px rgba(0,0,0,.35)' },
  { id: 'shadow', css: 'box-shadow:5px 5px 9px rgba(0,0,0,.45)' },
  { id: 'reflectedRounded', css: 'border-radius:12px;-webkit-box-reflect:below 2px linear-gradient(transparent 62%,rgba(255,255,255,.35))' },
  { id: 'softEdge', css: '-webkit-mask-image:radial-gradient(ellipse at center,#000 55%,transparent 72%);mask-image:radial-gradient(ellipse at center,#000 55%,transparent 72%)' },
  { id: 'doubleFrameBlack', css: 'border:7px double #111' },
  { id: 'thickMatteBlack', css: 'border:9px solid #1e1e1e;box-shadow:3px 3px 6px rgba(0,0,0,.35)' },
  { id: 'frameBlack', css: 'border:6px solid #111' },
  { id: 'beveledOval', css: 'border-radius:50%;border:5px solid #111;box-shadow:0 6px 8px -2px rgba(0,0,0,.45)' },
  { id: 'compoundFrame', css: 'border:2px solid #111;outline:2px solid #111;outline-offset:3px' },
  { id: 'moderateFrame', css: 'border:4px solid #222;box-shadow:2px 2px 4px rgba(0,0,0,.4)' },
  { id: 'centerShadow', css: 'box-shadow:0 0 14px rgba(0,0,0,.55)' },
  { id: 'roundedDiagonal', css: 'border-radius:22px 0 22px 0;border:4px solid #fff;box-shadow:0 1px 5px rgba(0,0,0,.4)' },
  { id: 'snipDiagonal', css: 'clip-path:polygon(16px 0,100% 0,100% calc(100% - 16px),calc(100% - 16px) 100%,0 100%,0 16px)' },
  { id: 'thinBorder', css: 'border:1px solid #7f7f7f' },
  { id: 'rounded', css: 'border-radius:14px' },
  { id: 'roundedShadow', css: 'border-radius:14px;box-shadow:3px 3px 8px rgba(0,0,0,.45)' },
  { id: 'oval', css: 'border-radius:50%' },
  { id: 'ovalFrame', css: 'border-radius:50%;border:6px solid #fff;box-shadow:0 1px 6px rgba(0,0,0,.45)' },
  { id: 'reflected', css: '-webkit-box-reflect:below 2px linear-gradient(transparent 60%,rgba(255,255,255,.4))' },
];
const styleCss = (id: string | null | undefined) => PICTURE_STYLES.find((s) => s.id === id)?.css ?? '';

/** CSS của ảnh theo kiểu bố trí (dùng cho trình soạn thảo, xuất HTML và in). */
export function imageStyle(a: Partial<ImageAttrs>): string {
  const s: string[] = [];
  if (a.width) s.push(`width:${px(a.width)}`);
  if (a.height) s.push(`height:${px(a.height)}`);
  const d = a.dist ?? DEFAULT_DIST;
  const tf: string[] = [];
  if (a.rotate) tf.push(`rotate(${a.rotate}deg)`);
  if (a.flipH) tf.push('scaleX(-1)');
  if (a.flipV) tf.push('scaleY(-1)');
  if (tf.length) s.push(`transform:${tf.join(' ')}`);
  // Cắt ảnh: hộp ảnh hiển thị đúng phần còn lại của ảnh gốc.
  const cr = a.crop;
  if (cr && (cr.t || cr.r || cr.b || cr.l)) s.push(`object-view-box:inset(${cr.t * 100}% ${cr.r * 100}% ${cr.b * 100}% ${cr.l * 100}%)`);
  const st = styleCss(a.pstyle);
  if (st) s.push(st);
  // Cả hai bên: ảnh đặt theo toạ độ trong đoạn; chữ chừa chỗ bằng khoảng trống ảo ở từng dòng.
  if (a.wrap && usesGaps({ wrap: a.wrap, side: a.side })) {
    s.push('position:absolute', `left:${a.x ?? 0}px`, `top:${a.y ?? 0}px`, `z-index:${10 + (a.z ?? 0)}`, 'margin:0', 'max-width:none');
    return s.join(';');
  }
  switch (a.wrap) {
    case 'square':
    case 'tight':
    case 'through': {
      // "Chỉ bên trái" = chữ ở bên trái → ảnh nằm bên phải.
      const right = a.side === 'left' || (a.side !== 'right' && a.align === 'right');
      // Vị trí ngang tuyệt đối / dọc tuyệt đối dưới đoạn văn (Bố trí ▸ Vị trí) → lệch thêm bằng lề ngoài.
      const lh = a.layout?.h.mode === 'abs' && !right ? a.layout.h.value : 0;
      // Kéo ảnh sang nửa phải: nổi bên phải, cách mép phải vùng chữ một đoạn (chữ chạy ở bên trái).
      const rh = a.layout?.h.mode === 'abs' && right ? (a.layout.h.fromRight ?? 0) : 0;
      const lv = a.layout?.v.mode === 'abs' && a.layout.v.rel === 'paragraph' ? a.layout.v.value : 0;
      s.push(`float:${right ? 'right' : 'left'}`, `margin:${d.t + lv}cm ${d.r + rh}cm ${d.b}cm ${d.l + lh}cm`);
      // Khít / Xuyên qua: chữ ôm theo đường viền ảnh (phần trong suốt của PNG).
      if (a.wrap !== 'square' && a.src) s.push(`shape-outside:url("${a.src.replace(/"/g, '%22')}")`, 'shape-image-threshold:0.3', `shape-margin:${Math.max(d.l, d.r)}cm`);
      break;
    }
    case 'topBottom':
      if (a.layout?.h.mode === 'abs') s.push('display:block', `margin:${d.t + (a.layout.v.mode === 'abs' && a.layout.v.rel === 'paragraph' ? a.layout.v.value : 0)}cm auto ${d.b || 0.2}cm ${a.layout.h.value}cm`);
      else s.push('display:block', `margin:${d.t}cm ${a.align === 'right' ? '0' : 'auto'} ${d.b || 0.2}cm ${a.align === 'left' ? '0' : 'auto'}`);
      break;
    case 'behind':
    case 'front':
      s.push('position:absolute', `left:${a.x ?? 0}px`, `top:${a.y ?? 0}px`, `z-index:${a.wrap === 'behind' ? -100 + (a.z ?? 0) : 100 + (a.z ?? 0)}`, 'margin:0', 'max-width:none');
      break;
    default:
      s.push('display:inline', 'vertical-align:bottom');
  }
  return s.join(';');
}

/** Bấm vào chỗ trống (không trúng chữ) phía trên ảnh "Phía sau Văn bản" thì chọn ảnh đó (như Word). */
function behindImagePicker() {
  return new Plugin({
    props: {
      handleDOMEvents: {
        mousedown: (view, ev) => {
          if (ev.button !== 0) return false;
          const hit = document.elementsFromPoint(ev.clientX, ev.clientY).find((el) => el instanceof HTMLImageElement && el.dataset.wrap === 'behind');
          if (!hit || !view.dom.contains(hit)) return false;
          // Trúng chữ? → để trình soạn thảo đặt con trỏ như thường.
          const caret = document.caretRangeFromPoint?.(ev.clientX, ev.clientY);
          if (caret && caret.startContainer.nodeType === Node.TEXT_NODE) {
            const r = document.createRange();
            const off = caret.startOffset;
            const len = (caret.startContainer.textContent ?? '').length;
            r.setStart(caret.startContainer, Math.max(0, Math.min(off, len - 1)));
            r.setEnd(caret.startContainer, Math.min(len, Math.max(off, 0) + 1));
            const onText = [...r.getClientRects()].some((b) => ev.clientX >= b.left - 1 && ev.clientX <= b.right + 1 && ev.clientY >= b.top && ev.clientY <= b.bottom);
            if (onText) return false;
          }
          const pos = view.posAtDOM(hit, 0);
          view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)));
          view.focus();
          ev.preventDefault();
          return true;
        },
      },
    },
  });
}

export const DocImage = Image.extend({
  draggable: true,
  addProseMirrorPlugins() {
    return [...(this.parent?.() ?? []), behindImagePicker(), wrapGapsPlugin()];
  },
  addAttributes() {
    return {
      ...this.parent?.(),
      width: {
        default: null,
        parseHTML: (el) => el.style.width || el.getAttribute('width') || null,
        renderHTML: () => ({}),
      },
      height: {
        default: null,
        parseHTML: (el) => el.style.height || null,
        renderHTML: () => ({}),
      },
      align: {
        default: 'center',
        parseHTML: (el) => el.getAttribute('data-align') || 'center',
        renderHTML: () => ({}),
      },
      // Tài liệu cũ (ảnh khối căn giữa / trái / phải) → "Trên và Dưới" để giữ nguyên bố cục.
      wrap: {
        default: 'inline',
        parseHTML: (el) => {
          const w = el.getAttribute('data-wrap') as WrapMode | null;
          return w && WRAP_MODES.includes(w) ? w : el.hasAttribute('data-align') ? 'topBottom' : 'inline';
        },
        renderHTML: () => ({}),
      },
      side: { default: 'both', parseHTML: (el) => el.getAttribute('data-side') || 'both', renderHTML: () => ({}) },
      pos: { default: 'move', parseHTML: (el) => (el.getAttribute('data-pos') === 'fixed' ? 'fixed' : 'move'), renderHTML: () => ({}) },
      x: { default: 0, parseHTML: (el) => num(el.style.left), renderHTML: () => ({}) },
      y: { default: 0, parseHTML: (el) => num(el.style.top), renderHTML: () => ({}) },
      rotate: { default: 0, parseHTML: (el) => num(el.getAttribute('data-rotate')), renderHTML: () => ({}) },
      flipH: { default: false, parseHTML: (el) => el.hasAttribute('data-flip-h'), renderHTML: () => ({}) },
      flipV: { default: false, parseHTML: (el) => el.hasAttribute('data-flip-v'), renderHTML: () => ({}) },
      dist: {
        default: null,
        parseHTML: (el) => {
          try {
            return JSON.parse(el.getAttribute('data-dist') ?? 'null');
          } catch {
            return null;
          }
        },
        renderHTML: () => ({}),
      },
      lock: { default: true, parseHTML: (el) => el.getAttribute('data-lock') !== 'false', renderHTML: () => ({}) },
      crop: {
        default: null,
        parseHTML: (el) => {
          try {
            return JSON.parse(el.getAttribute('data-crop') ?? 'null');
          } catch {
            return null;
          }
        },
        renderHTML: () => ({}),
      },
      pstyle: { default: null, parseHTML: (el) => el.getAttribute('data-pstyle'), renderHTML: () => ({}) },
      z: { default: 0, parseHTML: (el) => num(el.getAttribute('data-z')), renderHTML: () => ({}) },
      layout: {
        default: null,
        parseHTML: (el) => {
          try {
            return JSON.parse(el.getAttribute('data-layout') ?? 'null');
          } catch {
            return null;
          }
        },
        renderHTML: () => ({}),
      },
    };
  },
  renderHTML({ node, HTMLAttributes }) {
    const a = node.attrs as ImageAttrs;
    const out: Record<string, unknown> = {
      ...HTMLAttributes,
      style: imageStyle(a),
      'data-wrap': a.wrap,
      'data-align': a.align,
    };
    if (a.side !== 'both') out['data-side'] = a.side;
    if (isPositioned(a)) out['data-pos'] = a.pos;
    if (usesGaps(a)) out['data-gaps'] = '';
    if (a.rotate) out['data-rotate'] = String(a.rotate);
    if (a.flipH) out['data-flip-h'] = '';
    if (a.flipV) out['data-flip-v'] = '';
    if (a.dist) out['data-dist'] = JSON.stringify(a.dist);
    if (!a.lock) out['data-lock'] = 'false';
    if (a.layout) out['data-layout'] = JSON.stringify(a.layout);
    if (a.crop) out['data-crop'] = JSON.stringify(a.crop);
    if (a.pstyle) out['data-pstyle'] = a.pstyle;
    if (a.z) out['data-z'] = String(a.z);
    return ['img', out];
  },
}).configure({ inline: true, allowBase64: true });

// ---------- Lệnh ----------
export function selectedImage(editor: Editor): { pos: number; attrs: ImageAttrs } | null {
  const sel = editor.state.selection;
  if (sel instanceof NodeSelection && sel.node.type.name === 'image') return { pos: sel.from, attrs: sel.node.attrs as ImageAttrs };
  return null;
}

export function setImageAttrs(editor: Editor, patch: Partial<ImageAttrs>, pos?: number) {
  const img = pos != null ? { pos, attrs: editor.state.doc.nodeAt(pos)?.attrs as ImageAttrs } : selectedImage(editor);
  if (!img?.attrs) return;
  const tr = editor.state.tr.setNodeMarkup(img.pos, undefined, { ...img.attrs, ...patch });
  tr.setSelection(NodeSelection.create(tr.doc, img.pos));
  editor.view.dispatch(tr);
}

/** Toạ độ (px, chưa nhân zoom) của ảnh so với khối chứa khi ở chế độ Sau chữ / Trước chữ. */
function containerOf(img: HTMLElement, pos: 'move' | 'fixed') {
  return pos === 'fixed' ? (img.closest('.ProseMirror') as HTMLElement) : (img.closest('p, h1, h2, h3, li, td, th') as HTMLElement) ?? (img.closest('.ProseMirror') as HTMLElement);
}
/** Đổi kiểu bố trí, giữ ảnh đứng yên trên trang khi chuyển sang Sau chữ / Trước chữ. */
export function setWrap(editor: Editor, wrap: WrapMode, zoom: number, side?: WrapSide) {
  const img = selectedImage(editor);
  if (!img) return;
  const patch: Partial<ImageAttrs> = { wrap, ...(side ? { side } : {}) };
  const next = { wrap, side: side ?? img.attrs.side };
  if (isPositioned(next) && !isPositioned(img.attrs)) {
    const el = editor.view.nodeDOM(img.pos) as HTMLElement | null;
    const box = el && containerOf(el, img.attrs.pos);
    if (el && box) {
      const r = el.getBoundingClientRect();
      const b = box.getBoundingClientRect();
      patch.x = Math.round((r.left - b.left) / zoom);
      patch.y = Math.round((r.top - b.top) / zoom);
    }
  }
  setImageAttrs(editor, patch);
}
/** Di chuyển cùng chữ ⇄ Cố định trên trang (giữ nguyên vị trí nhìn thấy). */
export function setAnchor(editor: Editor, pos: 'move' | 'fixed', zoom: number) {
  const img = selectedImage(editor);
  if (!img || img.attrs.pos === pos) return;
  const patch: Partial<ImageAttrs> = { pos };
  const el = editor.view.nodeDOM(img.pos) as HTMLElement | null;
  if (el && isPositioned(img.attrs)) {
    const from = containerOf(el, img.attrs.pos)?.getBoundingClientRect();
    const to = containerOf(el, pos)?.getBoundingClientRect();
    if (from && to) {
      patch.x = Math.round(img.attrs.x + (from.left - to.left) / zoom);
      patch.y = Math.round(img.attrs.y + (from.top - to.top) / zoom);
    }
  }
  setImageAttrs(editor, patch);
}

/** Đưa lên trước / ra sau (chỉ có tác dụng giữa các ảnh Phía sau / Phía trước Văn bản). */
export function arrangeImage(editor: Editor, op: 'front' | 'forward' | 'back' | 'backward' | 'inFront' | 'behind', zoom: number) {
  const img = selectedImage(editor);
  if (!img) return;
  if (op === 'inFront' || op === 'behind') return setWrap(editor, op === 'inFront' ? 'front' : 'behind', zoom);
  const zs: number[] = [];
  editor.state.doc.descendants((n, p) => {
    if (n.type.name === 'image' && p !== img.pos) zs.push(Number(n.attrs.z) || 0);
  });
  const cur = img.attrs.z || 0;
  const z =
    op === 'front' ? Math.max(cur, ...zs, 0) + 1
    : op === 'back' ? Math.min(cur, ...zs, 0) - 1
    : op === 'forward' ? cur + 1
    : cur - 1;
  // "Đưa lên trước" một ảnh đang cùng dòng: chuyển sang Phía trước Văn bản như Word.
  if (!isAbsolute(img.attrs.wrap)) setWrap(editor, op === 'front' || op === 'forward' ? 'front' : 'behind', zoom);
  setImageAttrs(editor, { z });
}

/** Ảnh (đã cắt nếu có) dưới dạng PNG / JPEG — cho "Lưu dưới dạng Ảnh". */
export async function imageBytes(attrs: ImageAttrs, type: 'image/png' | 'image/jpeg' = 'image/png'): Promise<Uint8Array | null> {
  const el = new window.Image();
  el.src = attrs.src;
  await el.decode();
  const c = attrs.crop ?? { t: 0, r: 0, b: 0, l: 0 };
  const sx = el.naturalWidth * c.l;
  const sy = el.naturalHeight * c.t;
  const sw = Math.max(1, el.naturalWidth * (1 - c.l - c.r));
  const sh = Math.max(1, el.naturalHeight * (1 - c.t - c.b));
  const cv = document.createElement('canvas');
  cv.width = Math.round(sw);
  cv.height = Math.round(sh);
  const g = cv.getContext('2d')!;
  if (type === 'image/jpeg') {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, cv.width, cv.height);
  }
  g.drawImage(el, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
  const blob = await new Promise<Blob | null>((r) => cv.toBlob(r, type, 0.92));
  return blob ? new Uint8Array(await blob.arrayBuffer()) : null;
}

// ---------- Bố trí mặc định cho ảnh mới (Ngắt dòng Văn bản ▸ Đặt làm Bố trí Mặc định) ----------
const DEFAULT_WRAP_KEY = 'officestudio.defaultWrap';
export function getDefaultWrap(): WrapMode {
  const v = localStorage.getItem(DEFAULT_WRAP_KEY) as WrapMode | null;
  return v && WRAP_MODES.includes(v) ? v : 'inline';
}
export const setDefaultWrap = (w: WrapMode) => localStorage.setItem(DEFAULT_WRAP_KEY, w);
/** Thuộc tính cho ảnh vừa chèn: dùng kiểu bố trí mặc định đã đặt. */
export const newImageAttrs = (src: string) => ({ src, wrap: getDefaultWrap(), pos: 'move' as const, x: 0, y: 0 });

/** Liên kết đã dùng gần đây (Liên kết ▸ Mục Gần đây). */
const RECENT_LINKS_KEY = 'officestudio.recentLinks';
export function recentLinks(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_LINKS_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, 8) : [];
  } catch {
    return [];
  }
}
export const rememberLink = (href: string) =>
  localStorage.setItem(RECENT_LINKS_KEY, JSON.stringify([href, ...recentLinks().filter((h) => h !== href)].slice(0, 8)));

/** Bắt đầu chế độ Cắt ảnh (khung chọn ảnh nghe sự kiện này). */
export const startCrop = () => window.dispatchEvent(new CustomEvent('image:crop'));

/** Kích thước hiện tại (px) của ảnh đang chọn. */
export function imageSize(editor: Editor, pos: number): { w: number; h: number; natW: number; natH: number } | null {
  const el = editor.view.nodeDOM(pos) as HTMLImageElement | null;
  if (!el) return null;
  return { w: el.offsetWidth, h: el.offsetHeight, natW: el.naturalWidth || el.offsetWidth, natH: el.naturalHeight || el.offsetHeight };
}

export const cmToPx = (cm: number) => cm * CM;
export const pxToCm = (p: number) => Math.round((p / CM) * 100) / 100;

/** Tài liệu cũ lưu ảnh là khối riêng: bọc vào đoạn văn (kiểu "Trên và Dưới") để hợp với ảnh nằm trong dòng. */
export function migrateImages(doc: JSONContent): JSONContent {
  const BLOCK_PARENTS = new Set(['doc', 'blockquote', 'listItem', 'tableCell', 'tableHeader']);
  const walk = (n: JSONContent): JSONContent => {
    if (!n.content) return n;
    const content = n.content.map((c) => {
      if (BLOCK_PARENTS.has(n.type ?? '') && c.type === 'image')
        return { type: 'paragraph', content: [{ ...c, attrs: { ...c.attrs, wrap: c.attrs?.wrap ?? 'topBottom' } }] };
      return walk(c);
    });
    return { ...n, content };
  };
  return walk(doc);
}
