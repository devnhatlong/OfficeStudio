// Chuyển nội dung trình soạn thảo (JSON của ProseMirror) sang tệp .docx.
import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  HeadingLevel,
  ImageRun,
  LevelFormat,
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
  VerticalAlignSection,
  WidthType,
} from 'docx';
import type { JSONContent } from '@tiptap/react';
import { DEFAULT_FONT, DEFAULT_SIZE } from '../editor/format';
import { CM, layoutMargins, pageSizeCm, type PageSettings } from './page';
import type { ParaDefaults } from './paraDefaults';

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

function imageRun(n: JSONContent, ctx: Ctx): ImageRun | null {
  const img = ctx.images.get(n.attrs?.src);
  if (!img) return null;
  let w = Math.min(img.w, ctx.contentWidthPx);
  const width = n.attrs?.width as string | null;
  if (width) {
    const v = parseFloat(width);
    if (width.endsWith('%')) w = (ctx.contentWidthPx * v) / 100;
    else if (!Number.isNaN(v)) w = Math.min(v, ctx.contentWidthPx);
  }
  const h = (img.h / img.w) * w;
  return new ImageRun({ type: 'png', data: img.data, transformation: { width: Math.round(w), height: Math.round(h) } });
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
  const style = { title: 'Title', subtitle: 'Subtitle', quote: 'Quote', 'no-spacing': 'NoSpacing' }[
    attrs.styleName as string
  ];
  if (style) p.style = style;
  return p;
}

const LIST_FORMATS: Record<string, { format: (typeof LevelFormat)[keyof typeof LevelFormat]; text: (l: number) => string }> = {
  decimal: { format: LevelFormat.DECIMAL, text: (l) => `%${l + 1}.` },
  'lower-alpha': { format: LevelFormat.LOWER_LETTER, text: (l) => `%${l + 1})` },
  'upper-alpha': { format: LevelFormat.UPPER_LETTER, text: (l) => `%${l + 1}.` },
  'lower-roman': { format: LevelFormat.LOWER_ROMAN, text: (l) => `%${l + 1}.` },
  'upper-roman': { format: LevelFormat.UPPER_ROMAN, text: (l) => `%${l + 1}.` },
};
const BULLETS: Record<string, string> = { disc: '•', circle: '◦', square: '▪' };

function numberingConfig() {
  const config: any[] = [];
  const cycle = [LevelFormat.DECIMAL, LevelFormat.LOWER_LETTER, LevelFormat.LOWER_ROMAN];
  for (const [key, f] of Object.entries(LIST_FORMATS)) {
    config.push({
      reference: `num-${key}`,
      levels: Array.from({ length: 9 }, (_, l) => ({
        level: l,
        format: l === 0 ? f.format : cycle[l % 3],
        text: l === 0 ? f.text(0) : `%${l + 1}.`,
        alignment: AlignmentType.LEFT,
        style: { paragraph: { indent: { left: 720 * (l + 1), hanging: 360 } } },
      })),
    });
  }
  // Kiểu pháp lý 1. 1.1. 1.1.1.
  config.push({
    reference: 'num-legal',
    levels: Array.from({ length: 9 }, (_, l) => ({
      level: l,
      format: LevelFormat.DECIMAL,
      text: Array.from({ length: l + 1 }, (_, i) => `%${i + 1}`).join('.') + '.',
      alignment: AlignmentType.LEFT,
      style: { paragraph: { indent: { left: 720 * (l + 1), hanging: 360 + 180 * Math.min(l, 3) } } },
    })),
  });
  for (const [key, ch] of Object.entries(BULLETS)) {
    const chars = [ch, '◦', '▪'];
    config.push({
      reference: `bul-${key}`,
      levels: Array.from({ length: 9 }, (_, l) => ({
        level: l,
        format: LevelFormat.BULLET,
        text: l === 0 ? ch : chars[l % 3],
        alignment: AlignmentType.LEFT,
        style: { paragraph: { indent: { left: 720 * (l + 1), hanging: 360 } } },
      })),
    });
  }
  return config;
}

interface ListCtx {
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
        out.push(new Paragraph({ ...paragraphProps(attrs), ...extra, heading: level, children: inlines(n.content, ctx) }));
        break;
      }
      case 'bulletList':
      case 'orderedList': {
        const style = attrs.listStyle as string | null;
        // Danh sách con của danh sách kiểu pháp lý thừa hưởng 1.1. 1.1.1.
        const legal = n.type === 'orderedList' && (attrs.multilevel === 'legal' || (list?.reference === 'num-legal' && !style));
        const reference = legal
          ? 'num-legal'
          : n.type === 'bulletList'
            ? `bul-${style && BULLETS[style] ? style : 'disc'}`
            : `num-${style && LIST_FORMATS[style] ? style : 'decimal'}`;
        const level = list ? list.level + 1 : 0;
        const instance = list && list.reference === reference ? list.instance : ++ctx.instance;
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
            } else out.push(...blocks([child], ctx, { reference, level, instance }));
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
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: { top: border, bottom: border, left: border, right: border, insideHorizontal: border, insideVertical: border },
    rows,
  });
}

/** Tải mọi ảnh trong tài liệu và chuyển sang PNG (docx cần dữ liệu nhị phân + kích thước). */
async function loadImages(doc: JSONContent) {
  const srcs = new Set<string>();
  const walk = (n: JSONContent) => {
    if (n.type === 'image' && n.attrs?.src) srcs.add(n.attrs.src);
    n.content?.forEach(walk);
  };
  walk(doc);
  const images = new Map<string, Img>();
  await Promise.all(
    [...srcs].map(async (src) => {
      try {
        const el = new window.Image();
        el.src = src;
        await el.decode();
        const canvas = document.createElement('canvas');
        canvas.width = el.naturalWidth || 1;
        canvas.height = el.naturalHeight || 1;
        canvas.getContext('2d')!.drawImage(el, 0, 0);
        const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
        if (!blob) return;
        images.set(src, { data: new Uint8Array(await blob.arrayBuffer()), w: canvas.width, h: canvas.height });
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
  };
  const children = blocks(doc.content, ctx);

  const d = new Document({
    title,
    creator: 'OfficeStudio Writer',
    evenAndOddHeaderAndFooters: !!page.diffOddEven,
    numbering: { config: numberingConfig() },
    styles: {
      default: {
        document: {
          run: { font: DEFAULT_FONT, size: DEFAULT_SIZE * 2 },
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
          },
          titlePage: !!page.diffFirst,
          ...(page.vAlign && page.vAlign !== 'top'
            ? { verticalAlign: { center: VerticalAlignSection.CENTER, bottom: VerticalAlignSection.BOTTOM, justify: VerticalAlignSection.BOTH }[page.vAlign] }
            : {}),
        },
        children: children.length ? children : [new Paragraph({ children: [] })],
      },
    ],
  });
  const blob = await Packer.toBlob(d);
  return new Uint8Array(await blob.arrayBuffer());
}
