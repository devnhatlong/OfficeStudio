// Tiến trình chính của Electron: tạo cửa sổ, hộp thoại tệp, đọc/ghi đĩa, in & xuất PDF.
const { app, BrowserWindow, ipcMain, dialog, shell, clipboard, Menu } = require('electron');
const path = require('path');
const fs = require('fs/promises');

const isDev = process.argv.includes('--dev');
const DOC_RE = /\.(docx|html?|txt|md)$/i;

// Chuỗi giao diện phía hệ thống (hộp thoại, menu chuột phải) theo ngôn ngữ đang chọn.
const STRINGS = {
  vi: {
    openTitle: 'Mở tài liệu',
    documents: 'Tài liệu',
    allFiles: 'Tất cả tệp',
    imageTitle: 'Chèn ảnh',
    images: 'Ảnh',
    saveAs: 'Lưu thành',
    unsavedButtons: ['Lưu', 'Không lưu', 'Hủy'],
    unsavedMsg: (n) => `Bạn có muốn lưu thay đổi cho "${n}" không?`,
    unsavedDetail: 'Nếu không lưu, các thay đổi của bạn sẽ bị mất.',
    noSuggestions: '(Không có gợi ý)',
    addToDict: 'Thêm vào từ điển',
    cut: 'Cắt',
    copy: 'Sao chép',
    paste: 'Dán',
    pasteText: 'Dán chỉ văn bản',
    selectAll: 'Chọn tất cả',
  },
  en: {
    openTitle: 'Open document',
    documents: 'Documents',
    allFiles: 'All files',
    imageTitle: 'Insert picture',
    images: 'Pictures',
    saveAs: 'Save As',
    unsavedButtons: ['Save', "Don't Save", 'Cancel'],
    unsavedMsg: (n) => `Do you want to save changes to "${n}"?`,
    unsavedDetail: "Your changes will be lost if you don't save them.",
    noSuggestions: '(No suggestions)',
    addToDict: 'Add to dictionary',
    cut: 'Cut',
    copy: 'Copy',
    paste: 'Paste',
    pasteText: 'Paste as plain text',
    selectAll: 'Select all',
  },
};
let lang = 'vi';
const S = () => STRINGS[lang] || STRINGS.vi;

let win = null;
let dirty = false;
let forceClose = false;
let pendingFile = findFileArg(process.argv);

function findFileArg(argv) {
  const f = argv.slice(1).find((a) => !a.startsWith('--') && DOC_RE.test(a));
  return f ? path.resolve(f) : null;
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_e, argv) => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
    const f = findFileArg(argv);
    if (f) win.webContents.send('file:open-request', f);
  });
}

function createWindow() {
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 980,
    minHeight: 620,
    show: false,
    backgroundColor: '#eceeeb',
    title: 'OfficeStudio Writer',
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#f3f4f1', symbolColor: '#2b2b2b', height: 40 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: true,
    },
  });

  if (isDev) win.loadURL('http://127.0.0.1:5173');
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));

  win.once('ready-to-show', () => {
    win.maximize();
    win.show();
  });

  win.on('close', (e) => {
    if (dirty && !forceClose) {
      e.preventDefault();
      win.webContents.send('app:close-requested');
    }
  });
  win.on('closed', () => { win = null; });

  // Liên kết luôn mở bằng trình duyệt mặc định, không bao giờ trong cửa sổ ứng dụng.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:|^mailto:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('http://127.0.0.1:5173')) e.preventDefault();
  });

  // Menu chuột phải: gợi ý chính tả + Cắt/Sao chép/Dán.
  win.webContents.on('context-menu', (_e, params) => {
    const s = S();
    const items = [];
    for (const word of params.dictionarySuggestions || []) {
      items.push({ label: word, click: () => win.webContents.replaceMisspelling(word) });
    }
    if (params.misspelledWord) {
      if (!items.length) items.push({ label: s.noSuggestions, enabled: false });
      items.push({
        label: s.addToDict,
        click: () => win.webContents.session.addWordToSpellCheckerDictionary(params.misspelledWord),
      });
      items.push({ type: 'separator' });
    }
    const f = params.editFlags;
    items.push(
      { label: s.cut, enabled: f.canCut, click: () => win.webContents.cut() },
      { label: s.copy, enabled: f.canCopy, click: () => win.webContents.copy() },
      { label: s.paste, enabled: f.canPaste, click: () => win.webContents.paste() },
      { label: s.pasteText, enabled: f.canPaste, click: () => win.webContents.pasteAndMatchStyle() },
      { type: 'separator' },
      { label: s.selectAll, click: () => win.webContents.selectAll() },
    );
    Menu.buildFromTemplate(items).popup({ window: win });
  });

  setupTestHooks();
}

// Hỗ trợ kiểm thử tự động: OS_SHOT=<png> chụp màn hình rồi thoát; OS_EVAL_FILE=<js> chạy script trước khi chụp.
function setupTestHooks() {
  const shot = process.env.OS_SHOT;
  if (!shot) return;
  // Cửa sổ bị che thì Chromium ngừng vẽ và ảnh chụp là khung hình cũ: giữ cửa sổ kiểm thử luôn trên cùng.
  win.setAlwaysOnTop(true);
  win.webContents.setBackgroundThrottling(false);
  win.webContents.on('console-message', (e) => {
    console.log('[renderer]', e.message);
  });
  win.webContents.once('did-finish-load', () => {
    setTimeout(async () => {
      try {
        if (process.env.OS_EVAL_FILE) {
          const code = 'window.__evalRan = true;\n' + (await fs.readFile(process.env.OS_EVAL_FILE, 'utf8'));
          const out = await win.webContents.executeJavaScript(code);
          if (out !== undefined) console.log('[eval]', typeof out === 'string' ? out : JSON.stringify(out));
        }
        // OS_INPUT_FILE: chuỗi sự kiện chuột thật [{type,x,y,wait}], OS_EVAL2_FILE: script chạy sau đó.
        if (process.env.OS_INPUT_FILE) {
          const events = JSON.parse((await fs.readFile(process.env.OS_INPUT_FILE, 'utf8')).replace(/^﻿/, ''));
          for (const ev of events) {
            win.webContents.sendInputEvent({ button: 'left', clickCount: 1, ...ev });
            await new Promise((r) => setTimeout(r, ev.wait ?? 30));
          }
        }
        if (process.env.OS_EVAL2_FILE) {
          const out = await win.webContents.executeJavaScript(await fs.readFile(process.env.OS_EVAL2_FILE, 'utf8'));
          console.log('[eval2]', JSON.stringify(out));
        }
        await new Promise((r) => setTimeout(r, 1200));
        const probe = await win.webContents.executeJavaScript('({ marker: !!window.__evalRan, uptime: Math.round(performance.now()) })');
        console.log('[probe]', JSON.stringify(probe));
        const img = await win.webContents.capturePage();
        await fs.writeFile(shot, img.toPNG());
      } catch (err) {
        console.error('[test-hook]', err);
      }
      forceClose = true;
      app.exit(0);
    }, 2500);
  });
}

// ---------- IPC ----------
ipcMain.handle('dialog:open', async () => {
  const s = S();
  const r = await dialog.showOpenDialog(win, {
    title: s.openTitle,
    properties: ['openFile'],
    filters: [
      { name: s.documents, extensions: ['docx', 'html', 'htm', 'txt', 'md'] },
      { name: s.allFiles, extensions: ['*'] },
    ],
  });
  return r.canceled ? null : r.filePaths[0];
});

ipcMain.handle('dialog:open-image', async () => {
  const r = await dialog.showOpenDialog(win, {
    title: S().imageTitle,
    properties: ['openFile'],
    filters: [{ name: S().images, extensions: ['png', 'jpg', 'jpeg', 'gif', 'bmp', 'webp', 'svg'] }],
  });
  return r.canceled ? null : r.filePaths[0];
});

ipcMain.handle('dialog:save', async (_e, opts) => {
  const r = await dialog.showSaveDialog(win, {
    title: opts.title || S().saveAs,
    defaultPath: opts.defaultPath,
    filters: opts.filters,
  });
  return r.canceled ? null : r.filePath;
});

ipcMain.handle('dialog:unsaved', async (_e, name) => {
  const s = S();
  const r = await dialog.showMessageBox(win, {
    type: 'warning',
    buttons: s.unsavedButtons,
    defaultId: 0,
    cancelId: 2,
    noLink: true,
    title: 'OfficeStudio Writer',
    message: s.unsavedMsg(name),
    detail: s.unsavedDetail,
  });
  return ['save', 'discard', 'cancel'][r.response];
});

ipcMain.handle('dialog:error', async (_e, message, detail) => {
  await dialog.showMessageBox(win, { type: 'error', title: 'OfficeStudio Writer', message, detail: detail || '' });
});

ipcMain.handle('file:read', (_e, p) => fs.readFile(p));
ipcMain.handle('file:write', (_e, p, data) => fs.writeFile(p, typeof data === 'string' ? data : Buffer.from(data)));

ipcMain.handle('file:pdf', async (_e, p) => {
  const buf = await win.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true });
  await fs.writeFile(p, buf);
});

ipcMain.handle('file:print', () =>
  new Promise((resolve) => win.webContents.print({ printBackground: true }, (ok) => resolve(ok))),
);

ipcMain.on('edit', (_e, cmd) => {
  const wc = win && win.webContents;
  if (wc && ['cut', 'copy', 'paste', 'pasteAndMatchStyle', 'selectAll'].includes(cmd)) wc[cmd]();
});

ipcMain.handle('clipboard:text', () => clipboard.readText());
ipcMain.handle('shell:show', (_e, p) => shell.showItemInFolder(p));
ipcMain.handle('app:pending-file', () => {
  const f = pendingFile;
  pendingFile = null;
  return f;
});
ipcMain.on('doc:dirty', (_e, d) => { dirty = !!d; });
ipcMain.on('app:language', (_e, l) => { if (STRINGS[l]) lang = l; });
ipcMain.on('app:force-close', () => {
  forceClose = true;
  if (win) win.close();
});

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
