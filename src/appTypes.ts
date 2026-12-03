import type { Editor } from '@tiptap/react';
import type { PainterData } from './editor/format';
import type { MarginSetting, PageSettings } from './lib/page';
import type { ParaDefaults } from './lib/paraDefaults';

export type ModalState =
  | { kind: 'link' }
  | { kind: 'wordcount' }
  | { kind: 'zoom' }
  | { kind: 'paragraph' }
  | { kind: 'page'; tab?: 'margins' | 'paper' | 'layout' }
  | { kind: 'font' }
  | { kind: 'table' }
  | { kind: 'about' }
  | { kind: 'pasteSpecial' }
  | { kind: 'pasteDefaults' }
  | { kind: 'tabs' }
  | { kind: 'defineBullet' }
  | { kind: 'defineNumber' }
  | { kind: 'numberingValue' }
  | { kind: 'defineMultilevel' }
  | { kind: 'sort' }
  | { kind: 'imageLayout'; tab?: 'position' | 'wrap' | 'size' }
  | { kind: 'altText' }
  | { kind: 'caption' }
  | { kind: 'iconPicker' }
  | { kind: 'options' }
  | { kind: 'applyStyles' }
  | { kind: 'pageNumberFormat' }
  | { kind: 'signatureLine' }
  | { kind: 'recover'; data: RecoveryData };

/** Bản tự phục hồi của tài liệu chưa lưu (Tùy chọn ▸ Lưu ▸ Tự phục hồi). */
export interface RecoveryData {
  name: string | null;
  path: string | null;
  time: number;
  content: unknown;
  page: PageSettings;
  paraDefaults: ParaDefaults | null;
}

export type ViewMode = 'print' | 'web';
export type RibbonMode = 'full' | 'tabs' | 'always';
export type BackstageView = 'home' | 'new' | 'open' | 'info' | 'print' | 'export' | 'options' | 'about';

export interface AppApi {
  editor: Editor;
  page: PageSettings;
  setPage: (p: PageSettings) => void;
  zoom: number;
  setZoom: (z: number) => void;
  fitWidth: () => void;
  showRuler: boolean;
  setShowRuler: (v: boolean) => void;
  showMarks: boolean;
  setShowMarks: (v: boolean) => void;
  viewMode: ViewMode;
  setViewMode: (v: ViewMode) => void;
  spellcheck: boolean;
  setSpellcheck: (v: boolean) => void;
  painter: PainterData | null;
  /** Định dạng đoạn mặc định (kiểu Normal) của tài liệu hiện tại; null = mặc định sẵn có. */
  paraDefaults: ParaDefaults | null;
  setParaDefaults: (d: ParaDefaults, scope: 'doc' | 'all') => void;
  /** Lề tùy chỉnh gần nhất (mục có ngôi sao trong menu Lề). */
  lastMargins: MarginSetting | null;
  /** Lưu thiết lập trang làm mặc định cho tài liệu mới. */
  setDefaultPage: (p: PageSettings) => void;
  defaultPage: PageSettings | null;
  /** Định dạng đoạn/phông mặc định cho tài liệu mới (không đổi tài liệu đang mở). */
  globalDefaults: ParaDefaults | null;
  setGlobalDefaults: (d: ParaDefaults | null) => void;
  /** Đang sửa đầu trang / chân trang (null = đang sửa thân bài). */
  hfEdit: { kind: 'header' | 'footer'; page: number } | null;
  setHfEdit: (v: { kind: 'header' | 'footer'; page: number } | null) => void;
  /** Trình soạn thảo của đầu trang / chân trang đang sửa. */
  hfEditor: Editor | null;
  /** Khôi phục bản tự phục hồi. */
  restoreRecovery: (d: RecoveryData) => void;
  /** Phiên bản trước của tệp: mở thành bản sao chưa lưu / ghi lại vào tệp. */
  openVersion: (path: string, id: string, name: string) => Promise<void>;
  restoreVersion: (path: string, id: string) => Promise<boolean>;
  /** Mở/đóng ngăn Bộ nhớ tạm (nút ↘ của nhóm Bộ nhớ tạm). */
  toggleClipboardPane: () => void;
  /** Menu "Hiển thị Ribbon": toàn màn hình / chỉ hiện tab / luôn hiện. */
  ribbonMode: RibbonMode;
  setRibbonMode: (m: RibbonMode) => void;
  /** Ribbon đang tạm hiện (khi ở chế độ chỉ tab / toàn màn hình). */
  ribbonPeek: boolean;
  setRibbonPeek: (v: boolean) => void;
  /** Thanh công cụ Truy nhập Nhanh (Lưu / Hoàn tác / Làm lại). */
  showQAT: boolean;
  setShowQAT: (v: boolean) => void;
  /** Chế độ "bút tô sáng": màu đang dùng, 'none' = bút xóa tô sáng, null = tắt. */
  highlightPen: string | null;
  setHighlightPen: (c: string | null) => void;
  togglePainter: () => void;
  openFind: (mode: 'find' | 'replace') => void;
  openModal: (m: ModalState) => void;
  openBackstage: (v?: BackstageView) => void;
  newDoc: (html?: string, tpl?: { page?: PageSettings; para?: ParaDefaults }) => Promise<void>;
  openDoc: (path?: string) => Promise<void>;
  save: () => Promise<boolean>;
  saveAs: () => Promise<boolean>;
  exportPdf: () => Promise<void>;
  print: () => Promise<void>;
  insertImage: () => Promise<void>;
}
