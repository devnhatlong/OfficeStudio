import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { EditorContent, useEditor, type Editor, type JSONContent } from '@tiptap/react';
import { EditorState, TextSelection } from '@tiptap/pm/state';
import { buildExtensions } from './editor/extensions';
import type { PageLayout } from './editor/pagination';
import type { TabAlign, TabConfig, TabStop } from './editor/tabs';
import { applyPainter, capturePainter, setDocFontDefaults, type PainterData } from './editor/format';
import { pasteHtml, pasteModeFor } from './editor/paste';
import { CM, DEFAULT_PAGE, PAGE_GAP, findPreset, layoutMargins, mirrorShift, pageSizeCm, type MarginSetting, type PageSettings } from './lib/page';
import { desktop } from './lib/desktop';
import { I18nProvider, makeT, type Lang } from './i18n';
import { paraDefaultsCss, type ParaDefaults } from './lib/paraDefaults';
import { normalizeHtmlWhitespace, saveFilters, baseName, bytesToDataUrl, extOf, fileToDataUrl, fileToHtml, formatOf, serialize, stripExt } from './lib/files';
import type { AppApi, BackstageView, ModalState, RecoveryData, RibbonMode, ViewMode } from './appTypes';
import { getOptions, setOptions, useOptions } from './lib/options';
import { openPopups } from './lib/popupWindow';
import { Minimize2, MoreHorizontal } from 'lucide-react';
import { TitleBar } from './components/TitleBar';
import { Ribbon } from './components/Ribbon';
import { ContextMenu } from './components/ContextMenu';
import { migrateImages, newImageAttrs } from './editor/image';
import { ImageOverlay } from './components/ImageTools';
import { PageMarks } from './components/PageMarks';
import { Caret } from './components/Caret';
import { TableLines } from './components/TableLines';
import { HFEditor, HFLayer, type HFEditState } from './components/HeaderFooter';
import { printCss, type HeaderFooterAttr } from './editor/headerFooter';
import { setTableColumnWidths, tableFit } from './editor/tableFit';
import { Ruler, TabSelector } from './components/Ruler';
import { VRuler } from './components/VRuler';
import { StatusBar } from './components/StatusBar';
import { FindPanel } from './components/FindPanel';
import { Backstage } from './components/Backstage';
import { Dialogs } from './components/Dialogs';
import { ClipboardPane, useClipboardHistory } from './components/ClipboardPane';

const PREFS_KEY = 'officestudio.writer.prefs';
const RECENT_KEY = 'officestudio.writer.recent';
const DOC_EXT = /^(docx|html?|txt|md)$/;

interface Prefs {
  page: PageSettings;
  zoom: number;
  showRuler: boolean;
  spellcheck: boolean;
  lang: Lang;
  /** Mặc định đoạn văn cho tài liệu mới ("Đặt làm Mặc định" → mọi tài liệu mới). */
  paraDefaults: ParaDefaults | null;
  lastMargins: MarginSetting | null;
  /** Thiết lập trang cho tài liệu mới ("Đặt làm Mặc định" trong Thiết lập trang). */
  defaultPage: PageSettings | null;
  ribbonMode: RibbonMode;
  showQAT: boolean;
}
function loadPrefs(): Prefs {
  const d: Prefs = { page: DEFAULT_PAGE, zoom: 1, showRuler: true, spellcheck: true, lang: 'vi', paraDefaults: null, lastMargins: null, defaultPage: null, ribbonMode: 'always', showQAT: true };
  try {
    return { ...d, ...JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') };
  } catch {
    return d;
  }
}
/** Bản tự phục hồi còn lại từ lần chạy trước (đọc một lần lúc khởi động, trước mọi lệnh xóa). */
const recoveryGate: Promise<string | null> = desktop?.recoveryRead?.().catch(() => null) ?? Promise.resolve(null);

const loadRecent = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
  } catch {
    return [];
  }
};

function pickFile(accept: string) {
  return new Promise<File | null>((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.click();
  });
}

function download(data: Uint8Array | string, name: string) {
  const blob = new Blob([data as BlobPart]);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Một tờ giấy trắng phía sau vùng soạn thảo (dấu góc lề vẽ riêng ở PageMarks để không bị nhòe). */
function Sheet({ index, top, left, W, H, page, onBlankClick }: { index: number; top: number; left: number; W: number; H: number; page: PageSettings; onBlankClick?: () => void }) {
  return (
    <div
      className="sheet"
      style={{ top, height: H, width: W, left: left + mirrorShift(page, index) }}
      onMouseDown={
        onBlankClick &&
        ((e) => {
          e.preventDefault();
          onBlankClick();
        })
      }
    />
  );
}

export default function App() {
  const prefs = useMemo(loadPrefs, []);
  const [page, setPage] = useState<PageSettings>(prefs.page);
  const [zoom, setZoomState] = useState(prefs.zoom);
  const [showRuler, setShowRuler] = useState(prefs.showRuler);
  const [spellcheck, setSpellcheck] = useState(prefs.spellcheck);
  // Tùy chọn ▸ Hiển thị ▸ Luôn hiện dấu định dạng.
  const [showMarks, setShowMarks] = useState(() => getOptions().showMarks);
  const opts = useOptions();
  const [viewMode, setViewMode] = useState<ViewMode>('print');
  const [lang, setLang] = useState<Lang>(prefs.lang === 'en' ? 'en' : 'vi');
  const [globalDefaults, setGlobalDefaults] = useState<ParaDefaults | null>(prefs.paraDefaults ?? null);
  const [lastMargins, setLastMargins] = useState<MarginSetting | null>(prefs.lastMargins ?? null);
  const [defaultPage, setDefaultPage] = useState<PageSettings | null>(prefs.defaultPage ?? null);
  // Menu "Hiển thị Ribbon". Không khởi động lại ở chế độ toàn màn hình.
  const [ribbonMode, setRibbonModeState] = useState<RibbonMode>(prefs.ribbonMode === 'tabs' ? 'tabs' : 'always');
  const [ribbonPeek, setRibbonPeek] = useState(false);
  // Loại tab đang chọn ở ô góc thước (dùng khi bấm lên thước để đặt tab).
  const [tabType, setTabType] = useState<TabAlign>('left');
  const [showQAT, setShowQAT] = useState(prefs.showQAT !== false);
  const setRibbonMode = (m: RibbonMode) => {
    setRibbonModeState(m);
    setRibbonPeek(false);
    desktop?.setFullScreen?.(m === 'full');
  };
  const [docDefaults, setDocDefaults] = useState<ParaDefaults | null>(prefs.paraDefaults ?? null);
  const t = useMemo(() => makeT(lang), [lang]);
  // name = null: tài liệu chưa đặt tên, hiển thị "Tài liệu{n}" / "Document{n}" theo ngôn ngữ.
  const [docInfo, setDocInfo] = useState<{ path: string | null; name: string | null; n: number }>({ path: null, name: null, n: 1 });
  const docName = docInfo.name ?? t('common.untitled', { n: docInfo.n });
  const [dirty, setDirtyState] = useState(false);
  const [pages, setPages] = useState(1);
  const [backstage, setBackstage] = useState<BackstageView | null>(null);
  const [find, setFind] = useState<{ mode: 'find' | 'replace'; term: string } | null>(null);
  const [modal, setModal] = useState<ModalState | null>(null);
  const [painter, setPainter] = useState<PainterData | null>(null);
  const [recent, setRecent] = useState<string[]>(loadRecent);
  const [toast, setToast] = useState<string | null>(null);
  // Đầu trang / chân trang đang sửa và trình soạn thảo riêng của nó.
  const [hfEdit, setHfEdit] = useState<HFEditState | null>(null);
  const [hfEditor, setHfEditor] = useState<Editor | null>(null);

  const untitled = useRef(1);
  const dirtyRef = useRef(false);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const stackRef = useRef<HTMLDivElement>(null);
  const outerRef = useRef<HTMLDivElement>(null);
  const layout = useRef<PageLayout>({ enabled: true, pageHeight: 1123, gap: PAGE_GAP, marginTop: 76, marginBottom: 76, onPages: setPages }).current;
  const tabConfig = useRef<TabConfig>({ defaultTab: prefs.page.defaultTab ?? 1.27 }).current;

  const setDirty = (d: boolean) => {
    dirtyRef.current = d;
    setDirtyState(d);
    desktop?.setDirty(d);
    // Đã lưu / mở tài liệu khác: bản tự phục hồi không còn cần (đợi đọc xong bản cũ lúc khởi động).
    if (!d) void recoveryGate.then(() => desktop?.recoveryClear?.());
  };

  const editorRef = useRef<Editor | null>(null);
  const insertImageFiles = async (files: File[], pos?: number) => {
    const ed = editorRef.current;
    if (!ed) return;
    for (const f of files) {
      const src = await fileToDataUrl(f);
      const c = ed.chain().focus();
      if (pos != null) c.insertContentAt(pos, { type: 'image', attrs: newImageAttrs(src) });
      else c.insertContent({ type: 'image', attrs: newImageAttrs(src) });
      c.run();
    }
  };

  const editor = useEditor({
    extensions: useMemo(() => buildExtensions(layout, tabConfig), [layout, tabConfig]),
    content: '<p></p>',
    shouldRerenderOnTransaction: true,
    editorProps: {
      attributes: { class: 'doc', spellcheck: String(prefs.spellcheck) },
      handlePaste: (_view, event) => {
        const html = event.clipboardData?.getData('text/html') ?? '';
        const files = Array.from(event.clipboardData?.files ?? []).filter((f) => f.type.startsWith('image/'));
        if (files.length && !html) {
          void insertImageFiles(files);
          return true;
        }
        // Kiểu dán: nút trong menu Dán, hoặc "Đặt Dán Mặc định" (trong tài liệu / từ chương trình khác).
        const mode = pasteModeFor(html);
        const ed = editorRef.current;
        if (mode === 'keep' || !ed) return false;
        pasteHtml(ed, html, event.clipboardData?.getData('text/plain') ?? '', mode);
        return true;
      },
      handleDrop: (view, event, _slice, moved) => {
        if (moved) return false;
        const files = Array.from(event.dataTransfer?.files ?? []).filter((f) => f.type.startsWith('image/'));
        if (!files.length) return false;
        const at = view.posAtCoords({ left: event.clientX, top: event.clientY });
        void insertImageFiles(files, at?.pos);
        return true;
      },
      handleClick: (_view, _pos, event) => {
        if (!(event.ctrlKey || event.metaKey)) return false;
        const a = (event.target as HTMLElement).closest('a');
        if (a?.href) {
          window.open(a.href, '_blank');
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ transaction }) => {
      // Xem trước trực tiếp (rê chuột trên bảng hiệu ứng) không tính là đã sửa tài liệu.
      if (transaction.getMeta('preview')) return;
      if (!dirtyRef.current) setDirty(true);
    },
  });
  editorRef.current = editor;
  const clip = useClipboardHistory(editor);
  const [clipPane, setClipPane] = useState(false);

  const flash = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2200);
  };
  const showError = (msg: string, err?: unknown) => {
    console.error(msg, err);
    if (desktop) void desktop.showError(msg, err ? String(err) : undefined);
    else alert(`${msg}\n${err ?? ''}`);
  };

  // ---------- Nạp / lưu tài liệu ----------
  const loadContent = (
    content: string | JSONContent,
    path: string | null,
    name: string | null,
    pageSettings?: PageSettings,
    paraDefaults?: ParaDefaults | null,
  ) => {
    if (!editor) return;
    if (pageSettings) setPage(pageSettings);
    // Tệp có lưu mặc định riêng thì dùng của tệp; còn lại dùng mặc định cho tài liệu mới.
    setDocDefaults(paraDefaults !== undefined ? paraDefaults : globalDefaults);
    editor.commands.clearSearch();
    // HTML: giữ ký tự Tab (mặc định trình phân tích HTML gộp Tab thành dấu cách).
    if (typeof content === 'string') {
      editor.commands.setContent(normalizeHtmlWhitespace(content), { emitUpdate: false, parseOptions: { preserveWhitespace: true } });
    } else editor.commands.setContent(migrateImages(content), { emitUpdate: false });
    // Tài liệu mới: xoá lịch sử hoàn tác.
    const s = editor.state;
    editor.view.updateState(EditorState.create({ doc: s.doc, plugins: s.plugins, selection: TextSelection.atStart(s.doc) }));
    setDocInfo({ path, name, n: untitled.current });
    setDirty(false);
    setFind(null);
    workspaceRef.current?.scrollTo({ top: 0 });
    editor.commands.focus('start');
  };

  const addRecent = (p: string) => {
    setRecent((r) => {
      const next = [p, ...r.filter((x) => x !== p)].slice(0, 12);
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      return next;
    });
  };

  const writeTo = async (path: string): Promise<boolean> => {
    if (!editor || !desktop) return false;
    try {
      const data = await serialize(editor, formatOf(path), page, stripExt(baseName(path)), docDefaults);
      const o = getOptions();
      await desktop.writeFile(path, data, { backupDays: o.keepVersions ? Math.max(1, o.versionDays) : 0 });
      setDocInfo((d) => ({ ...d, path, name: baseName(path) }));
      setDirty(false);
      addRecent(path);
      flash(t('msg.saved', { name: baseName(path) }));
      return true;
    } catch (e) {
      showError(t('msg.saveFail'), e);
      return false;
    }
  };

  const saveAs = async (): Promise<boolean> => {
    if (!editor) return false;
    // Tùy chọn ▸ Lưu: định dạng và thư mục mặc định cho tài liệu chưa có tệp.
    const o = getOptions();
    const folder = o.defaultFolder.trim().replace(/[\\/]+$/, '');
    const defName = docInfo.path ?? `${folder ? `${folder}\\` : ''}${stripExt(docName)}.${o.defaultFormat}`;
    if (!desktop) {
      download(await serialize(editor, 'docx', page, stripExt(docName), docDefaults), `${stripExt(docName)}.docx`);
      setDirty(false);
      return true;
    }
    const fmt = formatOf(defName);
    const filters = saveFilters(t);
    const path = await desktop.saveDialog({ defaultPath: defName, filters: [...filters.filter((f) => f.extensions[0] === fmt), ...filters.filter((f) => f.extensions[0] !== fmt)] });
    return path ? writeTo(path) : false;
  };

  const save = async (): Promise<boolean> => (docInfo.path && extOf(docInfo.path) !== 'md' ? writeTo(docInfo.path) : saveAs());

  const confirmDiscard = async (): Promise<boolean> => {
    if (!dirtyRef.current) return true;
    if (!desktop) return window.confirm(t('msg.discard'));
    const r = await desktop.confirmUnsaved(docName);
    if (r === 'cancel') return false;
    if (r === 'save') return save();
    return true;
  };

  const newDoc = async (html?: string, tpl?: { page?: PageSettings; para?: ParaDefaults }) => {
    if (!(await confirmDiscard())) return;
    untitled.current += 1;
    // Tài liệu mới dùng thiết lập trang mặc định ("Đặt làm Mặc định" trong Thiết lập trang);
    // mẫu có thể mang thiết lập riêng (vd. Văn bản hành chính theo NĐ30) — chỉ cho tài liệu này.
    loadContent(html ?? '<p></p>', null, null, tpl?.page ?? defaultPage ?? undefined, tpl?.para);
  };

  const openDoc = async (path?: string) => {
    if (!(await confirmDiscard())) return;
    try {
      if (!desktop) {
        const f = await pickFile('.docx,.html,.htm,.txt,.md');
        if (!f) return;
        const d = await fileToHtml(f.name, new Uint8Array(await f.arrayBuffer()));
        loadContent(d.content, null, f.name, d.page, d.paraDefaults);
        return;
      }
      const p = path ?? (await desktop.openDialog());
      if (!p) return;
      const { content, page: pg, paraDefaults, warnings } = await fileToHtml(p, await desktop.readFile(p));
      loadContent(content, p, baseName(p), pg, paraDefaults);
      addRecent(p);
      if (warnings.length) flash(t('msg.openWarn'));
    } catch (e) {
      if (path) {
        setRecent((r) => {
          const next = r.filter((x) => x !== path);
          localStorage.setItem(RECENT_KEY, JSON.stringify(next));
          return next;
        });
      }
      showError(t('msg.openFail'), e);
    }
  };

  const exportPdf = async () => {
    if (!desktop) return window.print();
    const path = await desktop.saveDialog({ title: t('msg.pdfTitle'), defaultPath: `${stripExt(docName)}.pdf`, filters: [{ name: t('filter.pdf'), extensions: ['pdf'] }] });
    if (!path) return;
    try {
      await desktop.printToPdf(path);
      flash(t('msg.exported', { name: baseName(path) }));
    } catch (e) {
      showError(t('msg.pdfFail'), e);
    }
  };

  const print = async () => {
    if (desktop) await desktop.print();
    else window.print();
  };

  const insertImage = async () => {
    if (!editor) return;
    try {
      if (!desktop) {
        const f = await pickFile('image/*');
        if (f) await insertImageFiles([f]);
        return;
      }
      const p = await desktop.openImageDialog();
      if (!p) return;
      editor.chain().focus().insertContent({ type: 'image', attrs: newImageAttrs(bytesToDataUrl(await desktop.readFile(p), p)) }).run();
    } catch (e) {
      showError(t('msg.imageFail'), e);
    }
  };

  // ---------- Bố cục trang ----------
  const size = pageSizeCm(page);
  const W = size.w * CM;
  const H = size.h * CM;
  const printLayout = viewMode === 'print';
  const stackH = pages * H + (pages - 1) * PAGE_GAP;

  // ---------- Nhiều trang (như Word): thu nhỏ dưới 100% mà đủ chỗ thì xếp các trang thành hàng ----------
  const [wsW, setWsW] = useState(0);
  const [wsH, setWsH] = useState(0);
  useEffect(() => {
    const el = workspaceRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      setWsW(el.clientWidth);
      setWsH(el.clientHeight);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const GAP_PX = 14; // khoảng cách giữa các trang trên màn hình
  const cols = printLayout && zoom < 1 && pages > 1 ? Math.max(1, Math.min(pages, Math.floor((wsW - 40 + GAP_PX) / (W * zoom + GAP_PX)))) : 1;
  const multi = cols > 1;
  const gapG = GAP_PX / zoom; // cùng khoảng cách đó, tính theo toạ độ trang (trước khi thu phóng)
  const rows = Math.ceil(pages / cols);
  const gridW = multi ? cols * W + (cols - 1) * gapG : W;
  const gridH = multi ? rows * H + (rows - 1) * gapG : stackH;
  /** Vị trí tờ giấy thứ i trong lưới (toạ độ trang). */
  const sheetPos = (i: number) => (multi ? { left: (i % cols) * (W + gapG), top: Math.floor(i / cols) * (H + gapG) } : { left: 0, top: i * (H + PAGE_GAP) });
  useEffect(() => {
    layout.grid = multi ? { cols, pageWidth: W, gapX: gapG, gapY: gapG } : null;
    if (editor) editor.view.dispatch(editor.state.tr.setMeta('layoutChanged', true));
  }, [editor, layout, multi, cols, W, gapG]);

  const setZoom = (z: number) => setZoomState(Math.min(5, Math.max(0.1, z)));
  const fitWidth = () => {
    const w = workspaceRef.current?.clientWidth ?? 1000;
    setZoom(Math.floor(((w - 48) / W) * 100) / 100);
  };

  const lm = layoutMargins(page); // lề thực tế (đã cộng gáy sách)
  useEffect(() => {
    layout.enabled = printLayout;
    layout.pageHeight = H;
    layout.marginTop = lm.top * CM;
    layout.marginBottom = lm.bottom * CM;
    // Bảng không được rộng hơn vùng soạn thảo (như Word): bộ TableFit dùng giá trị này.
    tableFit.maxWidth = printLayout ? W - (lm.left + lm.right) * CM - 2 : 0; // trừ đường viền ngoài của bảng
    if (editor) editor.view.dispatch(editor.state.tr.setMeta('layoutChanged', true));
  }, [editor, layout, printLayout, H, W, lm.top, lm.bottom, lm.left, lm.right]);

  // Khoảng tab mặc định của tài liệu (hộp thoại Tabs).
  useEffect(() => {
    tabConfig.defaultTab = page.defaultTab ?? 1.27;
    if (editor) editor.view.dispatch(editor.state.tr.setMeta('tabsChanged', true));
  }, [editor, tabConfig, page.defaultTab]);

  // Căn dọc trang (Giữa / Dưới): khi tài liệu chỉ có một trang, đẩy nội dung xuống bằng khoảng trống phía trên.
  const [vOffset, setVOffset] = useState(0);
  useLayoutEffect(() => {
    const dom = editor?.view.dom as HTMLElement | undefined;
    if (!dom || !printLayout || pages > 1 || !page.vAlign || page.vAlign === 'top' || page.vAlign === 'justify') {
      if (vOffset) setVOffset(0);
      return;
    }
    const kids = Array.from(dom.children) as HTMLElement[];
    if (!kids.length) return;
    const first = kids[0];
    const last = kids[kids.length - 1];
    const content = last.offsetTop + last.offsetHeight - first.offsetTop;
    const free = Math.max(0, H - (lm.top + lm.bottom) * CM - content);
    const want = Math.round(page.vAlign === 'center' ? free / 2 : free);
    if (Math.abs(want - vOffset) > 1) setVOffset(want);
  });

  useEffect(() => {
    localStorage.setItem(
      PREFS_KEY,
      JSON.stringify({ page, zoom, showRuler, spellcheck, lang, paraDefaults: globalDefaults, lastMargins, defaultPage, ribbonMode, showQAT }),
    );
  }, [page, zoom, showRuler, spellcheck, lang, globalDefaults, lastMargins, defaultPage, ribbonMode, showQAT]);

  // Thoát toàn màn hình bằng cách khác (vd. phím của hệ thống) -> quay về "Luôn hiện Ribbon".
  useEffect(() => desktop?.onLeftFullScreen?.(() => setRibbonModeState((m) => (m === 'full' ? 'always' : m))), []);

  // Định dạng đoạn mặc định của tài liệu hiện tại.
  useEffect(() => {
    let el = document.getElementById('para-defaults-style');
    if (!el) {
      el = document.createElement('style');
      el.id = 'para-defaults-style';
      document.head.appendChild(el);
    }
    el.textContent = paraDefaultsCss(docDefaults, '.ProseMirror');
    setDocFontDefaults(docDefaults?.fontFamily ?? null, docDefaults?.fontSize ?? null);
    if (editor) editor.view.dispatch(editor.state.tr.setMeta('layoutChanged', true));
  }, [docDefaults, editor]);

  useEffect(() => {
    document.documentElement.lang = lang;
    desktop?.setLanguage?.(lang); // preload cũ (phiên dev chưa khởi động lại) không có hàm này
  }, [lang]);

  useEffect(() => {
    editor?.view.dom.setAttribute('spellcheck', String(spellcheck));
  }, [editor, spellcheck]);

  useEffect(() => {
    document.title = `${docName}${dirty ? ' •' : ''} - OfficeStudio Writer`;
  }, [docName, dirty]);

  const hfAttr = (editor?.state.doc.attrs.headerFooter as HeaderFooterAttr | null) ?? null;
  // Khổ giấy & lề khi in / xuất PDF.
  useEffect(() => {
    let el = document.getElementById('page-print-style');
    if (!el) {
      el = document.createElement('style');
      el.id = 'page-print-style';
      document.head.appendChild(el);
    }
    const m = layoutMargins(page);
    el.textContent =
      `@page { size: ${size.w}cm ${size.h}cm; margin: ${m.top}cm ${m.right}cm ${m.bottom}cm ${m.left}cm; }` +
      // Lề đối xứng: trang trái (chẵn) có lề Trong ở bên phải.
      (page.mirror ? `@page :left { margin-left: ${m.right}cm; margin-right: ${m.left}cm; }` : '') +
      // Đầu trang / chân trang / số trang khi in.
      printCss(hfAttr ?? {}, page.diffFirst, `${docDefaults?.fontSize ?? 13}pt '${docDefaults?.fontFamily ?? 'Times New Roman'}'`);
  }, [page, size.w, size.h, hfAttr, docDefaults]);

  // "Thiết lập Tùy chỉnh Gần nhất": nhớ lề không trùng mẫu nào.
  useEffect(() => {
    if (!findPreset(page)) setLastMargins({ m: page.margins, mirror: page.mirror });
  }, [page]);

  // ---------- Sao chép định dạng ----------
  const painterRef = useRef<PainterData | null>(null);
  painterRef.current = painter;
  useEffect(() => {
    if (!editor) return;
    const up = () => {
      const p = painterRef.current;
      if (!p) return;
      setTimeout(() => {
        if (editor.state.selection.empty) return;
        applyPainter(editor, p);
        setPainter(null);
      });
    };
    const dom = editor.view.dom;
    dom.addEventListener('mouseup', up);
    return () => dom.removeEventListener('mouseup', up);
  }, [editor]);

  // ---------- Bút tô sáng (bấm nút Tô sáng khi chưa chọn chữ, như Word) ----------
  const [highlightPen, setHighlightPen] = useState<string | null>(null);
  const penRef = useRef<string | null>(null);
  penRef.current = highlightPen;
  useEffect(() => {
    if (!editor) return;
    const up = () => {
      setTimeout(() => {
        const pen = penRef.current;
        const { empty, to } = editor.state.selection;
        if (!pen || empty) return;
        const c = editor.chain();
        if (pen === 'none') c.unsetHighlight();
        else c.setHighlight({ color: pen });
        c.setTextSelection(to).run(); // vẫn giữ bút để tô tiếp
      });
    };
    const dom = editor.view.dom;
    dom.addEventListener('mouseup', up);
    return () => dom.removeEventListener('mouseup', up);
  }, [editor]);

  // ---------- Phím tắt & sự kiện hệ thống ----------
  const api = useRef<AppApi | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const a = api.current;
      if (!a) return;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      let handled = true;
      if (e.key === 'Escape' && backstageRef.current) setBackstage(null);
      else if (e.key === 'Escape' && painterRef.current) setPainter(null);
      else if (e.key === 'Escape' && penRef.current) setHighlightPen(null);
      else if (e.key === 'Escape' && a.ribbonMode === 'full') a.setRibbonMode('always');
      else if (mod && e.key === 'F1') a.setRibbonMode(a.ribbonMode === 'always' ? 'tabs' : 'always');
      // Như Word: F12 Lưu thành, Shift+F12 Lưu, Ctrl+F12 Mở, Ctrl+F2 Xem trước khi in.
      else if (mod && e.key === 'F12') void a.openDoc();
      else if (e.shiftKey && e.key === 'F12') void a.save();
      else if (e.key === 'F12') void a.saveAs();
      else if (mod && e.key === 'F2') a.openBackstage('print');
      // Như Word: Ctrl+Shift+S mở "Áp dụng Kiểu" (Lưu thành là F12).
      else if (mod && e.shiftKey && !e.altKey && k === 's') a.openModal({ kind: 'applyStyles' });
      // Ctrl+Alt+V: Dán Đặc biệt; Ctrl+Shift+V: dán chỉ giữ văn bản (Microsoft 365).
      else if (mod && e.altKey && !e.shiftKey && k === 'v') a.openModal({ kind: 'pasteSpecial' });
      else if (mod && e.shiftKey && k === 'v') desktop?.edit('pasteAndMatchStyle');
      // Ctrl+Shift+C: sao chép định dạng (Format Painter).
      else if (mod && e.shiftKey && !e.altKey && k === 'c') a.togglePainter();
      // Ctrl+* (Ctrl+Shift+8): hiện / ẩn dấu định dạng ¶.
      else if (mod && !e.altKey && (e.key === '*' || (e.shiftKey && e.code === 'Digit8'))) a.setShowMarks(!a.showMarks);
      // Ctrl+W: đóng tài liệu (hỏi lưu nếu chưa lưu).
      else if (mod && !e.shiftKey && !e.altKey && k === 'w') window.close();
      else if (mod && !e.shiftKey && !e.altKey && k === 's') void a.save();
      else if (mod && !e.shiftKey && !e.altKey && k === 'o') void a.openDoc();
      else if (mod && !e.shiftKey && !e.altKey && k === 'n') void a.newDoc();
      else if (mod && !e.shiftKey && !e.altKey && k === 'p') a.openBackstage('print'); // như Word: Ctrl+P mở màn hình In
      else if (mod && !e.shiftKey && !e.altKey && k === 'f') a.openFind('find');
      else if (mod && !e.shiftKey && !e.altKey && k === 'h') a.openFind('replace');
      else if (mod && !e.shiftKey && !e.altKey && k === 'k') a.openModal({ kind: 'link' });
      // Phông chữ (như Word): Ctrl+D mở hộp thoại; Ctrl+Shift+F / P vào ô Phông / Cỡ (Ribbon ẩn thì mở hộp thoại).
      else if (mod && !e.shiftKey && !e.altKey && k === 'd') a.openModal({ kind: 'font' });
      else if (mod && e.shiftKey && !e.altKey && (k === 'f' || k === 'p')) {
        if (a.ribbonMode === 'always') window.dispatchEvent(new CustomEvent('ribbon:focus', { detail: k === 'f' ? 'font' : 'fontSize' }));
        else a.openModal({ kind: 'font' });
      }
      else handled = false;
      if (handled) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const backstageRef = useRef(backstage);
  backstageRef.current = backstage;

  useEffect(() => {
    const ws = workspaceRef.current;
    if (!ws) return;
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      // Như Word: đang Ctrl+cuộn để thu phóng thì tạm ẩn khung chọn ảnh, Tùy chọn Bố trí và menu chuột phải.
      window.dispatchEvent(new Event('app:zooming'));
      setZoomState((z) => Math.min(5, Math.max(0.1, Math.round((z - Math.sign(e.deltaY) * 0.1) * 10) / 10)));
    };
    ws.addEventListener('wheel', wheel, { passive: false });
    return () => ws.removeEventListener('wheel', wheel);
  }, []);

  useEffect(() => {
    if (!desktop) return;
    const offClose = desktop.onCloseRequested(async () => {
      const a = api.current;
      if (!a) return;
      if (await confirmRef.current()) {
        // Đóng có chủ ý (đã lưu hoặc chọn Không lưu): xóa bản tự phục hồi.
        await recoveryGate;
        await desktop!.recoveryClear?.().catch(() => undefined);
        desktop!.forceClose();
      }
    });
    const offOpen = desktop.onOpenRequest((p) => void api.current?.openDoc(p));
    void desktop.pendingFile().then((p) => {
      if (p) void api.current?.openDoc(p);
    });
    return () => {
      offClose();
      offOpen();
    };
  }, []);
  const confirmRef = useRef(confirmDiscard);
  confirmRef.current = confirmDiscard;

  // ---------- Tự phục hồi (Tùy chọn ▸ Lưu) ----------
  const snapshotRef = useRef<() => RecoveryData | null>(() => null);
  snapshotRef.current = () =>
    editor ? { name: docInfo.name, path: docInfo.path, time: Date.now(), content: editor.getJSON(), page, paraDefaults: docDefaults } : null;
  useEffect(() => {
    if (!desktop?.recoveryWrite || !opts.autoRecover) return;
    const id = window.setInterval(() => {
      const snap = dirtyRef.current ? snapshotRef.current() : null;
      if (snap) void recoveryGate.then(() => desktop!.recoveryWrite!(JSON.stringify(snap))).catch(() => undefined);
    }, Math.max(1, opts.autoRecoverMin) * 60_000);
    return () => window.clearInterval(id);
  }, [opts.autoRecover, opts.autoRecoverMin]);
  // Khởi động: còn bản tự phục hồi (lần trước đóng bất thường) → hỏi có khôi phục không.
  useEffect(() => {
    void recoveryGate.then((raw) => {
      if (!raw) return;
      try {
        const data = JSON.parse(raw) as RecoveryData;
        if (data?.content) setModal({ kind: 'recover', data });
      } catch {
        /* tệp hỏng: bỏ qua */
      }
    });
  }, []);

  // Kéo thả tệp tài liệu vào cửa sổ để mở.
  useEffect(() => {
    const over = (e: DragEvent) => e.preventDefault();
    const drop = async (e: DragEvent) => {
      const f = e.dataTransfer?.files?.[0];
      if (!f || !DOC_EXT.test(extOf(f.name))) return;
      e.preventDefault();
      const a = api.current;
      if (!a) return;
      if (!(await confirmRef.current())) return;
      const d = await fileToHtml(f.name, new Uint8Array(await f.arrayBuffer()));
      loadRef.current(d.content, null, f.name, d.page, d.paraDefaults);
    };
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', drop);
    };
  }, []);
  const loadRef = useRef(loadContent);
  loadRef.current = loadContent;

  if (!editor) return null;

  const app: AppApi = {
    editor,
    page,
    setPage,
    zoom,
    setZoom,
    fitWidth,
    showRuler,
    setShowRuler,
    showMarks,
    setShowMarks,
    viewMode,
    setViewMode,
    spellcheck,
    setSpellcheck,
    painter,
    paraDefaults: docDefaults,
    lastMargins,
    setDefaultPage,
    defaultPage,
    globalDefaults,
    setGlobalDefaults,
    hfEdit,
    setHfEdit: (v) => {
      setHfEdit(v);
      if (!v) editor.commands.focus();
    },
    hfEditor,
    restoreRecovery: (d) => {
      loadContent(d.content as JSONContent, null, d.name, d.page, d.paraDefaults);
      setDirty(true);
    },
    openVersion: async (path, id, name) => {
      if (!desktop?.readVersion || !(await confirmDiscard())) return;
      try {
        const d = await fileToHtml(id, await desktop.readVersion(path, id));
        // Mở thành bản sao chưa lưu: không đụng tới tệp gốc.
        loadContent(d.content, null, name, d.page, d.paraDefaults);
      } catch (e) {
        showError(t('msg.openFail'), e);
      }
    },
    restoreVersion: async (path, id) => {
      if (!desktop?.readVersion || !(await confirmDiscard())) return false;
      try {
        const bytes = await desktop.readVersion(path, id);
        // Bản đang có trong tệp cũng được giữ lại làm phiên bản trước, nên khôi phục không làm mất gì.
        await desktop.writeFile(path, bytes, { backupDays: Math.max(1, getOptions().versionDays) });
        setDirty(false);
        await openDoc(path);
        flash(t('ver.restored'));
        return true;
      } catch (e) {
        showError(t('msg.saveFail'), e);
        return false;
      }
    },
    toggleClipboardPane: () => setClipPane((v) => !v),
    ribbonMode,
    setRibbonMode,
    ribbonPeek,
    setRibbonPeek,
    showQAT,
    setShowQAT,
    highlightPen,
    setHighlightPen: (c) => {
      setHighlightPen(c);
      if (c) setPainter(null);
      editor.commands.focus();
    },
    setParaDefaults: (d, scope) => {
      // Hộp thoại Đoạn văn không gửi phông → giữ phông mặc định đã đặt trước đó.
      const merged: ParaDefaults = {
        ...d,
        fontFamily: 'fontFamily' in d ? d.fontFamily : docDefaults?.fontFamily,
        fontSize: 'fontSize' in d ? d.fontSize : docDefaults?.fontSize,
      };
      setDocDefaults(merged);
      if (scope === 'all') setGlobalDefaults(merged);
      setDirty(true);
    },
    togglePainter: () => setPainter((p) => (p ? null : capturePainter(editor))),
    openFind: (mode) => {
      const { from, to, empty } = editor.state.selection;
      const sel = empty ? '' : editor.state.doc.textBetween(from, to, ' ').slice(0, 200);
      setFind((f) => ({ mode, term: sel || f?.term || '' }));
    },
    openModal: setModal,
    openBackstage: (v = 'home') => setBackstage(v),
    newDoc,
    openDoc,
    save,
    saveAs,
    exportPdf,
    print,
    insertImage,
  };
  api.current = app;
  // Móc kiểm thử tự động (electron/main.cjs: OS_EVAL_FILE).
  (window as unknown as { __writer: unknown }).__writer = {
    app,
    serialize: (fmt: 'docx' | 'html' | 'txt') => serialize(editor, fmt, page, 'test', docDefaults),
    fileToHtml,
    setLang,
    getOptions,
    setOptions,
    popups: openPopups,
    pasteHtml: (html: string, text: string, mode: 'keep' | 'merge' | 'text') => pasteHtml(editor, html, text, mode),
  };

  // Trang hiện tại theo vị trí con trỏ.
  /** Nhiều trang: bấm vào chỗ trống của một trang → con trỏ về cuối nội dung của trang đó. */
  const caretToPage = (i: number) => {
    const bs = layout.blocks?.filter((b) => b.page === i);
    if (!bs?.length) return;
    editor.chain().focus().setTextSelection(Math.max(1, bs[bs.length - 1].end - 1)).run();
  };

  let curPage = 1;
  const head = editor.state.selection.head;
  const hit = layout.blocks?.find((b) => head >= b.pos && head <= b.end);
  if (printLayout && multi && hit) curPage = hit.page + 1;
  else if (printLayout && stackRef.current) {
    try {
      const c = editor.view.coordsAtPos(editor.state.selection.head);
      const top = stackRef.current.getBoundingClientRect().top;
      curPage = Math.min(pages, Math.max(1, Math.floor((c.top - top) / zoom / (H + PAGE_GAP)) + 1));
    } catch {
      /* chưa vẽ xong */
    }
  }
  const pa = editor.state.selection.$from.parent.attrs;
  // Định dạng mặc định (kiểu Normal) chỉ áp cho đoạn thường ở cấp cao nhất (xem paraDefaultsCss).
  const $sel = editor.state.selection.$from;
  const inheritsDefaults = $sel.depth === 1 && $sel.parent.type.name === 'paragraph' && !pa.styleName;
  const indent = { left: pa.indentLeft || 0, right: pa.indentRight || 0, first: pa.indentFirst ?? (inheritsDefaults ? docDefaults?.indentFirst : 0) ?? 0 };
  // Con trỏ trong bảng: mép các cột (cm, tính từ lề trái) để thước hiện dấu cột như Word; kéo dấu thì đổi cỡ hai cột kề nhau.
  let rulerCols: { edges: number[]; pad: [number, number]; current: number | null; onMove: (i: number, cm: number) => void } | null = null;
  if (printLayout && !multi && editor.isActive('table')) {
    let td = -1;
    for (let d = $sel.depth; d > 0; d--) if ($sel.node(d).type.name === 'table') { td = d; break; }
    if (td > 0) {
      const tablePos = $sel.before(td);
      const node = editor.view.nodeDOM(tablePos) as HTMLElement | null;
      const tableEl = node?.tagName === 'TABLE' ? (node as HTMLTableElement) : node?.querySelector('table');
      const row = tableEl?.rows[0];
      const pm = editor.view.dom as HTMLElement;
      if (row && [...row.cells].every((c) => c.colSpan === 1)) {
        const base = pm.getBoundingClientRect().left + (parseFloat(getComputedStyle(pm).paddingLeft) || 0) * zoom;
        const rects = [...row.cells].map((c) => c.getBoundingClientRect());
        const toCm = (x: number) => (x - base) / zoom / CM;
        const edges = [toCm(rects[0].left), ...rects.map((r) => toCm(r.right))];
        const cs = getComputedStyle(row.cells[0]);
        rulerCols = {
          edges,
          // Khoảng đệm ô (vùng xám hai bên dấu cột) và cột đang đứng (mốc thụt lề tính theo ô này), như Word.
          pad: [(parseFloat(cs.paddingLeft) || 0) / CM, (parseFloat(cs.paddingRight) || 0) / CM],
          current: $sel.index(td + 1),
          // Như Word: mép trái ngoài cùng = dời bảng (thụt trái) và đổi cỡ cột đầu; mép phải ngoài cùng = đổi cỡ cột cuối;
          // dấu ở giữa = đổi cỡ hai cột kề nhau. Kéo được cả ra ngoài trang (phần vượt mép giấy bị che).
          onMove: (i, cm) => {
            const widths = rects.map((r) => r.width / zoom);
            const delta = (cm - edges[i]) * CM;
            const n = widths.length;
            let indent: number | undefined;
            if (i === 0) {
              widths[0] -= delta;
              indent = ((editor.state.doc.nodeAt(tablePos)?.attrs.indent as number) || 0) + (cm - edges[0]);
            } else if (i === n) widths[n - 1] += delta;
            else {
              widths[i - 1] += delta;
              widths[i] -= delta;
            }
            setTableColumnWidths(editor.view, tablePos, widths, indent);
          },
        };
      }
    }
  }
  // Thước và vùng soạn thảo dùng lề thực tế (đã cộng gáy sách); kéo trên thước thì trừ gáy ra để lưu lề gốc.
  const m = lm;
  const g = page.gutter || 0;
  const gLeft = page.gutterPos === 'top' ? 0 : g;
  const gTop = page.gutterPos === 'top' ? g : 0;
  const r2 = (n: number) => Math.round(n * 100) / 100;

  return (
    <I18nProvider value={{ lang, t, setLang }}>
    <div className={`app ${painter ? 'painting' : ''} ${highlightPen ? 'highlighting' : ''}`}>
      {ribbonMode === 'full' ? (
        // Toàn màn hình: chỉ còn thanh nhỏ ở góc trên để tạm hiện Ribbon hoặc thoát.
        <div className="fs-bar">
          <button type="button" title={t('rd.peek')} onMouseDown={(e) => e.preventDefault()} onClick={() => setRibbonPeek(!ribbonPeek)}>
            <MoreHorizontal size={16} />
          </button>
          <button type="button" title={t('rd.exitFull')} onClick={() => setRibbonMode('always')}>
            <Minimize2 size={14} />
          </button>
        </div>
      ) : (
        <TitleBar app={app} title={docName} dirty={dirty} onSearch={(term) => setFind({ mode: 'find', term })} />
      )}
      <Ribbon app={app} />
      <div className="doc-area">
        {clipPane && (
          <ClipboardPane
            editor={editor}
            items={clip.items}
            setItems={clip.setItems}
            refresh={clip.refresh}
            source={clip.source}
            loading={clip.loading}
            close={() => setClipPane(false)}
          />
        )}
        {printLayout && showRuler && (
          <VRuler
            heightCm={size.h}
            zoom={zoom}
            top={m.top}
            bottom={m.bottom}
            // Nhiều trang: thước dọc luôn theo trang đầu (hàng đầu của lưới), như Word.
            page={multi ? 1 : curPage}
            pages={multi ? 1 : pages}
            stackRef={stackRef}
            scrollRef={workspaceRef}
            onMargins={(top, bottom) => setPage({ ...page, margins: { ...page.margins, top: r2(Math.max(0, top - gTop)), bottom } })}
            corner={<TabSelector value={tabType} onChange={setTabType} />}
          />
        )}
        <div
          ref={workspaceRef}
          className={`workspace ${showMarks ? 'show-marks' : ''} ${printLayout ? 'print-layout' : 'web-layout'} ${hfEdit ? 'hf-editing' : ''}`}
          style={{ '--page-break-label': JSON.stringify(t('pageBreak')) } as CSSProperties}
        >
          {printLayout && showRuler && (
            <Ruler
              widthCm={size.w}
              zoom={zoom}
              spanWidth={multi ? gridW * zoom : undefined}
              columns={rulerCols}
              left={m.left}
              right={m.right}
              indent={indent}
              tabs={(pa.tabs as TabStop[] | null) ?? []}
              defaultTab={page.defaultTab ?? 1.27}
              onTabs={(tabs) => editor.chain().focus().setParagraphFormat({ tabs: tabs.length ? tabs : null }).run()}
              onOpenTabs={() => setModal({ kind: 'tabs' })}
              tabType={tabType}
              onIndent={(n) => editor.chain().focus().setParagraphFormat({ indentLeft: n.left, indentRight: n.right, indentFirst: n.first }).run()}
              onOpenParagraph={() => setModal({ kind: 'paragraph' })}
              onMargins={(left, right) => setPage({ ...page, margins: { ...page.margins, left: r2(Math.max(0, left - gLeft)), right } })}
            />
          )}
          {printLayout ? (
            <div
              ref={outerRef}
              className={`page-outer ${multi ? 'multi' : ''}`}
              // Nhiều trang mà chỉ vừa một vùng nhỏ (vd. một hàng ở 30%): đặt giữa theo chiều dọc như Word.
              style={{ width: gridW * zoom, height: gridH * zoom, marginTop: multi && gridH * zoom < wsH - 32 ? (wsH - gridH * zoom) / 2 : undefined }}
            >
              <div
                ref={stackRef}
                className="page-stack"
                // Như Word: nhấp đúp vào lề trên / dưới của một trang để sửa đầu trang / chân trang;
                // đang sửa mà nhấp đúp vào thân bài thì quay lại thân bài.
                onDoubleClick={(e) => {
                  const r = stackRef.current?.getBoundingClientRect();
                  if (!r) return;
                  const x = (e.clientX - r.left) / zoom;
                  const y = (e.clientY - r.top) / zoom;
                  for (let i = 0; i < pages; i++) {
                    const s = sheetPos(i);
                    if (x < s.left || x > s.left + W || y < s.top || y > s.top + H) continue;
                    if (y < s.top + lm.top * CM) setHfEdit({ kind: 'header', page: i });
                    else if (y > s.top + H - lm.bottom * CM) setHfEdit({ kind: 'footer', page: i });
                    else if (hfEdit) app.setHfEdit(null);
                    return;
                  }
                }}
                style={
                  {
                    width: gridW,
                    height: gridH,
                    transform: `scale(${zoom})`,
                    // Nét mảnh 1 điểm ảnh màn hình bất kể mức zoom và tỉ lệ màn hình (dấu góc lề).
                    '--hair': `${1 / (zoom * (window.devicePixelRatio || 1))}px`,
                  } as CSSProperties
                }
              >
                {Array.from({ length: pages }, (_, i) => (
                  <Sheet key={i} index={i} {...sheetPos(i)} W={W} H={H} page={page} onBlankClick={multi ? () => caretToPage(i) : undefined} />
                ))}
                {/* Vùng soạn thảo phủ cả tờ giấy (lề là padding của nó) để bôi đen khi kéo chuột qua lề vẫn đúng dòng. */}
                <div
                  className="page-content"
                  style={
                    {
                      width: W,
                      '--pm-padding': `${m.top * CM + vOffset}px ${m.right * CM}px ${m.bottom * CM}px ${m.left * CM}px`,
                      '--pm-min-height': `${stackH}px`,
                      // Lề phải: bảng được rộng quá lề tới mép giấy, phần vượt mép giấy bị che (như Word).
                      '--pm-right': `${m.right * CM}px`,
                      '--valign-offset': `${vOffset}px`,
                    } as CSSProperties
                  }
                >
                  <EditorContent editor={editor} />
                </div>
                <ImageOverlay app={app} stackRef={stackRef} />
                {/* Đầu trang / chân trang của từng trang, và trình sửa khi đang sửa. */}
                <HFLayer editor={editor} editing={hfEdit} pages={pages} W={W} H={H} page={page} sheetPos={sheetPos} />
                {hfEdit && hfEdit.page < pages && (
                  <HFEditor
                    key={`${hfEdit.kind}-${hfEdit.page}`}
                    app={app}
                    editing={hfEdit}
                    onEditor={setHfEditor}
                    onClose={() => app.setHfEdit(null)}
                    pages={pages}
                    W={W}
                    H={H}
                    page={page}
                    sheetPos={sheetPos}
                  />
                )}
              </div>
              {/* Đường kẻ bảng: lớp không scale, bám lưới điểm ảnh → luôn sắc và mảnh ở mọi mức thu phóng. */}
              <TableLines editor={editor} outerRef={outerRef} zoom={zoom} />
              {/* Tùy chọn ▸ Hiển thị: dấu góc lề / đường viền vùng văn bản (lớp không scale, nét sắc). */}
              <PageMarks
                outerRef={outerRef}
                scrollRef={workspaceRef}
                pages={pages}
                W={W}
                H={H}
                gridW={gridW}
                gridH={gridH}
                sheetPos={sheetPos}
                zoom={zoom}
                page={page}
                cropMarks={opts.cropMarks}
                bounds={opts.textBoundaries}
              />
            </div>
          ) : (
            <div className="web-page" style={{ zoom }}>
              <EditorContent editor={editor} />
            </div>
          )}
        </div>
        {find && (
          <FindPanel
            editor={editor}
            mode={find.mode}
            initial={find.term}
            onMode={(mode) => setFind((f) => (f ? { ...f, mode } : f))}
            onClose={() => setFind(null)}
          />
        )}
        {toast && <div className="toast">{toast}</div>}
      </div>
      <StatusBar app={app} page={curPage} pages={printLayout ? pages : 1} />
      {backstage && (
        <Backstage
          app={app}
          view={backstage}
          setView={setBackstage}
          close={() => setBackstage(null)}
          recent={recent}
          docPath={docInfo.path}
          docName={docName}
          pages={pages}
          currentPage={curPage}
          notify={flash}
          fail={(msg, detail) => showError(msg, detail)}
        />
      )}
      {modal && <Dialogs modal={modal} close={() => setModal(null)} app={app} pages={pages} />}
      <ContextMenu app={app} />
      {/* Con trỏ nhập chữ mảnh 1 điểm ảnh ở mọi mức thu phóng (thân bài, hoặc đầu/chân trang khi đang sửa). */}
      <Caret editor={hfEdit ? hfEditor : editor} clipRef={workspaceRef} />
    </div>
    </I18nProvider>
  );
}
