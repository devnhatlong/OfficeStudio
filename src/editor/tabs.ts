// Tab stop kiểu Word: mỗi đoạn có danh sách điểm dừng (attrs.tabs) - căn Trái/Giữa/Phải/Thập phân/Gạch đứng,
// với ký tự dẫn (..... / ----- / _____). Ký tự Tab trong văn bản được thay bằng một khoảng có độ rộng
// tính theo điểm dừng kế tiếp (sau các điểm dừng riêng là tab mặc định, mặc định 1,27 cm).
// Vị trí tính bằng cm, đo từ lề trái của trang (giống Word).
import { Extension } from '@tiptap/react';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import type { Node as PMNode } from '@tiptap/pm/model';

export type TabAlign = 'left' | 'center' | 'right' | 'decimal' | 'bar';
export type TabLeader = 'none' | 'dot' | 'dash' | 'underline';
export interface TabStop {
  pos: number; // cm từ lề trái
  align: TabAlign;
  leader: TabLeader;
}

export interface TabConfig {
  /** Khoảng cách tab mặc định (cm). */
  defaultTab: number;
}

const PX_PER_CM = 96 / 2.54;
export const tabsKey = new PluginKey<{ deco: DecorationSet; sig: string }>('tabs');

export const sortTabs = (t: TabStop[]) => [...t].sort((a, b) => a.pos - b.pos);

/** Đọc/ghi danh sách tab trên HTML (data-tabs) để giữ khi sao chép/xuất HTML. */
export function parseTabsAttr(v: string | null): TabStop[] | null {
  if (!v) return null;
  try {
    const arr = JSON.parse(v);
    return Array.isArray(arr) ? arr : null;
  } catch {
    return null;
  }
}

function makeTabEl(width: number, leader: TabLeader) {
  const el = document.createElement('span');
  el.className = `tab-gap leader-${leader}`;
  el.style.width = `${Math.max(0, width)}px`;
  el.contentEditable = 'false';
  return el;
}

/** Đo và tính độ rộng của từng ký tự Tab trong mọi đoạn. */
function measure(view: EditorView, cfg: TabConfig): { decos: Decoration[]; sig: string } {
  const decos: Decoration[] = [];
  let sig = '';
  const dom = view.dom as HTMLElement;
  const rect = dom.getBoundingClientRect();
  const scale = rect.width / (dom.offsetWidth || 1) || 1;
  const contentLeft = rect.left + (parseFloat(getComputedStyle(dom).paddingLeft) || 0) * scale;
  const xOf = (pos: number, side: -1 | 1 = 1) => (view.coordsAtPos(pos, side).left - contentLeft) / scale;
  const def = Math.max(0.1, cfg.defaultTab || 1.27) * PX_PER_CM;

  view.state.doc.descendants((node: PMNode, pos: number) => {
    if (!node.isTextblock) return true;
    const stops = sortTabs((node.attrs.tabs as TabStop[] | null) ?? []);
    // Tab gạch đứng: vẽ đường dọc trong đoạn (không phải điểm dừng cho chữ).
    const bars = stops.filter((s) => s.align === 'bar');
    const real = stops.filter((s) => s.align !== 'bar');
    if (bars.length) {
      const indentPx = ((node.attrs.indentLeft as number) || 0) * PX_PER_CM;
      const lines = bars.map((b) => {
        const x = Math.round(b.pos * PX_PER_CM - indentPx);
        return `linear-gradient(to right, transparent ${x}px, #000 ${x}px, #000 ${x + 1}px, transparent ${x + 1}px)`;
      });
      decos.push(Decoration.node(pos, pos + node.nodeSize, { style: `background-image:${lines.join(',')};background-repeat:no-repeat` }));
      sig += `b${pos}:${bars.map((b) => b.pos).join(',')};`;
    }

    // Vị trí các ký tự Tab trong đoạn.
    const tabs: number[] = [];
    const text: string[] = [];
    node.forEach((child, off) => {
      if (child.isText && child.text) {
        for (let i = 0; i < child.text.length; i++) {
          if (child.text[i] === '\t') tabs.push(pos + 1 + off + i);
        }
        text.push(child.text);
      }
    });
    if (!tabs.length) return false;

    const start = pos + 1;
    const end = pos + node.nodeSize - 1;
    const plain = text.join('');
    let x: number;
    try {
      x = xOf(start); // vị trí đầu dòng (đã gồm thụt lề)
    } catch {
      return false;
    }
    // Độ rộng tự nhiên của đoạn chữ [a, b) - không phụ thuộc độ rộng các tab.
    const segW = (a: number, b: number) => {
      if (b <= a) return 0;
      try {
        return Math.max(0, xOf(b, -1) - xOf(a, 1));
      } catch {
        return 0;
      }
    };
    let segStart = start;
    for (let i = 0; i < tabs.length; i++) {
      const tp = tabs[i];
      x += segW(segStart, tp); // chữ trước tab
      const nextEnd = i + 1 < tabs.length ? tabs[i + 1] : end;
      const stop = real.find((s) => s.pos * PX_PER_CM > x + 0.5);
      let width: number;
      let leader: TabLeader = 'none';
      if (stop) {
        const sx = stop.pos * PX_PER_CM;
        leader = stop.leader;
        const following = segW(tp + 1, nextEnd);
        if (stop.align === 'right') width = sx - x - following;
        else if (stop.align === 'center') width = sx - x - following / 2;
        else if (stop.align === 'decimal') {
          // Căn theo dấu thập phân (. hoặc ,) đầu tiên của đoạn chữ phía sau.
          const after = plain.slice(tp + 1 - start, nextEnd - start);
          const k = after.search(/[.,]/);
          const upto = k >= 0 ? segW(tp + 1, tp + 1 + k) : following;
          width = sx - x - upto;
        } else width = sx - x;
        if (width < 0) width = 0;
      } else {
        width = (Math.floor(x / def + 1e-6) + 1) * def - x; // tab mặc định kế tiếp
      }
      width = Math.round(width * 10) / 10;
      decos.push(Decoration.inline(tp, tp + 1, { class: 'tab-hide' }));
      decos.push(Decoration.widget(tp + 1, () => makeTabEl(width, leader), { side: -1, key: `tab-${tp}-${width}-${leader}`, ignoreSelection: true }));
      sig += `${tp}:${width}:${leader};`;
      x += width;
      segStart = tp + 1;
    }
    return false;
  });
  return { decos, sig };
}

export const TabStops = Extension.create<{ config: TabConfig }>({
  name: 'tabStops',
  addOptions() {
    // Mặc định null để TipTap giữ đúng tham chiếu `config` của App (gộp sâu hai object sẽ tạo bản sao).
    return { config: null as unknown as TabConfig };
  },
  addGlobalAttributes() {
    return [
      {
        types: ['paragraph', 'heading'],
        attributes: {
          tabs: {
            default: null,
            parseHTML: (el) => parseTabsAttr(el.getAttribute('data-tabs')),
            renderHTML: (a) => (a.tabs && a.tabs.length ? { 'data-tabs': JSON.stringify(a.tabs) } : {}),
          },
        },
      },
    ];
  },
  addProseMirrorPlugins() {
    const cfg: TabConfig = this.options.config ?? { defaultTab: 1.27 };
    return [
      new Plugin({
        key: tabsKey,
        state: {
          init: () => ({ deco: DecorationSet.empty, sig: '' }),
          apply(tr, value, _old, newState) {
            const meta = tr.getMeta(tabsKey) as { decos: Decoration[]; sig: string } | undefined;
            if (meta) return { deco: DecorationSet.create(newState.doc, meta.decos), sig: meta.sig };
            if (tr.docChanged) return { deco: value.deco.map(tr.mapping, tr.doc), sig: '' };
            return value;
          },
        },
        props: { decorations: (state) => tabsKey.getState(state)?.deco },
        view(view) {
          let raf = 0;
          const run = () => {
            raf = 0;
            const { decos, sig } = measure(view, cfg);
            if (sig !== tabsKey.getState(view.state)?.sig) view.dispatch(view.state.tr.setMeta(tabsKey, { decos, sig }));
          };
          const schedule = () => {
            if (!raf) raf = requestAnimationFrame(run);
          };
          const ro = new ResizeObserver(schedule);
          ro.observe(view.dom);
          schedule();
          return {
            update: schedule,
            destroy() {
              cancelAnimationFrame(raf);
              ro.disconnect();
            },
          };
        },
      }),
    ];
  },
});
