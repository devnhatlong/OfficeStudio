// Hộp thoại Thiết lập trang kiểu Word: 3 tab Lề / Giấy / Bố trí + Xem trước + Đặt làm Mặc định.
import { useState, type ReactNode } from 'react';
import type { AppApi } from '../appTypes';
import { Modal, SpinField } from './ui';
import { useT, type TKey } from '../i18n';
import {
  PAPERS, STD_PAPERS, layoutMargins, matchPaper, pageSizeCm, paperDims, type PageSettings, type PaperKey, type VAlign,
} from '../lib/page';

type Tab = 'margins' | 'paper' | 'layout';

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="pd-section">
    <div className="pd-title">{title}</div>
    {children}
  </section>
);

/** Trang thu nhỏ: khung giấy, vùng gáy sách gạch chéo, các dòng chữ trong vùng lề. */
function PagePreview({ p }: { p: PageSettings }) {
  const size = pageSizeCm(p);
  const s = Math.min(150 / size.w, 112 / size.h);
  const W = size.w * s;
  const H = size.h * s;
  const m = layoutMargins(p);
  const g = (p.gutter || 0) * s;
  const x0 = m.left * s;
  const x1 = W - m.right * s;
  const y0 = m.top * s;
  const y1 = H - m.bottom * s;
  const lines: ReactNode[] = [];
  let y = y0 + 2;
  let i = 0;
  while (y < y1 - 1) {
    const end = i % 4 === 3 ? x0 + (x1 - x0) * 0.45 : x1;
    if (end > x0) lines.push(<line key={i} x1={x0} x2={end} y1={y} y2={y} stroke="#222" strokeWidth={1.2} />);
    y += i % 4 === 3 ? 7 : 3.6;
    i++;
  }
  return (
    <svg width={W + 8} height={H + 8} viewBox={`-3 -3 ${W + 8} ${H + 8}`} className="ps-preview" aria-hidden>
      <defs>
        <pattern id="ps-hatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="4" stroke="#9aa09c" strokeWidth="1" />
        </pattern>
      </defs>
      <rect x={1.5} y={1.5} width={W} height={H} fill="#000" opacity={0.25} />
      <rect x={0} y={0} width={W} height={H} fill="#fff" stroke="#222" />
      {g > 0 && (p.gutterPos === 'top' ? <rect x={0} y={0} width={W} height={g} fill="url(#ps-hatch)" /> : <rect x={0} y={0} width={g} height={H} fill="url(#ps-hatch)" />)}
      {lines}
    </svg>
  );
}

/** Biểu tượng hướng giấy cho ô chọn Dọc / Ngang. */
const OrientIcon = ({ landscape }: { landscape?: boolean }) => (
  <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden>
    {landscape ? (
      <path d="M5.5 10.5h29v14l-5 5h-24z M34.5 24.5h-5v5" fill="#fff" stroke="#333" />
    ) : (
      <path d="M10.5 5.5h14l5 5v24h-19z M24.5 5.5v5h5" fill="#fff" stroke="#333" />
    )}
  </svg>
);

export function PageSetupDialog({ app, close, initialTab = 'margins' }: { app: AppApi; close: () => void; initialTab?: Tab }) {
  const t = useT();
  const [p, setP] = useState<PageSettings>({ headerDist: 1.27, footerDist: 1.27, ...app.page });
  const [tab, setTab] = useState<Tab>(initialTab);
  const [askDefault, setAskDefault] = useState(false);
  const set = (patch: Partial<PageSettings>) => setP((s) => ({ ...s, ...patch }));
  const setMargin = (k: keyof PageSettings['margins'], v: number) => setP((s) => ({ ...s, margins: { ...s.margins, [k]: v } }));

  const size = pageSizeCm(p);
  const lm = layoutMargins(p);
  const valid = size.w - lm.left - lm.right >= 1 && size.h - lm.top - lm.bottom >= 1;

  // Ô Rộng/Cao trong tab Giấy hiển thị theo hướng giấy hiện tại (giống Word).
  const setSize = (w: number, h: number) => {
    const paper = matchPaper(w, h);
    const custom = { w: Math.min(w, h), h: Math.max(w, h) };
    set({ paper, custom: paper === 'Custom' ? custom : undefined, orientation: w > h ? 'landscape' : 'portrait' });
  };

  const ok = () => {
    if (!valid) return;
    app.setPage(p);
    close();
  };

  const mLabel = (k: keyof PageSettings['margins']): TKey =>
    k === 'left' ? (p.mirror ? 'margin.inside' : 'margin.left') : k === 'right' ? (p.mirror ? 'margin.outside' : 'margin.right') : `margin.${k}`;
  const spin = (k: keyof PageSettings['margins']) => (
    <>
      <label>{t(mLabel(k))}</label>
      <SpinField value={p.margins[k]} unit="cm" step={0.1} min={0} max={50} onChange={(v) => setMargin(k, v)} />
    </>
  );

  const applyTo = (
    <div className="ps-apply">
      <label>{t('ps.applyTo')}</label>
      <select value="all" onChange={() => {}}>
        <option value="all">{t('ps.wholeDoc')}</option>
      </select>
    </div>
  );
  const preview = (
    <Section title={t('para.preview')}>
      <div className="ps-preview-wrap">
        <PagePreview p={p} />
      </div>
    </Section>
  );

  return (
    <Modal
      title={t('dlg.pageSetup')}
      onClose={close}
      width={560}
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={() => setAskDefault(true)}>
            {t('para.setDefault')}
          </button>
          <span className="flex" />
          <button type="button" className="btn-primary" disabled={!valid} onClick={ok}>
            {t('common.ok')}
          </button>
          <button type="button" className="btn-secondary" onClick={close}>
            {t('common.cancel')}
          </button>
        </>
      }
    >
      <div className="pd-tabs" role="tablist">
        {(['margins', 'paper', 'layout'] as Tab[]).map((id) => (
          <button key={id} type="button" role="tab" className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>
            {t(`ps.tab${id[0].toUpperCase()}${id.slice(1)}` as TKey)}
          </button>
        ))}
      </div>

      <div className="pd-panel ps-panel">
        {tab === 'margins' && (
          <>
            <Section title={t('ps.margins')}>
              <div className="ps-grid">
                {spin('top')}
                {spin('bottom')}
                {spin('left')}
                {spin('right')}
                <label>{t('ps.gutter')}</label>
                <SpinField value={p.gutter ?? 0} unit="cm" step={0.1} min={0} max={20} onChange={(v) => set({ gutter: v })} />
                <label>{t('ps.gutterPos')}</label>
                <select
                  value={p.mirror ? 'left' : p.gutterPos ?? 'left'}
                  disabled={!!p.mirror}
                  onChange={(e) => set({ gutterPos: e.target.value as 'left' | 'top' })}
                >
                  <option value="left">{t('ps.gpLeft')}</option>
                  <option value="top">{t('ps.gpTop')}</option>
                </select>
              </div>
              {!valid && <p className="error small">{t('ps.tooSmall')}</p>}
            </Section>
            <Section title={t('ps.orientation')}>
              <div className="ps-orient">
                {(['portrait', 'landscape'] as const).map((o) => (
                  <button key={o} type="button" className={`ps-tile ${p.orientation === o ? 'active' : ''}`} onClick={() => set({ orientation: o })}>
                    <span className="ps-tile-box">
                      <OrientIcon landscape={o === 'landscape'} />
                    </span>
                    {t(o)}
                  </button>
                ))}
              </div>
            </Section>
            <Section title={t('ps.pages')}>
              <div className="ps-row">
                <label>{t('dlg.multiplePages')}</label>
                <select
                  value={p.mirror ? 'mirror' : 'normal'}
                  onChange={(e) => set({ mirror: e.target.value === 'mirror', ...(e.target.value === 'mirror' ? { gutterPos: 'left' as const } : {}) })}
                >
                  <option value="normal">{t('dlg.normalPages')}</option>
                  <option value="mirror">{t('dlg.mirrorMargins')}</option>
                </select>
              </div>
            </Section>
            {preview}
            {applyTo}
          </>
        )}

        {tab === 'paper' && (
          <>
            <Section title={t('ps.paperSize')}>
              <div className="ps-paper">
                <select
                  value={p.paper}
                  onChange={(e) => {
                    const k = e.target.value as PaperKey;
                    set(k === 'Custom' ? { paper: 'Custom', custom: paperDims(p) } : { paper: k, custom: undefined });
                  }}
                >
                  {STD_PAPERS.map((k) => (
                    <option key={k} value={k}>
                      {PAPERS[k].label}
                    </option>
                  ))}
                  <option value="Custom">{t('paper.custom')}</option>
                </select>
                <div className="ps-grid2">
                  <label>{t('ps.width')}</label>
                  <SpinField value={size.w} unit="cm" step={0.1} min={1} max={558.7} onChange={(v) => setSize(v, size.h)} />
                  <label>{t('ps.height')}</label>
                  <SpinField value={size.h} unit="cm" step={0.1} min={1} max={558.7} onChange={(v) => setSize(size.w, v)} />
                </div>
              </div>
              {!valid && <p className="error small">{t('ps.tooSmall')}</p>}
            </Section>
            <Section title={t('ps.source')}>
              <div className="ps-sources">
                {(['ps.firstPage', 'ps.otherPages'] as TKey[]).map((k) => (
                  <div key={k}>
                    <label>{t(k)}</label>
                    <select size={4} value="default" onChange={() => {}}>
                      <option value="default">{t('ps.defaultTray')}</option>
                    </select>
                  </div>
                ))}
              </div>
            </Section>
            {preview}
            <div className="ps-bottom">
              {applyTo}
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  close();
                  app.openBackstage('print');
                }}
              >
                {t('ps.printOptions')}
              </button>
            </div>
          </>
        )}

        {tab === 'layout' && (
          <>
            <Section title={t('ps.section')}>
              <div className="ps-row">
                <label>{t('ps.sectionStart')}</label>
                <select value="new" disabled onChange={() => {}}>
                  <option value="new">{t('ps.newPage')}</option>
                </select>
              </div>
            </Section>
            <Section title={t('ps.hf')}>
              <label className="pd-check">
                <input type="checkbox" checked={!!p.diffOddEven} onChange={(e) => set({ diffOddEven: e.target.checked })} /> {t('ps.oddEven')}
              </label>
              <label className="pd-check">
                <input type="checkbox" checked={!!p.diffFirst} onChange={(e) => set({ diffFirst: e.target.checked })} /> {t('ps.firstDiff')}
              </label>
              <div className="ps-edge">
                <span>{t('ps.fromEdge')}</span>
                <div className="ps-grid2">
                  <label>{t('ps.header')}</label>
                  <SpinField value={p.headerDist ?? 1.27} unit="cm" step={0.1} min={0} max={20} onChange={(v) => set({ headerDist: v })} />
                  <label>{t('ps.footer')}</label>
                  <SpinField value={p.footerDist ?? 1.27} unit="cm" step={0.1} min={0} max={20} onChange={(v) => set({ footerDist: v })} />
                </div>
              </div>
            </Section>
            <Section title={t('ps.page')}>
              <div className="ps-row">
                <label>{t('ps.vAlign')}</label>
                <select value={p.vAlign ?? 'top'} onChange={(e) => set({ vAlign: e.target.value as VAlign })}>
                  <option value="top">{t('ps.vTop')}</option>
                  <option value="center">{t('ps.vCenter')}</option>
                  <option value="justify">{t('ps.vJustify')}</option>
                  <option value="bottom">{t('ps.vBottom')}</option>
                </select>
              </div>
            </Section>
            {preview}
            {applyTo}
          </>
        )}
      </div>

      {askDefault && (
        <Modal
          title={t('app.name')}
          onClose={() => setAskDefault(false)}
          width={420}
          footer={
            <>
              <span className="flex" />
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  app.setDefaultPage(p);
                  setAskDefault(false);
                }}
              >
                {t('common.ok')}
              </button>
              <button type="button" className="btn-secondary" onClick={() => setAskDefault(false)}>
                {t('common.cancel')}
              </button>
            </>
          }
        >
          <p className="pd-confirm-q">{t('ps.defaultQ')}</p>
        </Modal>
      )}
    </Modal>
  );
}
