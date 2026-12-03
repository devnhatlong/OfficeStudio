// Bảng luôn vừa khổ trang như Word (không bao giờ có thanh cuộn — vì phần bị cuộn khuất sẽ không in được):
//  • Kéo giãn một cột: cột bên phải co lại tương ứng, bề rộng cả bảng giữ nguyên.
//  • Bảng rộng hơn vùng soạn thảo (mở từ tệp, đổi lề / khổ giấy hẹp lại…): các cột thu nhỏ theo tỉ lệ cho vừa.
import { Extension } from '@tiptap/react';
import { Plugin, PluginKey, type Transaction } from '@tiptap/pm/state';
import { Mapping } from '@tiptap/pm/transform';
import { TableMap } from '@tiptap/pm/tables';
import type { Node as PMNode } from '@tiptap/pm/model';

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

/** Đặt bề rộng (px) cho từng cột của bảng ở vị trí tablePos (kéo dấu cột trên thước). */
export function setTableColumnWidths(view: { state: import('@tiptap/pm/state').EditorState; dispatch: (tr: Transaction) => void }, tablePos: number, widths: number[]) {
  const table = view.state.doc.nodeAt(tablePos);
  if (table?.type.name !== 'table') return;
  const tr = view.state.tr;
  writeWidths(tr, tablePos, table, widths);
  if (tr.docChanged) view.dispatch(tr);
}

function fit(widths: number[], old: number[] | null, max: number): number[] {
  const next = widths.slice();
  // Đúng một cột vừa rộng ra (kéo đường viền cột): cột bên phải co lại đúng phần đó, như Word.
  if (old && old.length === next.length) {
    const grown = next.map((w, i) => w - old[i]);
    const changed = grown.map((d, i) => (Math.abs(d) > 0.5 ? i : -1)).filter((i) => i >= 0);
    if (changed.length === 1 && grown[changed[0]] > 0 && changed[0] < next.length - 1) {
      const i = changed[0];
      const take = Math.min(grown[i], next[i + 1] - MIN_COL);
      next[i + 1] -= Math.max(0, take);
      next[i] -= grown[i] - Math.max(0, take); // phần không lấy được từ cột bên phải thì trả lại
    }
  }
  // Vẫn rộng hơn trang: thu nhỏ theo tỉ lệ; cột đã chạm mức tối thiểu thì dồn phần còn lại cho các cột khác.
  for (let pass = 0; pass < 8; pass++) {
    const sum = next.reduce((a, b) => a + b, 0);
    if (sum <= max + 1) break;
    const free = next.map((w, i) => (w > MIN_COL + 0.5 ? i : -1)).filter((i) => i >= 0);
    if (!free.length) break;
    const fixed = sum - free.reduce((a, i) => a + next[i], 0);
    const k = Math.max(0, max - fixed) / (sum - fixed);
    for (const i of free) next[i] = Math.max(MIN_COL, next[i] * k);
  }
  return next;
}

export const TableFit = Extension.create({
  name: 'tableFit',
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('tableFit'),
        appendTransaction(trs, oldState, newState) {
          const max = tableFit.maxWidth;
          if (!max || !trs.some((t) => t.docChanged || t.getMeta('layoutChanged'))) return null;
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
            const sum = widths.reduce((a, b) => a + b, 0);
            if (sum <= max + 1) return false;
            writeWidths(tr, pos, node, fit(widths, old, max));
            return false;
          });
          return tr.docChanged ? tr.setMeta('addToHistory', trs.every((t) => t.getMeta('addToHistory') !== false)) : null;
        },
      }),
    ];
  },
});
