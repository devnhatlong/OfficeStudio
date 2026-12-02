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
  try {
    // Lưu ý: DecorationSet.create sửa trực tiếp mảng truyền vào → luôn truyền bản sao.
    const set = (list: Decoration[]) => view.dispatch(view.state.tr.setMeta(key, DecorationSet.create(view.state.doc, list.slice())).setMeta('addToHistory', false));
    const images: { pos: number; dist: WrapDist }[] = [];
    view.state.doc.descendants((n, p) => {
      if (n.type.name === 'image' && usesGaps(n.attrs as never)) images.push({ pos: p, dist: (n.attrs.dist as WrapDist | null) ?? DEFAULT_DIST });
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

    for (const im of images) {
      const el = view.nodeDOM(im.pos) as HTMLElement | null;
      if (!el) continue;
      const r = el.getBoundingClientRect();
      const band = { l: r.left - im.dist.l * CM * s, r: r.right + im.dist.r * CM * s, t: r.top - im.dist.t * CM * s, b: r.bottom + im.dist.b * CM * s };
      const leftRegion = band.l - contentL;
      const rightRegion = contentR - band.r;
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
        let split = lineStart;
        if (leftRegion >= MIN_REGION) {
          // Chỗ dòng chạm mép trái ảnh → lùi về đầu từ (cả từ chuyển sang bên phải ảnh, như Word).
          const h2 = view.posAtCoords({ left: band.l - 1, top: mid });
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
        let at = view.coordsAtPos(split, -1);
        if (Math.abs(at.top - lineTop) > 2 * s) at = view.coordsAtPos(split, 1);
        const startX = split === lineStart ? Math.max(contentL, lc.left) : at.left;
        // Bên phải ảnh quá hẹp: không đặt chữ ở đó (khoảng trống đẩy phần còn lại xuống dòng sau).
        const endX = rightRegion < MIN_REGION ? contentR + 2 : band.r;
        const w = (endX - startX) / s;
        if (w > 1 && startX < band.r) {
          deco.push(gapWidget(split, w, deco.length));
          set(deco);
        }
        y = Math.max(y + 1, lineBottom + 1);
      }
    }
  } finally {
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
