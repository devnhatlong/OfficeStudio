// Tùy chọn của ứng dụng (Tệp ▸ Tùy chọn): lưu trong localStorage, đọc được ở mọi nơi (kể cả plugin trình soạn thảo).
import { useSyncExternalStore } from 'react';

export type Unit = 'cm' | 'mm' | 'in' | 'pt';
export type SaveFormat = 'docx' | 'html' | 'txt';

export interface AppOptions {
  // Chung
  userName: string;
  initials: string;
  /** Rê chuột lên mục trong thư viện (Kiểu ảnh...) thì xem trước ngay trên tài liệu. */
  livePreview: boolean;
  // Hiển thị
  /** Luôn hiện dấu định dạng (¶, dấu cách, tab) khi mở ứng dụng. */
  showMarks: boolean;
  /** Đường viền vùng văn bản (khung lề) trên trang. */
  textBoundaries: boolean;
  /** Dấu góc lề (crop marks) ở bốn góc vùng văn bản. */
  cropMarks: boolean;
  // Soát lỗi & Tự sửa
  autoCapitalize: boolean;
  autoLists: boolean;
  replaceText: boolean;
  /** Bảng tự thay thế khi gõ: [gõ, thay bằng]. */
  replacements: [string, string][];
  // Lưu
  autoRecover: boolean;
  autoRecoverMin: number;
  /** Trước khi ghi đè tệp, giữ lại nội dung cũ làm "phiên bản trước". */
  keepVersions: boolean;
  /** Giữ phiên bản trước trong bao nhiêu ngày. */
  versionDays: number;
  defaultFormat: SaveFormat;
  /** Thư mục lưu mặc định; rỗng = thư mục Tài liệu của Windows. */
  defaultFolder: string;
  // Ngôn ngữ & đơn vị
  units: Unit;
}

export const DEFAULT_REPLACEMENTS: [string, string][] = [
  ['(c)', '©'],
  ['(r)', '®'],
  ['(tm)', '™'],
  ['...', '…'],
  ['->', '→'],
  ['<-', '←'],
  ['=>', '⇒'],
  ['<=>', '⇔'],
  ['+-', '±'],
  ['>=', '≥'],
  ['<=', '≤'],
  ['!=', '≠'],
];

export const DEFAULT_OPTIONS: AppOptions = {
  userName: '',
  initials: '',
  livePreview: true,
  showMarks: false,
  textBoundaries: false,
  cropMarks: true,
  autoCapitalize: true,
  autoLists: true,
  replaceText: true,
  replacements: DEFAULT_REPLACEMENTS,
  autoRecover: true,
  autoRecoverMin: 10,
  keepVersions: true,
  versionDays: 30,
  defaultFormat: 'docx',
  defaultFolder: '',
  units: 'cm',
};

const KEY = 'officestudio.writer.options';

function load(): AppOptions {
  try {
    return { ...DEFAULT_OPTIONS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return DEFAULT_OPTIONS;
  }
}

let current = load();
const listeners = new Set<() => void>();

export const getOptions = () => current;

export function setOptions(patch: Partial<AppOptions>) {
  current = { ...current, ...patch };
  localStorage.setItem(KEY, JSON.stringify(current));
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const useOptions = () => useSyncExternalStore(subscribe, getOptions);

// ---------- Đơn vị đo ----------
/** Số cm trong một đơn vị. */
const CM_PER: Record<Unit, number> = { cm: 1, mm: 0.1, in: 2.54, pt: 2.54 / 72 };
/** Ký hiệu hiển thị sau số (như Word: 2,5 cm · 25 mm · 1" · 72 pt). */
export const UNIT_LABEL: Record<Unit, string> = { cm: 'cm', mm: 'mm', in: '"', pt: 'pt' };
/** Bước tăng/giảm của ô số theo đơn vị. */
export const UNIT_STEP: Record<Unit, number> = { cm: 0.1, mm: 1, in: 0.1, pt: 1 };

export const cmTo = (cm: number, u: Unit) => cm / CM_PER[u];
export const toCm = (v: number, u: Unit) => v * CM_PER[u];

/** Đọc "2,5", "25 mm", '1"', "1 in", "72pt"... thành cm (không có đơn vị thì hiểu theo đơn vị đang dùng). */
export function parseLength(text: string, u: Unit): number | null {
  const m = text.trim().replace(',', '.').match(/^(-?\d*\.?\d+)\s*(cm|mm|in|inch|"|pt)?$/i);
  if (!m) return null;
  const n = parseFloat(m[1]);
  const suf = m[2]?.toLowerCase();
  const unit: Unit = !suf ? u : suf === '"' || suf === 'inch' ? 'in' : (suf as Unit);
  return toCm(n, unit);
}
