// Khổ giấy, lề và quy đổi đơn vị.
export const CM = 96 / 2.54; // px trên 1 cm
export const PAGE_GAP = 18; // px giữa hai trang khi hiển thị

export const PAPERS = {
  A4: { label: 'A4', w: 21, h: 29.7 },
  A5: { label: 'A5', w: 14.8, h: 21 },
  A3: { label: 'A3', w: 29.7, h: 42 },
  Letter: { label: 'Letter', w: 21.59, h: 27.94 },
  Legal: { label: 'Legal', w: 21.59, h: 35.56 },
} as const;
export type PaperKey = keyof typeof PAPERS;

export interface Margins {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface PageSettings {
  paper: PaperKey;
  orientation: 'portrait' | 'landscape';
  margins: Margins; // cm
}

/** Mẫu lề; tên hiển thị lấy từ i18n theo khóa `margin.<id>`. */
export const MARGIN_PRESETS: { id: 'vn' | 'normal' | 'narrow' | 'moderate' | 'wide'; m: Margins }[] = [
  { id: 'vn', m: { top: 2, right: 1.5, bottom: 2, left: 3 } }, // Nghị định 30/2020/NĐ-CP
  { id: 'normal', m: { top: 2.54, right: 2.54, bottom: 2.54, left: 2.54 } },
  { id: 'narrow', m: { top: 1.27, right: 1.27, bottom: 1.27, left: 1.27 } },
  { id: 'moderate', m: { top: 2.54, right: 1.91, bottom: 2.54, left: 1.91 } },
  { id: 'wide', m: { top: 2.54, right: 5.08, bottom: 2.54, left: 5.08 } },
];

export const DEFAULT_PAGE: PageSettings = { paper: 'A4', orientation: 'portrait', margins: MARGIN_PRESETS[0].m };

/** Kích thước trang (cm) theo hướng giấy. */
export function pageSizeCm(p: PageSettings) {
  const paper = PAPERS[p.paper];
  return p.orientation === 'portrait' ? { w: paper.w, h: paper.h } : { w: paper.h, h: paper.w };
}
