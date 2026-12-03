// Tiến trình chính của Electron: tạo cửa sổ, hộp thoại tệp, đọc/ghi đĩa, in & xuất PDF.
const { app, BrowserWindow, ipcMain, dialog, shell, clipboard, Menu } = require('electron');
const path = require('path');
const fs = require('fs/promises');
const { execFile } = require('child_process');

const isDev = process.argv.includes('--dev');

// Như Word: cuộn tới đầu/cuối tài liệu thì dừng hẳn, không có hiệu ứng nảy (elastic overscroll của Chromium trên Windows).
app.commandLine.appendSwitch('disable-features', 'ElasticOverscroll');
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
    // Ribbon tự thu gọn nhóm như Word nên cho kéo cửa sổ nhỏ được; quá nhỏ thì Ribbon cuộn ngang rồi ẩn hẳn (app.css).
    minWidth: 340,
    minHeight: 260,
    show: false,
    backgroundColor: WINDOW_BG,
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
  win.on('leave-full-screen', () => win && win.webContents.send('window:left-fullscreen'));

  // Liên kết luôn mở bằng trình duyệt mặc định, không bao giờ trong cửa sổ ứng dụng.
  // Ngoại lệ: khung nổi (menu/bảng sổ xuống) không vừa trong cửa sổ → cửa sổ nổi riêng như Office.
  win.webContents.setWindowOpenHandler(({ url, frameName }) => {
    if (url === 'about:blank' && /^os-popup-\d+$/.test(frameName)) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          parent: win,
          show: false,
          frame: false,
          transparent: true,
          hasShadow: false,
          resizable: false,
          movable: false,
          minimizable: false,
          maximizable: false,
          skipTaskbar: true,
          focusable: false,
          width: 1200,
          height: 900,
          backgroundColor: '#00000000',
          webPreferences: { contextIsolation: true, nodeIntegration: false, spellcheck: false },
        },
      };
    }
    if (/^https?:|^mailto:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('did-create-window', (child, { frameName }) => {
    if (!/^os-popup-\d+$/.test(frameName)) return;
    popupWins.set(frameName, child);
    child.on('closed', () => popupWins.delete(frameName));
  });
  // Vị trí vùng nội dung trên màn hình: khung nổi ngoài cửa sổ dùng để đặt đúng chỗ.
  const sendBounds = () => win && !win.isDestroyed() && win.webContents.send('window:content-bounds', win.getContentBounds());
  for (const ev of ['move', 'resize', 'maximize', 'unmaximize', 'restore']) win.on(ev, sendBounds);
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('http://127.0.0.1:5173')) e.preventDefault();
  });

  // Menu chuột phải: giao diện tự vẽ menu kiểu Word trong vùng soạn thảo (kèm gợi ý chính tả);
  // ở chỗ khác (ô nhập trong hộp thoại...) giao diện gọi lại 'ctx:native' để hiện menu hệ thống.
  win.webContents.on('context-menu', (_e, params) => {
    win.webContents.send('ctx:menu', {
      x: params.x,
      y: params.y,
      misspelledWord: params.misspelledWord || '',
      suggestions: params.dictionarySuggestions || [],
      linkURL: params.linkURL || '',
      editFlags: params.editFlags,
    });
  });
  ipcMain.removeHandler('ctx:native');
  ipcMain.handle('ctx:native', (_e, params) => showNativeContextMenu(params));

  setupTestHooks();
}

/** Menu chuột phải của hệ thống (ô nhập ngoài vùng soạn thảo). */
function showNativeContextMenu(params) {
  {
    const s = S();
    const items = [];
    for (const word of params.suggestions || []) {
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
  }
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
        // OS_WIN_SIZE=<rộng>x<cao>: thử giao diện ở cửa sổ nhỏ.
        const size = /^(\d+)x(\d+)$/.exec(process.env.OS_WIN_SIZE || '');
        if (size) {
          win.unmaximize();
          win.setSize(Number(size[1]), Number(size[2]));
          win.setPosition(0, 0);
          await new Promise((r) => setTimeout(r, 600));
        }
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

// ---------- Khung nổi ngoài cửa sổ (như menu của Office) ----------
const popupWins = new Map();
ipcMain.handle('window:content-bounds', () => (win ? win.getContentBounds() : null));
/**
 * Đặt và hiện khung nổi: (x, y) = góc trên-trái mong muốn trên màn hình, w × h = kích thước,
 * flipY = toạ độ y khi phải lật lên phía trên nút (không đủ chỗ phía dưới), minX = mép trái tối thiểu.
 */
ipcMain.handle('popup:show', (_e, name, b) => {
  const child = popupWins.get(String(name));
  if (!child || child.isDestroyed()) return null;
  const { screen } = require('electron');
  const area = screen.getDisplayNearestPoint({ x: Math.round(b.x), y: Math.round(b.y) }).workArea;
  const w = Math.round(b.w);
  const h = Math.round(b.h);
  let x = Math.round(b.x);
  let y = Math.round(b.y);
  if (x + w > area.x + area.width) x = area.x + area.width - w;
  if (x < area.x) x = area.x;
  if (y + h > area.y + area.height && b.flipY != null) y = Math.round(b.flipY);
  if (y + h > area.y + area.height) y = area.y + area.height - h;
  if (y < area.y) y = area.y;
  // Chừa thêm chỗ trong suốt bên phải / phía dưới cho menu con (vd. "Đổi cấp danh sách", "Chuyển màu").
  const width = w + Math.max(0, Math.min(Math.round(b.extraRight || 0), area.x + area.width - (x + w)));
  const height = h + Math.max(0, Math.min(Math.round(b.extraBottom || 0), area.y + area.height - (y + h)));
  child.setBounds({ x, y, width, height });
  if (!child.isVisible()) {
    // Phần trong suốt cho chuột đi xuyên xuống cửa sổ bên dưới; khung nổi tự bật lại khi chuột vào nó.
    child.setIgnoreMouseEvents(true, { forward: true });
    child.showInactive();
  }
  return { x, y };
});
ipcMain.handle('popup:ignore', (_e, name, on) => {
  const child = popupWins.get(String(name));
  if (child && !child.isDestroyed()) child.setIgnoreMouseEvents(!!on, { forward: true });
});
// Ô nhập trong khung nổi cần gõ phím: cho cửa sổ nổi nhận focus.
ipcMain.handle('popup:focus', (_e, name) => {
  const child = popupWins.get(String(name));
  if (!child || child.isDestroyed()) return;
  child.setFocusable(true);
  child.focus();
});

ipcMain.handle('dialog:folder', async (_e, title, defaultPath) => {
  const r = await dialog.showOpenDialog(win, { title: title || undefined, defaultPath: defaultPath || undefined, properties: ['openDirectory', 'createDirectory'] });
  return r.canceled ? null : r.filePaths[0];
});

// Tự phục hồi (AutoRecover): bản sao tạm của tài liệu chưa lưu, nằm trong thư mục dữ liệu của ứng dụng.
const recoveryFile = () => path.join(app.getPath('userData'), 'autorecover.json');
ipcMain.handle('recovery:write', (_e, data) => fs.writeFile(recoveryFile(), String(data), 'utf8'));
ipcMain.handle('recovery:read', () => fs.readFile(recoveryFile(), 'utf8').catch(() => null));
ipcMain.handle('recovery:clear', () => fs.rm(recoveryFile(), { force: true }));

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

// Chính tả (menu chuột phải tự vẽ) và mở liên kết bằng trình duyệt mặc định.
ipcMain.handle('spell:replace', (_e, word) => win.webContents.replaceMisspelling(String(word)));
ipcMain.handle('spell:add', (_e, word) => win.webContents.session.addWordToSpellCheckerDictionary(String(word)));
ipcMain.handle('shell:open', (_e, url) => {
  if (/^(https?:|mailto:)/i.test(String(url))) return shell.openExternal(String(url));
});

// Màn hình Trang chủ (Tệp): ngày sửa đổi của các tệp gần đây và các thư mục quen thuộc để rút gọn đường dẫn.
ipcMain.handle('file:stats', (_e, paths) =>
  Promise.all(
    (Array.isArray(paths) ? paths : []).map((p) =>
      fs.stat(String(p)).then(
        (s) => ({ path: p, mtime: s.mtimeMs }),
        () => ({ path: p, mtime: null }),
      ),
    ),
  ),
);
ipcMain.handle('app:paths', () => ({
  home: app.getPath('home'),
  desktop: app.getPath('desktop'),
  documents: app.getPath('documents'),
  downloads: app.getPath('downloads'),
}));

ipcMain.handle('file:read', (_e, p) => fs.readFile(p));
ipcMain.handle('file:write', async (_e, p, data, opts) => {
  // Ghi đè tệp có sẵn: chép nội dung cũ vào kho phiên bản trước (Tùy chọn ▸ Lưu ▸ Giữ phiên bản trước).
  if (opts && opts.backupDays > 0) await backupFile(String(p), opts.backupDays).catch((err) => console.error('backup', err));
  await fs.writeFile(p, typeof data === 'string' ? data : Buffer.from(data));
});

// ---------- Phiên bản trước (sao lưu trước khi ghi đè) ----------
// userData/versions/<sha1 đường dẫn>/meta.json + <thời điểm>.<đuôi>
const nodeCrypto = require('crypto');
const versionsRoot = () => path.join(app.getPath('userData'), 'versions');
const versionDir = (p) => path.join(versionsRoot(), nodeCrypto.createHash('sha1').update(path.resolve(p).toLowerCase()).digest('hex'));
const sha1 = (buf) => nodeCrypto.createHash('sha1').update(buf).digest('hex');

async function listVersions(p) {
  const dir = versionDir(p);
  const names = await fs.readdir(dir).catch(() => []);
  const out = [];
  for (const n of names) {
    const m = n.match(/^(\d+)\.(\w+)$/);
    if (!m) continue;
    const st = await fs.stat(path.join(dir, n)).catch(() => null);
    if (st) out.push({ id: n, time: Number(m[1]), size: st.size });
  }
  return out.sort((a, b) => b.time - a.time);
}

/** Giữ mọi bản trong 1 giờ gần nhất (tối đa 30), mỗi giờ một bản trong 24 giờ, mỗi ngày một bản trong `days` ngày. */
async function pruneVersions(p, days) {
  const now = Date.now();
  const H = 3600e3;
  const seen = new Set();
  let recent = 0;
  for (const v of await listVersions(p)) {
    const age = now - v.time;
    let keep = false;
    if (age < H) keep = ++recent <= 30;
    else if (age < 24 * H) keep = !seen.has('h' + Math.floor(v.time / H)) && seen.add('h' + Math.floor(v.time / H));
    else if (age < days * 24 * H) keep = !seen.has('d' + Math.floor(v.time / (24 * H))) && seen.add('d' + Math.floor(v.time / (24 * H)));
    if (!keep) await fs.rm(path.join(versionDir(p), v.id), { force: true });
  }
}

async function backupFile(p, days) {
  const cur = await fs.readFile(p).catch(() => null);
  if (!cur || !cur.length) return; // tệp mới: không có gì để giữ
  const dir = versionDir(p);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, 'meta.json'), JSON.stringify({ path: path.resolve(p) }));
  // Bản mới nhất trùng nội dung thì không chép thêm (bấm Lưu nhiều lần liên tiếp).
  const last = (await listVersions(p))[0];
  if (last) {
    const prev = await fs.readFile(path.join(dir, last.id)).catch(() => null);
    if (prev && sha1(prev) === sha1(cur)) return pruneVersions(p, days);
  }
  const ext = (path.extname(p).slice(1) || 'bin').replace(/\W/g, '');
  await fs.writeFile(path.join(dir, `${Date.now()}.${ext}`), cur);
  await pruneVersions(p, days);
}

ipcMain.handle('versions:list', (_e, p) => listVersions(String(p)));
ipcMain.handle('versions:read', (_e, p, id) => {
  if (!/^\d+\.\w+$/.test(String(id))) throw new Error('bad version id');
  return fs.readFile(path.join(versionDir(String(p)), String(id)));
});
ipcMain.handle('versions:delete', (_e, p, id) => {
  if (!/^\d+\.\w+$/.test(String(id))) return;
  return fs.rm(path.join(versionDir(String(p)), String(id)), { force: true });
});

// Chromium tô lề trang in (@page margin) bằng màu nền của cửa sổ: tạm đổi sang trắng trong lúc in / xuất PDF.
const WINDOW_BG = '#eceeeb';
async function withWhitePaper(fn) {
  win.setBackgroundColor('#ffffff');
  try {
    return await fn();
  } finally {
    win.setBackgroundColor(WINDOW_BG);
  }
}

ipcMain.handle('file:pdf', (_e, p) =>
  withWhitePaper(async () => {
    const buf = await win.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true });
    await fs.writeFile(p, buf);
  }),
);

ipcMain.handle('file:print', () =>
  withWhitePaper(() => new Promise((resolve) => win.webContents.print({ printBackground: true }, (ok) => resolve(ok)))),
);

// Thông tin máy in mặc định / ngoại tuyến lấy từ Windows (Chromium không cung cấp).
function windowsPrinterInfo() {
  if (process.platform !== 'win32') return Promise.resolve({});
  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', 'Get-CimInstance Win32_Printer | Select-Object Name,Default,WorkOffline | ConvertTo-Json -Compress'],
      { timeout: 8000, windowsHide: true },
      (err, stdout) => {
        if (err) return resolve({});
        try {
          const arr = [].concat(JSON.parse(stdout || '[]'));
          resolve(Object.fromEntries(arr.map((p) => [p.Name, { isDefault: !!p.Default, offline: !!p.WorkOffline }])));
        } catch {
          resolve({});
        }
      },
    );
  });
}

// Danh sách máy in cho màn hình In.
// Danh sách phông chữ đã cài (giống danh sách phông của Word). Lưu lại sau lần đọc đầu.
let fontList = null;
ipcMain.handle('fonts:list', () => {
  if (!fontList) {
    fontList = new Promise((resolve) => {
      if (process.platform !== 'win32') return resolve([]);
      execFile(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          '[Console]::OutputEncoding=[Text.Encoding]::UTF8; Add-Type -AssemblyName System.Drawing; (New-Object System.Drawing.Text.InstalledFontCollection).Families | ForEach-Object { $_.Name }',
        ],
        { timeout: 15000, windowsHide: true, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 },
        (err, stdout) => resolve(err ? [] : [...new Set(String(stdout).split(/\r?\n/).map((s) => s.trim()).filter(Boolean))]),
      );
    });
  }
  return fontList;
});
ipcMain.handle('print:printers', async () => {
  const [list, info] = await Promise.all([win.webContents.getPrintersAsync(), windowsPrinterInfo()]);
  return list.map((p) => ({
    name: p.name,
    displayName: p.displayName || p.name,
    description: p.description || '',
    isDefault: !!(info[p.name]?.isDefault ?? p.isDefault),
    offline: !!info[p.name]?.offline,
  }));
});

// "Thuộc tính Máy in": mở hộp thoại cài đặt của driver máy in (Printing Preferences) giống Word.
ipcMain.handle('print:properties', (_e, name) =>
  new Promise((resolve) => {
    if (process.platform !== 'win32' || typeof name !== 'string' || !name) return resolve(false);
    execFile('rundll32.exe', ['printui.dll,PrintUIEntry', '/e', '/n', name], { windowsHide: false }, (err) => resolve(!err));
  }),
);

// In trực tiếp (không hộp thoại) với cài đặt chọn trong màn hình In.
ipcMain.handle('print:run', (_e, o) =>
  withWhitePaper(() => new Promise((resolve) => {
    win.webContents.print(
      {
        silent: true,
        printBackground: true,
        deviceName: o.deviceName,
        copies: o.copies,
        collate: o.collate,
        duplexMode: o.duplexMode,
        landscape: o.landscape,
        pagesPerSheet: o.pagesPerSheet,
        ...(o.pageSize ? { pageSize: o.pageSize } : {}),
        ...(o.pageRanges && o.pageRanges.length ? { pageRanges: o.pageRanges } : {}),
      },
      (ok, reason) => resolve({ ok, reason: reason || '' }),
    );
  })),
);

ipcMain.on('edit', (_e, cmd) => {
  const wc = win && win.webContents;
  if (wc && ['cut', 'copy', 'paste', 'pasteAndMatchStyle', 'selectAll'].includes(cmd)) wc[cmd]();
});

ipcMain.handle('clipboard:text', () => clipboard.readText());
// Nội dung bộ nhớ tạm cho "Tùy chọn Dán" / "Dán Đặc biệt".
// ---- Lịch sử bộ nhớ tạm của Windows (Win+V) cho ngăn "Bộ nhớ tạm" ----
// Chromium/Electron không đọc được lịch sử này nên dùng một chương trình C# nhỏ (electron/cliphist.cs),
// biên dịch tại máy bằng csc.exe có sẵn trong .NET Framework và lưu trong thư mục dữ liệu của app.
let clipHistExe = null;
async function ensureClipHistExe() {
  if (process.platform !== 'win32') return null;
  if (clipHistExe) return clipHistExe;
  const crypto = require('crypto');
  const src = await fs.readFile(path.join(__dirname, 'cliphist.cs'), 'utf8');
  const hash = crypto.createHash('sha1').update(src).digest('hex').slice(0, 10);
  const dir = path.join(app.getPath('userData'), 'tools');
  const exe = path.join(dir, `cliphist-${hash}.exe`);
  try {
    await fs.access(exe);
    return (clipHistExe = exe);
  } catch {
    /* chưa có: biên dịch */
  }
  await fs.mkdir(dir, { recursive: true });
  const srcFile = path.join(dir, `cliphist-${hash}.cs`);
  await fs.writeFile(srcFile, src, 'utf8');
  const winDir = process.env.WINDIR || 'C:\\Windows';
  const fw = path.join(winDir, 'Microsoft.NET', process.arch === 'ia32' ? 'Framework' : 'Framework64', 'v4.0.30319');
  const wm = path.join(winDir, 'System32', 'WinMetadata');
  const args = [
    '/nologo', '/target:exe', '/platform:anycpu', `/out:${exe}`,
    `/r:${path.join(fw, 'System.Runtime.dll')}`, `/r:${path.join(fw, 'System.Drawing.dll')}`,
    `/r:${path.join(wm, 'Windows.ApplicationModel.winmd')}`, `/r:${path.join(wm, 'Windows.Storage.winmd')}`,
    `/r:${path.join(wm, 'Windows.Foundation.winmd')}`, srcFile,
  ];
  await new Promise((resolve, reject) =>
    execFile(path.join(fw, 'csc.exe'), args, { windowsHide: true, timeout: 60000 }, (err, stdout) =>
      err ? reject(new Error(stdout || err.message)) : resolve(),
    ),
  );
  return (clipHistExe = exe);
}

ipcMain.handle('clipboard:history', async () => {
  try {
    const exe = await ensureClipHistExe();
    if (!exe) return { enabled: false, items: [], error: 'unsupported' };
    const json = await new Promise((resolve, reject) =>
      execFile(exe, ['24'], { windowsHide: true, timeout: 30000, maxBuffer: 256 * 1024 * 1024, encoding: 'utf8' }, (err, stdout) =>
        err ? reject(err) : resolve(stdout),
      ),
    );
    return JSON.parse(json);
  } catch (err) {
    console.error('[clipboard:history]', err);
    return { enabled: false, items: [], error: String(err && err.message ? err.message : err) };
  }
});

// (Electron 45: clipboard.read() trả về các ClipboardItem theo MIME, giống API của trình duyệt.)
ipcMain.handle('clipboard:read', async () => {
  const out = { html: '', text: '', image: null, formats: [] };
  try {
    for (const item of await clipboard.read()) {
      out.formats.push(...item.types);
      const get = async (type) => (item.types.includes(type) ? item.getType(type) : null);
      if (!out.html) out.html = (await (await get('text/html'))?.text()) ?? '';
      if (!out.text) out.text = (await (await get('text/plain'))?.text()) ?? '';
      const png = !out.image && (await get('image/png'));
      if (png) out.image = `data:image/png;base64,${Buffer.from(await png.arrayBuffer()).toString('base64')}`;
    }
  } catch (err) {
    console.error('[clipboard]', err);
  }
  return out;
});
ipcMain.handle('shell:show', (_e, p) => shell.showItemInFolder(p));
ipcMain.handle('app:pending-file', () => {
  const f = pendingFile;
  pendingFile = null;
  return f;
});
ipcMain.on('doc:dirty', (_e, d) => { dirty = !!d; });
// "Chế độ toàn màn hình" của menu Hiển thị Ribbon.
ipcMain.on('window:fullscreen', (_e, on) => { if (win) win.setFullScreen(!!on); });
ipcMain.on('app:language', (_e, l) => { if (STRINGS[l]) lang = l; });
ipcMain.on('app:force-close', () => {
  forceClose = true;
  if (win) win.close();
});

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
