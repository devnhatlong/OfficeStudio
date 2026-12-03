// Màn hình "Tệp": Trang chủ, Mới, Mở, Thông tin, Lưu, In, Xuất PDF, Tùy chọn.
import { useState, type ReactNode } from 'react';
import { ArrowLeft, BadgeInfo, ChevronDown, CirclePlus, FileDown, FolderOpen, House, Info, Printer, Save, SquarePen, SquareX, Settings } from 'lucide-react';
import type { AppApi, BackstageView } from '../appTypes';
import { getTemplates, type Template } from '../templates';
import { baseName } from '../lib/files';
import { desktop } from '../lib/desktop';
import { pageSizeCm, paperLabel } from '../lib/page';
import { fmtNum, useI18n } from '../i18n';
import { PrintView } from './PrintView';
import { FileList } from './FileList';
import { VersionList } from './VersionList';
import { AppLogo } from './TitleBar';

interface Props {
  app: AppApi;
  view: BackstageView;
  setView: (v: BackstageView) => void;
  close: () => void;
  recent: string[];
  docPath: string | null;
  docName: string;
  pages: number;
  currentPage: number;
  notify: (msg: string) => void;
  fail: (msg: string, detail?: string) => void;
}

export function Backstage({ app, view, setView, close, recent, docPath, docName, pages, currentPage, notify, fail }: Props) {
  const { t, lang } = useI18n();
  const run = (fn: () => unknown) => async () => {
    close();
    await fn();
  };
  const [showNew, setShowNew] = useState(true);
  type NavItem = { id: BackstageView | 'save' | 'saveas' | 'close'; label: string; icon: ReactNode; action?: () => void } | 'sep';
  const nav: NavItem[] = [
    { id: 'home', label: t('bs.home'), icon: <House size={18} /> },
    { id: 'new', label: t('bs.new'), icon: <CirclePlus size={18} /> },
    { id: 'open', label: t('bs.open'), icon: <FolderOpen size={18} /> },
    'sep',
    { id: 'info', label: t('bs.info'), icon: <Info size={18} /> },
    { id: 'save', label: t('bs.save'), icon: <Save size={18} />, action: run(app.save) },
    { id: 'saveas', label: t('bs.saveAs'), icon: <SquarePen size={18} />, action: run(app.saveAs) },
    { id: 'print', label: t('bs.print'), icon: <Printer size={18} /> },
    { id: 'export', label: t('bs.export'), icon: <FileDown size={18} /> },
    { id: 'close', label: t('bs.close'), icon: <SquareX size={18} />, action: () => window.close() },
  ];

  const templates = getTemplates(lang, t);
  const templateGrid = (list: Template[], row = false) => (
    <div className={`tpl-grid ${row ? 'row' : ''}`}>
      {list.map((tp) => (
        <button key={tp.id} type="button" className="tpl" onClick={run(() => app.newDoc(tp.html, tp))}>
          <div className="tpl-thumb">
            <div className="doc" dangerouslySetInnerHTML={{ __html: tp.html }} />
          </div>
          <span>{tp.name}</span>
        </button>
      ))}
    </div>
  );

  const recentList = (limit?: number, onMore?: () => void) => <FileList files={recent} onOpen={(p) => void run(() => app.openDoc(p))()} limit={limit} onMore={onMore} />;

  const size = pageSizeCm(app.page);
  const cc = app.editor.storage.characterCount;
  const orient = app.page.orientation === 'portrait' ? t('orient.portrait') : t('orient.landscape');

  return (
    <div className="backstage">
      <nav className="bs-nav">
        <button type="button" className="bs-back" onClick={close} title={t('bs.back')}>
          <ArrowLeft size={20} />
        </button>
        {nav.map((n, i) =>
          n === 'sep' ? (
            <span key={`sep${i}`} className="bs-sep" />
          ) : (
            <button key={n.id} type="button" title={n.label} className={`bs-link ${view === n.id ? 'active' : ''}`} onClick={n.action ?? (() => setView(n.id as BackstageView))}>
              {n.icon}
              {n.label}
            </button>
          ),
        )}
        <span className="flex" />
        <button type="button" title={t('bs.about')} className={`bs-link ${view === 'about' ? 'active' : ''}`} onClick={() => setView('about')}>
          <BadgeInfo size={18} />
          {t('bs.about')}
        </button>
        <button
          type="button"
          className="bs-link"
          title={t('bs.options')}
          onClick={() => {
            // Như Word: Tùy chọn là một hộp thoại riêng, mở chồng lên tài liệu.
            close();
            app.openModal({ kind: 'options' });
          }}
        >
          <Settings size={18} />
          {t('bs.options')}
        </button>
      </nav>
      {view === 'print' ? (
        <section className="bs-content pv-mode">
          <PrintView app={app} pages={pages} currentPage={currentPage} close={close} notify={notify} fail={fail} />
        </section>
      ) : (
      <section className="bs-content">
        {view === 'home' && (
          <div className="bs-home">
            <div className="bs-home-head">
              <button type="button" className="bs-collapse" aria-expanded={showNew} onClick={() => setShowNew(!showNew)}>
                <ChevronDown size={16} className={showNew ? '' : 'closed'} />
                <span>{t('bs.new')}</span>
              </button>
              <button type="button" className="bs-more" onClick={() => setView('new')}>
                {t('bs.moreTemplates')} <span aria-hidden>→</span>
              </button>
            </div>
            {showNew && templateGrid(templates.slice(0, 8), true)}
            {recentList(10, () => setView('open'))}
          </div>
        )}
        {view === 'new' && (
          <>
            <h1>{t('bs.new')}</h1>
            {templateGrid(templates)}
          </>
        )}
        {view === 'open' && (
          <>
            <h1>{t('bs.open')}</h1>
            <button type="button" className="bs-primary" onClick={run(() => app.openDoc())}>
              <FolderOpen size={18} /> {t('bs.browse')}
            </button>
            <p className="muted">{t('bs.supported')}</p>
            <h3>{t('bs.recentDocs')}</h3>
            {recentList()}
          </>
        )}
        {view === 'info' && (
          <>
            <h1>{t('bs.info')}</h1>
            <div className="info-grid">
              <span>{t('bs.name')}</span>
              <b>{docName}</b>
              <span>{t('bs.location')}</span>
              <span>
                {docPath ?? t('bs.notSaved')}
                {docPath && desktop && (
                  <button type="button" className="link-btn" onClick={() => desktop!.showInFolder(docPath)}>
                    {t('bs.openFolder')}
                  </button>
                )}
              </span>
              <span>{t('bs.pages')}</span>
              <span>{pages}</span>
              <span>{t('bs.words')}</span>
              <span>{fmtNum(lang, cc.words())}</span>
              <span>{t('bs.chars')}</span>
              <span>{fmtNum(lang, cc.characters())}</span>
              <span>{t('bs.paper')}</span>
              <span>
                {paperLabel(app.page, t('paper.custom'))} ({size.w} × {size.h} cm), {orient}
              </span>
            </div>
            {docPath && <VersionList app={app} path={docPath} close={close} />}
          </>
        )}
        {view === 'about' && (
          <>
            <h1>{t('bs.about')}</h1>
            <div className="about-card">
              <AppLogo size={56} />
              <div className="about-main">
                <b className="about-name">{t('app.name')}</b>
                <span className="about-ver">{t('dlg.version', { v: __APP_VERSION__ })}</span>
                <p className="muted">{t('dlg.aboutDesc')}</p>
              </div>
            </div>
            <div className="info-grid about-grid">
              <span>{t('about.version')}</span>
              <b>{__APP_VERSION__}</b>
              <span>{t('about.author')}</span>
              <span>{__APP_AUTHOR__.name}</span>
              <span>{t('about.email')}</span>
              <span>
                <a
                  className="about-mail"
                  href={`mailto:${__APP_AUTHOR__.email}`}
                  onClick={(e) => {
                    if (!desktop?.openExternal) return;
                    e.preventDefault();
                    void desktop.openExternal(`mailto:${__APP_AUTHOR__.email}`);
                  }}
                >
                  {__APP_AUTHOR__.email}
                </a>
              </span>
            </div>
            <p className="muted about-copy">© {new Date().getFullYear()} {__APP_AUTHOR__.name}</p>
          </>
        )}
        {view === 'export' && (
          <>
            <h1>{t('bs.exportTitle')}</h1>
            <button type="button" className="bs-primary" onClick={run(app.exportPdf)}>
              <FileDown size={18} /> {t('bs.createPdf')}
            </button>
            <p className="muted">{t('bs.pdfDesc')}</p>
            <button type="button" className="bs-secondary" onClick={run(app.saveAs)}>
              <Save size={18} /> {t('bs.saveOther')}
            </button>
          </>
        )}
      </section>
      )}
    </div>
  );
}
