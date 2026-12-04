// Tập hợp phần mở rộng của trình soạn thảo + các node/thuộc tính tuỳ biến kiểu Word.
import { Extension, Node } from '@tiptap/react';
import type { CommandProps, Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { TextStyleKit } from '@tiptap/extension-text-style';
import { Highlight } from '@tiptap/extension-highlight';
import { TextAlign } from '@tiptap/extension-text-align';
import { Subscript } from '@tiptap/extension-subscript';
import { Superscript } from '@tiptap/extension-superscript';
import { TableKit, TableCell, TableHeader } from '@tiptap/extension-table';
import { CharacterCount } from '@tiptap/extensions';
import { Search } from './search';
import { DragSelect } from './dragSelect';
import { TabStops, type TabConfig } from './tabs';
import { Pagination, type PageLayout } from './pagination';
import { clearCharFormatting, cycleCase, growFont, lastUsed, stepFont } from './format';
import { DocImage } from './image';
import { formatNumber, parseLevels, type HeadingNumberingAttr } from './lists';
import { applyFxPatch, cssText, fxCss, fxOf, parseFx, toggleFx } from './fontFx';
import { Plugin, TextSelection } from '@tiptap/pm/state';
import { AutoCorrect } from './autocorrect';
import { TableFit } from './tableFit';

/** Gắn kiểu đánh số đầu đề của tài liệu lên phần tử soạn thảo (doc.css dùng counter để vẽ số). */
const HeadingNumberingView = Extension.create({
  name: 'headingNumberingView',
  addProseMirrorPlugins() {
    const sync = (dom: HTMLElement, h: HeadingNumberingAttr | null) => {
      if (!h) {
        dom.removeAttribute('data-hnum');
        return;
      }
      dom.setAttribute('data-hnum', h.style);
      dom.style.setProperty('--hn-article', JSON.stringify(h.article ? h.article + ' ' : ''));
      dom.style.setProperty('--hn-section', JSON.stringify(h.section ? h.section + ' ' : ''));
      dom.style.setProperty('--hn-chapter', JSON.stringify(h.chapter ? h.chapter + ' ' : ''));
    };
    return [
      new Plugin({
        view: (view) => {
          sync(view.dom, view.state.doc.attrs.headingNumbering);
          return { update: (v) => sync(v.dom, v.state.doc.attrs.headingNumbering) };
        },
      }),
    ];
  },
});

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
          // null = theo mặc định của tài liệu (Normal); 0 = đặt trực tiếp "không thụt" (ghi đè mặc định).
          indentFirst: {
            default: null,
            parseHTML: (el) => (el.style.textIndent ? round2(cmLength(el.style.textIndent)) : null),
            renderHTML: (a) => (a.indentFirst != null ? { style: `text-indent:${a.indentFirst}cm` } : {}),
          },
          contextual: flag('contextual'),
          // Chữ cái lớn đầu đoạn (Chèn ▸ Drop Cap): 'drop' = thả vào trong đoạn, 'margin' = nằm ngoài lề.
          dropCap: {
            default: null,
            parseHTML: (el) => el.getAttribute('data-drop-cap'),
            renderHTML: (a) => (a.dropCap ? { 'data-drop-cap': a.dropCap } : {}),
          },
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
              for (const c of ['title', 'subtitle', 'quote', 'intense-quote', 'list-paragraph', 'no-spacing']) if (el.classList.contains(c)) return c;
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
          // 'disc' | 'decimal-paren' | ... hoặc 'sym:❖' (ký tự tự chọn).
          listStyle: {
            default: null,
            parseHTML: (el) => {
              const v = el.style.listStyleType;
              if (!v) return null;
              const m = /^"(.+?)\s*"$/.exec(v);
              return m ? `sym:${m[1].trim()}` : v;
            },
            renderHTML: (a) => {
              if (!a.listStyle) return {};
              const s = String(a.listStyle);
              return { style: `list-style-type:${s.startsWith('sym:') ? JSON.stringify(s.slice(4) + ' ') : s}` };
            },
          },
          multilevel: {
            default: null,
            parseHTML: (el) => {
              const v = el.getAttribute('data-ml');
              return v === 'legal' || v === 'paren' || v === 'symbols' ? v : null;
            },
            renderHTML: (a) => (a.multilevel ? { 'data-ml': a.multilevel } : {}),
          },
          // Định dạng tự định nghĩa theo cấp: biến CSS --lN-pre / --lN-sty / --lN-suf (doc.css vẽ ::marker).
          levels: {
            default: null,
            parseHTML: (el) => parseLevels(el.getAttribute('data-levels')),
            renderHTML: (a) => {
              const lv = parseLevels(a.levels);
              if (!lv) return {};
              const vars = lv
                .map((d, i) =>
                  d.style === 'bullet'
                    ? `--l${i + 1}-pre:${JSON.stringify(d.pre)};--l${i + 1}-sty:none;--l${i + 1}-suf:""`
                    : `--l${i + 1}-pre:${JSON.stringify(d.pre)};--l${i + 1}-sty:${d.style};--l${i + 1}-suf:${JSON.stringify(d.suf)}`,
                )
                .join(';');
              // Chữ trước số dài (vd. "Chương ") thì đẩy nội dung sang phải để nhãn không lấn ra lề trái.
              const extra = lv[0].style === 'bullet' ? 0 : lv[0].pre.length + lv[0].suf.length + Math.max(0, formatNumber(lv[0].style, 3).length - 1) - 1;
              const pad = extra > 1 ? `;padding-left:calc(1.27cm + ${extra * 0.55}em)` : '';
              return { 'data-levels': JSON.stringify(lv), style: vars + pad };
            },
          },
        },
      },
      {
        // Đánh số đầu đề cho cả tài liệu (Danh sách nhiều cấp ▸ Điều I. / 1 Đầu đề 1 / ...).
        types: ['doc'],
        attributes: {
          headingNumbering: { default: null, rendered: false },
          // Đầu trang / Chân trang / Số trang (xem editor/headerFooter.ts).
          headerFooter: { default: null, rendered: false },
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
      'Mod-m': () => e.commands.indentParagraph(),
      'Mod-Shift-m': () => e.commands.outdentParagraph(),
      'Mod-Shift-n': () => e.commands.setParagraphStyle(null),
      'Mod-Alt-1': () => e.commands.setNode('heading', { level: 1 }),
      'Mod-Alt-2': () => e.commands.setNode('heading', { level: 2 }),
      'Mod-Alt-3': () => e.commands.setNode('heading', { level: 3 }),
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
      // Như Word: tách đoạn tại con trỏ — phần trước ở lại trang trên (kể cả khi là đoạn trống), rồi ngắt trang,
      // phần sau sang trang mới và con trỏ đứng đầu phần sau. (Trước đây ngắt trang thay luôn đoạn trống
      // nên trang trên không còn chỗ đặt con trỏ, bấm vào là nhảy xuống trang dưới.)
      setPageBreak:
        () =>
        ({ chain, state, tr, dispatch }) => {
          const type = state.schema.nodes.pageBreak;
          const { $from } = state.selection;
          if ($from.depth !== 1 || !$from.parent.isTextblock) {
            const atEnd = state.selection.$to.pos >= state.doc.content.size - 1;
            return chain()
              .insertContent(atEnd ? [{ type: 'pageBreak' }, { type: 'paragraph' }] : { type: 'pageBreak' })
              .run();
          }
          if (dispatch) {
            tr.deleteSelection();
            const pos = tr.selection.from;
            tr.split(pos);
            tr.insert(pos + 1, type.create());
            tr.setSelection(TextSelection.create(tr.doc, pos + 3)).scrollIntoView();
          }
          return true;
        },
    };
  },
  addKeyboardShortcuts() {
    return { 'Mod-Enter': () => this.editor.commands.setPageBreak() };
  },
  addProseMirrorPlugins() {
    // Ngắt trang luôn có một đoạn văn phía trước (trang trên phải có chỗ đặt con trỏ, như Word) —
    // sửa cả tài liệu cũ / tệp mở vào có ngắt trang đứng đầu hoặc hai ngắt trang liền nhau.
    return [
      new Plugin({
        appendTransaction(trs, _old, state) {
          if (!trs.some((t) => t.docChanged)) return null;
          const para = state.schema.nodes.paragraph;
          const fix: number[] = [];
          state.doc.forEach((node, offset, i) => {
            if (node.type.name !== 'pageBreak') return;
            const prev = i > 0 ? state.doc.child(i - 1) : null;
            if (!prev || !prev.isTextblock) fix.push(offset);
          });
          if (!fix.length) return null;
          const tr = state.tr;
          for (const pos of fix.reverse()) tr.insert(pos, para.create());
          return tr;
        },
      }),
    ];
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

/** Hiệu ứng ký tự của hộp thoại Phông chữ (fontFx.ts). */
const TextFx = Extension.create({
  name: 'textFx',
  addGlobalAttributes() {
    return [
      {
        types: ['textStyle'],
        attributes: {
          fx: {
            default: null,
            parseHTML: (el) => parseFx(el.getAttribute('data-fx')),
            renderHTML: (a) => {
              const fx = parseFx(a.fx);
              if (!fx) return {};
              return { 'data-fx': JSON.stringify(fx), ...(fx.hidden ? { 'data-hidden': '' } : {}), style: cssText(fxCss(fx)) };
            },
          },
        },
      },
    ];
  },
});

/**
 * Phím tắt định dạng ký tự giống Word (Microsoft 365). Ưu tiên cao để đè các phím mặc định của TipTap
 * không có trong Word (Ctrl+, / Ctrl+. / Ctrl+Shift+H tô sáng / Ctrl+Shift+S gạch ngang).
 */
const WordFontKeys = Extension.create({
  name: 'wordFontKeys',
  priority: 1000,
  addKeyboardShortcuts() {
    const e = this.editor;
    return {
      // Cỡ chữ: Ctrl+Shift+> / < theo danh sách cỡ, Ctrl+] / [ tăng giảm 1 pt.
      'Mod-Shift->': () => growFont(e, 1),
      'Mod-Shift-<': () => growFont(e, -1),
      'Mod-Shift-.': () => growFont(e, 1),
      'Mod-Shift-,': () => growFont(e, -1),
      'Mod-]': () => stepFont(e, 1),
      'Mod-[': () => stepFont(e, -1),
      // Chỉ số dưới / trên.
      'Mod-=': () => e.commands.toggleSubscript(),
      // Microsoft 365 ghi "Ctrl+Shift+_" cho Chỉ số dưới.
      'Mod-Shift-_': () => e.commands.toggleSubscript(),
      'Mod-Shift--': () => e.commands.toggleSubscript(),
      'Mod-Shift-=': () => e.commands.toggleSuperscript(),
      'Mod-Shift-+': () => e.commands.toggleSuperscript(),
      // Gạch chân: Ctrl+U bỏ cả kiểu gạch chân đặc biệt; Ctrl+Shift+D gạch chân đôi.
      'Mod-u': () => {
        if (fxOf(e).u) {
          applyFxPatch(e, { u: undefined, uc: undefined });
          return true;
        }
        return e.commands.toggleUnderline();
      },
      'Mod-Shift-d': () => {
        e.commands.unsetUnderline();
        return toggleFx(e, 'u', 'double');
      },
      // Tất cả chữ hoa / chữ hoa nhỏ / ẩn.
      'Mod-Shift-a': () => toggleFx(e, 'caps', 'all'),
      'Mod-Shift-k': () => toggleFx(e, 'caps', 'small'),
      'Mod-Shift-h': () => toggleFx(e, 'hidden', true),
      // Xoá định dạng ký tự (giữ liên kết).
      'Mod-Space': () => clearCharFormatting(e),
      // Đổi chữ hoa/thường xoay vòng.
      'Shift-F3': () => cycleCase(e),
      // Tô sáng bằng màu vừa dùng.
      'Mod-Alt-h': () => e.chain().focus().toggleHighlight({ color: lastUsed.highlight }).run(),
      // Căn lề (đặt ở đây với ưu tiên cao để thắng Ctrl+E "mã" mặc định của TipTap).
      'Mod-l': () => e.commands.setTextAlign('left'),
      'Mod-e': () => e.commands.setTextAlign('center'),
      'Mod-r': () => e.commands.setTextAlign('right'),
      'Mod-j': () => e.commands.setTextAlign('justify'),
      // Như Word: Enter ở đầu ô đầu tiên của một bảng không có đoạn văn phía trên (đầu tài liệu, hoặc ngay sau bảng khác)
      // thì chèn một đoạn trống phía trên bảng.
      Enter: () => {
        const { selection, doc } = e.state;
        const $from = selection.$from;
        if (!selection.empty || $from.parentOffset !== 0) return false;
        let td = -1;
        for (let d = $from.depth; d > 0; d--) {
          if ($from.node(d).type.name === 'table') {
            td = d;
            break;
          }
        }
        if (td < 0 || $from.index(td) !== 0 || $from.index(td + 1) !== 0 || $from.index(td + 2) !== 0) return false;
        const tablePos = $from.before(td);
        const prev = doc.resolve(tablePos).nodeBefore;
        if (prev && prev.isTextblock) return false;
        return e.chain().insertContentAt(tablePos, { type: 'paragraph' }).setTextSelection(tablePos + 1).run();
      },
      // Ctrl+Shift+B = Đậm, Ctrl+Shift+L = Dấu đầu dòng (kiểu List Bullet) như Word.
      'Mod-Shift-b': () => e.commands.toggleBold(),
      'Mod-Shift-l': () => e.chain().focus().toggleBulletList().run(),
      // Ctrl+0: thêm / bỏ 12 pt trước đoạn.
      'Mod-0': () => {
        const sb = Number(e.state.selection.$from.parent.attrs.spaceBefore) || 0;
        return e.chain().focus().setParagraphFormat({ spaceBefore: sb > 0 ? 0 : 12 }).run();
      },
      // Ctrl+Q: bỏ định dạng đoạn trực tiếp (giữ kiểu).
      'Mod-q': () => {
        const keys = ['textAlign', 'indentLeft', 'indentRight', 'indentFirst', 'spaceBefore', 'spaceAfter', 'lineHeight', 'lineRule', 'linePt', 'contextual', 'tabs'];
        return e.chain().focus().resetAttributes('paragraph', keys).resetAttributes('heading', keys).run();
      },
      // Ctrl+T / Ctrl+Shift+T: thụt treo thêm / bớt một nấc (1,27 cm); dòng đầu giữ nguyên chỗ.
      'Mod-t': () => hanging(e, 1),
      'Mod-Shift-t': () => hanging(e, -1),
      // Ký hiệu (Tự sửa của Word): Ctrl+Alt+C ©, Ctrl+Alt+R ®, Ctrl+Alt+T ™, Ctrl+Alt+. …
      'Mod-Alt-c': () => e.commands.insertContent('©'),
      'Mod-Alt-r': () => e.commands.insertContent('®'),
      'Mod-Alt-t': () => e.commands.insertContent('™'),
      'Mod-Alt-.': () => e.commands.insertContent('…'),
      // Alt+Shift+D / T: chèn ngày / giờ hiện tại.
      'Alt-Shift-d': () => e.commands.insertContent(nowText('date')),
      'Alt-Shift-t': () => e.commands.insertContent(nowText('time')),
      // Phím mặc định của TipTap không có (hoặc khác nghĩa) trong Word: chặn lại.
      'Mod-,': () => true,
      'Mod-.': () => true,
      'Mod-Shift-s': () => true,
      'Mod-Shift-e': () => true,
      'Mod-Shift-r': () => true,
      'Mod-Shift-j': () => true,
      'Mod-Shift-7': () => true,
      'Mod-Shift-8': () => true,
      'Mod-Alt-0': () => true,
      'Mod-Alt-4': () => true,
      'Mod-Alt-5': () => true,
      'Mod-Alt-6': () => true,
    };
  },
});

/** Ctrl+T / Ctrl+Shift+T của Word: dời lề trái một nấc tab, giữ dòng đầu tại chỗ (thụt treo). */
function hanging(e: Editor, dir: 1 | -1) {
  const a = e.state.selection.$from.parent.attrs;
  const left = Number(a.indentLeft) || 0;
  const firstAbs = left + (Number(a.indentFirst) || 0); // vị trí dòng đầu
  const nextLeft = Math.max(0, Math.round((left + dir * 1.27) * 100) / 100);
  if (nextLeft === left) return true;
  return e.chain().focus().setParagraphFormat({ indentLeft: nextLeft, indentFirst: Math.round((firstAbs - nextLeft) * 100) / 100 }).run();
}

/** Ngày / giờ hiện tại theo ngôn ngữ giao diện (Alt+Shift+D / Alt+Shift+T). */
function nowText(kind: 'date' | 'time') {
  const d = new Date();
  const vi = document.documentElement.lang !== 'en';
  const p = (n: number) => String(n).padStart(2, '0');
  if (kind === 'time') return vi ? `${p(d.getHours())}:${p(d.getMinutes())}` : d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return vi ? `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}` : `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`;
}

export function buildExtensions(layout: PageLayout, tabConfig: TabConfig) {  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      // Word không có "con trỏ khe" nằm ngang giữa các khối (vd. trước bảng ở đầu tài liệu):
      // thay bằng Enter ở đầu ô đầu tiên để chèn đoạn phía trên bảng (WordFontKeys) và luôn có đoạn sau bảng cuối (trailingNode).
      gapcursor: false,
      link: { openOnClick: false, autolink: true, defaultProtocol: 'https' },
    }),
    TextStyleKit.configure({ lineHeight: false, backgroundColor: false }),
    TextGradient,
    TextFx,
    WordFontKeys,
    AutoCorrect,
    HeadingNumberingView,
    Highlight.configure({ multicolor: true }),
    TextAlign.configure({ types: ['heading', 'paragraph'], alignments: ['left', 'center', 'right', 'justify'] }),
    Subscript,
    Superscript,
    TableKit.configure({ table: { resizable: true, cellMinWidth: 24 }, tableCell: false, tableHeader: false }),
    DocTableCell,
    DocTableHeader,
    TableFit,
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
