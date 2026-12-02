// Màn hình In (trong Tệp): cài đặt bên trái, xem trước trang bên phải - bố cục giống Word.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  BookOpen, ChevronDown, ChevronLeft, ChevronRight, Copy, File, Files, FileStack, Printer, RectangleHorizontal,
  RectangleVertical, Scaling,
} from 'lucide-react';
import type { AppApi } from '../appTypes';
import { Dropdown, SpinField } from './ui';
import { MarginIcon, MarginMenu, PerSheetIcon } from './MarginMenu';
import { useT, type TKey } from '../i18n';
import { desktop, type PrinterInfo } from '../lib/desktop';
import {
  CM, PAGE_GAP, PAPERS, STD_PAPERS, findPreset, layoutMargins, mirrorShift, pageSizeCm, paperDims, paperLabel,
  type PageSettings, type PaperKey, type StdPaper,
} from '../lib/page';

const PRINTER_KEY = 'officestudio.writer.printer';

type Scope = 'all' | 'current' | 'custom';
type Duplex = 'simplex' | 'longEdge' | 'shortEdge';

interface Option<T extends string | number> {
  id: T;
  title: string;
  sub?: string;
  icon?: ReactNode;
}

/** Ô chọn kiểu Word: biểu tượng + 2 dòng chữ + mũi tên. */
function PvSelect<T extends string | number>({
  icon,
  title,
  sub,
  options,
  value,
  onChange,
  footer,
}: {
  icon: ReactNode;
  title: string;
  sub?: string;
  options: Option<T>[];
  value: T | null;
  onChange: (v: T) => void;
  footer?: (close: () => void) => ReactNode;
}) {
  return (
    <Dropdown
      className="pv-menu"
      trigger={(toggle, open) => (
        <button type="button" className={`pv-select ${open ? 'open' : ''}`} onClick={toggle}>
          <span className="pv-ico">{icon}</span>
          <span className="pv-txt">
            <b>{title}</b>
            {sub && <small>{sub}</small>}
          </span>
          <ChevronDown size={13} className="pv-chev" />
        </button>
      )}
    >
      {(close) => (
        <>
          {options.map((o) => (
            <button
              key={String(o.id)}
              type="button"
              className={`pv-opt ${o.id === value ? 'checked' : ''}`}
              onClick={() => {
                onChange(o.id);
                close();
              }}
            >
              <span className="pv-ico">{o.icon ?? icon}</span>
              <span className="pv-txt">
                <b>{o.title}</b>
                {o.sub && <small>{o.sub}</small>}
              </span>
            </button>
          ))}
          {footer?.(close)}
        </>
      )}
    </Dropdown>
  );
}

const PER_SHEET = [1, 2, 4, 6, 9, 16];

/**
 * "Co theo khổ giấy": in lên khổ giấy khác khổ của tài liệu - đổi khổ @page và thu/phóng nội dung
 * theo tỷ lệ để mỗi trang vẫn vừa một tờ. Trả về hàm khôi phục.
 */
function applyPrintScale(page: PageSettings, target: StdPaper) {
  const src = pageSizeCm(page);
  const dst = pageSizeCm({ ...page, paper: target });
  const k = Math.min(dst.w / src.w, dst.h / src.h);
  const m = layoutMargins(page);
  const el = document.createElement('style');
  el.id = 'print-scale-style';
  el.textContent =
    `@page { size: ${dst.w}cm ${dst.h}cm; margin: ${m.top * k}cm ${m.right * k}cm ${m.bottom * k}cm ${m.left * k}cm; }` +
    (page.mirror ? `@page :left { margin-left: ${m.right * k}cm; margin-right: ${m.left * k}cm; }` : '') +
    `@media print { .page-content .ProseMirror, .web-page { zoom: ${k} !important; } }`;
  document.head.appendChild(el);
  return () => el.remove();
}

/** "1, 3, 5-8" -> khoảng trang (0-based); null nếu sai. */
export function parseRanges(text: string, total: number) {
  const parts = text.split(/[,;]/).map((s) => s.trim()).filter(Boolean);
  if (!parts.length) return null;
  const out: { from: number; to: number }[] = [];
  for (const p of parts) {
    const m = p.match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!m) return null;
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    if (a < 1 || b < a || b > total) return null;
    out.push({ from: a - 1, to: b - 1 });
  }
  return out;
}

interface Props {
  app: AppApi;
  pages: number;
  currentPage: number;
  close: () => void;
  notify: (msg: string) => void;
  fail: (msg: string, detail?: string) => void;
}

export function PrintView({ app, pages, currentPage, close, notify, fail }: Props) {
  const t = useT();
  const { page, setPage } = app;
  const [printers, setPrinters] = useState<PrinterInfo[] | null>(null);
  const [printerName, setPrinterName] = useState<string | null>(null);
  const [copies, setCopies] = useState(1);
  const [scope, setScope] = useState<Scope>('all');
  const [rangeText, setRangeText] = useState('');
  const [rangeError, setRangeError] = useState(false);
  const [duplex, setDuplex] = useState<Duplex>('simplex');
  const [collate, setCollate] = useState(true);
  const [perSheet, setPerSheet] = useState(1);
  const [scaleTo, setScaleTo] = useState<StdPaper | null>(null);
  const [busy, setBusy] = useState(false);

  // Xem trước dựa trên các trang đã chia ở Bố cục in.
  useEffect(() => {
    if (app.viewMode !== 'print') app.setViewMode('print');
  }, [app]);

  useEffect(() => {
    let alive = true;
    if (!desktop?.getPrinters) {
      setPrinters([]);
      return;
    }
    desktop.getPrinters().then((list) => {
      if (!alive) return;
      setPrinters(list);
      const saved = localStorage.getItem(PRINTER_KEY);
      const pick = list.find((p) => p.name === saved) ?? list.find((p) => p.isDefault) ?? list[0];
      setPrinterName(pick?.name ?? null);
    });
    return () => {
      alive = false;
    };
  }, []);

  const printer = printers?.find((p) => p.name === printerName) ?? null;
  const status = (p: PrinterInfo) => [p.offline ? t('pr.offline') : t('pr.ready'), p.isDefault ? t('pr.default') : ''].filter(Boolean).join(' · ');
  const m = page.margins;
  const marginSub = (mm: typeof m) =>
    t(page.mirror ? 'pr.marginsSubMirror' : 'pr.marginsSub', { t: mm.top, b: mm.bottom, l: mm.left, r: mm.right });
  const preset = findPreset(page);

  const doPrint = async () => {
    let ranges: { from: number; to: number }[] = [];
    if (scope === 'current') ranges = [{ from: currentPage - 1, to: currentPage - 1 }];
    if (scope === 'custom') {
      const r = parseRanges(rangeText, pages);
      if (!r) return setRangeError(true);
      ranges = r;
    }
    if (!desktop?.printWith) {
      window.print();
      return;
    }
    if (!printer) return;
    localStorage.setItem(PRINTER_KEY, printer.name);
    setBusy(true);
    const restore = scaleTo && scaleTo !== page.paper ? applyPrintScale(page, scaleTo) : () => { };
    const res = await desktop.printWith({
      deviceName: printer.name,
      copies,
      collate,
      duplexMode: duplex,
      landscape: page.orientation === 'landscape',
      pagesPerSheet: perSheet,
      pageRanges: ranges,
      // Khổ tùy chỉnh: gửi kích thước (micromet) thay cho tên khổ.
      pageSize: scaleTo ?? (page.paper === 'Custom' ? { width: Math.round(dims.w * 10000), height: Math.round(dims.h * 10000) } : page.paper),
    });
    restore();
    setBusy(false);
    if (res.ok) {
      close();
      notify(t('pr.sent', { printer: printer.displayName }));
    } else if (res.reason !== 'cancelled') fail(t('pr.failed'), res.reason);
  };

  const scopeOpts: Option<Scope>[] = [
    { id: 'all', title: t('pr.allPages'), sub: t('pr.allPagesSub'), icon: <Files size={22} /> },
    { id: 'current', title: t('pr.currentPage'), sub: t('pr.currentPageSub', { n: currentPage }), icon: <File size={22} /> },
    { id: 'custom', title: t('pr.custom'), sub: t('pr.customSub'), icon: <FileStack size={22} /> },
  ];
  const duplexOpts: Option<Duplex>[] = [
    { id: 'simplex', title: t('pr.oneSide'), sub: t('pr.oneSideSub'), icon: <File size={22} /> },
    { id: 'longEdge', title: t('pr.bothSides'), sub: t('pr.longEdge'), icon: <BookOpen size={22} /> },
    { id: 'shortEdge', title: t('pr.bothSides'), sub: t('pr.shortEdge'), icon: <BookOpen size={22} style={{ transform: 'rotate(90deg)' }} /> },
  ];
  const collateOpts: Option<string>[] = [
    { id: 'yes', title: t('pr.collated'), sub: '1,2,3  1,2,3  1,2,3', icon: <CollateIcon collated /> },
    { id: 'no', title: t('pr.uncollated'), sub: '1,1,1  2,2,2  3,3,3', icon: <CollateIcon collated={false} /> },
  ];
  const orientOpts: Option<string>[] = [
    { id: 'portrait', title: t('pr.portrait'), icon: <RectangleVertical size={22} /> },
    { id: 'landscape', title: t('pr.landscape'), icon: <RectangleHorizontal size={22} /> },
  ];
  const paperOpts: Option<PaperKey>[] = STD_PAPERS.map((k) => ({
    id: k,
    title: PAPERS[k].label,
    sub: `${PAPERS[k].w} cm x ${PAPERS[k].h} cm`,
    icon: <RectangleVertical size={22} />,
  }));
  const dims = paperDims(page);
  if (page.paper === 'Custom') paperOpts.push({ id: 'Custom', title: t('paper.custom'), sub: `${dims.w} cm x ${dims.h} cm`, icon: <RectangleVertical size={22} /> });
  const perSheetLabel = (n: number) => t(n === 1 ? 'pr.perSheet1' : 'pr.perSheet', { n });

  return (
    <div className="pv">
      <div className="pv-settings">
        <h1>{t('bs.print')}</h1>
        <div className="pv-top">
          <button type="button" className="pv-print" onClick={doPrint} disabled={busy || (!!desktop?.printWith && !printer)}>
            <Printer size={26} strokeWidth={1.5} />
            {t('bs.print')}
          </button>
          <label className="pv-copies">
            {t('pr.copies')}
            <SpinField value={copies} unit="" step={1} min={1} max={999} width={72} onChange={(v) => setCopies(Math.round(v))} />
          </label>
        </div>

        <div className="pv-label">{t('pr.printer')}</div>
        {printers === null ? (
          <div className="pv-select static">
            <span className="pv-ico"><Printer size={22} /></span>
            <span className="pv-txt"><b>{t('pr.loading')}</b></span>
          </div>
        ) : printers.length === 0 ? (
          <div className="pv-select static">
            <span className="pv-ico"><Printer size={22} /></span>
            <span className="pv-txt"><b>{t('pr.noPrinter')}</b></span>
          </div>
        ) : (
          <PvSelect
            icon={<PrinterIcon offline={!!printer?.offline} />}
            title={printer?.displayName ?? ''}
            sub={printer ? status(printer) : ''}
            value={printerName}
            onChange={setPrinterName}
            options={printers.map((p) => ({ id: p.name, title: p.displayName, sub: status(p), icon: <PrinterIcon offline={p.offline} /> }))}
          />
        )}
        {desktop?.printerProperties && desktop.platform === 'win32' ? (
          <button
            type="button"
            className="link-btn pv-link"
            disabled={!printer}
            onClick={async () => {
              if (printer && !(await desktop!.printerProperties!(printer.name))) fail(t('pr.propsFailed'));
            }}
          >
            {t('pr.properties')}
          </button>
        ) : (
          desktop && (
            <button type="button" className="link-btn pv-link" onClick={() => void desktop!.print()}>
              {t('pr.systemDialog')}
            </button>
          )
        )}

        <div className="pv-label">{t('pr.settings')}</div>
        <PvSelect
          icon={scopeOpts.find((o) => o.id === scope)!.icon}
          title={scopeOpts.find((o) => o.id === scope)!.title}
          sub={scopeOpts.find((o) => o.id === scope)!.sub}
          options={scopeOpts}
          value={scope}
          onChange={(v) => {
            setScope(v);
            setRangeError(false);
          }}
        />
        <div className="pv-pages">
          <label htmlFor="pv-range">{t('pr.pages')}</label>
          <input
            id="pv-range"
            value={rangeText}
            placeholder={t('pr.pagesHint')}
            className={rangeError ? 'invalid' : ''}
            onChange={(e) => {
              setRangeText(e.target.value);
              setRangeError(false);
              setScope(e.target.value.trim() ? 'custom' : 'all');
            }}
            onKeyDown={(e) => e.key === 'Enter' && doPrint()}
          />
        </div>
        {rangeError && <div className="error small pv-err">{t('pr.pagesInvalid', { n: pages })}</div>}
        <PvSelect
          icon={duplexOpts.find((o) => o.id === duplex)!.icon}
          title={duplexOpts.find((o) => o.id === duplex)!.title}
          sub={duplexOpts.find((o) => o.id === duplex)!.sub}
          options={duplexOpts}
          value={duplex}
          onChange={setDuplex}
        />
        <PvSelect
          icon={<CollateIcon collated={collate} />}
          title={collate ? t('pr.collated') : t('pr.uncollated')}
          sub={collateOpts[collate ? 0 : 1].sub}
          options={collateOpts}
          value={collate ? 'yes' : 'no'}
          onChange={(v) => setCollate(v === 'yes')}
        />
        <PvSelect
          icon={page.orientation === 'portrait' ? <RectangleVertical size={22} /> : <RectangleHorizontal size={22} />}
          title={page.orientation === 'portrait' ? t('pr.portrait') : t('pr.landscape')}
          options={orientOpts}
          value={page.orientation}
          onChange={(v) => setPage({ ...page, orientation: v as 'portrait' | 'landscape' })}
        />
        <PvSelect
          icon={<RectangleVertical size={22} />}
          title={paperLabel(page, t('paper.custom'))}
          sub={`${dims.w} cm x ${dims.h} cm`}
          options={paperOpts}
          value={page.paper}
          onChange={(v) => setPage({ ...page, paper: v })}
        />
        <Dropdown
          className="mm-popup"
          trigger={(toggle, open) => (
            <button type="button" className={`pv-select ${open ? 'open' : ''}`} onClick={toggle}>
              <span className="pv-ico">
                <MarginIcon s={{ m, mirror: page.mirror }} star={!preset} size={page.mirror ? 0.5 : 0.75} />
              </span>
              <span className="pv-txt">
                <b>{preset ? t(`margin.${preset.id}` as TKey) : t('margin.lastCustom')}</b>
                <small>{marginSub(m)}</small>
              </span>
              <ChevronDown size={13} className="pv-chev" />
            </button>
          )}
        >
          {(close) => (
            <MarginMenu
              page={page}
              lastCustom={app.lastMargins}
              onPick={(s) => setPage({ ...page, margins: s.m, mirror: !!s.mirror })}
              onCustom={() => app.openModal({ kind: 'page' })}
              close={close}
            />
          )}
        </Dropdown>
        <Dropdown
          className="pv-menu pv-menu-visible"
          trigger={(toggle, open) => (
            <button type="button" className={`pv-select ${open ? 'open' : ''}`} onClick={toggle}>
              <span className="pv-ico"><PerSheetIcon n={perSheet} /></span>
              <span className="pv-txt">
                <b>{perSheetLabel(perSheet)}</b>
                {scaleTo && <small>{t('pr.scaleTo', { paper: PAPERS[scaleTo].label })}</small>}
              </span>
              <ChevronDown size={13} className="pv-chev" />
            </button>
          )}
        >
          {(close) => (
            <>
              {PER_SHEET.map((n) => (
                <button key={n} type="button" className={`pv-opt ${n === perSheet ? 'checked' : ''}`} onClick={() => { setPerSheet(n); close(); }}>
                  <span className="pv-ico"><PerSheetIcon n={n} /></span>
                  <span className="pv-txt"><b>{perSheetLabel(n)}</b></span>
                </button>
              ))}
              <div className="pv-flyout-row">
                <span className="pv-ico"><Scaling size={18} /></span>
                <span className="pv-txt"><b>{t('pr.scale')}</b></span>
                <ChevronRight size={14} />
                <div className="pv-flyout">
                  <button type="button" className={`pv-opt ${!scaleTo ? 'checked' : ''}`} onClick={() => { setScaleTo(null); close(); }}>
                    <span className="pv-txt"><b>{t('pr.noScaling')}</b></span>
                  </button>
                  {STD_PAPERS.map((k) => (
                    <button key={k} type="button" className={`pv-opt ${scaleTo === k ? 'checked' : ''}`} onClick={() => { setScaleTo(k); close(); }}>
                      <span className="pv-txt">
                        <b>{PAPERS[k].label}</b>
                        <small>{PAPERS[k].w} cm x {PAPERS[k].h} cm</small>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </Dropdown>
        <button type="button" className="link-btn pv-link" onClick={() => app.openModal({ kind: 'page' })}>
          {t('pr.pageSetup')}
        </button>
      </div>

      <Preview app={app} pages={pages} startPage={currentPage} />
    </div>
  );
}

/** Biểu tượng đối chiếu kiểu Word: hai tờ cạnh nhau (đối chiếu) / các tờ chồng lệch nhau (không đối chiếu). */
function CollateIcon({ collated }: { collated: boolean }) {
  const s = { fill: '#fff', stroke: '#3d3d3d', strokeWidth: 1 };
  return collated ? (
    <svg width="26" height="14" viewBox="0 0 26 14" aria-hidden>
      <rect x="0.5" y="1.5" width="12" height="11" {...s} />
      <rect x="13.5" y="1.5" width="12" height="11" {...s} />
    </svg>
  ) : (
    <svg width="26" height="20" viewBox="0 0 26 20" aria-hidden>
      <rect x="0.5" y="0.5" width="11" height="9" {...s} />
      <rect x="14.5" y="0.5" width="11" height="9" {...s} />
      <rect x="7.5" y="7.5" width="11" height="9" {...s} />
    </svg>
  );
}

function PrinterIcon({ offline }: { offline: boolean }) {
  return (
    <span className="pv-printer-ico">
      <Printer size={22} />
      <span className={`pv-dot ${offline ? 'off' : 'on'}`} />
    </span>
  );
}

/** Xem trước: nhân bản các trang đang hiển thị (đã chia trang) và thu nhỏ. */
function Preview({ app, pages, startPage }: { app: AppApi; pages: number; startPage: number }) {
  const t = useT();
  const size = pageSizeCm(app.page);
  const W = size.w * CM;
  const H = size.h * CM;
  const [cur, setCur] = useState(Math.min(startPage, pages));
  const [zoom, setZoom] = useState<number | null>(null); // null = vừa trang
  const [area, setArea] = useState({ w: 800, h: 600 });
  const areaRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setArea({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => setCur((c) => Math.min(Math.max(1, c), pages)), [pages]);

  const PAD = 48;
  const fit = Math.max(0.05, Math.min((area.h - PAD) / H, (area.w - PAD) / W));
  const scale = zoom ?? fit;
  const GAPX = 16;
  const perRow = Math.max(1, Math.min(pages - cur + 1, Math.floor((area.w - PAD + GAPX) / (W * scale + GAPX))));
  const layoutKey = useMemo(() => JSON.stringify(app.page), [app.page]);

  // Nhân bản nội dung sau khi bố cục/chia trang ổn định.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const timer = window.setTimeout(() => {
      host.replaceChildren();
      const src = document.querySelector('.workspace .page-stack') as HTMLElement | null;
      if (!src) return;
      const base = src.cloneNode(true) as HTMLElement;
      base.querySelectorAll('.crop, .column-resize-handle').forEach((n) => n.remove());
      base.querySelectorAll('[contenteditable]').forEach((n) => n.removeAttribute('contenteditable'));
      base
        .querySelectorAll('.search-match, .ProseMirror-selectednode, .selectedCell')
        .forEach((n) => n.classList.remove('search-match', 'current', 'ProseMirror-selectednode', 'selectedCell'));
      base.style.transform = 'none';
      base.style.position = 'relative';
      for (let i = 0; i < perRow; i++) {
        const p = cur - 1 + i;
        if (p >= pages) break;
        const sheet = document.createElement('div');
        sheet.className = 'pv-page';
        sheet.style.width = `${W * scale}px`;
        sheet.style.height = `${H * scale}px`;
        const inner = document.createElement('div');
        inner.className = 'pv-inner print-layout';
        inner.style.transform = `scale(${scale})`;
        inner.style.top = `${-p * (H + PAGE_GAP) * scale}px`;
        inner.style.left = `${-mirrorShift(app.page, p) * scale}px`; // lề đối xứng: trang chẵn dời ngang
        inner.appendChild(i === 0 ? base : (base.cloneNode(true) as HTMLElement));
        sheet.appendChild(inner);
        host.appendChild(sheet);
      }
    }, 120);
    return () => window.clearTimeout(timer);
  }, [cur, perRow, scale, W, H, pages, layoutKey]);

  const go = (p: number) => setCur(Math.min(pages, Math.max(1, p)));
  const pct = Math.round(scale * 100);

  return (
    <div className="pv-preview">
      <div className="pv-area" ref={areaRef}>
        <div className="pv-host" ref={hostRef} />
      </div>
      <div className="pv-footer">
        <button type="button" className="pv-nav" title={t('pr.prev')} disabled={cur <= 1} onClick={() => go(cur - 1)}>
          <ChevronLeft size={16} />
        </button>
        <input className="pv-pagebox" value={cur} onChange={(e) => go(parseInt(e.target.value, 10) || 1)} />
        <span>{t('pr.of', { n: pages })}</span>
        <button type="button" className="pv-nav" title={t('pr.next')} disabled={cur + perRow - 1 >= pages} onClick={() => go(cur + 1)}>
          <ChevronRight size={16} />
        </button>
        <span className="flex" />
        <button type="button" className={`link-btn ${zoom === null ? 'active' : ''}`} onClick={() => setZoom(null)}>
          {t('pr.fit')}
        </button>
        <span className="pv-pct">{pct}%</span>
        <input
          type="range"
          className="zoom-slider"
          min={10}
          max={200}
          value={pct}
          onChange={(e) => setZoom(Number(e.target.value) / 100)}
        />
      </div>
    </div>
  );
}
