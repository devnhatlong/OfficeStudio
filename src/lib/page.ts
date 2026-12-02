// Khổ giấy, lề, thiết lập trang và quy đổi đơn vị.
export const CM = 96 / 2.54; // px trên 1 cm
export const PAGE_GAP = 18; // px giữa hai trang khi hiển thị

/** Khổ giấy chuẩn (kích thước theo chiều dọc, cm). */
export const PAPERS = {
  A4: { label: 'A4', w: 21, h: 29.7 },
  A5: { label: 'A5', w: 14.8, h: 21 },
  A3: { label: 'A3', w: 29.7, h: 42 },
  Letter: { label: 'Letter', w: 21.59, h: 27.94 },
  Legal: { label: 'Legal', w: 21.59, h: 35.56 },
} as const;
export type StdPaper = keyof typeof PAPERS;
/** 'Custom' = khổ tùy chỉnh, kích thước nằm trong PageSettings.custom. */
export type PaperKey = StdPaper | 'Custom';
export const STD_PAPERS = Object.keys(PAPERS) as StdPaper[];

export interface Margins {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export type VAlign = 'top' | 'center' | 'justify' | 'bottom';

export interface PageSettings {
  paper: PaperKey;
  orientation: 'portrait' | 'landscape';
  /** Khổ tùy chỉnh (cm, theo chiều dọc) khi paper = 'Custom'. */
  custom?: { w: number; h: number };
  /** cm. Khi mirror = true: left = lề Trong (phía gáy), right = lề Ngoài. */
  margins: Margins;
  /** Lề đối xứng cho in hai mặt: trang chẵn đảo lề trái/phải. */
  mirror?: boolean;
  /** Gáy sách (cm): phần lề cộng thêm để đóng gáy. */
  gutter?: number;
  gutterPos?: 'left' | 'top';
  /** Khoảng cách đầu trang / chân trang tới mép giấy (cm). */
  headerDist?: number;
  footerDist?: number;
  diffOddEven?: boolean;
  diffFirst?: boolean;
  /** Căn dọc nội dung trong trang. */
  vAlign?: VAlign;
  /** Khoảng tab mặc định (cm), mặc định 1,27. */
  defaultTab?: number;
}

export type MarginPresetId = 'vn' | 'normal' | 'narrow' | 'moderate' | 'wide' | 'mirrored' | 'office2003';

/** Mẫu lề; tên hiển thị lấy từ i18n theo khóa `margin.<id>`. */
export const MARGIN_PRESETS: { id: MarginPresetId; m: Margins; mirror?: boolean }[] = [
  { id: 'vn', m: { top: 2, right: 1.5, bottom: 2, left: 3 } }, // Nghị định 30/2020/NĐ-CP
  { id: 'normal', m: { top: 2.54, right: 2.54, bottom: 2.54, left: 2.54 } },
  { id: 'narrow', m: { top: 1.27, right: 1.27, bottom: 1.27, left: 1.27 } },
  { id: 'moderate', m: { top: 2.54, right: 1.91, bottom: 2.54, left: 1.91 } },
  { id: 'wide', m: { top: 2.54, right: 5.08, bottom: 2.54, left: 5.08 } },
  { id: 'mirrored', m: { top: 2.54, right: 2.54, bottom: 2.54, left: 3.18 }, mirror: true },
  { id: 'office2003', m: { top: 2.54, right: 3.18, bottom: 2.54, left: 3.18 } },
];

/** Thiết lập lề (lề + đối xứng) — dùng cho mẫu và "Thiết lập Tùy chỉnh Gần nhất". */
export interface MarginSetting {
  m: Margins;
  mirror?: boolean;
}

export const sameMargins = (a: MarginSetting, b: MarginSetting) =>
  !!a.mirror === !!b.mirror && (['top', 'right', 'bottom', 'left'] as const).every((k) => Math.abs(a.m[k] - b.m[k]) < 0.005);

export const findPreset = (p: PageSettings) => MARGIN_PRESETS.find((x) => sameMargins(x, { m: p.margins, mirror: p.mirror }));

/**
 * Lề thực tế dùng để dàn trang: lề + gáy sách (cộng vào lề trái — hoặc lề Trong khi đối xứng — hay lề trên).
 */
export function layoutMargins(p: PageSettings): Margins {
  const g = p.gutter || 0;
  if (!g) return p.margins;
  return p.gutterPos === 'top' ? { ...p.margins, top: p.margins.top + g } : { ...p.margins, left: p.margins.left + g };
}

/** Lề đối xứng: trang chẵn (index lẻ) được dời ngang (px) để lề Ngoài nằm bên trái; nội dung vẫn là một cột liên tục. */
export const mirrorShift = (page: PageSettings, index: number) => {
  if (!page.mirror || index % 2 === 0) return 0;
  const m = layoutMargins(page);
  return (m.left - m.right) * CM;
};

export const DEFAULT_PAGE: PageSettings = {
  paper: 'A4',
  orientation: 'portrait',
  margins: MARGIN_PRESETS[0].m,
  headerDist: 1.27,
  footerDist: 1.27,
};

/** Kích thước khổ giấy theo chiều dọc (cm). */
export function paperDims(p: Pick<PageSettings, 'paper' | 'custom'>) {
  if (p.paper === 'Custom') return p.custom ?? { w: 21, h: 29.7 };
  return { w: PAPERS[p.paper].w, h: PAPERS[p.paper].h };
}

/** Tên khổ giấy để hiển thị ("A4", "Tùy chỉnh"...). */
export function paperLabel(p: Pick<PageSettings, 'paper' | 'custom'>, customLabel: string) {
  return p.paper === 'Custom' ? customLabel : PAPERS[p.paper].label;
}

/** Kích thước trang (cm) theo hướng giấy. */
export function pageSizeCm(p: PageSettings) {
  const d = paperDims(p);
  return p.orientation === 'portrait' ? { w: d.w, h: d.h } : { w: d.h, h: d.w };
}

/** Khổ chuẩn trùng kích thước (cm, chiều dọc) — hoặc 'Custom'. */
export function matchPaper(w: number, h: number): PaperKey {
  const [pw, ph] = [Math.min(w, h), Math.max(w, h)];
  return STD_PAPERS.find((k) => Math.abs(PAPERS[k].w - pw) < 0.1 && Math.abs(PAPERS[k].h - ph) < 0.1) ?? 'Custom';
}
