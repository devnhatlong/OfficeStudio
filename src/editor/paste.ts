// Các kiểu dán giống Word: Giữ định dạng nguồn / Hợp nhất định dạng / Chỉ giữ văn bản,
// cộng thiết lập "Dán mặc định" cho Ctrl+V (trong cùng tài liệu và từ chương trình khác).
import type { Editor } from '@tiptap/react';

export type PasteMode = 'keep' | 'merge' | 'text';

export interface PasteDefaults {
  /** Dán nội dung chép từ chính tài liệu này. */
  within: PasteMode;
  /** Dán nội dung chép từ chương trình khác (trình duyệt, Word...). */
  other: PasteMode;
}

const KEY = 'officestudio.writer.paste';

export function getPasteDefaults(): PasteDefaults {
  try {
    return { within: 'keep', other: 'keep', ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return { within: 'keep', other: 'keep' };
  }
}
export function setPasteDefaults(d: PasteDefaults) {
  localStorage.setItem(KEY, JSON.stringify(d));
}

/** Lần dán kế tiếp dùng kiểu này thay cho mặc định (khi bấm nút trong menu Dán). */
let override: PasteMode | null = null;
export const forceNextPaste = (m: PasteMode) => {
  override = m;
  setTimeout(() => (override = null), 1000);
};

/** HTML do chính trình soạn thảo chép ra có thuộc tính data-pm-slice. */
export const isInternalHtml = (html: string) => /data-pm-slice/.test(html);

/** Kiểu dán sẽ dùng cho Ctrl+V với nội dung html này. */
export function pasteModeFor(html: string): PasteMode {
  if (override) {
    const m = override;
    override = null;
    return m;
  }
  const d = getPasteDefaults();
  return isInternalHtml(html) ? d.within : d.other;
}

/**
 * Hợp nhất định dạng: giữ cấu trúc (đoạn, đầu đề, danh sách, bảng, liên kết, đậm/nghiêng/gạch chân)
 * nhưng bỏ phông, cỡ, màu, nền... để văn bản dán vào theo định dạng chỗ đang đứng.
 */
export function mergeFormatting(html: string) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script, style, meta, link, title, o\\:p').forEach((n) => n.remove());
  const unwrap = (el: Element) => el.replaceWith(...Array.from(el.childNodes));
  doc.querySelectorAll('font, span').forEach(unwrap);
  doc.body.querySelectorAll('*').forEach((el) => {
    for (const a of Array.from(el.attributes)) {
      if (!(el.tagName === 'A' && a.name === 'href') && !(el.tagName === 'IMG' && ['src', 'alt'].includes(a.name)) && !['colspan', 'rowspan'].includes(a.name)) {
        el.removeAttribute(a.name);
      }
    }
  });
  return doc.body.innerHTML;
}

/** Chỉ giữ văn bản: mỗi dòng thành một đoạn, theo định dạng chỗ đang đứng. */
export function insertPlainText(editor: Editor, text: string) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
  if (lines.length <= 1) return editor.chain().focus().insertContent(lines[0] ?? '').run();
  const marks = editor.state.storedMarks ?? editor.state.selection.$from.marks();
  const mk = marks.map((m) => m.toJSON());
  return editor
    .chain()
    .focus()
    .insertContent(lines.map((l) => ({ type: 'paragraph', content: l ? [{ type: 'text', text: l, marks: mk }] : [] })))
    .run();
}

/** Dán HTML theo kiểu đã chọn (dùng cho menu Dán và Dán Đặc biệt). */
export function pasteHtml(editor: Editor, html: string, text: string, mode: PasteMode) {
  if (mode === 'text' || !html) return insertPlainText(editor, text);
  const body = mode === 'merge' ? mergeFormatting(html) : html;
  return editor.chain().focus().insertContent(body).run();
}
