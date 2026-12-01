// Chia trang trực quan: đo chiều cao từng khối, chèn khoảng đệm (widget) trước khối
// bị tràn để nó bắt đầu ở đầu trang sau. Không thay đổi nội dung tài liệu.
import { Extension } from '@tiptap/react';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import type { Node as PMNode } from '@tiptap/pm/model';

export interface PageLayout {
  enabled: boolean;
  pageHeight: number; // px
  gap: number; // px giữa hai trang
  marginTop: number; // px
  marginBottom: number; // px
  onPages: (count: number) => void;
}

interface Spacer {
  pos: number;
  height: number;
}
interface PState {
  spacers: Spacer[];
  deco: DecorationSet;
}

export const paginationKey = new PluginKey<PState>('pagination');

function buildDeco(doc: PMNode, spacers: Spacer[]) {
  return DecorationSet.create(
    doc,
    spacers.map((s) =>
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
    ),
  );
}

function sameSpacers(a: Spacer[], b: Spacer[]) {
  return a.length === b.length && a.every((s, i) => s.pos === b[i].pos && Math.abs(s.height - b[i].height) < 0.5);
}

function measure(view: EditorView, L: PageLayout) {
  const current = paginationKey.getState(view.state)?.spacers ?? [];
  if (!L.enabled) {
    if (current.length) view.dispatch(view.state.tr.setMeta(paginationKey, []));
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

  if (!sameSpacers(current, spacers)) view.dispatch(view.state.tr.setMeta(paginationKey, spacers));
  L.onPages(page + 1);
}

export const Pagination = Extension.create<{ layout: PageLayout }>({
  name: 'pagination',

  addOptions() {
    return {
      layout: { enabled: true, pageHeight: 1123, gap: 18, marginTop: 96, marginBottom: 96, onPages: () => {} },
    };
  },

  addProseMirrorPlugins() {
    const layout = this.options.layout;
    return [
      new Plugin<PState>({
        key: paginationKey,
        state: {
          init: () => ({ spacers: [], deco: DecorationSet.empty }),
          apply(tr, value, _old, newState) {
            const meta = tr.getMeta(paginationKey) as Spacer[] | undefined;
            if (meta) return { spacers: meta, deco: buildDeco(newState.doc, meta) };
            if (tr.docChanged) {
              return {
                spacers: value.spacers.map((s) => ({ ...s, pos: tr.mapping.map(s.pos, -1) })),
                deco: value.deco.map(tr.mapping, tr.doc),
              };
            }
            return value;
          },
        },
        props: {
          decorations: (state) => paginationKey.getState(state)?.deco,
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
