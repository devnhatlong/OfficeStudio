// Các thao tác định dạng dùng chung cho Ribbon, phím tắt và hộp thoại.
import type { Editor } from '@tiptap/react';
import type { Mark, Node as PMNode } from '@tiptap/pm/model';
import type { CSSProperties } from 'react';
import { applyFxPatch } from './fontFx';

export const DEFAULT_FONT = 'Times New Roman';
export const DEFAULT_SIZE = 13; // pt

export const FONTS = [
  'Times New Roman', 'Arial', 'Calibri', 'Calibri Light', 'Cambria', 'Candara', 'Consolas', 'Constantia',
  'Corbel', 'Courier New', 'Georgia', 'Garamond', 'Palatino Linotype', 'Book Antiqua', 'Segoe UI',
  'Tahoma', 'Trebuchet MS', 'Verdana', 'Comic Sans MS', 'Impact', 'Lucida Console', 'Sitka Text',
];
/** Phông / cỡ mặc định của tài liệu đang mở (Phông chữ ▸ Đặt làm Mặc định). */
let docFont: string | null = null;
let docSize: number | null = null;
export function setDocFontDefaults(font: string | null, size: number | null) {
  docFont = font;
  docSize = size;
}
export const defaultFont = () => docFont || DEFAULT_FONT;
export const defaultSize = () => docSize || DEFAULT_SIZE;

export const FONT_SIZES = [8, 9, 10, 10.5, 11, 12, 13, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72];

/** Bộ kiểu; tên hiển thị lấy từ i18n theo khóa `style.<id>`. */
export interface StyleDef {
  id: string;
  kind: 'paragraph' | 'heading' | 'char';
  preview: CSSProperties;
}

/** Màu nhấn (Accent 1) của các kiểu dựng sẵn như Word. */
export const ACCENT = '#4472c4';

// Thứ tự như bộ Kiểu Nhanh mặc định của Word.
export const STYLES: StyleDef[] = [
  { id: 'normal', kind: 'paragraph', preview: {} },
  { id: 'no-spacing', kind: 'paragraph', preview: {} },
  { id: 'heading1', kind: 'heading', preview: { color: '#1d4f91', fontSize: 15, fontWeight: 700 } },
  { id: 'heading2', kind: 'heading', preview: { color: '#1d4f91', fontSize: 13, fontWeight: 700 } },
  { id: 'heading3', kind: 'heading', preview: { color: '#173e72', fontSize: 12, fontWeight: 700 } },
  { id: 'title', kind: 'paragraph', preview: { fontSize: 19, fontFamily: 'Calibri Light' } },
  { id: 'subtitle', kind: 'paragraph', preview: { color: '#5a5a5a', letterSpacing: 1 } },
  { id: 'subtle-emphasis', kind: 'char', preview: { fontStyle: 'italic', color: '#595959' } },
  { id: 'emphasis', kind: 'char', preview: { fontStyle: 'italic' } },
  { id: 'intense-emphasis', kind: 'char', preview: { fontStyle: 'italic', color: ACCENT } },
  { id: 'strong', kind: 'char', preview: { fontWeight: 700 } },
  { id: 'quote', kind: 'paragraph', preview: { fontStyle: 'italic', color: '#404040' } },
  {
    id: 'intense-quote',
    kind: 'paragraph',
    preview: { fontStyle: 'italic', color: ACCENT, borderTop: `1px solid ${ACCENT}`, borderBottom: `1px solid ${ACCENT}`, padding: '1px 8px' },
  },
  { id: 'subtle-reference', kind: 'char', preview: { fontVariant: 'small-caps', color: '#5a5a5a' } },
  { id: 'intense-reference', kind: 'char', preview: { fontVariant: 'small-caps', fontWeight: 700, color: ACCENT, letterSpacing: 0.5 } },
  { id: 'book-title', kind: 'char', preview: { fontWeight: 700, fontStyle: 'italic', letterSpacing: 0.5 } },
  { id: 'list-paragraph', kind: 'paragraph', preview: {} },
];

const HEADING_PT: Record<number, number> = { 1: 18, 2: 15, 3: 13 };
const STYLE_PT: Record<string, number> = { title: 28, subtitle: 13 };

const toPt = (v?: string | null) => {
  if (!v) return null;
  const n = parseFloat(v);
  if (Number.isNaN(n)) return null;
  return v.endsWith('px') ? n * 0.75 : n;
};

export function currentFontSize(editor: Editor): number {
  const explicit = toPt(editor.getAttributes('textStyle').fontSize);
  if (explicit) return explicit;
  const parent = editor.state.selection.$from.parent;
  if (parent.type.name === 'heading') return HEADING_PT[parent.attrs.level] ?? defaultSize();
  if (parent.type.name === 'paragraph' && parent.attrs.styleName) return STYLE_PT[parent.attrs.styleName] ?? defaultSize();
  return defaultSize();
}

export function currentFontFamily(editor: Editor): string {
  const f = editor.getAttributes('textStyle').fontFamily as string | undefined;
  if (f) return f.split(',')[0].replace(/["']/g, '').trim();
  const p = editor.state.selection.$from.parent;
  if (p.type.name === 'paragraph' && p.attrs.styleName === 'title') return 'Calibri Light';
  return defaultFont();
}

export function setFontSize(editor: Editor, pt: number) {
  if (!pt || pt < 1 || pt > 1638) return;
  editor.chain().focus().setFontSize(`${pt}pt`).run();
}

export function growFont(editor: Editor, dir: 1 | -1) {
  const cur = currentFontSize(editor);
  const next =
    dir > 0
      ? FONT_SIZES.find((s) => s > cur) ?? cur + 10
      : [...FONT_SIZES].reverse().find((s) => s < cur) ?? Math.max(1, cur - 1);
  setFontSize(editor, next);
  return true;
}

/** Ctrl+] / Ctrl+[ : tăng / giảm cỡ chữ 1 pt. */
export function stepFont(editor: Editor, dir: 1 | -1) {
  setFontSize(editor, Math.max(1, Math.min(1638, Math.round(currentFontSize(editor)) + dir)));
  return true;
}

/** Màu vừa dùng của các nút màu (Ctrl+Alt+H dùng màu tô sáng này). */
export const lastUsed = { highlight: '#ffff00', fontColor: '#c00000' };

/** Ctrl+Space: bỏ định dạng ký tự trực tiếp (giữ liên kết). */
export function clearCharFormatting(editor: Editor) {
  const c = editor.chain().focus();
  for (const name of Object.keys(editor.schema.marks)) if (name !== 'link') c.unsetMark(name);
  c.run();
  return true;
}

/** Shift+F3: CHỮ HOA → chữ thường → Viết Hoa Mỗi Từ → ... (không chọn gì thì đổi từ tại con trỏ). */
export function cycleCase(editor: Editor) {
  const { state } = editor;
  if (state.selection.empty) {
    const { $from } = state.selection;
    const text = $from.parent.textContent;
    let s = $from.parentOffset;
    let t = s;
    while (s > 0 && /[\p{L}\p{N}]/u.test(text[s - 1])) s--;
    while (t < text.length && /[\p{L}\p{N}]/u.test(text[t])) t++;
    if (s === t) return true;
    editor.commands.setTextSelection({ from: $from.start() + s, to: $from.start() + t });
  }
  const { from, to } = editor.state.selection;
  const txt = editor.state.doc.textBetween(from, to, ' ');
  const upper = txt.toLocaleUpperCase('vi');
  const lower = txt.toLocaleLowerCase('vi');
  const mode: CaseMode = txt === upper && txt !== lower ? 'lower' : txt === lower ? 'title' : 'upper';
  changeCase(editor, mode);
  editor.commands.setTextSelection({ from, to });
  return true;
}

export type CaseMode = 'sentence' | 'lower' | 'upper' | 'title' | 'toggle';

function transformCase(s: string, mode: CaseMode) {
  const lo = s.toLocaleLowerCase('vi');
  switch (mode) {
    case 'lower':
      return lo;
    case 'upper':
      return s.toLocaleUpperCase('vi');
    case 'title':
      return lo.replace(/(^|[^\p{L}\p{N}])(\p{L})/gu, (_m, a, b) => a + b.toLocaleUpperCase('vi'));
    case 'sentence':
      return lo.replace(/(^\s*|[.!?]\s+)(\p{L})/gu, (_m, a, b) => a + b.toLocaleUpperCase('vi'));
    case 'toggle':
      return Array.from(s)
        .map((c) => (c === c.toLocaleUpperCase('vi') ? c.toLocaleLowerCase('vi') : c.toLocaleUpperCase('vi')))
        .join('');
  }
}

export function changeCase(editor: Editor, mode: CaseMode) {
  const { state } = editor;
  const { from, to } = state.selection;
  if (from === to) return;
  const segs: { from: number; to: number; text: string; marks: readonly Mark[] }[] = [];
  state.doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isText || !node.text) return;
    const s = Math.max(from, pos);
    const e = Math.min(to, pos + node.text.length);
    segs.push({ from: s, to: e, text: node.text.slice(s - pos, e - pos), marks: node.marks });
  });
  const full = transformCase(segs.map((s) => s.text).join(''), mode);
  const sameLength = full.length === segs.reduce((n, s) => n + s.text.length, 0);
  const tr = state.tr;
  let offset = 0;
  const pieces = segs.map((s) => {
    const t = sameLength ? full.slice(offset, offset + s.text.length) : transformCase(s.text, mode);
    offset += s.text.length;
    return t;
  });
  for (let i = segs.length - 1; i >= 0; i--) {
    if (!pieces[i]) continue;
    tr.replaceWith(segs[i].from, segs[i].to, state.schema.text(pieces[i], segs[i].marks));
  }
  editor.view.dispatch(tr);
  editor.commands.focus();
}

export function sortParagraphs(editor: Editor, desc = false) {
  const { state } = editor;
  const { $from, $to } = state.selection;
  const range = $from.blockRange($to);
  if (!range) return;
  const nodes: PMNode[] = [];
  for (let i = range.startIndex; i < range.endIndex; i++) nodes.push(range.parent.child(i));
  if (nodes.length < 2) return;
  const sorted = [...nodes].sort((a, b) => a.textContent.localeCompare(b.textContent, 'vi', { sensitivity: 'base' }));
  if (desc) sorted.reverse();
  editor.view.dispatch(state.tr.replaceWith(range.start, range.end, sorted));
  editor.commands.focus();
}

export function indent(editor: Editor) {
  if (editor.isActive('listItem')) return editor.chain().focus().sinkListItem('listItem').run();
  return editor.chain().focus().indentParagraph().run();
}
export function outdent(editor: Editor) {
  if (editor.isActive('listItem')) return editor.chain().focus().liftListItem('listItem').run();
  return editor.chain().focus().outdentParagraph().run();
}

export function applyStyle(editor: Editor, id: string) {
  const c = editor.chain().focus();
  switch (id) {
    case 'heading1':
    case 'heading2':
    case 'heading3':
      return c.setNode('heading', { level: Number(id.slice(7)) }).run();
    case 'subtle-emphasis':
      return c.setItalic().setColor('#595959').run();
    case 'emphasis':
      return c.setItalic().run();
    case 'intense-emphasis':
      return c.setItalic().setColor(ACCENT).run();
    case 'strong':
      return c.setBold().run();
    // Kiểu ký tự dùng chữ hoa nhỏ / giãn ký tự (hiệu ứng phông, như hộp thoại Phông chữ).
    case 'subtle-reference':
      c.setColor('#5a5a5a').run();
      return applyFxPatch(editor, { caps: 'small' }), true;
    case 'intense-reference':
      c.setBold().setColor(ACCENT).run();
      return applyFxPatch(editor, { caps: 'small', sp: 0.25 }), true;
    case 'book-title':
      c.setBold().setItalic().run();
      return applyFxPatch(editor, { sp: 0.25 }), true;
    default:
      return c.setParagraphStyle(id === 'normal' ? null : id).run();
  }
}

export function currentStyle(editor: Editor): string {
  for (const l of [1, 2, 3]) if (editor.isActive('heading', { level: l })) return `heading${l}`;
  const p = editor.state.selection.$from.parent;
  if (p.type.name === 'paragraph' && p.attrs.styleName) return p.attrs.styleName;
  return 'normal';
}

/** Lấy định dạng tại con trỏ để dùng cho "Sao chép định dạng". */
export interface PainterData {
  marks: readonly Mark[];
  block: Record<string, unknown>;
}
const BLOCK_FORMAT_ATTRS = [
  'textAlign', 'lineHeight', 'lineRule', 'linePt', 'indentLeft', 'indentRight', 'indentFirst', 'spaceBefore', 'spaceAfter',
  'contextual', 'keepNext', 'keepLines', 'widowControl', 'shading', 'border', 'tabs',
];

export function capturePainter(editor: Editor): PainterData {
  const { state } = editor;
  const marks = state.storedMarks ?? state.selection.$from.marks();
  const parent = state.selection.$from.parent;
  const block: Record<string, unknown> = {};
  for (const k of BLOCK_FORMAT_ATTRS) if (k in parent.attrs) block[k] = parent.attrs[k];
  return { marks, block };
}

export function applyPainter(editor: Editor, data: PainterData) {
  const { state } = editor;
  const { from, to } = state.selection;
  const tr = state.tr;
  if (from !== to) {
    tr.removeMark(from, to);
    for (const m of data.marks) tr.addMark(from, to, m);
  }
  state.doc.nodesBetween(from, to, (node, pos) => {
    if (node.type.name === 'paragraph' || node.type.name === 'heading') {
      const attrs = { ...node.attrs };
      for (const [k, v] of Object.entries(data.block)) if (k in attrs) attrs[k] = v;
      tr.setNodeMarkup(pos, undefined, attrs);
      return false;
    }
    return true;
  });
  editor.view.dispatch(tr);
}
