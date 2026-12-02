// Danh sách kiểu Word: thư viện dấu đầu dòng / đánh số / nhiều cấp, đổi cấp, đặt giá trị đánh số, đánh số đầu đề.
//
// Thuộc tính trên node danh sách (xem extensions.ts):
//   listStyle  — kiểu của riêng cấp đó: 'disc' | 'circle' | 'square' | 'sym:❖' (dấu đầu dòng),
//                'decimal' | 'decimal-paren' | 'lower-alpha' | 'lower-alpha-paren' | 'upper-alpha' | 'lower-roman' | 'upper-roman' (số)
//   multilevel — họ nhiều cấp áp cho các danh sách con mặc định: 'legal' | 'paren' (ol), 'symbols' (ul)
//   levels     — định dạng tự định nghĩa cho từng cấp (JSON LevelDef[]) — "Định nghĩa định dạng số / danh sách nhiều cấp mới"
//   start      — số bắt đầu (có sẵn của TipTap)
// Danh sách con không có thuộc tính riêng sẽ đi theo họ của danh sách cha (CSS: ol:not([style])).
import type { Editor } from '@tiptap/react';
import type { Node as PMNode } from '@tiptap/pm/model';
import type { EditorState } from '@tiptap/pm/state';

export type NumStyle = 'decimal' | 'upper-roman' | 'lower-roman' | 'upper-alpha' | 'lower-alpha' | 'decimal-leading-zero';
export const NUM_STYLES: NumStyle[] = ['decimal', 'upper-roman', 'lower-roman', 'upper-alpha', 'lower-alpha', 'decimal-leading-zero'];

/** Một cấp danh sách: số (style + chữ trước/sau) hoặc dấu đầu dòng (style 'bullet', ký tự ở pre). */
export interface LevelDef {
  style: NumStyle | 'bullet';
  pre: string;
  suf: string;
  /** Kiểu pháp lý: ghi cả số của các cấp cha (1.1.1.). */
  legal?: boolean;
}

export const MAX_LEVELS = 9;
const CYCLE: NumStyle[] = ['decimal', 'lower-alpha', 'lower-roman'];
const BULLET_CYCLE = ['•', '◦', '▪'];

// ---------- Thư viện ----------
/** Thư viện dấu đầu dòng (như Word: ●, ○, ■, ◆, ❖, ➢, ✓). */
export const BULLET_LIBRARY: { id: string; ch: string }[] = [
  { id: 'disc', ch: '●' },
  { id: 'circle', ch: '○' },
  { id: 'square', ch: '■' },
  { id: 'sym:◆', ch: '◆' },
  { id: 'sym:❖', ch: '❖' },
  { id: 'sym:➢', ch: '➢' },
  { id: 'sym:✓', ch: '✓' },
];
/** Ký tự có thể chọn trong "Định nghĩa dấu đầu dòng mới". */
export const BULLET_SYMBOLS = '• ◦ ▪ ▫ ● ○ ■ □ ◆ ◇ ❖ ➢ ➤ ► ▸ ✓ ✔ ✗ ★ ☆ ♦ ♣ ♠ ♥ ☞ ✦ ✧ ❯ » → ⇒ – — ◉ ◎ ☐ ☑ ⬤ ❏ ❑ ✪'.split(' ');

/** Thư viện đánh số (như Word). */
export const NUMBER_LIBRARY: { id: string; labels: [string, string, string] }[] = [
  { id: 'decimal', labels: ['1.', '2.', '3.'] },
  { id: 'decimal-paren', labels: ['1)', '2)', '3)'] },
  { id: 'upper-roman', labels: ['I.', 'II.', 'III.'] },
  { id: 'upper-alpha', labels: ['A.', 'B.', 'C.'] },
  { id: 'lower-alpha-paren', labels: ['a)', 'b)', 'c)'] },
  { id: 'lower-alpha', labels: ['a.', 'b.', 'c.'] },
  { id: 'lower-roman', labels: ['i.', 'ii.', 'iii.'] },
];

export type MultilevelKind = 'paren' | 'legal' | 'symbols';
export type HeadingNumbering = 'article' | 'numbered' | 'outline' | 'chapter';
export const HEADING_NUMBERINGS: HeadingNumbering[] = ['article', 'numbered', 'outline', 'chapter'];

/** Từ ngữ trong kiểu đánh số đầu đề (Điều / Mục / Chương) — lưu cùng tài liệu. */
export interface HeadingWords {
  article: string;
  section: string;
  chapter: string;
}
export interface HeadingNumberingAttr extends HeadingWords {
  style: HeadingNumbering;
}

// ---------- Định dạng số ----------
function roman(n: number) {
  const m: [number, string][] = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let s = '';
  for (const [v, r] of m) while (n >= v) { s += r; n -= v; }
  return s;
}
function alpha(n: number) {
  let s = '';
  while (n > 0) { n--; s = String.fromCharCode(65 + (n % 26)) + s; n = Math.floor(n / 26); }
  return s;
}
export function formatNumber(style: NumStyle, n: number) {
  switch (style) {
    case 'upper-roman': return roman(n);
    case 'lower-roman': return roman(n).toLowerCase();
    case 'upper-alpha': return alpha(n);
    case 'lower-alpha': return alpha(n).toLowerCase();
    case 'decimal-leading-zero': return n < 10 ? `0${n}` : String(n);
    default: return String(n);
  }
}
/** Nhãn mẫu của một cấp (số thứ tự `nums`: [cấp 1, cấp 2, ...] tới cấp này). */
export function levelLabel(def: LevelDef, nums: number[]) {
  if (def.style === 'bullet') return def.pre;
  if (def.legal) return nums.join('.') + '.';
  return def.pre + formatNumber(def.style, nums[nums.length - 1]) + def.suf;
}

/** Tách listStyle của danh sách số thành kiểu số + hậu tố. */
function parseNumStyle(ls: string | null | undefined): { style: NumStyle; suf: string } | null {
  if (!ls) return null;
  const paren = ls.endsWith('-paren');
  const base = (paren ? ls.slice(0, -6) : ls) as NumStyle;
  return NUM_STYLES.includes(base) ? { style: base, suf: paren ? ')' : '.' } : null;
}
export function bulletChar(ls: string | null | undefined): string | null {
  if (!ls) return null;
  if (ls.startsWith('sym:')) return ls.slice(4);
  return ({ disc: '•', circle: '◦', square: '▪' } as Record<string, string>)[ls] ?? null;
}

export function parseLevels(v: unknown): LevelDef[] | null {
  try {
    const a = typeof v === 'string' ? JSON.parse(v) : v;
    if (!Array.isArray(a) || !a.length) return null;
    return a.slice(0, MAX_LEVELS).map((x) => ({
      style: x.style === 'bullet' || NUM_STYLES.includes(x.style) ? x.style : 'decimal',
      pre: String(x.pre ?? ''),
      suf: String(x.suf ?? ''),
      legal: !!x.legal || undefined,
    }));
  } catch {
    return null;
  }
}

/**
 * Định dạng của danh sách này và các danh sách con mặc định của nó, theo độ sâu tương đối 0..8.
 * Dùng chung cho xem trước, menu "Thay đổi cấp danh sách" và xuất .docx.
 */
export function familyLevels(type: string, attrs: Record<string, any>): LevelDef[] {
  const out: LevelDef[] = [];
  const custom = parseLevels(attrs.levels);
  for (let r = 0; r < MAX_LEVELS; r++) {
    if (type === 'bulletList') {
      const own = r === 0 ? bulletChar(attrs.listStyle) : null;
      const ch = own ?? (attrs.multilevel === 'symbols' ? ['❖', '➢', '▪'][r % 3] : BULLET_CYCLE[r % 3]);
      out.push({ style: 'bullet', pre: ch, suf: '' });
      continue;
    }
    if (custom?.[r]) { out.push(custom[r]); continue; }
    if (attrs.multilevel === 'legal') { out.push({ style: 'decimal', pre: '', suf: '.', legal: true }); continue; }
    if (attrs.multilevel === 'paren') { out.push({ style: CYCLE[r % 3], pre: '', suf: ')' }); continue; }
    const own = r === 0 ? parseNumStyle(attrs.listStyle) : null;
    out.push(own ? { style: own.style, pre: '', suf: own.suf } : { style: CYCLE[r % 3], pre: '', suf: '.' });
  }
  return out;
}

/** Danh sách con "mặc định" (đi theo họ của danh sách cha). */
export const inheritsFamily = (attrs: Record<string, any>) => !attrs.listStyle && !attrs.levels && !attrs.multilevel;

// ---------- Vị trí danh sách tại con trỏ ----------
const isList = (n: PMNode) => n.type.name === 'bulletList' || n.type.name === 'orderedList';

interface ListAt {
  node: PMNode;
  pos: number;
  /** Độ sâu (0 = danh sách ngoài cùng). */
  depth: number;
}
/** Các danh sách bao quanh con trỏ, từ ngoài vào trong. */
export function listChain(state: EditorState): ListAt[] {
  const { $from } = state.selection;
  const out: ListAt[] = [];
  for (let d = 1; d <= $from.depth; d++) {
    const n = $from.node(d);
    if (isList(n)) out.push({ node: n, pos: $from.before(d), depth: out.length });
  }
  return out;
}
export const nearestList = (state: EditorState) => listChain(state).at(-1) ?? null;

/** Họ định dạng đang áp cho danh sách tại con trỏ (gốc của chuỗi kế thừa) và độ sâu tương đối. */
export function currentFamily(state: EditorState): { type: string; levels: LevelDef[]; root: ListAt; rel: number } | null {
  const chain = listChain(state);
  if (!chain.length) return null;
  let i = chain.length - 1;
  while (i > 0 && inheritsFamily(chain[i].node.attrs) && chain[i - 1].node.type === chain[i].node.type) i--;
  const root = chain[i];
  return { type: root.node.type.name, levels: familyLevels(root.node.type.name, root.node.attrs), root, rel: chain.length - 1 - i };
}

// ---------- Lệnh ----------
const LIST_ATTRS = { listStyle: null, multilevel: null, levels: null };

/** Bảo đảm con trỏ nằm trong danh sách kiểu `type` (tạo mới hoặc đổi kiểu danh sách gần nhất). */
function ensureList(editor: Editor, type: 'bulletList' | 'orderedList') {
  const near = nearestList(editor.state);
  if (!near) {
    if (type === 'bulletList') editor.chain().focus().toggleBulletList().run();
    else editor.chain().focus().toggleOrderedList().run();
  } else if (near.node.type.name !== type) {
    const nt = editor.schema.nodes[type];
    editor.view.dispatch(editor.state.tr.setNodeMarkup(near.pos, nt, { ...LIST_ATTRS, start: type === 'orderedList' ? 1 : undefined }));
  }
}

/** Đặt thuộc tính cho danh sách gần nhất (cấp hiện tại) — dùng cho thư viện dấu đầu dòng / đánh số. */
export function applyListStyle(editor: Editor, type: 'bulletList' | 'orderedList', attrs: Record<string, unknown>) {
  ensureList(editor, type);
  const near = nearestList(editor.state);
  if (!near) return;
  editor.view.dispatch(editor.state.tr.setNodeMarkup(near.pos, undefined, { ...near.node.attrs, ...LIST_ATTRS, ...attrs }));
  editor.commands.focus();
}

/** Bỏ danh sách tại con trỏ (mục "Không có"). */
export function removeList(editor: Editor) {
  const near = nearestList(editor.state);
  if (!near) return;
  const c = editor.chain().focus();
  (near.node.type.name === 'orderedList' ? c.toggleOrderedList() : c.toggleBulletList()).run();
}

/** Áp họ nhiều cấp cho cả danh sách (gốc ngoài cùng): danh sách con bỏ định dạng riêng để đi theo. */
export function applyFamily(editor: Editor, type: 'bulletList' | 'orderedList', attrs: Record<string, unknown>) {
  ensureList(editor, type);
  const chain = listChain(editor.state);
  if (!chain.length) return;
  const root = chain[0];
  const nt = editor.schema.nodes[type];
  const tr = editor.state.tr;
  // Danh sách con: cùng kiểu, không định dạng riêng.
  root.node.descendants((n, p) => {
    if (isList(n)) tr.setNodeMarkup(root.pos + 1 + p, nt, { ...n.attrs, ...LIST_ATTRS });
  });
  tr.setNodeMarkup(root.pos, nt, { ...root.node.attrs, ...LIST_ATTRS, ...attrs });
  editor.view.dispatch(tr);
  editor.commands.focus();
}

/** Đổi cấp danh sách của mục tại con trỏ tới `target` (0-based) bằng thụt / lùi lề lặp lại. */
export function setListLevel(editor: Editor, target: number) {
  for (let guard = 0; guard < MAX_LEVELS * 2; guard++) {
    const depth = listChain(editor.state).length - 1;
    if (depth < 0 || depth === target) break;
    const ok = depth < target ? editor.commands.sinkListItem('listItem') : editor.commands.liftListItem('listItem');
    if (!ok) break;
  }
  editor.commands.focus();
}

/** Danh sách số liền trước (cùng độ sâu) để "Tiếp tục từ danh sách trước". */
export function previousOrderedList(state: EditorState): { node: PMNode; pos: number } | null {
  const near = nearestList(state);
  if (!near || near.node.type.name !== 'orderedList') return null;
  const depth = state.doc.resolve(near.pos).depth;
  let prev: { node: PMNode; pos: number } | null = null;
  state.doc.nodesBetween(0, near.pos, (n, p) => {
    if (p >= near.pos) return false;
    if (n.type.name === 'orderedList' && state.doc.resolve(p).depth === depth) prev = { node: n, pos: p };
    return true;
  });
  return prev;
}

/** "Đặt giá trị đánh số": bắt đầu danh sách mới với số `value`, hoặc tiếp tục từ danh sách trước. */
export function setNumberingValue(editor: Editor, mode: 'new' | 'continue', value: number) {
  const near = nearestList(editor.state);
  if (!near || near.node.type.name !== 'orderedList') return;
  let start = value;
  if (mode === 'continue') {
    const prev = previousOrderedList(editor.state);
    if (!prev) return;
    start = (prev.node.attrs.start ?? 1) + prev.node.childCount;
  }
  editor.view.dispatch(editor.state.tr.setNodeMarkup(near.pos, undefined, { ...near.node.attrs, start: Math.max(0, start) }));
  editor.commands.focus();
}

/** Đánh số đầu đề (Điều I. / 1.1 / I. A. 1. / Chương 1) — thuộc tính của cả tài liệu. */
export function setHeadingNumbering(editor: Editor, value: HeadingNumberingAttr | null) {
  editor.view.dispatch(editor.state.tr.setDocAttribute('headingNumbering', value));
  editor.commands.focus();
}
export const headingNumberingOf = (doc: PMNode): HeadingNumberingAttr | null => (doc.attrs.headingNumbering as HeadingNumberingAttr | null) ?? null;

/** Các cấp của kiểu đánh số đầu đề (cấp 1-3), dùng cho xem trước và xuất .docx. */
export function headingLevels(h: HeadingNumberingAttr): (LevelDef & { text: (nums: number[]) => string })[] {
  const w = (s: string) => (s ? s + ' ' : '');
  switch (h.style) {
    case 'article':
      return [
        { style: 'upper-roman', pre: w(h.article), suf: '.', text: (n) => `${w(h.article)}${roman(n[0])}.` },
        { style: 'decimal-leading-zero', pre: w(h.section), suf: '', text: (n) => `${w(h.section)}${n[0]}.${formatNumber('decimal-leading-zero', n[1])}` },
        { style: 'lower-alpha', pre: '(', suf: ')', text: (n) => `(${formatNumber('lower-alpha', n[2])})` },
      ];
    case 'numbered':
      return [1, 2, 3].map((k) => ({ style: 'decimal' as NumStyle, pre: '', suf: '', legal: true, text: (n: number[]) => n.slice(0, k).join('.') }));
    case 'outline':
      return [
        { style: 'upper-roman', pre: '', suf: '.', text: (n) => `${roman(n[0])}.` },
        { style: 'upper-alpha', pre: '', suf: '.', text: (n) => `${alpha(n[1])}.` },
        { style: 'decimal', pre: '', suf: '.', text: (n) => `${n[2]}.` },
      ];
    case 'chapter':
      return [
        { style: 'decimal', pre: w(h.chapter), suf: '', text: (n) => `${w(h.chapter)}${n[0]}` },
        { style: 'decimal', pre: '', suf: '', text: () => '' },
        { style: 'decimal', pre: '', suf: '', text: () => '' },
      ];
  }
}
