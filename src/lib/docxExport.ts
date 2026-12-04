// Chuyển nội dung trình soạn thảo (JSON của ProseMirror) sang tệp .docx.
import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  Footer,
  Header,
  HeadingLevel,
  NumberFormat,
  PageNumber,
  ImageRun,
  LevelFormat,
  LevelSuffix,
  LineRuleType,
  Packer,
  PageBreak,
  PageOrientation,
  Paragraph,
  ShadingType,
  Tab,
  Table,
  TableCell,
  TableRow,
  LeaderType,
  TabStopType,
  TextRun,
  UnderlineType,
  TextWrappingType,
  TextWrappingSide,
  HorizontalPositionAlign,
  HorizontalPositionRelativeFrom,
  VerticalPositionRelativeFrom,
  VerticalPositionAlign,
  VerticalAlignSection,
  WidthType,
} from 'docx';
import type { JSONContent } from '@tiptap/react';
import { DEFAULT_FONT, DEFAULT_SIZE } from '../editor/format';
import { parseFx, type UnderlineStyle } from '../editor/fontFx';
import { familyLevels, headingLevels, inheritsFamily, type HeadingNumberingAttr } from '../editor/lists';
import { CM, layoutMargins, pageSizeCm, type PageSettings } from './page';
import type { ParaDefaults } from './paraDefaults';
import { getOptions } from './options';
import type { HFKey, HeaderFooterAttr, NumFmt } from '../editor/headerFooter';

const NUM_FORMAT_DOCX: Record<NumFmt, (typeof NumberFormat)[keyof typeof NumberFormat]> = {
  decimal: NumberFormat.DECIMAL,
  dash: NumberFormat.NUMBER_IN_DASH,
  lowerRoman: NumberFormat.LOWER_ROMAN,
  upperRoman: NumberFormat.UPPER_ROMAN,
  lowerLetter: NumberFormat.LOWER_LETTER,
  upperLetter: NumberFormat.UPPER_LETTER,
};

const TWIP_PER_CM = 566.929;
const twip = (cm: number) => Math.round(cm * TWIP_PER_CM);

type Block = Paragraph | Table;
type Inline = TextRun | ExternalHyperlink | ImageRun;
interface Img {
  data: Uint8Array;
  w: number;
  h: number;
}
interface Ctx {
  images: Map<string, Img>;
  contentWidthPx: number;
  instance: number;
  /** Định nghĩa đánh số đã tạo (khoá → cấu hình). */
  numbering: Map<string, { reference: string; levels: any[] }>;
  headingNumbering: HeadingNumberingAttr | null;
}

const ALIGN: Record<string, (typeof AlignmentType)[keyof typeof AlignmentType]> = {
  left: AlignmentType.LEFT,
  center: AlignmentType.CENTER,
  right: AlignmentType.RIGHT,
  justify: AlignmentType.JUSTIFIED,
};

let colorCtx: CanvasRenderingContext2D | null = null;
/** Chuẩn hoá mọi kiểu màu CSS thành RRGGBB. */
function hex(color?: string | null): string | undefined {
  if (!color) return undefined;
  colorCtx ??= document.createElement('canvas').getContext('2d');
  if (!colorCtx) return undefined;
  colorCtx.fillStyle = '#000000';
  colorCtx.fillStyle = color;
  const v = colorCtx.fillStyle;
  if (v.startsWith('#')) return v.slice(1).toUpperCase();
  const m = v.match(/\d+(\.\d+)?/g);
  if (!m) return undefined;
  return m
    .slice(0, 3)
    .map((n) => Math.round(Number(n)).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

/** Độ sáng (0–1) của một màu CSS. */
function lightness(color?: string | null): number | null {
  const h = hex(color);
  if (!h) return null;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  return 0.299 * r + 0.587 * g + 0.114 * b;
}
const isLight = (color?: string | null) => (lightness(color) ?? 0) > 0.8;
/** Màu đậm nhất trong một dải chuyển màu CSS. */
function darkestStop(gradient: string): string | undefined {
  const stops = gradient.match(/#[0-9a-f]{3,8}|rgba?\([^)]+\)/gi) ?? [];
  let best: string | undefined;
  let min = 2;
  for (const s of stops) {
    const l = lightness(s);
    if (l != null && l < min) {
      min = l;
      best = hex(s);
    }
  }
  return best;
}

const parsePt = (v?: string | null) => {
  if (!v) return undefined;
  const n = parseFloat(v);
  if (Number.isNaN(n)) return undefined;
  return v.endsWith('px') ? n * 0.75 : n;
};

function textRuns(text: string, opts: Record<string, unknown>) {
  const parts = text.split('\t');
  const children: (string | Tab)[] = [];
  parts.forEach((p, i) => {
    if (i > 0) children.push(new Tab());
    if (p) children.push(p);
  });
  return new TextRun({ ...opts, children });
}

function inlines(nodes: JSONContent[] | undefined, ctx: Ctx, base: Record<string, unknown> = {}): Inline[] {
  const out: Inline[] = [];
  for (const n of nodes ?? []) {
    if (n.type === 'hardBreak') {
      out.push(new TextRun({ break: 1 }));
      continue;
    }
    if (n.type === 'image') {
      const run = imageRun(n, ctx);
      if (run) out.push(run);
      continue;
    }
    // Trường số trang / tổng số trang trong đầu trang, chân trang → trường PAGE / NUMPAGES của Word.
    if (n.type === 'pageField') {
      out.push(new TextRun({ ...base, children: [n.attrs?.kind === 'pages' ? PageNumber.TOTAL_PAGES : PageNumber.CURRENT] }));
      continue;
    }
    if (n.type !== 'text' || !n.text) continue;
    const o: Record<string, any> = { ...base };
    let href: string | undefined;
    for (const m of n.marks ?? []) {
      const a = m.attrs ?? {};
      switch (m.type) {
        case 'bold':
          o.bold = true;
          break;
        case 'italic':
          o.italics = true;
          break;
        case 'underline':
          o.underline = {};
          break;
        case 'strike':
          o.strike = true;
          break;
        case 'subscript':
          o.subScript = true;
          break;
        case 'superscript':
          o.superScript = true;
          break;
        case 'code':
          o.font = 'Consolas';
          o.shading = { type: ShadingType.CLEAR, fill: 'F2F2F2', color: 'auto' };
          break;
        case 'highlight':
          o.shading = { type: ShadingType.CLEAR, fill: hex(a.color) ?? 'FFFF00', color: 'auto' };
          break;
        case 'link':
          href = a.href;
          break;
        case 'textStyle': {
          if (a.color) o.color = hex(a.color);
          if (a.fontFamily) o.font = String(a.fontFamily).split(',')[0].replace(/["']/g, '').trim();
          const pt = parsePt(a.fontSize);
          if (pt) o.size = Math.round(pt * 2);
          const fx = parseFx(a.fx);
          if (fx) {
            if (fx.u) o.underline = { type: UNDERLINE_TYPE[fx.u], ...(fx.uc ? { color: hex(fx.uc) } : {}) };
            if (fx.dstrike) o.doubleStrike = true;
            if (fx.caps === 'small') o.smallCaps = true;
            if (fx.caps === 'all') o.allCaps = true;
            if (fx.hidden) o.vanish = true;
            if (fx.sp) o.characterSpacing = Math.round(fx.sp * 20); // twip
            if (fx.pos) o.position = `${fx.pos}pt`;
            if (fx.kern) o.kern = Math.round(fx.kern * 2); // nửa pt
            // Viền / bóng / phát sáng chưa ghi được vào .docx: chữ sáng có viền (vd. "Trắng, viền xanh")
            // lấy màu viền để không bị tàng hình trên nền trắng khi mở bằng Word.
            if (fx.ol && isLight(a.color)) o.color = hex(fx.ol.c);
          }
          // Chữ chuyển màu: giữ màu đậm nhất của dải màu.
          if (!a.color && a.gradient) o.color = darkestStop(String(a.gradient)) ?? o.color;
          break;
        }
      }
    }
    if (href) {
      out.push(new ExternalHyperlink({ link: href, children: [textRuns(n.text, { ...o, style: 'Hyperlink' })] }));
    } else out.push(textRuns(n.text, o));
  }
  return out;
}

const EMU_PX = 9525;
const EMU_CM = 360000;
const WRAP_TYPE: Record<string, (typeof TextWrappingType)[keyof typeof TextWrappingType]> = {
  square: TextWrappingType.SQUARE,
  tight: TextWrappingType.TIGHT,
  through: TextWrappingType.THROUGH,
  topBottom: TextWrappingType.TOP_AND_BOTTOM,
  behind: TextWrappingType.NONE,
  front: TextWrappingType.NONE,
};
const WRAP_SIDE: Record<string, (typeof TextWrappingSide)[keyof typeof TextWrappingSide]> = {
  both: TextWrappingSide.BOTH_SIDES,
  left: TextWrappingSide.LEFT,
  right: TextWrappingSide.RIGHT,
  largest: TextWrappingSide.LARGEST,
};

function imageRun(n: JSONContent, ctx: Ctx): ImageRun | null {
  const a = n.attrs ?? {};
  const img = ctx.images.get(imageKey(a.src, a.crop));
  if (!img) return null;
  let w = Math.min(img.w, ctx.contentWidthPx);
  const width = a.width as string | null;
  if (width) {
    const v = parseFloat(width);
    if (width.endsWith('%')) w = (ctx.contentWidthPx * v) / 100;
    else if (!Number.isNaN(v)) w = v;
  }
  const hv = parseFloat(a.height ?? '');
  const h = Number.isFinite(hv) ? hv : (img.h / img.w) * w;
  const transformation: Record<string, unknown> = { width: Math.round(w), height: Math.round(h) };
  if (a.rotate) transformation.rotation = a.rotate;
  if (a.flipH || a.flipV) transformation.flip = { horizontal: !!a.flipH, vertical: !!a.flipV };
  const wrap = (a.wrap as string) ?? 'inline';
  const altText = a.alt ? { name: 'Picture', title: a.alt, description: a.alt } : undefined;
  if (wrap === 'inline') return new ImageRun({ type: 'png', data: img.data, transformation: transformation as any, ...(altText ? { altText } : {}) });

  // Ảnh nổi: neo vào đoạn văn chứa nó (Word: "Di chuyển cùng văn bản") hoặc cố định theo trang.
  const d = (a.dist as { t: number; b: number; l: number; r: number } | null) ?? { t: 0, b: 0, l: 0.32, r: 0.32 };
  // Ảnh đặt theo toạ độ: Sau / Trước chữ, hoặc Hình vuông / Khít / Xuyên qua với chữ cả hai bên.
  const absolute = wrap === 'behind' || wrap === 'front' || ((wrap === 'square' || wrap === 'tight' || wrap === 'through') && (a.side ?? 'both') === 'both');
  const fixed = absolute && a.pos === 'fixed';
  const align = a.align === 'right' ? HorizontalPositionAlign.RIGHT : a.align === 'left' ? HorizontalPositionAlign.LEFT : HorizontalPositionAlign.CENTER;
  const floatRight = a.side === 'left' || (a.side !== 'right' && a.align === 'right');
  // Cài đặt "Bố trí ▸ Vị trí" (nếu có) ghi đúng như Word: căn / tuyệt đối theo Lề, Trang, Cột, Đoạn văn...
  const L = a.layout as {
    h: { mode: string; align: string; book: string; bookRel: string; value: number; rel: string };
    v: { mode: string; align: string; value: number; rel: string };
    lockAnchor: boolean;
    allowOverlap: boolean;
  } | null;
  const HREL: Record<string, (typeof HorizontalPositionRelativeFrom)[keyof typeof HorizontalPositionRelativeFrom]> = {
    margin: HorizontalPositionRelativeFrom.MARGIN, page: HorizontalPositionRelativeFrom.PAGE, column: HorizontalPositionRelativeFrom.COLUMN,
    character: HorizontalPositionRelativeFrom.CHARACTER, leftMargin: HorizontalPositionRelativeFrom.LEFT_MARGIN, rightMargin: HorizontalPositionRelativeFrom.RIGHT_MARGIN,
    insideMargin: HorizontalPositionRelativeFrom.INSIDE_MARGIN, outsideMargin: HorizontalPositionRelativeFrom.OUTSIDE_MARGIN,
  };
  const VREL: Record<string, (typeof VerticalPositionRelativeFrom)[keyof typeof VerticalPositionRelativeFrom]> = {
    margin: VerticalPositionRelativeFrom.MARGIN, page: VerticalPositionRelativeFrom.PAGE, paragraph: VerticalPositionRelativeFrom.PARAGRAPH, line: VerticalPositionRelativeFrom.LINE,
    topMargin: VerticalPositionRelativeFrom.TOP_MARGIN, bottomMargin: VerticalPositionRelativeFrom.BOTTOM_MARGIN,
    insideMargin: VerticalPositionRelativeFrom.INSIDE_MARGIN, outsideMargin: VerticalPositionRelativeFrom.OUTSIDE_MARGIN,
  };
  const HALIGN: Record<string, (typeof HorizontalPositionAlign)[keyof typeof HorizontalPositionAlign]> = {
    left: HorizontalPositionAlign.LEFT, center: HorizontalPositionAlign.CENTER, right: HorizontalPositionAlign.RIGHT, inside: HorizontalPositionAlign.INSIDE, outside: HorizontalPositionAlign.OUTSIDE,
  };
  const VALIGN: Record<string, (typeof VerticalPositionAlign)[keyof typeof VerticalPositionAlign]> = {
    top: VerticalPositionAlign.TOP, center: VerticalPositionAlign.CENTER, bottom: VerticalPositionAlign.BOTTOM, inside: VerticalPositionAlign.INSIDE, outside: VerticalPositionAlign.OUTSIDE,
  };
  const layoutH =
    L && L.h.mode === 'align' ? { relative: HREL[L.h.rel] ?? HorizontalPositionRelativeFrom.MARGIN, align: HALIGN[L.h.align] }
    : L && L.h.mode === 'book' ? { relative: L.h.bookRel === 'page' ? HorizontalPositionRelativeFrom.PAGE : HorizontalPositionRelativeFrom.MARGIN, align: HALIGN[L.h.book] }
    : L && L.h.mode === 'abs' ? { relative: HREL[L.h.rel] ?? HorizontalPositionRelativeFrom.COLUMN, offset: Math.round(L.h.value * EMU_CM) }
    : null;
  const layoutV =
    L && L.v.mode === 'align' ? { relative: VREL[L.v.rel] ?? VerticalPositionRelativeFrom.PAGE, align: VALIGN[L.v.align] }
    : L && L.v.mode === 'abs' ? { relative: VREL[L.v.rel] ?? VerticalPositionRelativeFrom.PARAGRAPH, offset: Math.round(L.v.value * EMU_CM) }
    : null;
  const floating: Record<string, unknown> = {
    horizontalPosition: absolute
      ? { relative: fixed ? HorizontalPositionRelativeFrom.MARGIN : HorizontalPositionRelativeFrom.COLUMN, offset: Math.round((a.x ?? 0) * EMU_PX) }
      : { relative: HorizontalPositionRelativeFrom.COLUMN, align: wrap === 'topBottom' ? align : floatRight ? HorizontalPositionAlign.RIGHT : HorizontalPositionAlign.LEFT },
    verticalPosition: absolute
      ? { relative: fixed ? VerticalPositionRelativeFrom.MARGIN : VerticalPositionRelativeFrom.PARAGRAPH, offset: Math.round((a.y ?? 0) * EMU_PX) }
      : { relative: VerticalPositionRelativeFrom.PARAGRAPH, offset: 0 },
    wrap: {
      type: WRAP_TYPE[wrap] ?? TextWrappingType.SQUARE,
      ...(wrap === 'square' || wrap === 'tight' || wrap === 'through' ? { side: WRAP_SIDE[a.side as string] ?? TextWrappingSide.BOTH_SIDES } : {}),
    },
    margins: { top: Math.round(d.t * EMU_CM), bottom: Math.round(d.b * EMU_CM), left: Math.round(d.l * EMU_CM), right: Math.round(d.r * EMU_CM) },
    behindDocument: wrap === 'behind',
    allowOverlap: L ? L.allowOverlap : true,
    lockAnchor: L ? L.lockAnchor : false,
  };
  if (layoutH) floating.horizontalPosition = layoutH;
  if (layoutV) floating.verticalPosition = layoutV;
  return new ImageRun({ type: 'png', data: img.data, transformation: transformation as any, floating: floating as any, ...(altText ? { altText } : {}) });
}

function paragraphProps(attrs: Record<string, any> = {}) {
  const p: Record<string, any> = {};
  if (attrs.textAlign && ALIGN[attrs.textAlign]) p.alignment = ALIGN[attrs.textAlign];
  const spacing: Record<string, any> = {};
  if ((attrs.lineRule === 'exact' || attrs.lineRule === 'atLeast') && attrs.linePt) {
    spacing.line = Math.round(attrs.linePt * 20);
    spacing.lineRule = attrs.lineRule === 'exact' ? LineRuleType.EXACT : LineRuleType.AT_LEAST;
  } else if (attrs.lineHeight) {
    spacing.line = Math.round(parseFloat(attrs.lineHeight) * 240);
    spacing.lineRule = LineRuleType.AUTO;
  }
  if (attrs.spaceBefore != null) spacing.before = Math.round(attrs.spaceBefore * 20);
  if (attrs.spaceAfter != null) spacing.after = Math.round(attrs.spaceAfter * 20);
  if (Object.keys(spacing).length) p.spacing = spacing;
  const indent: Record<string, number> = {};
  if (attrs.indentLeft) indent.left = twip(attrs.indentLeft);
  if (attrs.indentRight) indent.right = twip(attrs.indentRight);
  // 0 đặt trực tiếp: ghi đè thụt đầu dòng mặc định của tài liệu.
  if (attrs.indentFirst === 0) indent.firstLine = 0;
  if (attrs.indentFirst > 0) indent.firstLine = twip(attrs.indentFirst);
  if (attrs.indentFirst < 0) indent.hanging = twip(-attrs.indentFirst);
  if (Object.keys(indent).length) p.indent = indent;
  if (attrs.contextual) p.contextualSpacing = true;
  if (attrs.keepNext) p.keepNext = true;
  if (attrs.keepLines) p.keepLines = true;
  if (attrs.pageBreakBefore) p.pageBreakBefore = true;
  if (attrs.widowControl === false) p.widowControl = false;
  if (attrs.outlineLevel) p.outlineLevel = attrs.outlineLevel - 1;
  // Tab stop (vị trí tính từ lề trái trang, giống Word).
  if (Array.isArray(attrs.tabs) && attrs.tabs.length) {
    const type = { left: TabStopType.LEFT, center: TabStopType.CENTER, right: TabStopType.RIGHT, decimal: TabStopType.DECIMAL, bar: TabStopType.BAR } as const;
    const leader = { none: LeaderType.NONE, dot: LeaderType.DOT, dash: LeaderType.HYPHEN, underline: LeaderType.UNDERSCORE } as const;
    p.tabStops = (attrs.tabs as { pos: number; align: keyof typeof type; leader: keyof typeof leader }[]).map((s) => ({
      type: type[s.align] ?? TabStopType.LEFT,
      position: twip(s.pos),
      ...(s.leader && s.leader !== 'none' ? { leader: leader[s.leader] } : {}),
    }));
  }
  if (attrs.shading) p.shading = { type: ShadingType.CLEAR, fill: hex(attrs.shading), color: 'auto' };
  if (attrs.border) {
    const line = { style: BorderStyle.SINGLE, size: 6, color: 'auto', space: 1 };
    const b = attrs.border as string;
    const border: Record<string, typeof line> = {};
    if (b === 'box' || b === 'top' || b === 'topbottom') border.top = line;
    if (b === 'box' || b === 'bottom' || b === 'topbottom') border.bottom = line;
    if (b === 'box') {
      border.left = line;
      border.right = line;
    }
    p.border = border;
  }
  const style = {
    title: 'Title',
    subtitle: 'Subtitle',
    quote: 'Quote',
    'intense-quote': 'IntenseQuote',
    'list-paragraph': 'ListParagraph',
    'no-spacing': 'NoSpacing',
  }[
    attrs.styleName as string
  ];
  if (style) p.style = style;
  return p;
}

const LEVEL_FORMAT: Record<string, (typeof LevelFormat)[keyof typeof LevelFormat]> = {
  decimal: LevelFormat.DECIMAL,
  'upper-roman': LevelFormat.UPPER_ROMAN,
  'lower-roman': LevelFormat.LOWER_ROMAN,
  'upper-alpha': LevelFormat.UPPER_LETTER,
  'lower-alpha': LevelFormat.LOWER_LETTER,
  'decimal-leading-zero': LevelFormat.DECIMAL_ZERO,
  bullet: LevelFormat.BULLET,
};
const escPct = (s: string) => s.replace(/%/g, '%%');
const UNDERLINE_TYPE: Record<UnderlineStyle, (typeof UnderlineType)[keyof typeof UnderlineType]> = {
  single: UnderlineType.SINGLE,
  double: UnderlineType.DOUBLE,
  thick: UnderlineType.THICK,
  dotted: UnderlineType.DOTTED,
  dashed: UnderlineType.DASH,
  wave: UnderlineType.WAVE,
};

/**
 * Tạo (hoặc dùng lại) định nghĩa đánh số cho một danh sách bắt đầu ở cấp `base`:
 * cấp base + r lấy định dạng familyLevels[r] — giống cách doc.css vẽ danh sách con mặc định.
 */
function listReference(ctx: Ctx, type: string, attrs: Record<string, any>, base: number) {
  const fam = familyLevels(type, attrs);
  const start = type === 'orderedList' ? Math.max(0, Number(attrs.start ?? 1)) : 1;
  const key = JSON.stringify([fam, base, start]);
  let ref = ctx.numbering.get(key)?.reference;
  if (ref) return ref;
  ref = `list-${ctx.numbering.size + 1}`;
  const levels = Array.from({ length: 9 }, (_, l) => {
    const r = l - base;
    const d = r >= 0 ? fam[r] : fam[0];
    const text =
      d.style === 'bullet'
        ? d.pre
        : d.legal
          ? Array.from({ length: Math.max(1, r + 1) }, (_, i) => `%${base + i + 1}`).join('.') + '.'
          : `${escPct(d.pre)}%${l + 1}${escPct(d.suf)}`;
    return {
      level: l,
      format: LEVEL_FORMAT[d.style] ?? LevelFormat.DECIMAL,
      text,
      start: l === base ? start : 1,
      alignment: AlignmentType.LEFT,
      style: { paragraph: { indent: { left: 720 * (l + 1), hanging: 360 + (d.legal ? 180 * Math.min(Math.max(r, 0), 3) : 0) } } },
    };
  });
  ctx.numbering.set(key, { reference: ref, levels });
  return ref;
}

/** Định nghĩa đánh số đầu đề (cấp 1-3 gắn với Heading 1-3). */
function headingNumberingConfig(h: HeadingNumberingAttr) {
  const defs = headingLevels(h);
  const texts: Record<HeadingNumberingAttr['style'], string[]> = {
    article: [`${escPct(h.article ? h.article + ' ' : '')}%1.`, `${escPct(h.section ? h.section + ' ' : '')}%1.%2`, '(%3)'],
    numbered: ['%1', '%1.%2', '%1.%2.%3'],
    outline: ['%1.', '%2.', '%3.'],
    chapter: [`${escPct(h.chapter ? h.chapter + ' ' : '')}%1`, '', ''],
  };
  return {
    reference: 'heading-numbering',
    levels: Array.from({ length: 3 }, (_, l) => ({
      level: l,
      format: LEVEL_FORMAT[defs[l].style],
      text: texts[h.style][l],
      // "Mục 1.01": số của Điều (La Mã) ghi dạng thập phân như Word.
      isLegalNumberingStyle: h.style === 'article' && l === 1,
      suffix: LevelSuffix.SPACE,
      alignment: AlignmentType.LEFT,
      style: { paragraph: { indent: { left: 0, hanging: 0 } } },
    })),
  };
}
interface ListCtx {
  type: string;
  reference: string;
  level: number;
  instance: number;
}

function blocks(nodes: JSONContent[] | undefined, ctx: Ctx, list?: ListCtx, extra: Record<string, any> = {}): Block[] {
  const out: Block[] = [];
  for (const n of nodes ?? []) {
    const attrs = n.attrs ?? {};
    switch (n.type) {
      case 'paragraph':
        out.push(new Paragraph({ ...paragraphProps(attrs), ...extra, children: inlines(n.content, ctx) }));
        break;
      case 'heading': {
        const level = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3][(attrs.level ?? 1) - 1];
        const hnum = ctx.headingNumbering && !list ? { numbering: { reference: 'heading-numbering', level: (attrs.level ?? 1) - 1 } } : {};
        out.push(new Paragraph({ ...paragraphProps(attrs), ...extra, ...hnum, heading: level, children: inlines(n.content, ctx) }));
        break;
      }
      case 'bulletList':
      case 'orderedList': {
        const level = list ? list.level + 1 : 0;
        // Danh sách con không có định dạng riêng đi theo họ của danh sách cha (như doc.css).
        const inherit = list && list.type === n.type && inheritsFamily(attrs);
        const reference = inherit ? list.reference : listReference(ctx, n.type, attrs, level);
        const instance = inherit ? list.instance : ++ctx.instance;
        for (const item of n.content ?? []) {
          let first = true;
          for (const child of item.content ?? []) {
            if (child.type === 'paragraph' || child.type === 'heading') {
              const numbering = first ? { reference, level, instance } : undefined;
              const indent = first ? undefined : { left: 720 * (level + 1) };
              out.push(
                new Paragraph({
                  ...paragraphProps(child.attrs),
                  ...(numbering ? { numbering } : { indent }),
                  children: inlines(child.content, ctx),
                }),
              );
              first = false;
            } else out.push(...blocks([child], ctx, { reference, level, instance, type: n.type }));
          }
        }
        break;
      }
      case 'blockquote':
        out.push(
          ...blocks(n.content, ctx, list, {
            indent: { left: 567 },
            border: { left: { style: BorderStyle.SINGLE, size: 18, color: 'BFBFBF', space: 8 } },
          }),
        );
        break;
      case 'codeBlock': {
        const text = (n.content ?? []).map((c) => c.text ?? '').join('');
        for (const line of text.split('\n')) {
          out.push(
            new Paragraph({
              spacing: { after: 0, line: 240 },
              shading: { type: ShadingType.CLEAR, fill: 'F4F4F4', color: 'auto' },
              children: [textRuns(line, { font: 'Consolas', size: 20 })],
            }),
          );
        }
        break;
      }
      case 'horizontalRule':
        out.push(
          new Paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: 'auto', space: 1 } }, children: [] }),
        );
        break;
      case 'pageBreak':
        out.push(new Paragraph({ children: [new PageBreak()] }));
        break;
      case 'image': {
        const run = imageRun(n, ctx);
        if (run) {
          const align = { left: AlignmentType.LEFT, right: AlignmentType.RIGHT }[attrs.align as string] ?? AlignmentType.CENTER;
          out.push(new Paragraph({ alignment: align, children: [run] }));
        }
        break;
      }
      case 'table':
        out.push(table(n, ctx));
        break;
      default:
        if (n.content) out.push(...blocks(n.content, ctx, list, extra));
    }
  }
  return out;
}

function table(n: JSONContent, ctx: Ctx): Table {
  const border = { style: BorderStyle.SINGLE, size: 4, color: '000000' };
  const rows = (n.content ?? []).map((row) => {
    const isHeader = (row.content ?? []).every((c) => c.type === 'tableHeader');
    return new TableRow({
      ...(isHeader ? { tableHeader: true } : {}),
      children: (row.content ?? []).map((cell) => {
        const a = cell.attrs ?? {};
        let children = blocks(cell.content, ctx);
        if (!children.length) children = [new Paragraph({ children: [] })];
        if (cell.type === 'tableHeader') {
          // Ô tiêu đề: in đậm như trên màn hình.
          children = blocks(
            (cell.content ?? []).map((p) => ({
              ...p,
              content: (p.content ?? []).map((t) => ({ ...t, marks: [...(t.marks ?? []), { type: 'bold' }] })),
            })),
            ctx,
          );
          if (!children.length) children = [new Paragraph({ children: [] })];
        }
        const bg = hex(a.backgroundColor) ?? (cell.type === 'tableHeader' ? 'F2F2F2' : undefined);
        return new TableCell({
          children: children as Paragraph[],
          columnSpan: a.colspan > 1 ? a.colspan : undefined,
          rowSpan: a.rowspan > 1 ? a.rowspan : undefined,
          shading: bg ? { type: ShadingType.CLEAR, fill: bg, color: 'auto' } : undefined,
          margins: { left: 108, right: 108, top: 40, bottom: 40 },
        });
      }),
    });
  });
  const indentCm = Number(n.attrs?.indent) || 0;
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    ...(indentCm ? { indent: { size: Math.round(indentCm * 567), type: WidthType.DXA } } : {}),
    borders: { top: border, bottom: border, left: border, right: border, insideHorizontal: border, insideVertical: border },
    rows,
  });
}

/** Tải mọi ảnh trong tài liệu và chuyển sang PNG (docx cần dữ liệu nhị phân + kích thước). */
type Crop = { t: number; r: number; b: number; l: number } | null | undefined;
/** Khoá ảnh trong bộ đệm: ảnh đã cắt (Crop) được cắt sẵn thành ảnh riêng. */
const imageKey = (src: string, crop: Crop) => (crop && (crop.t || crop.r || crop.b || crop.l) ? `${src}#${crop.t},${crop.r},${crop.b},${crop.l}` : src);

async function loadImages(doc: JSONContent) {
  const wanted = new Map<string, { src: string; crop: Crop }>();
  const walk = (n: JSONContent) => {
    if (n.type === 'image' && n.attrs?.src) wanted.set(imageKey(n.attrs.src, n.attrs.crop), { src: n.attrs.src, crop: n.attrs.crop });
    n.content?.forEach(walk);
  };
  walk(doc);
  const images = new Map<string, Img>();
  await Promise.all(
    [...wanted].map(async ([key, { src, crop }]) => {
      try {
        const el = new window.Image();
        el.src = src;
        await el.decode();
        const k = crop ?? { t: 0, r: 0, b: 0, l: 0 };
        const nw = el.naturalWidth || 1;
        const nh = el.naturalHeight || 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(nw * (1 - k.l - k.r)));
        canvas.height = Math.max(1, Math.round(nh * (1 - k.t - k.b)));
        canvas.getContext('2d')!.drawImage(el, nw * k.l, nh * k.t, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
        if (!blob) return;
        images.set(key, { data: new Uint8Array(await blob.arrayBuffer()), w: canvas.width, h: canvas.height });
      } catch {
        /* bỏ qua ảnh hỏng */
      }
    }),
  );
  return images;
}

/** Thuộc tính đoạn mặc định (kiểu Normal) của tệp Word. */
function defaultParagraph(d: ParaDefaults | null) {
  if (!d) return { spacing: { after: 160, line: 276, lineRule: LineRuleType.AUTO } };
  const props = paragraphProps({ ...d });
  if (!props.spacing?.line) props.spacing = { ...props.spacing, line: 276, lineRule: LineRuleType.AUTO };
  return props;
}

export async function exportDocx(doc: JSONContent, page: PageSettings, title: string, paraDefaults: ParaDefaults | null = null): Promise<Uint8Array> {
  const paper = pageSizeCm({ ...page, orientation: 'portrait' });
  const size = pageSizeCm(page);
  const ctx: Ctx = {
    images: await loadImages(doc),
    contentWidthPx: (size.w - layoutMargins(page).left - layoutMargins(page).right) * CM,
    instance: 0,
    numbering: new Map(),
    headingNumbering: (doc.attrs?.headingNumbering as HeadingNumberingAttr | null) ?? null,
  };
  const children = blocks(doc.content, ctx);

  // Đầu trang / chân trang (Chèn ▸ Đầu trang & Chân trang): phần chung + phần trang đầu (khi "Trang đầu khác").
  const hf = (doc.attrs?.headerFooter as HeaderFooterAttr | null) ?? {};
  const hfSection = (kind: 'header' | 'footer') => {
    const make = (key: HFKey) => {
      const json = hf[key]?.json;
      if (!json?.content?.length) return undefined;
      const kids = blocks(json.content, ctx);
      return kind === 'header' ? new Header({ children: kids }) : new Footer({ children: kids });
    };
    const def = make(kind);
    const first = page.diffFirst ? make(kind === 'header' ? 'firstHeader' : 'firstFooter') ?? (kind === 'header' ? new Header({ children: [] }) : new Footer({ children: [] })) : undefined;
    if (!def && !first) return undefined;
    return { default: def, first };
  };

  const d = new Document({
    title,
    // Tác giả = Tên người dùng trong Tùy chọn ▸ Chung.
    creator: getOptions().userName.trim() || 'OfficeStudio Writer',
    lastModifiedBy: getOptions().userName.trim() || undefined,
    evenAndOddHeaderAndFooters: !!page.diffOddEven,
    numbering: {
      config: [...ctx.numbering.values(), ...(ctx.headingNumbering ? [headingNumberingConfig(ctx.headingNumbering)] : [])],
    },
    styles: {
      default: {
        document: {
          run: { font: paraDefaults?.fontFamily || DEFAULT_FONT, size: Math.round((paraDefaults?.fontSize || DEFAULT_SIZE) * 2) },
          paragraph: defaultParagraph(paraDefaults),
        },
        heading1: { run: { size: 36, color: '1D4F91', bold: true }, paragraph: { spacing: { before: 360, after: 120 } } },
        heading2: { run: { size: 30, color: '1D4F91', bold: true }, paragraph: { spacing: { before: 240, after: 80 } } },
        heading3: { run: { size: 26, color: '173E72', bold: true }, paragraph: { spacing: { before: 200, after: 60 } } },
        title: { run: { size: 56, font: 'Calibri Light' }, paragraph: { spacing: { after: 80, line: 240 } } },
        hyperlink: { run: { color: '0563C1', underline: {} } },
      },
      paragraphStyles: [
        { id: 'Subtitle', name: 'Subtitle', basedOn: 'Normal', next: 'Normal', run: { color: '5A5A5A', characterSpacing: 15 } },
        {
          id: 'Quote',
          name: 'Quote',
          basedOn: 'Normal',
          next: 'Normal',
          run: { italics: true, color: '404040' },
          paragraph: { alignment: AlignmentType.CENTER, indent: { left: 864, right: 864 }, spacing: { before: 200, after: 160 } },
        },
        { id: 'NoSpacing', name: 'No Spacing', basedOn: 'Normal', paragraph: { spacing: { after: 0, line: 240 } } },
        {
          id: 'IntenseQuote',
          name: 'Intense Quote',
          basedOn: 'Normal',
          next: 'Normal',
          run: { italics: true, color: '4472C4' },
          paragraph: {
            alignment: AlignmentType.CENTER,
            indent: { left: 864, right: 864 },
            spacing: { before: 360, after: 360 },
            border: {
              top: { style: BorderStyle.SINGLE, size: 4, color: '4472C4', space: 10 },
              bottom: { style: BorderStyle.SINGLE, size: 4, color: '4472C4', space: 10 },
            },
          },
        },
        { id: 'ListParagraph', name: 'List Paragraph', basedOn: 'Normal', paragraph: { indent: { left: 720 }, contextualSpacing: true } },
      ],
    },
    sections: [
      {
        properties: {
          page: {
            size: {
              width: twip(paper.w),
              height: twip(paper.h),
              orientation: page.orientation === 'landscape' ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
            },
            // Word tự cộng gáy sách (gutter) vào lề nên ghi lề gốc + gutter riêng.
            margin: {
              top: twip(page.margins.top),
              right: twip(page.margins.right),
              bottom: twip(page.margins.bottom),
              left: twip(page.margins.left),
              header: twip(page.headerDist ?? 1.27),
              footer: twip(page.footerDist ?? 1.27),
              gutter: twip(page.gutter ?? 0),
            },
            // Định dạng số trang / bắt đầu từ (Chèn ▸ Số trang ▸ Định dạng Số trang).
            ...(hf.numFormat || (hf.numStart != null && hf.numStart !== 1)
              ? { pageNumbers: { start: hf.numStart ?? 1, formatType: NUM_FORMAT_DOCX[hf.numFormat ?? 'decimal'] } }
              : {}),
          },
          titlePage: !!page.diffFirst,
          ...(page.vAlign && page.vAlign !== 'top'
            ? { verticalAlign: { center: VerticalAlignSection.CENTER, bottom: VerticalAlignSection.BOTTOM, justify: VerticalAlignSection.BOTH }[page.vAlign] }
            : {}),
        },
        headers: hfSection('header'),
        footers: hfSection('footer'),
        children: children.length ? children : [new Paragraph({ children: [] })],
      },
    ],
  });
  const blob = await Packer.toBlob(d);
  return new Uint8Array(await blob.arrayBuffer());
}
