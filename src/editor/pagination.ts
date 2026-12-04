// Chia trang trực quan: đo chiều cao từng khối, chèn khoảng đệm (widget) trước khối
// bị tràn để nó bắt đầu ở đầu trang sau. Không thay đổi nội dung tài liệu.
import { Extension } from '@tiptap/react';
import { Plugin, PluginKey, Selection, TextSelection } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import type { Node as PMNode } from '@tiptap/pm/model';

/**
 * Lưới nhiều trang (như Word khi thu nhỏ): các trang xếp `cols` trang mỗi hàng.
 * Bố cục thật vẫn là một cột; mỗi khối chỉ được dời phần hiển thị (transform) sang ô của trang mình.
 */
export interface PageGrid {
  cols: number;
  pageWidth: number; // px
  gapX: number; // px giữa hai trang cạnh nhau
  gapY: number; // px giữa hai hàng trang
}

export interface PageLayout {
  enabled: boolean;
  pageHeight: number; // px
  gap: number; // px giữa hai trang
  marginTop: number; // px
  marginBottom: number; // px
  onPages: (count: number) => void;
  /** Lưới nhiều trang; null = một cột như thường. */
  grid?: PageGrid | null;
  /** Kết quả đo gần nhất: khối cấp cao nhất → trang. */
  blocks?: { pos: number; end: number; page: number }[];
}

interface Spacer {
  pos: number;
  height: number;
}
/** Dời phần hiển thị của một khối sang ô trang của nó trong lưới. */
interface Move {
  pos: number;
  end: number;
  dx: number;
  dy: number;
}
interface PMeta {
  spacers: Spacer[];
  moves: Move[];
}
interface PState extends PMeta {
  deco: DecorationSet;
}

export const paginationKey = new PluginKey<PState>('pagination');

function buildDeco(doc: PMNode, { spacers, moves }: PMeta) {
  const decos: Decoration[] = spacers.map((s) =>
    Decoration.widget(
      s.pos,
      () => {
        const el = document.createElement('div');
        el.className = 'page-spacer';
        el.style.height = `${s.height}px`;
        el.contentEditable = 'false';
        return el;
      },
      { side: -1, key: `sp-${s.pos}-${Math.round(s.height)}`, ignoreSelection: true },
    ),
  );
  for (const m of moves) {
    if (m.end > doc.content.size) continue;
    decos.push(Decoration.node(m.pos, m.end, { style: `transform:translate(${m.dx}px,${m.dy}px)`, class: 'pg-moved' }));
  }
  return DecorationSet.create(doc, decos);
}

function sameMeta(a: PMeta, b: PMeta) {
  return (
    a.spacers.length === b.spacers.length &&
    a.spacers.every((s, i) => s.pos === b.spacers[i].pos && Math.abs(s.height - b.spacers[i].height) < 0.5) &&
    a.moves.length === b.moves.length &&
    a.moves.every((m, i) => m.pos === b.moves[i].pos && m.end === b.moves[i].end && Math.abs(m.dx - b.moves[i].dx) < 0.5 && Math.abs(m.dy - b.moves[i].dy) < 0.5)
  );
}

function measure(view: EditorView, L: PageLayout) {
  const st = paginationKey.getState(view.state);
  const current: PMeta = { spacers: st?.spacers ?? [], moves: st?.moves ?? [] };
  if (!L.enabled) {
    if (current.spacers.length || current.moves.length) view.dispatch(view.state.tr.setMeta(paginationKey, { spacers: [], moves: [] }));
    L.blocks = [];
    L.onPages(1);
    return;
  }

  // Vị trí "tự nhiên" (khi chưa có khoảng đệm) của từng phần tử con.
  const natural = new Map<Element, number>();
  let acc = 0;
  for (const child of Array.from(view.dom.children) as HTMLElement[]) {
    if (child.classList.contains('page-spacer')) acc += child.offsetHeight;
    else natural.set(child, child.offsetTop - acc);
  }

  const blocks: { pos: number; dom: HTMLElement; node: PMNode }[] = [];
  view.state.doc.forEach((node, offset) => {
    const dom = view.nodeDOM(offset) as HTMLElement | null;
    if (dom && dom.nodeType === 1 && natural.has(dom)) blocks.push({ pos: offset, dom, node });
  });

  const { pageHeight: H, gap, marginTop: mT, marginBottom: mB } = L;
  const pageTop = (p: number) => p * (H + gap) + mT;
  const pageBottom = (p: number) => p * (H + gap) + H - mB;

  const spacers: Spacer[] = [];
  let page = 0;
  // Lề trên là padding của vùng soạn thảo nên offsetTop đã là toạ độ tính từ mép trên tờ giấy.
  let y = blocks.length ? natural.get(blocks[0].dom)! : mT;
  const starts: number[] = []; // vị trí bắt đầu (sau khi chia trang) của từng khối
  const heights: number[] = []; // khoảng cách tự nhiên tới khối kế tiếp
  const pageOf: number[] = [];
  const margin = (el: HTMLElement, side: 'marginTop' | 'marginBottom') => parseFloat(getComputedStyle(el)[side]) || 0;
  // Chiều cao khoảng đệm để khối j (đang ở vị trí tự nhiên `at`) bắt đầu đúng `target`.
  // Bù trừ phần lề bị "gộp" (margin collapse) giữa khối j-1 và j.
  const spacerFor = (j: number, at: number, target: number) =>
    Math.max(0, target - at - Math.min(margin(blocks[j - 1].dom, 'marginBottom'), margin(blocks[j].dom, 'marginTop')));

  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    const top = natural.get(b.dom)!;
    const next = i + 1 < blocks.length ? natural.get(blocks[i + 1].dom)! : top + b.dom.offsetHeight;
    const h = next - top;
    const forced = i > 0 && (blocks[i - 1].node.type.name === 'pageBreak' || !!b.node.attrs.pageBreakBefore);
    const overflow = y + b.dom.offsetHeight > pageBottom(page) && y > pageTop(page) + 1;

    if (i > 0 && (forced || overflow)) {
      const p = i - 1;
      const prev = blocks[p];
      // "Giữ với đoạn tiếp theo": đưa luôn khối trước sang trang mới (nếu nó không đứng đầu trang).
      if (!forced && prev.node.attrs.keepNext && p > 0 && pageOf[p] === page && starts[p] > pageTop(page) + 1) {
        page++;
        const target = pageTop(page);
        spacers.push({ pos: prev.pos, height: spacerFor(p, starts[p], target) });
        starts[p] = target;
        pageOf[p] = page;
        y = target + heights[p];
      } else {
        page++;
        const target = pageTop(page);
        spacers.push({ pos: b.pos, height: spacerFor(i, y, target) });
        y = target;
      }
    }
    starts[i] = y;
    heights[i] = h;
    pageOf[i] = page;
    // Khối cao hơn một trang (bảng/ảnh lớn) sẽ tràn sang các trang kế tiếp.
    const blockBottom = y + b.dom.offsetHeight;
    while (blockBottom > pageBottom(page) + 1) page++;
    y += h;
  }

  L.blocks = blocks.map((b, i) => ({ pos: b.pos, end: b.pos + b.node.nodeSize, page: pageOf[i] }));
  // Lưới nhiều trang: trang p nằm ở hàng ⌊p / cols⌋, cột p mod cols.
  const moves: Move[] = [];
  const g = L.grid;
  if (g && g.cols > 1) {
    blocks.forEach((b, i) => {
      const p = pageOf[i];
      const dx = (p % g.cols) * (g.pageWidth + g.gapX);
      const dy = Math.floor(p / g.cols) * (H + g.gapY) - p * (H + gap);
      if (dx || dy) moves.push({ pos: b.pos, end: b.pos + b.node.nodeSize, dx, dy });
    });
  }
  const next: PMeta = { spacers, moves };
  if (!sameMeta(current, next)) view.dispatch(view.state.tr.setMeta(paginationKey, next));
  L.onPages(page + 1);
}

export const Pagination = Extension.create<{ layout: PageLayout }>({
  name: 'pagination',

  addOptions() {
    // Mặc định null: TipTap gộp sâu (sao chép) đối tượng khi cả mặc định lẫn giá trị truyền vào đều là object,
    // làm mất tham chiếu tới `layout` mà App cập nhật về sau (chiều cao trang, lề, lưới nhiều trang).
    return { layout: null as unknown as PageLayout };
  },

  addProseMirrorPlugins() {
    const layout: PageLayout = this.options.layout ?? { enabled: true, pageHeight: 1123, gap: 18, marginTop: 96, marginBottom: 96, onPages: () => {} };
    return [
      new Plugin<PState>({
        key: paginationKey,
        state: {
          init: () => ({ spacers: [], moves: [], deco: DecorationSet.empty }),
          apply(tr, value, _old, newState) {
            const meta = tr.getMeta(paginationKey) as PMeta | undefined;
            if (meta) return { ...meta, deco: buildDeco(newState.doc, meta) };
            if (tr.docChanged) {
              return {
                spacers: value.spacers.map((s) => ({ ...s, pos: tr.mapping.map(s.pos, -1) })),
                moves: value.moves.map((m) => ({ ...m, pos: tr.mapping.map(m.pos, 1), end: tr.mapping.map(m.end, -1) })),
                deco: value.deco.map(tr.mapping, tr.doc),
              };
            }
            return value;
          },
        },
        props: {
          decorations: (state) => paginationKey.getState(state)?.deco,
          handleDOMEvents: {
            // Bấm vào phần trống cuối một trang (vùng đệm chia trang) → con trỏ về cuối nội dung của chính trang đó,
            // như Word; không để trình duyệt đặt con trỏ vào khối ở trang dưới.
            mousedown(view, event) {
              if (event.button !== 0 || event.shiftKey || !layout.enabled) return false;
              // Vùng đệm có pointer-events: none nên dò theo toạ độ: điểm bấm nằm trong vùng đệm nào.
              for (const el of Array.from(view.dom.querySelectorAll<HTMLElement>(':scope > .page-spacer'))) {
                const r = el.getBoundingClientRect();
                if (event.clientY < r.top || event.clientY > r.bottom || !el.offsetHeight) continue;
                const scale = r.height / el.offsetHeight;
                // Ranh giới: giữa khe hai trang — phía trên thuộc trang trên (về cuối nội dung), phía dưới thuộc lề trên trang sau.
                const boundary = r.bottom - (layout.marginTop + layout.gap / 2) * scale;
                const pos = view.posAtDOM(el, 0);
                const $p = view.state.doc.resolve(Math.max(0, pos));
                const dir = event.clientY < boundary ? -1 : 1;
                // Chỉ chọn vị trí trong chữ (bỏ qua khối ngắt trang / ảnh đứng cạnh vùng đệm).
                const sel = Selection.findFrom($p, dir, true) ?? Selection.findFrom($p, -dir, true) ?? TextSelection.near($p, dir);
                event.preventDefault();
                view.focus();
                view.dispatch(view.state.tr.setSelection(sel).scrollIntoView());
                return true;
              }
              return false;
            },
          },
        },
        view(view) {
          let raf = 0;
          const schedule = () => {
            cancelAnimationFrame(raf);
            raf = requestAnimationFrame(() => measure(view, layout));
          };
          const ro = new ResizeObserver(schedule);
          ro.observe(view.dom);
          view.dom.addEventListener('load', schedule, true); // ảnh tải xong
          schedule();
          return {
            update: schedule,
            destroy() {
              cancelAnimationFrame(raf);
              ro.disconnect();
              view.dom.removeEventListener('load', schedule, true);
            },
          };
        },
      }),
    ];
  },
});
