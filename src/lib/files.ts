// Đọc các định dạng tệp vào HTML cho trình soạn thảo, và ghi tài liệu ra từng định dạng.
import type { Editor, JSONContent } from '@tiptap/react';
import mammoth from 'mammoth/mammoth.browser.js';
import docCss from '../styles/doc.css?raw';
import { exportDocx } from './docxExport';
import { embedMeta, readMeta } from './docxMeta';
import { paraDefaultsCss, type ParaDefaults } from './paraDefaults';
import type { PageSettings } from './page';
import type { FileFilter } from './desktop';
import type { TFn } from '../i18n';

export type DocFormat = 'docx' | 'html' | 'txt';

export const extOf = (p: string) => (p.split('.').pop() ?? '').toLowerCase();
export const baseName = (p: string) => p.split(/[\\/]/).pop() ?? p;
export const stripExt = (n: string) => n.replace(/\.[^.]+$/, '');

export const saveFilters = (t: TFn): FileFilter[] => [
  { name: t('filter.docx'), extensions: ['docx'] },
  { name: t('filter.html'), extensions: ['html'] },
  { name: t('filter.txt'), extensions: ['txt'] },
];

export function formatOf(path: string): DocFormat {
  const e = extOf(path);
  if (e === 'html' || e === 'htm') return 'html';
  if (e === 'txt' || e === 'md') return 'txt';
  return 'docx';
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export interface LoadedDoc {
  /** HTML, hoặc JSON của trình soạn thảo khi mở lại tệp do ứng dụng tạo. */
  content: string | JSONContent;
  page?: PageSettings;
  /** undefined: tệp không mang thông tin này (dùng mặc định của ứng dụng). */
  paraDefaults?: ParaDefaults | null;
  warnings: string[];
}

/**
 * Chuẩn hoá HTML trước khi nạp với preserveWhitespace: giữ ký tự Tab trong chữ (mặc định HTML gộp Tab
 * thành dấu cách), bỏ khoảng trắng thừa giữa các thẻ khối và đổi xuống dòng của mã nguồn thành dấu cách.
 */
export function normalizeHtmlWhitespace(html: string) {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  const BLOCK_PARENTS = new Set(['BODY', 'DIV', 'UL', 'OL', 'TABLE', 'TBODY', 'THEAD', 'TFOOT', 'TR', 'BLOCKQUOTE', 'SECTION', 'ARTICLE', 'COLGROUP']);
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  const remove: Text[] = [];
  for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) {
    const parent = n.parentElement;
    if (!parent || parent.closest('pre')) continue;
    if (!/[^ \t\r\n\f]/.test(n.data) && (BLOCK_PARENTS.has(parent.tagName) || (parent.tagName === 'LI' && parent.firstElementChild))) {
      remove.push(n);
      continue;
    }
    n.data = n.data.replace(/[\r\n]+[ ]*/g, ' ');
  }
  remove.forEach((n) => n.remove());
  return doc.body.innerHTML;
}

/** Nội dung tệp -> dữ liệu để nạp vào trình soạn thảo. */
export async function fileToHtml(path: string, bytes: Uint8Array): Promise<LoadedDoc> {
  const ext = extOf(path);
  if (ext === 'docx') {
    const meta = await readMeta(bytes);
    if (meta.doc) return { content: meta.doc, page: meta.page, paraDefaults: meta.paraDefaults ?? null, warnings: [] };
    const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    const r = await mammoth.convertToHtml(
      { arrayBuffer: buf },
      {
        styleMap: [
          "p[style-name='Title'] => p.title:fresh",
          "p[style-name='Subtitle'] => p.subtitle:fresh",
          "p[style-name='Quote'] => p.quote:fresh",
          "p[style-name='Intense Quote'] => p.intense-quote:fresh",
          "p[style-name='List Paragraph'] => p.list-paragraph:fresh",
          "p[style-name='No Spacing'] => p.no-spacing:fresh",
          'u => u',
          'strike => s',
        ],
      },
    );
    return {
      content: r.value || '<p></p>',
      page: meta.page,
      warnings: r.messages.filter((m) => m.type === 'warning').map((m) => m.message),
    };
  }
  const text = new TextDecoder('utf-8').decode(bytes);
  if (ext === 'html' || ext === 'htm') {
    const dom = new DOMParser().parseFromString(text, 'text/html');
    const root = dom.querySelector('.doc') ?? dom.body;
    root.querySelectorAll('script,style,iframe,object,embed').forEach((n) => n.remove());
    return { content: root.innerHTML, warnings: [] };
  }
  const html = text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => `<p>${escapeHtml(l)}</p>`)
    .join('');
  return { content: html || '<p></p>', warnings: [] };
}

export function htmlDocument(editor: Editor, title: string, page: PageSettings, paraDefaults: ParaDefaults | null) {
  const m = page.margins;
  return `<!DOCTYPE html>
<html lang="${document.documentElement.lang || 'vi'}">
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)}</title>
<style>
body { margin: 0; background: #fff; }
.doc { max-width: 21cm; margin: 0 auto; padding: ${m.top}cm ${m.right}cm ${m.bottom}cm ${m.left}cm; box-sizing: border-box; }
${docCss}
${paraDefaultsCss(paraDefaults)}
</style>
</head>
<body><div class="doc">${editor.getHTML()}</div></body>
</html>`;
}

/** Tài liệu -> dữ liệu để ghi ra đĩa theo định dạng. */
export async function serialize(editor: Editor, format: DocFormat, page: PageSettings, title: string, paraDefaults: ParaDefaults | null = null) {
  if (format === 'docx') {
    const doc = editor.getJSON();
    return embedMeta(await exportDocx(doc, page, title, paraDefaults), { doc, page, paraDefaults });
  }
  if (format === 'html') return htmlDocument(editor, title, page, paraDefaults);
  return editor.getText({ blockSeparator: '\r\n' });
}

/** Ảnh (đường dẫn trên đĩa hoặc File) -> data URL để nhúng thẳng vào tài liệu. */
export function bytesToDataUrl(bytes: Uint8Array, path: string) {
  const ext = extOf(path);
  const mime = ext === 'svg' ? 'image/svg+xml' : ext === 'jpg' ? 'image/jpeg' : `image/${ext}`;
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${mime};base64,${btoa(bin)}`;
}

export const fileToDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
