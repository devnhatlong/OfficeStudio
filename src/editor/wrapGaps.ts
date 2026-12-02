// Ngắt dòng "Cả hai bên" như Word: với ảnh Hình vuông / Khít / Xuyên qua đặt ở giữa trang, chữ chạy ở CẢ bên trái
// lẫn bên phải ảnh. CSS chỉ cho chữ ở một phía của ảnh nổi, nên ở đây ảnh được đặt theo toạ độ, còn mỗi dòng đi qua
// ảnh được chèn một khoảng trống ảo (widget, không thuộc tài liệu) rộng bằng ảnh tại chỗ dòng chạm mép trái ảnh.
// Các dòng được xử lý lần lượt từ trên xuống vì chèn khoảng trống ở một dòng làm chữ các dòng sau chạy lại.
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';
import { DEFAULT_DIST, usesGaps, type WrapDist } from './image';

const key = new PluginKey<DecorationSet>('wrapGaps');
const CM = 96 / 2.54;
/** Phần chữ hẹp hơn mức này ở một bên ảnh thì bỏ trống bên đó (như Word). */
const MIN_REGION = 24;

function gapWidget(pos: number, width: number, i: number) {
  return Decoration.widget(
    pos,
    () => {
      const s = document.createElement('span');
      s.className = 'wrap-gap';
      s.style.width = `${Math.max(0, width)}px`;
      return s;
    },
    { key: `gap-${i}-${Math.round(width)}`, side: -1, ignoreSelection: true },
  );
}

// ---------- Đường viền ảnh cho Khít / Xuyên qua ----------
interface Shape {
  w: number;
  h: number;
  /** Với mỗi hàng điểm ảnh: cột có màu (alpha > 30%) ngoài cùng bên trái / phải; -1 = hàng trong suốt. */
  minX: Int16Array;
  maxX: Int16Array;
}
const shapes = new Map<string, Shape | 'loading' | 'none'>();
function shapeOf(src: string): Shape | null {
  const got = shapes.get(src);
  if (got && got !== 'loading' && got !== 'none') return got;
  if (got) return null;
  shapes.set(src, 'loading');
  const img = new Image();
  img.src = src;
  img
    .decode()
    .then(() => {
      // Thu nhỏ ảnh lớn để quét nhanh (đủ chính xác cho việc ngắt dòng).
      const k = Math.min(1, 600 / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(1, Math.round(img.naturalWidth * k));
      const h = Math.max(1, Math.round(img.naturalHeight * k));
      const cv = document.createElement('canvas');
      cv.width = w;
      cv.height = h;
      const g = cv.getContext('2d', { willReadFrequently: true })!;
      g.drawImage(img, 0, 0, w, h);
      const data = g.getImageData(0, 0, w, h).data;
      const minX = new Int16Array(h).fill(-1);
      const maxX = new Int16Array(h).fill(-1);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (data[(y * w + x) * 4 + 3] > 77) {
            if (minX[y] < 0) minX[y] = x;
            maxX[y] = x;
          }
        }
      }
      shapes.set(src, { w, h, minX, maxX });
      scheduleWrapGaps();
    })
    .catch(() => shapes.set(src, 'none'));
  return null;
}
const views = new Set<EditorView>();
let pending = 0;

/** Tính lại khoảng trống (gọi khi ảnh đang được kéo / đổi cỡ trực tiếp trên DOM). */
export function scheduleWrapGaps(view?: EditorView) {
  if (pending) return;
  pending = requestAnimationFrame(() => {
    pending = 0;
    for (const v of view ? [view] : views) recompute(v);
  });
}

let running = false;
function recompute(view: EditorView) {
  if (running || !view.dom.isConnected) return;
  running = true;
  // Dò vị trí chữ dưới ảnh: ảnh (đặt đè lên chữ) và khung chọn không được chặn phép dò.
  document.body.classList.add('wrap-measuring');
  try {
    // Lưu ý: DecorationSet.create sửa trực tiếp mảng truyền vào → luôn truyền bản sao.
    const set = (list: Decoration[]) => view.dispatch(view.state.tr.setMeta(key, DecorationSet.create(view.state.doc, list.slice())).setMeta('addToHistory', false));
    const images: { pos: number; dist: WrapDist; shape: Shape | null; crop: { t: number; r: number; b: number; l: number }; flip: boolean }[] = [];
    view.state.doc.descendants((n, p) => {
      if (n.type.name === 'image' && usesGaps(n.attrs as never)) {
        // Khít / Xuyên qua: chữ ôm theo hình thật của ảnh (bỏ qua khi ảnh đang xoay).
        const tight = (n.attrs.wrap === 'tight' || n.attrs.wrap === 'through') && !n.attrs.rotate;
        images.push({
          pos: p,
          dist: (n.attrs.dist as WrapDist | null) ?? DEFAULT_DIST,
          shape: tight ? shapeOf(n.attrs.src) : null,
          crop: n.attrs.crop ?? { t: 0, r: 0, b: 0, l: 0 },
          flip: !!n.attrs.flipH,
        });
      }
    });
    const had = key.getState(view.state)?.find().length ?? 0;
    if (!images.length) {
      if (had) set([]);
      return;
    }
    set([]);
    const root = view.dom as HTMLElement;
    const rr = root.getBoundingClientRect();
    const s = rr.width / (root.offsetWidth || rr.width) || 1; // tỉ lệ zoom
    const cs = getComputedStyle(root);
    const contentL = rr.left + parseFloat(cs.paddingLeft) * s;
    const contentR = rr.right - parseFloat(cs.paddingRight) * s;
    const deco: Decoration[] = [];

    /** Giãn khoảng cách từ trong [from, to) để chữ cuối kết thúc đúng tại x = target (toạ độ màn hình). */
    const justifyRange = (from: number, to: number, target: number) => {
      const text = view.state.doc.textBetween(from, to, '', '\ufffc');
      const trimmed = text.replace(/\s+$/, '');
      const spaces = (trimmed.match(/ /g) ?? []).length;
      if (!spaces || !trimmed) return;
      const last = from + trimmed.length;
      const endX = view.coordsAtPos(last, -1).left;
      const extra = target - endX;
      if (extra <= 0.5) return;
      deco.push(Decoration.inline(from, last, { style: `word-spacing:${Math.max(0, extra / spaces / s - 0.02)}px` }));
      set(deco);
    };
    for (const im of images) {
      const el = view.nodeDOM(im.pos) as HTMLElement | null;
      if (!el) continue;
      const r = el.getBoundingClientRect();
      const band = { l: r.left - im.dist.l * CM * s, r: r.right + im.dist.r * CM * s, t: r.top - im.dist.t * CM * s, b: r.bottom + im.dist.b * CM * s };
      let y = band.t + 1;
      for (let guard = 0; y < band.b && guard < 300; guard++) {
        const hit = view.posAtCoords({ left: contentL + 1, top: y });
        if (!hit) break;
        const $h = view.state.doc.resolve(hit.pos);
        if (!$h.parent.isTextblock) {
          y += 4 * s;
          continue;
        }
        const lineStart = hit.pos;
        const lc = view.coordsAtPos(lineStart, 1);
        const lineTop = lc.top;
        const lineBottom = lc.bottom;
        if (lineBottom < y - 2 || lineTop > y + 40 * s) {
          y += 4 * s;
          continue;
        }
        const mid = (lineTop + lineBottom) / 2;
        // Phạm vi ngang của ảnh trong chiều cao dòng này (Khít / Xuyên qua: theo phần có màu của ảnh).
        let segL = band.l;
        let segR = band.r;
        if (im.shape) {
          const sh = im.shape;
          const vh = sh.h * (1 - im.crop.t - im.crop.b);
          const vw = sh.w * (1 - im.crop.l - im.crop.r);
          const y0 = Math.max(0, Math.floor(sh.h * im.crop.t + ((Math.max(lineTop, r.top) - r.top) / r.height) * vh));
          const y1 = Math.min(sh.h - 1, Math.ceil(sh.h * im.crop.t + ((Math.min(lineBottom, r.bottom) - r.top) / r.height) * vh));
          let lo = Infinity;
          let hi = -Infinity;
          for (let yy = y0; yy <= y1; yy++) {
            if (sh.minX[yy] < 0) continue;
            lo = Math.min(lo, sh.minX[yy]);
            hi = Math.max(hi, sh.maxX[yy]);
          }
          if (lo === Infinity || lineBottom <= r.top || lineTop >= r.bottom) {
            // Dòng chỉ đi qua phần trong suốt / phần khoảng cách: chữ chạy thẳng qua.
            y = Math.max(y + 1, lineBottom + 1);
            continue;
          }
          const toX = (nx: number) => {
            const fx = (nx - sh.w * im.crop.l) / vw;
            return r.left + (im.flip ? 1 - fx : fx) * r.width;
          };
          const a1 = toX(lo);
          const a2 = toX(hi + 1);
          segL = Math.min(a1, a2) - im.dist.l * CM * s;
          segR = Math.max(a1, a2) + im.dist.r * CM * s;
        }
        const leftRegion = segL - contentL;
        const rightRegion = contentR - segR;
        let split = lineStart;
        if (leftRegion >= MIN_REGION) {
          // Chỗ dòng chạm mép trái ảnh → lùi về đầu từ (cả từ chuyển sang bên phải ảnh, như Word).
          const h2 = view.posAtCoords({ left: segL - 1, top: mid });
          split = h2 ? h2.pos : lineStart;
          const $s = view.state.doc.resolve(split);
          if ($s.parent === $h.parent) {
            const before = $s.parent.textBetween(0, $s.parentOffset, undefined, '￼');
            const ws = Math.max(before.lastIndexOf(' '), before.lastIndexOf('\t'));
            const wordStart = $s.start() + ws + 1;
            if (ws >= 0 && wordStart >= lineStart) split = wordStart;
            else if (ws < 0 || wordStart < lineStart) split = lineStart;
          } else split = lineStart;
        }
        // Đoạn căn đều hai bên: căn đều riêng nửa trái cho tới sát mép ảnh (như Word).
        const justify = $h.parent.attrs.textAlign === 'justify';
        if (justify && split > lineStart) justifyRange(lineStart, split, segL);
        let at = view.coordsAtPos(split, -1);
        if (Math.abs(at.top - lineTop) > 2 * s) at = view.coordsAtPos(split, 1);
        const startX = split === lineStart ? Math.max(contentL, lc.left) : at.left;
        // Bên phải ảnh quá hẹp: không đặt chữ ở đó (khoảng trống đẩy phần còn lại xuống dòng sau).
        const endX = rightRegion < MIN_REGION ? contentR + 2 : segR;
        const w = (endX - startX) / s;
        if (w > 1 && startX < segR) {
          deco.push(gapWidget(split, w, deco.length));
          set(deco);
          // ...và nửa phải cho tới sát lề phải (trừ dòng cuối của đoạn).
          if (justify && rightRegion >= MIN_REGION) {
            const endHit = view.posAtCoords({ left: contentR - 1, top: mid });
            if (endHit && endHit.pos > split) {
              const rest = view.state.doc.textBetween(endHit.pos, $h.end(), ' ', '\ufffc');
              if (rest.trim() !== '' && endHit.pos < $h.end()) justifyRange(split, endHit.pos, contentR);
            }
          }
        }
        y = Math.max(y + 1, lineBottom + 1);
      }
    }
  } finally {
    document.body.classList.remove('wrap-measuring');
    running = false;
  }
}

export function wrapGapsPlugin() {
  return new Plugin<DecorationSet>({
    key,
    state: {
      init: () => DecorationSet.empty,
      apply: (tr, old) => {
        const next = tr.getMeta(key) as DecorationSet | undefined;
        // Bố cục trang đổi (lề, khổ giấy...) mà tài liệu không đổi: vẫn tính lại.
        if (tr.getMeta('layoutChanged')) scheduleWrapGaps();
        return next ?? old.map(tr.mapping, tr.doc);
      },
    },
    props: {
      decorations: (state) => key.getState(state),
    },
    view: (view) => {
      views.add(view);
      scheduleWrapGaps(view);
      const onResize = () => scheduleWrapGaps(view);
      window.addEventListener('resize', onResize);
      return {
        update: (v, prev) => {
          if (v.state.doc !== prev.doc) scheduleWrapGaps(v);
        },
        destroy: () => {
          views.delete(view);
          window.removeEventListener('resize', onResize);
        },
      };
    },
  });
}
