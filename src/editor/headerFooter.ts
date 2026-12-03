// Đầu trang / Chân trang / Số trang (Chèn ▸ Đầu trang & Chân trang), lưu trong thuộc tính tài liệu `headerFooter`.
// Mỗi phần giữ cả JSON (để sửa lại và xuất .docx) lẫn HTML (để vẽ lên từng trang).
import { Node, mergeAttributes, type Editor, type JSONContent } from '@tiptap/react';
import type { Node as PMNode } from '@tiptap/pm/model';

export type NumFmt = 'decimal' | 'dash' | 'lowerRoman' | 'upperRoman' | 'lowerLetter' | 'upperLetter';
export const NUM_FORMATS: NumFmt[] = ['decimal', 'dash', 'lowerLetter', 'upperLetter', 'lowerRoman', 'upperRoman'];

export interface HFPart {
  json: JSONContent;
  html: string;
}
export type HFKey = 'header' | 'footer' | 'firstHeader' | 'firstFooter';

export interface HeaderFooterAttr {
  header?: HFPart | null;
  footer?: HFPart | null;
  firstHeader?: HFPart | null;
  firstFooter?: HFPart | null;
  numFormat?: NumFmt;
  numStart?: number;
}

export const hfOf = (doc: PMNode): HeaderFooterAttr => (doc.attrs.headerFooter as HeaderFooterAttr | null) ?? {};

export function setHF(editor: Editor, patch: Partial<HeaderFooterAttr>) {
  const next = { ...hfOf(editor.state.doc), ...patch };
  editor.view.dispatch(editor.state.tr.setDocAttribute('headerFooter', next));
}

/**
 * Phần áp cho trang thứ i (0 = trang đầu). "Trang đầu khác" dùng chung với Thiết lập trang ▸ Bố trí (page.diffFirst),
 * thường để trống trang đầu — như văn bản hành chính: số trang từ trang 2.
 */
export function partFor(diffFirst: boolean | undefined, kind: 'header' | 'footer', i: number): HFKey {
  if (i === 0 && diffFirst) return kind === 'header' ? 'firstHeader' : 'firstFooter';
  return kind;
}

const roman = (n: number) => {
  const map: [number, string][] = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];
  let s = '';
  for (const [v, r] of map) while (n >= v) {
    s += r;
    n -= v;
  }
  return s;
};
const letter = (n: number) => {
  let s = '';
  while (n > 0) {
    s = String.fromCharCode(97 + ((n - 1) % 26)) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
};
export function formatPageNum(n: number, fmt: NumFmt = 'decimal') {
  switch (fmt) {
    case 'dash':
      return `- ${n} -`;
    case 'lowerRoman':
      return roman(n);
    case 'upperRoman':
      return roman(n).toUpperCase();
    case 'lowerLetter':
      return letter(n);
    case 'upperLetter':
      return letter(n).toUpperCase();
    default:
      return String(n);
  }
}

/** HTML của một phần với các trường số trang đã điền cho trang `page` (bắt đầu từ 1). */
export function renderHF(html: string, page: number, total: number, hf: HeaderFooterAttr) {
  const n = page - 1 + (hf.numStart ?? 1);
  return html.replace(/<span([^>]*)data-field="(page|pages)"([^>]*)>[\s\S]*?<\/span>/g, (_m, a, kind, b) =>
    `<span${a}data-field="${kind}"${b}>${kind === 'page' ? formatPageNum(n, hf.numFormat) : String(total)}</span>`,
  );
}

/** Trường trong đầu trang / chân trang: số trang hiện tại, tổng số trang. */
export const PageField = Node.create<{ page: number; total: number; fmt: NumFmt }>({
  name: 'pageField',
  addOptions() {
    return { page: 1, total: 1, fmt: 'decimal' };
  },
  // Trong trình sửa: hiện đúng số của trang đang sửa (như Word), thay vì chữ giữ chỗ.
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement('span');
      dom.className = 'page-field';
      dom.setAttribute('data-field', node.attrs.kind);
      dom.textContent = node.attrs.kind === 'pages' ? String(this.options.total) : formatPageNum(this.options.page, this.options.fmt);
      return { dom };
    };
  },
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return { kind: { default: 'page', parseHTML: (el) => el.getAttribute('data-field') ?? 'page', renderHTML: () => ({}) } };
  },
  parseHTML() {
    return [{ tag: 'span[data-field]' }];
  },
  renderHTML({ node, HTMLAttributes }) {
    return ['span', mergeAttributes(HTMLAttributes, { 'data-field': node.attrs.kind, class: 'page-field' }), node.attrs.kind === 'pages' ? '#' : '1'];
  },
});

/** Mẫu số trang: đoạn chỉ chứa trường số trang, căn trái / giữa / phải. */
export function pageNumberPart(align: 'left' | 'center' | 'right', fmt: NumFmt = 'decimal'): HFPart {
  const json: JSONContent = {
    type: 'doc',
    content: [{ type: 'paragraph', attrs: { textAlign: align }, content: [{ type: 'pageField', attrs: { kind: 'page' } }] }],
  };
  const html = `<p style="text-align:${align}"><span data-field="page" class="page-field">${formatPageNum(1, fmt)}</span></p>`;
  return { json, html };
}

// ---------- In / xuất PDF: ô lề trang của CSS (@top-center…, Chromium ≥ 131) ----------
const COUNTER_STYLE: Record<NumFmt, string> = {
  decimal: 'decimal',
  dash: 'decimal',
  lowerRoman: 'lower-roman',
  upperRoman: 'upper-roman',
  lowerLetter: 'lower-alpha',
  upperLetter: 'upper-alpha',
};

/** Nội dung CSS (`content:`) của một phần: chữ thường + counter(page) / counter(pages). */
function contentOf(html: string, fmt: NumFmt) {
  const page = `counter(page, ${COUNTER_STYLE[fmt]})`;
  const out: string[] = [];
  const text = (s: string) => {
    const t = s.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
    if (t) out.push(JSON.stringify(t));
  };
  let last = 0;
  const re = /<span[^>]*data-field="(page|pages)"[^>]*>[\s\S]*?<\/span>/g;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    text(html.slice(last, m.index).replace(/<\/p>\s*<p[^>]*>/g, ' '));
    if (m[1] === 'pages') out.push('counter(pages)');
    else if (fmt === 'dash') out.push('"- "', page, '" -"');
    else out.push(page);
    last = m.index + m[0].length;
  }
  text(html.slice(last).replace(/<\/p>\s*<p[^>]*>/g, ' '));
  return out.length ? out.join(' ') : '""';
}
const alignOf = (html: string): 'left' | 'center' | 'right' => {
  const a = html.match(/text-align:\s*(left|center|right)/)?.[1];
  return (a as 'left' | 'center' | 'right') ?? 'left';
};

/** CSS @page cho đầu trang / chân trang khi in. */
export function printCss(hf: HeaderFooterAttr, diffFirst: boolean | undefined, font: string) {
  const fmt = hf.numFormat ?? 'decimal';
  const boxes = (header?: HFPart | null, footer?: HFPart | null) => {
    let css = '';
    for (const [pos, part] of [['top', header], ['bottom', footer]] as const) {
      for (const al of ['left', 'center', 'right'] as const) {
        const on = part && part.html.replace(/<[^>]+>/g, '').trim() && alignOf(part.html) === al;
        css += `@${pos}-${al}{content:${on ? contentOf(part!.html, fmt) : 'none'};font:${font};vertical-align:${pos === 'top' ? 'bottom' : 'top'}}`;
      }
    }
    return css;
  };
  let css = `@page{${boxes(hf.header, hf.footer)}}`;
  if (diffFirst) css += `@page :first{${boxes(hf.firstHeader, hf.firstFooter)}}`;
  return css;
}

/** Có trường số trang trong phần này không. */
export const hasPageField = (p?: HFPart | null) => !!p && /data-field="page"/.test(p.html);
