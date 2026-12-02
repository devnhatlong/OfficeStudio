// Định dạng đoạn văn mặc định (kiểu "Normal") - đặt bằng nút "Đặt làm Mặc định" trong hộp thoại Đoạn văn.
// Áp dụng cho các đoạn văn thường ở cấp cao nhất không có định dạng trực tiếp (định dạng trực tiếp vẫn ưu tiên hơn).

export interface ParaDefaults {
  textAlign: string | null;
  indentLeft: number; // cm
  indentRight: number; // cm
  indentFirst: number; // cm, âm = treo
  spaceBefore: number; // pt
  spaceAfter: number; // pt
  lineHeight: string | null; // bội số, vd "1.15"
  lineRule: 'exact' | 'atLeast' | null;
  linePt: number | null;
  contextual: boolean;
  /** Phông và cỡ chữ mặc định (Phông chữ ▸ Đặt làm Mặc định). */
  fontFamily?: string | null;
  fontSize?: number | null;
}

/** Định dạng đoạn mặc định sẵn có (khi chưa đặt gì) — dùng làm nền khi chỉ đặt phông mặc định. */
export const BASE_PARA_DEFAULTS: ParaDefaults = {
  textAlign: null,
  indentLeft: 0,
  indentRight: 0,
  indentFirst: 0,
  spaceBefore: 0,
  spaceAfter: 8,
  lineHeight: '1.15',
  lineRule: null,
  linePt: null,
  contextual: false,
};

export const PARA_DEFAULT_KEYS: (keyof ParaDefaults)[] = [
  'textAlign', 'indentLeft', 'indentRight', 'indentFirst', 'spaceBefore', 'spaceAfter', 'lineHeight', 'lineRule', 'linePt', 'contextual',
];

/** CSS cho đoạn văn thường; `root` là phần tử chứa nội dung (.doc). */
export function paraDefaultsCss(d: ParaDefaults | null, root = '.doc') {
  if (!d) return '';
  const p = `${root} > p:not([data-style])`;
  const r: string[] = [`margin-top:${d.spaceBefore}pt`, `margin-bottom:${d.spaceAfter}pt`];
  if (d.indentLeft) r.push(`margin-left:${d.indentLeft}cm`);
  if (d.indentRight) r.push(`margin-right:${d.indentRight}cm`);
  if (d.indentFirst) r.push(`text-indent:${d.indentFirst}cm`);
  if (d.lineRule && d.linePt) r.push(`line-height:${d.linePt}pt`);
  else if (d.lineHeight) r.push(`line-height:${d.lineHeight}`);
  if (d.textAlign && d.textAlign !== 'left') r.push(`text-align:${d.textAlign}`);
  let css = `${p}{${r.join(';')}}`;
  const font: string[] = [];
  if (d.fontFamily) font.push(`font-family:'${d.fontFamily.replace(/'/g, '')}'`);
  if (d.fontSize) font.push(`font-size:${d.fontSize}pt`);
  if (font.length) css += `${root}{${font.join(';')}}`;
  if (d.contextual) {
    css += `${p} + p:not([data-style]){margin-top:0}`;
    css += `${p}:has(+ p:not([data-style])){margin-bottom:0}`;
  }
  return css;
}

export function pickDefaults(attrs: Record<string, unknown>): ParaDefaults {
  return {
    textAlign: (attrs.textAlign as string) ?? null,
    indentLeft: Number(attrs.indentLeft) || 0,
    indentRight: Number(attrs.indentRight) || 0,
    indentFirst: Number(attrs.indentFirst) || 0,
    spaceBefore: Number(attrs.spaceBefore) || 0,
    spaceAfter: Number(attrs.spaceAfter) || 0,
    lineHeight: (attrs.lineHeight as string) ?? null,
    lineRule: (attrs.lineRule as ParaDefaults['lineRule']) ?? null,
    linePt: (attrs.linePt as number) ?? null,
    contextual: !!attrs.contextual,
  };
}
