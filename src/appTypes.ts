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
  | { kind: 'pasteDefaults' };

export type ViewMode = 'print' | 'web';
export type BackstageView = 'home' | 'new' | 'open' | 'info' | 'print' | 'export' | 'options';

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
  /** Mở/đóng ngăn Bộ nhớ tạm (nút ↘ của nhóm Bộ nhớ tạm). */
  toggleClipboardPane: () => void;
  /** Chế độ "bút tô sáng": màu đang dùng, 'none' = bút xóa tô sáng, null = tắt. */
  highlightPen: string | null;
  setHighlightPen: (c: string | null) => void;
  togglePainter: () => void;
  openFind: (mode: 'find' | 'replace') => void;
  openModal: (m: ModalState) => void;
  openBackstage: (v?: BackstageView) => void;
  newDoc: (html?: string) => Promise<void>;
  openDoc: (path?: string) => Promise<void>;
  save: () => Promise<boolean>;
  saveAs: () => Promise<boolean>;
  exportPdf: () => Promise<void>;
  print: () => Promise<void>;
  insertImage: () => Promise<void>;
}
