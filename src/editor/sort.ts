// "Sắp xếp văn bản" kiểu Word: sắp xếp đoạn văn / mục danh sách / hàng bảng theo trường hoặc cột,
// kiểu Văn bản / Số / Ngày, tăng / giảm dần, có hàng tiêu đề, tách trường bằng Tab / dấu phẩy / ký tự khác.
import type { Editor } from '@tiptap/react';
import type { Node as PMNode } from '@tiptap/pm/model';
import type { EditorState } from '@tiptap/pm/state';

export type SortType = 'text' | 'number' | 'date';
export interface SortKey {
  /** 0 = cả đoạn văn; 1.. = trường / cột thứ n. */
  field: number;
  type: SortType;
  desc: boolean;
}
export interface SortOptions {
  keys: SortKey[];
  header: boolean;
  sep: string; // '\t' | ',' | ký tự khác
  caseSensitive: boolean;
  lang: 'vi' | 'en';
}

export interface SortTarget {
  kind: 'paragraphs' | 'table';
  items: PMNode[];
  from: number;
  to: number;
}

/** Phạm vi cần sắp xếp: hàng của bảng chứa con trỏ, các khối trong vùng chọn, hoặc cả tài liệu khi không chọn gì. */
export function sortTarget(state: EditorState): SortTarget | null {
  const { $from, $to, empty } = state.selection;
  for (let d = $from.depth; d > 0; d--) {
    const n = $from.node(d);
    if (n.type.name === 'table') {
      const items: PMNode[] = [];
      n.forEach((r) => items.push(r));
      const from = $from.before(d) + 1;
      return { kind: 'table', items, from, to: from + n.content.size };
    }
  }
  if (empty) {
    const items: PMNode[] = [];
    state.doc.forEach((n) => items.push(n));
    return { kind: 'paragraphs', items, from: 0, to: state.doc.content.size };
  }
  const range = $from.blockRange($to);
  if (!range) return null;
  const items: PMNode[] = [];
  for (let i = range.startIndex; i < range.endIndex; i++) items.push(range.parent.child(i));
  return { kind: 'paragraphs', items, from: range.start, to: range.end };
}

/** Các trường của một mục (ô của hàng bảng, hoặc phần văn bản tách theo dấu phân cách). */
export function fieldsOf(n: PMNode, kind: SortTarget['kind'], sep: string): string[] {
  if (kind === 'table') {
    const out: string[] = [];
    n.forEach((c) => out.push(c.textContent));
    return out;
  }
  // Tab trong văn bản là ký tự \t; ngắt dòng mềm coi như khoảng trắng.
  return n.textBetween(0, n.content.size, ' ', ' ').split(sep);
}

export function fieldCount(t: SortTarget, sep: string) {
  return t.items.reduce((m, n) => Math.max(m, fieldsOf(n, t.kind, sep).length), 0);
}

function parseNumber(s: string, lang: 'vi' | 'en'): number | null {
  const m = /[-−]?\d[\d.,\s]*/.exec(s);
  if (!m) return null;
  let v = m[0].replace(/\s/g, '').replace('−', '-');
  // vi: 1.234,5 — en: 1,234.5
  v = lang === 'vi' ? v.replace(/\./g, '').replace(',', '.') : v.replace(/,/g, '');
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : null;
}

function parseDate(s: string, lang: 'vi' | 'en'): number | null {
  const m = /(\d{1,4})[/.-](\d{1,2})[/.-](\d{1,4})/.exec(s);
  if (m) {
    let [a, b, c] = [+m[1], +m[2], +m[3]];
    let y: number, mo: number, d: number;
    if (a > 31) [y, mo, d] = [a, b, c];
    else if (lang === 'vi') [d, mo, y] = [a, b, c];
    else [mo, d, y] = [a, b, c];
    if (y < 100) y += y < 50 ? 2000 : 1900;
    const t = new Date(y, mo - 1, d).getTime();
    if (Number.isFinite(t)) return t;
  }
  const t = Date.parse(s);
  return Number.isFinite(t) ? t : null;
}

export function sortItems(t: SortTarget, o: SortOptions): PMNode[] {
  const col = new Intl.Collator(o.lang === 'vi' ? 'vi' : 'en-US', { sensitivity: o.caseSensitive ? 'case' : 'base', caseFirst: 'lower' });
  const head = o.header ? t.items.slice(0, 1) : [];
  const body = (o.header ? t.items.slice(1) : t.items).map((n, i) => ({ n, i, f: fieldsOf(n, t.kind, o.sep) }));
  const value = (row: (typeof body)[number], k: SortKey) => (k.field === 0 ? row.n.textContent : (row.f[k.field - 1] ?? '')).trim();
  body.sort((a, b) => {
    for (const k of o.keys) {
      const va = value(a, k), vb = value(b, k);
      let r: number;
      if (k.type === 'text') r = col.compare(va, vb);
      else {
        const p = k.type === 'number' ? parseNumber : parseDate;
        const na = p(va, o.lang), nb = p(vb, o.lang);
        // Như Word: mục không có số / ngày đứng trước khi tăng dần.
        r = na === null && nb === null ? col.compare(va, vb) : na === null ? -1 : nb === null ? 1 : na - nb;
      }
      if (r) return k.desc ? -r : r;
    }
    return a.i - b.i;
  });
  return [...head, ...body.map((x) => x.n)];
}

export function applySort(editor: Editor, o: SortOptions) {
  const t = sortTarget(editor.state);
  if (!t || t.items.length < 2) return;
  const sorted = sortItems(t, o);
  editor.view.dispatch(editor.state.tr.replaceWith(t.from, t.to, sorted));
  editor.commands.focus();
}
