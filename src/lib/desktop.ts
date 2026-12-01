// Kiểu của API mà electron/preload.cjs cung cấp qua window.desktop.
export interface FileFilter {
  name: string;
  extensions: string[];
}

export interface DesktopApi {
  openDialog(): Promise<string | null>;
  openImageDialog(): Promise<string | null>;
  saveDialog(opts: { title?: string; defaultPath?: string; filters: FileFilter[] }): Promise<string | null>;
  confirmUnsaved(name: string): Promise<'save' | 'discard' | 'cancel'>;
  showError(message: string, detail?: string): Promise<void>;
  readFile(path: string): Promise<Uint8Array>;
  writeFile(path: string, data: Uint8Array | string): Promise<void>;
  printToPdf(path: string): Promise<void>;
  print(): Promise<boolean>;
  edit(cmd: 'cut' | 'copy' | 'paste' | 'pasteAndMatchStyle' | 'selectAll'): void;
  readClipboardText(): Promise<string>;
  showInFolder(path: string): Promise<void>;
  pendingFile(): Promise<string | null>;
  setDirty(dirty: boolean): void;
  setLanguage(lang: 'vi' | 'en'): void;
  forceClose(): void;
  onCloseRequested(cb: () => void): () => void;
  onOpenRequest(cb: (path: string) => void): () => void;
}

declare global {
  interface Window {
    desktop?: DesktopApi;
  }
}

export const desktop = window.desktop;
export const isDesktop = !!desktop;
