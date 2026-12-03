// Thể thức văn bản hành chính theo Nghị định 30/2020/NĐ-CP (Phụ lục I) — dùng cho mẫu "Văn bản hành chính"
// và lệnh "Áp dụng thể thức NĐ30" (chỉ đổi tài liệu được chọn, không đổi mặc định của mọi tài liệu mới).
import { DEFAULT_PAGE, type PageSettings } from './page';
import type { ParaDefaults } from './paraDefaults';

/** Khổ A4; lề trên/dưới 20 mm, trái 30 mm, phải 15 mm (trong khoảng 20–25 / 30–35 / 15–20 mm). */
export const ND30_MARGINS: PageSettings['margins'] = { top: 2, bottom: 2, left: 3, right: 1.5 };

export const nd30Page = (base: PageSettings = DEFAULT_PAGE): PageSettings => ({
  ...base,
  paper: 'A4',
  orientation: 'portrait',
  margins: { ...ND30_MARGINS },
});

/** Times New Roman 14, canh đều, thụt đầu dòng 1,27 cm, cách đoạn 6 pt, giãn dòng từ đơn đến 1,5 (chọn 1,15). */
export const ND30_PARA: ParaDefaults = {
  textAlign: 'justify',
  indentLeft: 0,
  indentRight: 0,
  indentFirst: 1.27,
  spaceBefore: 6,
  spaceAfter: 0,
  lineHeight: '1.15',
  lineRule: null,
  linePt: null,
  contextual: false,
  fontFamily: 'Times New Roman',
  fontSize: 14,
};
