// Tập hợp phần mở rộng của trình soạn thảo + các node/thuộc tính tuỳ biến kiểu Word.
import { Extension, Node } from '@tiptap/react';
import type { CommandProps } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { TextStyleKit } from '@tiptap/extension-text-style';
import { Highlight } from '@tiptap/extension-highlight';
import { TextAlign } from '@tiptap/extension-text-align';
import { Subscript } from '@tiptap/extension-subscript';
import { Superscript } from '@tiptap/extension-superscript';
import { TableKit, TableCell, TableHeader } from '@tiptap/extension-table';
import { Image } from '@tiptap/extension-image';
import { CharacterCount } from '@tiptap/extensions';
import { Search } from './search';
import { DragSelect } from './dragSelect';
import { TabStops, type TabConfig } from './tabs';
import { Pagination, type PageLayout } from './pagination';
import { growFont } from './format';

type Attrs = Record<string, any>;

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    paragraphFormat: {
      setParagraphFormat: (attrs: Record<string, unknown>) => ReturnType;
      setParagraphLineHeight: (value: string | null) => ReturnType;
      indentParagraph: () => ReturnType;
      outdentParagraph: () => ReturnType;
      setParagraphSpacing: (s: { before?: number | null; after?: number | null }) => ReturnType;
      setParagraphShading: (color: string | null) => ReturnType;
      setParagraphBorder: (border: string | null) => ReturnType;
      setParagraphStyle: (name: string | null) => ReturnType;
    };
    pageBreak: { setPageBreak: () => ReturnType };
  }
}

const BLOCKS = ['paragraph', 'heading'];

/** Cập nhật thuộc tính của mọi đoạn/đầu đề nằm trong vùng chọn. */
const updateBlocks =
  (fn: (attrs: Attrs) => Attrs | null) =>
  ({ tr, state, dispatch }: CommandProps) => {
    const { from, to } = state.selection;
    let found = false;
    state.doc.nodesBetween(from, to, (node, pos) => {
      if (!BLOCKS.includes(node.type.name)) return true;
      const upd = fn(node.attrs);
      if (upd) {
        found = true;
        if (dispatch) tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...upd });
      }
      return false;
    });
    return found;
  };

const cmLength = (v: string) => {
  const n = parseFloat(v);
  if (Number.isNaN(n)) return 0;
  if (v.endsWith('cm')) return n;
  if (v.endsWith('mm')) return n / 10;
  if (v.endsWith('pt')) return n / 28.35;
  if (v.endsWith('in')) return n * 2.54;
  return n / 37.8; // px
};
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Thuộc tính dạng cờ (true/false) lưu bằng data-*. */
const flag = (name: string, def = false) => ({
  default: def,
  parseHTML: (el: HTMLElement) => {
    const v = el.getAttribute(`data-${name}`);
    return v == null ? def : v !== 'false';
  },
  renderHTML: (a: Attrs) => {
    const key = name.replace(/-([a-z])/g, (_m, c: string) => c.toUpperCase());
    return a[key] === def ? {} : { [`data-${name}`]: String(a[key]) };
  },
});

/** Bước thụt lề mặc định khi bấm Tăng/Giảm thụt lề (giống Word: 1,27 cm). */
export const INDENT_STEP = 1.27;

export const ParagraphFormat = Extension.create({
  name: 'paragraphFormat',

  addGlobalAttributes() {
    return [
      {
        types: BLOCKS,
        attributes: {
          // Giãn dòng: lineRule = null (bội số, dùng lineHeight) | 'atLeast' | 'exact' (dùng linePt).
          lineHeight: {
            default: null,
            parseHTML: (el) => (el.style.lineHeight && /^[\d.]+$/.test(el.style.lineHeight) ? el.style.lineHeight : null),
            renderHTML: (a) => {
              if ((a.lineRule === 'exact' || a.lineRule === 'atLeast') && a.linePt) return { style: `line-height:${a.linePt}pt` };
              return a.lineHeight ? { style: `line-height:${a.lineHeight}` } : {};
            },
          },
          lineRule: {
            default: null,
            parseHTML: (el) => el.getAttribute('data-line-rule') || (/pt$/.test(el.style.lineHeight) ? 'exact' : null),
            renderHTML: (a) => (a.lineRule ? { 'data-line-rule': a.lineRule } : {}),
          },
          linePt: {
            default: null,
            parseHTML: (el) => (/pt$/.test(el.style.lineHeight) ? parseFloat(el.style.lineHeight) : null),
            renderHTML: () => ({}),
          },
          // Thụt lề (cm). indentFirst > 0: dòng đầu tiên; < 0: treo.
          indentLeft: {
            default: 0,
            parseHTML: (el) => round2(Math.max(0, cmLength(el.style.marginLeft || '0'))),
            renderHTML: (a) => (a.indentLeft ? { style: `margin-left:${a.indentLeft}cm` } : {}),
          },
          indentRight: {
            default: 0,
            parseHTML: (el) => round2(Math.max(0, cmLength(el.style.marginRight || '0'))),
            renderHTML: (a) => (a.indentRight ? { style: `margin-right:${a.indentRight}cm` } : {}),
          },
          indentFirst: {
            default: 0,
            parseHTML: (el) => round2(cmLength(el.style.textIndent || '0')),
            renderHTML: (a) => (a.indentFirst ? { style: `text-indent:${a.indentFirst}cm` } : {}),
          },
          contextual: flag('contextual'),
          keepNext: flag('keep-next'),
          keepLines: flag('keep-lines'),
          pageBreakBefore: flag('page-break-before'),
          widowControl: flag('widow-control', true),
          spaceBefore: {
            default: null,
            parseHTML: (el) => (el.style.marginTop ? Math.round(cmLength(el.style.marginTop) * 28.35) : null),
            renderHTML: (a) => (a.spaceBefore != null ? { style: `margin-top:${a.spaceBefore}pt` } : {}),
          },
          spaceAfter: {
            default: null,
            parseHTML: (el) => (el.style.marginBottom ? Math.round(cmLength(el.style.marginBottom) * 28.35) : null),
            renderHTML: (a) => (a.spaceAfter != null ? { style: `margin-bottom:${a.spaceAfter}pt` } : {}),
          },
          shading: {
            default: null,
            parseHTML: (el) => el.style.backgroundColor || null,
            renderHTML: (a) => (a.shading ? { style: `background-color:${a.shading}` } : {}),
          },
          border: {
            default: null,
            parseHTML: (el) => el.getAttribute('data-border'),
            renderHTML: (a) => (a.border ? { 'data-border': a.border } : {}),
          },
        },
      },
      {
        types: ['paragraph'],
        attributes: {
          styleName: {
            default: null,
            parseHTML: (el) => {
              const d = el.getAttribute('data-style');
              if (d) return d;
              for (const c of ['title', 'subtitle', 'quote', 'no-spacing']) if (el.classList.contains(c)) return c;
              return null;
            },
            renderHTML: (a) => (a.styleName ? { 'data-style': a.styleName } : {}),
          },
          // Mức đại cương (1–9) cho đoạn thường; null = Văn bản nội dung.
          outlineLevel: {
            default: null,
            parseHTML: (el) => {
              const v = parseInt(el.getAttribute('data-outline') ?? '', 10);
              return v >= 1 && v <= 9 ? v : null;
            },
            renderHTML: (a) => (a.outlineLevel ? { 'data-outline': String(a.outlineLevel) } : {}),
          },
        },
      },
      {
        types: ['bulletList', 'orderedList'],
        attributes: {
          listStyle: {
            default: null,
            parseHTML: (el) => el.style.listStyleType || null,
            renderHTML: (a) => (a.listStyle ? { style: `list-style-type:${a.listStyle}` } : {}),
          },
        },
      },
      {
        types: ['orderedList'],
        attributes: {
          multilevel: {
            default: null,
            parseHTML: (el) => (el.getAttribute('data-ml') === 'legal' ? 'legal' : null),
            renderHTML: (a) => (a.multilevel ? { 'data-ml': a.multilevel } : {}),
          },
        },
      },
    ];
  },

  addCommands() {
    return {
      setParagraphFormat: (attrs) => updateBlocks((a) => {
        // Chỉ gán thuộc tính mà khối đó có (vd. outlineLevel chỉ có ở đoạn thường).
        const out: Attrs = {};
        for (const [k, v] of Object.entries(attrs)) if (k in a) out[k] = v;
        return out;
      }),
      setParagraphLineHeight: (value) => updateBlocks(() => ({ lineHeight: value, lineRule: null, linePt: null })),
      // Tăng/giảm thụt lề tới điểm dừng 1,27 cm kế tiếp, giống Word.
      indentParagraph: () =>
        updateBlocks((a) => ({ indentLeft: round2(Math.min(30, (Math.floor((a.indentLeft || 0) / INDENT_STEP + 0.001) + 1) * INDENT_STEP)) })),
      outdentParagraph: () =>
        updateBlocks((a) =>
          a.indentLeft ? { indentLeft: round2(Math.max(0, (Math.ceil((a.indentLeft || 0) / INDENT_STEP - 0.001) - 1) * INDENT_STEP)) } : null,
        ),
      setParagraphSpacing: (s) =>
        updateBlocks(() => {
          const out: Attrs = {};
          if (s.before !== undefined) out.spaceBefore = s.before;
          if (s.after !== undefined) out.spaceAfter = s.after;
          return out;
        }),
      setParagraphShading: (color) => updateBlocks(() => ({ shading: color })),
      setParagraphBorder: (border) => updateBlocks(() => ({ border })),
      setParagraphStyle:
        (name) =>
        ({ chain }) =>
          chain().setNode('paragraph').updateAttributes('paragraph', { styleName: name }).run(),
    };
  },

  addKeyboardShortcuts() {
    const e = this.editor;
    return {
      Tab: () => {
        if (e.isActive('listItem') || e.isActive('table')) return false;
        return e.commands.insertContent('\t');
      },
      'Mod-l': () => e.commands.setTextAlign('left'),
      'Mod-e': () => e.commands.setTextAlign('center'),
      'Mod-r': () => e.commands.setTextAlign('right'),
      'Mod-j': () => e.commands.setTextAlign('justify'),
      'Mod-1': () => e.commands.setParagraphLineHeight('1'),
      'Mod-2': () => e.commands.setParagraphLineHeight('2'),
      'Mod-5': () => e.commands.setParagraphLineHeight('1.5'),
      'Mod-]': () => growFont(e, 1),
      'Mod-[': () => growFont(e, -1),
      'Mod-Shift->': () => growFont(e, 1),
      'Mod-Shift-<': () => growFont(e, -1),
      'Mod-m': () => e.commands.indentParagraph(),
      'Mod-Shift-m': () => e.commands.outdentParagraph(),
      'Mod-Shift-n': () => e.commands.setParagraphStyle(null),
      'Mod-Alt-1': () => e.commands.setNode('heading', { level: 1 }),
      'Mod-Alt-2': () => e.commands.setNode('heading', { level: 2 }),
      'Mod-Alt-3': () => e.commands.setNode('heading', { level: 3 }),
      'Mod-=': () => e.commands.toggleSubscript(),
      'Mod-Shift-=': () => e.commands.toggleSuperscript(),
    };
  },
});

export const PageBreak = Node.create({
  name: 'pageBreak',
  group: 'block',
  atom: true,
  selectable: true,
  parseHTML() {
    return [{ tag: 'div[data-page-break]' }, { tag: 'hr[data-page-break]' }];
  },
  renderHTML() {
    return ['div', { 'data-page-break': 'true', class: 'page-break' }];
  },
  addCommands() {
    return {
      setPageBreak:
        () =>
        ({ chain, state }) => {
          const atEnd = state.selection.$to.pos >= state.doc.content.size - 1;
          return chain()
            .insertContent(atEnd ? [{ type: 'pageBreak' }, { type: 'paragraph' }] : { type: 'pageBreak' })
            .run();
        },
    };
  },
  addKeyboardShortcuts() {
    return { 'Mod-Enter': () => this.editor.commands.setPageBreak() };
  },
});

const cellBackground = {
  backgroundColor: {
    default: null,
    parseHTML: (el: HTMLElement) => el.style.backgroundColor || null,
    renderHTML: (a: Attrs) => (a.backgroundColor ? { style: `background-color:${a.backgroundColor}` } : {}),
  },
};
const DocTableCell = TableCell.extend({
  addAttributes() {
    return { ...this.parent?.(), ...cellBackground };
  },
});
const DocTableHeader = TableHeader.extend({
  addAttributes() {
    return { ...this.parent?.(), ...cellBackground };
  },
});

export const DocImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      width: {
        default: null,
        parseHTML: (el) => el.style.width || el.getAttribute('width') || null,
        renderHTML: (a) => (a.width ? { style: `width:${/^\d+$/.test(a.width) ? a.width + 'px' : a.width}` } : {}),
      },
      height: { default: null, renderHTML: () => ({}) },
      align: {
        default: 'center',
        parseHTML: (el) => el.getAttribute('data-align') || 'center',
        renderHTML: (a) => ({ 'data-align': a.align }),
      },
    };
  },
}).configure({ inline: false, allowBase64: true });

/** Chữ chuyển màu (Màu phông chữ ▸ Chuyển màu): gradient tô lên nét chữ. Xuất docx giữ màu đơn. */
const TextGradient = Extension.create({
  name: 'textGradient',
  addGlobalAttributes() {
    return [
      {
        types: ['textStyle'],
        attributes: {
          gradient: {
            default: null,
            parseHTML: (el) => (el.style.backgroundImage.includes('gradient') ? el.style.backgroundImage : null),
            renderHTML: (a) =>
              a.gradient
                ? { style: `background-image:${a.gradient};-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent` }
                : {},
          },
        },
      },
    ];
  },
});

export function buildExtensions(layout: PageLayout, tabConfig: TabConfig) {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      link: { openOnClick: false, autolink: true, defaultProtocol: 'https' },
    }),
    TextStyleKit.configure({ lineHeight: false, backgroundColor: false }),
    TextGradient,
    Highlight.configure({ multicolor: true }),
    TextAlign.configure({ types: ['heading', 'paragraph'], alignments: ['left', 'center', 'right', 'justify'] }),
    Subscript,
    Superscript,
    TableKit.configure({ table: { resizable: true, cellMinWidth: 40 }, tableCell: false, tableHeader: false }),
    DocTableCell,
    DocTableHeader,
    DocImage,
    CharacterCount,
    ParagraphFormat,
    PageBreak,
    Search,
    DragSelect,
    TabStops.configure({ config: tabConfig }),
    Pagination.configure({ layout }),
  ];
}
