// Bảng như Word: không bao giờ có thanh cuộn; kéo đường kẻ giữa hai cột thì cột bên cạnh bù lại (bề rộng bảng giữ nguyên);
// kéo mép phải thì bảng được rộng ra quá lề — phần vượt mép giấy bị che (app.css: .tableWrapper).
import { Extension } from '@tiptap/react';
import { Plugin, PluginKey, type Transaction } from '@tiptap/pm/state';
import { Mapping } from '@tiptap/pm/transform';
import { TableMap, columnResizingPluginKey } from '@tiptap/pm/tables';
import type { Node as PMNode } from '@tiptap/pm/model';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

/** Bề rộng tối đa (px) của bảng = bề rộng vùng soạn thảo; App cập nhật khi đổi khổ giấy / lề. */
export const tableFit = { maxWidth: 0 };

const MIN_COL = 24; // px, cột hẹp nhất khi co

/** Bề rộng từng cột (px) theo thuộc tính colwidth; null nếu bảng chưa đặt đủ bề rộng cột (tự co theo trang). */
function colWidths(table: PMNode): number[] | null {
  const map = TableMap.get(table);
  const out: number[] = [];
  for (let c = 0; c < map.width; c++) {
    const pos = map.map[c];
    const cell = table.nodeAt(pos);
    const rect = map.findCell(pos);
    const w = (cell?.attrs.colwidth as number[] | null)?.[c - rect.left];
    if (!w) return null;
    out.push(w);
  }
  return out;
}

/** Ghi bề rộng cột mới vào mọi ô của bảng (ô gộp cột nhận đủ phần của nó). */
function writeWidths(tr: Transaction, tablePos: number, table: PMNode, widths: number[]) {
  const map = TableMap.get(table);
  const seen = new Set<number>();
  for (const rel of map.map) {
    if (seen.has(rel)) continue;
    seen.add(rel);
    const cell = table.nodeAt(rel);
    if (!cell) continue;
    const r = map.findCell(rel);
    const colwidth = widths.slice(r.left, r.right).map((w) => Math.floor(w)); // làm tròn xuống: tổng không vượt trang
    const cur = cell.attrs.colwidth as number[] | null;
    if (cur && cur.length === colwidth.length && cur.every((w, i) => w === colwidth[i])) continue;
    tr.setNodeMarkup(tr.mapping.map(tablePos + 1 + rel), undefined, { ...cell.attrs, colwidth });
  }
}

/** Meta: giao dịch đã tự tính đủ bề rộng các cột — không bù cột bên cạnh nữa. */
const SKIP = 'tableFitSkip';

/**
 * Đặt bề rộng (px) cho từng cột của bảng ở vị trí tablePos (kéo dấu cột trên thước),
 * và độ thụt trái của bảng (cm) nếu có — kéo mép trái bảng trên thước như Word.
 */
export function setTableColumnWidths(
  view: { state: import('@tiptap/pm/state').EditorState; dispatch: (tr: Transaction) => void },
  tablePos: number,
  widths: number[],
  indent?: number,
) {
  const table = view.state.doc.nodeAt(tablePos);
  if (table?.type.name !== 'table') return;
  const tr = view.state.tr;
  if (indent != null && Math.abs((table.attrs.indent || 0) - indent) > 0.001) tr.setNodeAttribute(tablePos, 'indent', Math.round(indent * 100) / 100 || 0);
  writeWidths(tr, tablePos, table, widths);
  if (tr.docChanged) view.dispatch(tr.setMeta(SKIP, true));
}

/**
 * Như Word: kéo đường kẻ giữa hai cột thì cột bên phải co / giãn bù lại — tổng bề rộng bảng giữ nguyên.
 * Kéo mép phải ngoài cùng (cột cuối) thì bảng được rộng ra, kể cả quá lề / mép giấy (phần vượt mép giấy bị che).
 */
function fit(widths: number[], old: number[] | null): number[] | null {
  if (!old || old.length !== widths.length) return null;
  const d = widths.map((w, i) => w - old[i]);
  const changed = d.map((x, i) => (Math.abs(x) > 0.5 ? i : -1)).filter((i) => i >= 0);
  if (changed.length !== 1 || changed[0] >= widths.length - 1) return null;
  const i = changed[0];
  const next = widths.slice();
  const take = d[i] > 0 ? Math.min(d[i], next[i + 1] - MIN_COL) : d[i]; // giãn: lấy từ cột phải (không quá mức tối thiểu); co: trả cho cột phải
  next[i + 1] -= take;
  next[i] -= d[i] - take; // phần không lấy được từ cột bên phải thì trả lại cho cột đang kéo
  return next;
}
export const TableFit = Extension.create({
  name: 'tableFit',
  addGlobalAttributes() {
    return [
      {
        types: ['table'],
        attributes: {
          // Thụt trái của bảng (cm, âm = lấn sang lề trái) như Word "Indent from left".
          indent: {
            default: 0,
            parseHTML: (el: HTMLElement) => parseFloat(el.getAttribute('data-indent') || '') || 0,
            renderHTML: (a: { indent?: number }) => (a.indent ? { 'data-indent': a.indent, style: `margin-left:${a.indent}cm` } : {}),
          },
        },
      },
    ];
  },
  addProseMirrorPlugins() {
    return [
      // Bảng hiển thị qua TableView (vùng bọc .tableWrapper) nên độ thụt đặt lên vùng bọc bằng trang trí nút.
      new Plugin({
        key: new PluginKey('tableIndent'),
        props: {
          decorations(state) {
            const decos: Decoration[] = [];
            state.doc.descendants((node, pos) => {
              if (node.type.name !== 'table') return true;
              if (node.attrs.indent) decos.push(Decoration.node(pos, pos + node.nodeSize, { style: `margin-left:${node.attrs.indent}cm` }));
              return false;
            });
            return decos.length ? DecorationSet.create(state.doc, decos) : null;
          },
        },
      }),
      // Kéo đường kẻ cột ngay trong trang (thay bộ kéo sẵn có của prosemirror-tables, vốn không tính mức thu phóng):
      // bảng và đường kẻ đổi ngay theo con trỏ chuột, thả ra mới ghi vào tài liệu (một bước hoàn tác).
      // Mép trái của bảng cũng kéo được như Word: dời mép trái (thụt bảng), cột đầu bù lại, mép phải đứng yên.
      new Plugin({
        key: new PluginKey('tableColumnDrag'),
        view(view) {
          /** Bảng có mép trái nằm sát con trỏ (±4 px màn hình). */
          const leftEdgeAt = (x: number, y: number) => {
            for (const t of Array.from(view.dom.querySelectorAll('table'))) {
              const r = t.getBoundingClientRect();
              if (y >= r.top && y <= r.bottom && Math.abs(x - r.left) <= 4) return t as HTMLTableElement;
            }
            return null;
          };
          const hover = (e: MouseEvent) => {
            if (e.buttons || document.body.classList.contains('col-resizing')) return;
            view.dom.classList.toggle('table-left-cursor', !!leftEdgeAt(e.clientX, e.clientY));
          };
          const begin = (e: MouseEvent, tablePos: number, col: number) => {
            const table = view.state.doc.nodeAt(tablePos);
            if (table?.type.name !== 'table') return;
            const map = TableMap.get(table);
            const wrapper = view.nodeDOM(tablePos) as HTMLElement | null;
            const tableEl = wrapper?.tagName === 'TABLE' ? (wrapper as HTMLTableElement) : wrapper?.querySelector('table');
            const cols = tableEl ? (Array.from(tableEl.querySelectorAll(':scope > colgroup > col')) as HTMLElement[]) : [];
            if (!wrapper || !tableEl || cols.length !== map.width) return;
            // Bề rộng hiện tại của mọi cột (px bố cục): theo thuộc tính nếu đã đặt, không thì đo trên trang.
            let start = colWidths(table);
            if (!start) {
              start = [];
              for (let c = 0; c < map.width; c++) {
                for (let r = 0; r < map.height && start[c] == null; r++) {
                  const at = map.map[r * map.width + c];
                  const rc = map.findCell(at);
                  if (rc.right - rc.left !== 1) continue;
                  const el = view.nodeDOM(tablePos + 1 + at) as HTMLElement | null;
                  if (el?.offsetWidth) start[c] = el.offsetWidth;
                }
                if (start[c] == null) return;
              }
            }
            const base = start;
            // Tỉ lệ thu phóng (trang được scale): px màn hình / px bố cục.
            const scale = tableEl.getBoundingClientRect().width / (tableEl.offsetWidth || 1) || 1;
            const PX_CM = 96 / 2.54;
            const indent0 = ((table.attrs.indent as number) || 0) * PX_CM; // px
            const padLeft = parseFloat(getComputedStyle(view.dom).paddingLeft) || 0; // lề trái trang (px)
            e.preventDefault();
            e.stopImmediatePropagation();
            const startX = e.clientX;
            let cur = base;
            let indent = indent0;
            const show = (w: number[]) => {
              w.forEach((v, i) => (cols[i].style.width = `${Math.floor(v)}px`));
              tableEl.style.width = `${w.reduce((a, b) => a + Math.floor(b), 0)}px`;
              tableEl.style.minWidth = '';
              wrapper.style.marginLeft = indent ? `${indent}px` : '';
              view.dispatch(view.state.tr.setMeta('tableLines', true)); // vẽ lại đường kẻ, thước
            };
            const move = (ev: MouseEvent) => {
              if (!(ev.buttons & 1)) return up();
              const dx = (ev.clientX - startX) / scale;
              const w = base.slice();
              if (col < 0) {
                // Mép trái: không vượt mép giấy trái, cột đầu không hẹp quá mức tối thiểu.
                const g = Math.max(-(indent0 + padLeft), Math.min(dx, base[0] - MIN_COL));
                indent = indent0 + g;
                w[0] -= g;
              } else if (col < w.length - 1) {
                // Đường giữa hai cột: cột phải bù lại, tổng bề rộng bảng giữ nguyên (như Word).
                const g = Math.max(MIN_COL - base[col], Math.min(dx, base[col + 1] - MIN_COL));
                w[col] += g;
                w[col + 1] -= g;
              } else w[col] = Math.max(MIN_COL, base[col] + dx); // mép phải: bảng rộng ra, kể cả quá mép giấy
              cur = w;
              show(w);
            };
            const up = () => {
              window.removeEventListener('mousemove', move, true);
              window.removeEventListener('mouseup', up, true);
              document.body.classList.remove('col-resizing');
              view.dom.classList.remove('col-dragging');
              if (cur !== base) setTableColumnWidths(view, tablePos, cur, col < 0 ? indent / PX_CM : undefined);
            };
            document.body.classList.add('col-resizing');
            view.dom.classList.add('col-dragging');
            window.addEventListener('mousemove', move, true);
            window.addEventListener('mouseup', up, true);
          };
          const tableAround = (pos: number) => {
            const $c = view.state.doc.resolve(pos);
            for (let d = $c.depth; d > 0; d--) if ($c.node(d).type.name === 'table') return $c.before(d);
            return -1;
          };
          const down = (e: MouseEvent) => {
            if (e.button !== 0) return;
            const left = leftEdgeAt(e.clientX, e.clientY);
            if (left) {
              const cell = left.rows[0]?.cells[0];
              const tablePos = cell ? tableAround(view.posAtDOM(cell, 0)) : -1;
              if (tablePos >= 0) begin(e, tablePos, -1);
              return;
            }
            if (!view.dom.classList.contains('resize-cursor')) return;
            const handle = (columnResizingPluginKey.getState(view.state) as { activeHandle?: number } | undefined)?.activeHandle ?? -1;
            if (handle < 0) return;
            const tablePos = tableAround(handle);
            const table = tablePos >= 0 ? view.state.doc.nodeAt(tablePos) : null;
            const cell = view.state.doc.nodeAt(handle);
            if (!table || !cell) return;
            const col = TableMap.get(table).colCount(handle - tablePos - 1) + (cell.attrs.colspan || 1) - 1; // cột có mép phải đang kéo
            begin(e, tablePos, col);
          };
          view.dom.addEventListener('mousedown', down, true);
          view.dom.addEventListener('mousemove', hover);
          return {
            destroy: () => {
              view.dom.removeEventListener('mousedown', down, true);
              view.dom.removeEventListener('mousemove', hover);
            },
          };
        },
      }),
      new Plugin({
        key: new PluginKey('tableFit'),
        appendTransaction(trs, oldState, newState) {
          if (!trs.some((t) => t.docChanged) || trs.some((t) => t.getMeta(SKIP))) return null;
          const back = new Mapping();
          for (const t of trs) back.appendMapping(t.mapping);
          const inv = back.invert();
          const tr = newState.tr;
          newState.doc.descendants((node, pos) => {
            if (node.type.name !== 'table') return true;
            const widths = colWidths(node);
            if (!widths) return false;
            let old: number[] | null = null;
            const oldNode = oldState.doc.nodeAt(inv.map(pos));
            if (oldNode?.type.name === 'table') old = colWidths(oldNode);
            const next = fit(widths, old);
            if (next) writeWidths(tr, pos, node, next);
            return false;
          });
          return tr.docChanged ? tr.setMeta('addToHistory', trs.every((t) => t.getMeta('addToHistory') !== false)) : null;
        },
      }),
    ];
  },
});
