// Kiểu của API mà electron/preload.cjs cung cấp qua window.desktop.
export interface FileFilter {
  name: string;
  extensions: string[];
}

export interface ClipboardContent {
  html: string;
  text: string;
  /** Ảnh dạng data URL (PNG) hoặc null. */
  image: string | null;
  formats: string[];
}

export interface PrinterInfo {
  name: string;
  displayName: string;
  description: string;
  isDefault: boolean;
  offline: boolean;
}

export interface PrintOptions {
  deviceName: string;
  copies: number;
  collate: boolean;
  duplexMode: 'simplex' | 'longEdge' | 'shortEdge';
  landscape: boolean;
  pagesPerSheet: number;
  /** Khổ giấy gửi cho máy in: tên khổ chuẩn (A3, A4, A5, Letter, Legal) hoặc kích thước micromet. */
  pageSize: string | { width: number; height: number };
  /** Chỉ số trang tính từ 0. Rỗng = tất cả. */
  pageRanges: { from: number; to: number }[];
}

export interface ContextParams {
  x: number;
  y: number;
  misspelledWord: string;
  suggestions: string[];
  linkURL: string;
  editFlags: { canCut: boolean; canCopy: boolean; canPaste: boolean; canSelectAll?: boolean };
}

export interface DesktopApi {
  openDialog(): Promise<string | null>;
  openImageDialog(): Promise<string | null>;
  saveDialog(opts: { title?: string; defaultPath?: string; filters: FileFilter[] }): Promise<string | null>;
  confirmUnsaved(name: string): Promise<'save' | 'discard' | 'cancel'>;
  /** Vùng nội dung của cửa sổ chính trên màn hình (DIP). */
  contentBounds?(): Promise<{ x: number; y: number; width: number; height: number } | null>;
  onContentBounds?(cb: (b: { x: number; y: number; width: number; height: number }) => void): () => void;
  /** Đặt và hiện khung nổi ngoài cửa sổ; trả về vị trí thực (đã dịch vào trong màn hình). */
  popupShow?(
    name: string,
    b: { x: number; y: number; w: number; h: number; flipY?: number; extraRight?: number; extraBottom?: number },
  ): Promise<{ x: number; y: number } | null>;
  popupFocus?(name: string): Promise<void>;
  /** Cho chuột xuyên qua (true) / nhận chuột (false) ở cửa sổ nổi. */
  popupIgnore?(name: string, on: boolean): Promise<void>;
  /** Chọn thư mục. */
  folderDialog?(title?: string, defaultPath?: string): Promise<string | null>;
  /** Bản tự phục hồi (JSON) của tài liệu chưa lưu. */
  recoveryWrite?(data: string): Promise<void>;
  recoveryRead?(): Promise<string | null>;
  recoveryClear?(): Promise<void>;
  showError(message: string, detail?: string): Promise<void>;
  readFile(path: string): Promise<Uint8Array>;
  /** backupDays > 0: chép nội dung cũ của tệp vào kho phiên bản trước khi ghi đè. */
  writeFile(path: string, data: Uint8Array | string, opts?: { backupDays: number }): Promise<void>;
  /** Phiên bản trước của một tệp (mới nhất trước). */
  listVersions?(path: string): Promise<{ id: string; time: number; size: number }[]>;
  readVersion?(path: string, id: string): Promise<Uint8Array>;
  deleteVersion?(path: string, id: string): Promise<void>;
  printToPdf(path: string): Promise<void>;
  print(): Promise<boolean>;
  getPrinters?(): Promise<PrinterInfo[]>;
  /** Tên các họ phông chữ đã cài trên máy. */
  listFonts?(): Promise<string[]>;
  /** Ngày sửa đổi (ms) của các tệp; null nếu tệp không còn. */
  fileStats?(paths: string[]): Promise<{ path: string; mtime: number | null }[]>;
  /** Các thư mục quen thuộc của người dùng. */
  appPaths?(): Promise<{ home: string; desktop: string; documents: string; downloads: string }>;
  /** Chuột phải: thông tin của Chromium (vị trí, từ sai chính tả + gợi ý, liên kết, quyền cắt/dán). */
  onContextMenu?(cb: (p: ContextParams) => void): () => void;
  showNativeContextMenu?(p: ContextParams): Promise<void>;
  spellReplace?(word: string): Promise<void>;
  spellAdd?(word: string): Promise<void>;
  openExternal?(url: string): Promise<void>;
  printWith?(opts: PrintOptions): Promise<{ ok: boolean; reason: string }>;
  /** Mở hộp thoại cài đặt của driver máy in (chỉ Windows). */
  printerProperties?(name: string): Promise<boolean>;
  platform?: string;
  edit(cmd: 'cut' | 'copy' | 'paste' | 'pasteAndMatchStyle' | 'selectAll'): void;
  readClipboardText(): Promise<string>;
  readClipboard?(): Promise<ClipboardContent>;
  /** Lịch sử bộ nhớ tạm của Windows (Win+V). */
  clipboardHistory?(): Promise<{ enabled: boolean; items: { text: string; html: string; image: string | null; type: string }[]; error?: string }>;
  showInFolder(path: string): Promise<void>;
  pendingFile(): Promise<string | null>;
  setDirty(dirty: boolean): void;
  setLanguage(lang: 'vi' | 'en'): void;
  forceClose(): void;
  onCloseRequested(cb: () => void): () => void;
  onOpenRequest(cb: (path: string) => void): () => void;
  setFullScreen?(on: boolean): void;
  onLeftFullScreen?(cb: () => void): () => void;
}

declare global {
  interface Window {
    desktop?: DesktopApi;
  }
}

export const desktop = window.desktop;
export const isDesktop = !!desktop;
