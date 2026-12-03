// Cầu nối an toàn giữa giao diện (renderer) và tiến trình chính.
const { contextBridge, ipcRenderer } = require('electron');

function listen(channel, cb) {
  const handler = (_e, ...args) => cb(...args);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

contextBridge.exposeInMainWorld('desktop', {
  openDialog: () => ipcRenderer.invoke('dialog:open'),
  openImageDialog: () => ipcRenderer.invoke('dialog:open-image'),
  saveDialog: (opts) => ipcRenderer.invoke('dialog:save', opts),
  confirmUnsaved: (name) => ipcRenderer.invoke('dialog:unsaved', name),
  folderDialog: (title, defaultPath) => ipcRenderer.invoke('dialog:folder', title, defaultPath),
  contentBounds: () => ipcRenderer.invoke('window:content-bounds'),
  onContentBounds: (cb) => listen('window:content-bounds', cb),
  popupShow: (name, b) => ipcRenderer.invoke('popup:show', name, b),
  popupFocus: (name) => ipcRenderer.invoke('popup:focus', name),
  popupIgnore: (name, on) => ipcRenderer.invoke('popup:ignore', name, on),
  recoveryWrite: (data) => ipcRenderer.invoke('recovery:write', data),
  recoveryRead: () => ipcRenderer.invoke('recovery:read'),
  recoveryClear: () => ipcRenderer.invoke('recovery:clear'),
  showError: (message, detail) => ipcRenderer.invoke('dialog:error', message, detail),
  readFile: (p) => ipcRenderer.invoke('file:read', p),
  writeFile: (p, data, opts) => ipcRenderer.invoke('file:write', p, data, opts),
  listVersions: (p) => ipcRenderer.invoke('versions:list', p),
  readVersion: (p, id) => ipcRenderer.invoke('versions:read', p, id),
  deleteVersion: (p, id) => ipcRenderer.invoke('versions:delete', p, id),
  printToPdf: (p) => ipcRenderer.invoke('file:pdf', p),
  print: () => ipcRenderer.invoke('file:print'),
  getPrinters: () => ipcRenderer.invoke('print:printers'),
  listFonts: () => ipcRenderer.invoke('fonts:list'),
  fileStats: (paths) => ipcRenderer.invoke('file:stats', paths),
  appPaths: () => ipcRenderer.invoke('app:paths'),
  onContextMenu: (cb) => {
    const h = (_e, p) => cb(p);
    ipcRenderer.on('ctx:menu', h);
    return () => ipcRenderer.removeListener('ctx:menu', h);
  },
  showNativeContextMenu: (p) => ipcRenderer.invoke('ctx:native', p),
  spellReplace: (w) => ipcRenderer.invoke('spell:replace', w),
  spellAdd: (w) => ipcRenderer.invoke('spell:add', w),
  openExternal: (url) => ipcRenderer.invoke('shell:open', url),
  printWith: (opts) => ipcRenderer.invoke('print:run', opts),
  printerProperties: (name) => ipcRenderer.invoke('print:properties', name),
  platform: process.platform,
  edit: (cmd) => ipcRenderer.send('edit', cmd),
  readClipboardText: () => ipcRenderer.invoke('clipboard:text'),
  readClipboard: () => ipcRenderer.invoke('clipboard:read'),
  clipboardHistory: () => ipcRenderer.invoke('clipboard:history'),
  showInFolder: (p) => ipcRenderer.invoke('shell:show', p),
  pendingFile: () => ipcRenderer.invoke('app:pending-file'),
  setDirty: (d) => ipcRenderer.send('doc:dirty', d),
  setLanguage: (lang) => ipcRenderer.send('app:language', lang),
  forceClose: () => ipcRenderer.send('app:force-close'),
  onCloseRequested: (cb) => listen('app:close-requested', cb),
  onOpenRequest: (cb) => listen('file:open-request', cb),
  setFullScreen: (on) => ipcRenderer.send('window:fullscreen', on),
  onLeftFullScreen: (cb) => listen('window:left-fullscreen', cb),
});
