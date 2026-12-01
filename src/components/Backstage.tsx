// Màn hình "Tệp": Trang chủ, Mới, Mở, Thông tin, Lưu, In, Xuất PDF, Tùy chọn.
import type { ReactNode } from 'react';
import { ArrowLeft, FileDown, FilePlus, FileText, FolderOpen, House, Info, LogOut, Printer, Save, Settings } from 'lucide-react';
import type { AppApi, BackstageView } from '../appTypes';
import { getTemplates, type Template } from '../templates';
import { baseName } from '../lib/files';
import { desktop } from '../lib/desktop';
import { pageSizeCm, PAPERS } from '../lib/page';
import { LANGS, fmtNum, useI18n } from '../i18n';

interface Props {
  app: AppApi;
  view: BackstageView;
  setView: (v: BackstageView) => void;
  close: () => void;
  recent: string[];
  docPath: string | null;
  docName: string;
  pages: number;
}

export function Backstage({ app, view, setView, close, recent, docPath, docName, pages }: Props) {
  const { t, lang, setLang } = useI18n();
  const run = (fn: () => unknown) => async () => {
    close();
    await fn();
  };
  const nav: { id: BackstageView | 'save' | 'saveas'; label: string; icon: ReactNode; action?: () => void }[] = [
    { id: 'home', label: t('bs.home'), icon: <House size={18} /> },
    { id: 'new', label: t('bs.new'), icon: <FilePlus size={18} /> },
    { id: 'open', label: t('bs.open'), icon: <FolderOpen size={18} /> },
    { id: 'info', label: t('bs.info'), icon: <Info size={18} /> },
    { id: 'save', label: t('bs.save'), icon: <Save size={18} />, action: run(app.save) },
    { id: 'saveas', label: t('bs.saveAs'), icon: <Save size={18} />, action: run(app.saveAs) },
    { id: 'print', label: t('bs.print'), icon: <Printer size={18} /> },
    { id: 'export', label: t('bs.export'), icon: <FileDown size={18} /> },
  ];

  const templates = getTemplates(lang, t);
  const templateGrid = (list: Template[]) => (
    <div className="tpl-grid">
      {list.map((tp) => (
        <button key={tp.id} type="button" className="tpl" onClick={run(() => app.newDoc(tp.html))}>
          <div className="tpl-thumb">
            <div className="doc" dangerouslySetInnerHTML={{ __html: tp.html }} />
          </div>
          <span>{tp.name}</span>
        </button>
      ))}
    </div>
  );

  const recentList = (
    <div className="recent">
      {recent.length === 0 && <div className="muted">{t('bs.noRecent')}</div>}
      {recent.map((p) => (
        <button key={p} type="button" className="recent-item" onClick={run(() => app.openDoc(p))} title={p}>
          <FileText size={22} className="recent-icon" />
          <span>
            <b>{baseName(p)}</b>
            <small>{p}</small>
          </span>
        </button>
      ))}
    </div>
  );

  const size = pageSizeCm(app.page);
  const cc = app.editor.storage.characterCount;
  const orient = app.page.orientation === 'portrait' ? t('orient.portrait') : t('orient.landscape');
  const m = app.page.margins;

  return (
    <div className="backstage">
      <nav className="bs-nav">
        <button type="button" className="bs-back" onClick={close} title={t('bs.back')}>
          <ArrowLeft size={20} />
        </button>
        {nav.map((n) => (
          <button key={n.id} type="button" className={`bs-link ${view === n.id ? 'active' : ''}`} onClick={n.action ?? (() => setView(n.id as BackstageView))}>
            {n.icon}
            {n.label}
          </button>
        ))}
        <span className="flex" />
        <button type="button" className={`bs-link ${view === 'options' ? 'active' : ''}`} onClick={() => setView('options')}>
          <Settings size={18} />
          {t('bs.options')}
        </button>
        <button type="button" className="bs-link" onClick={() => window.close()}>
          <LogOut size={18} />
          {t('bs.close')}
        </button>
      </nav>
      <section className="bs-content">
        {view === 'home' && (
          <>
            <h1>{t('bs.hello')}</h1>
            <h3>{t('bs.createNew')}</h3>
            {templateGrid(templates)}
            <h3>{t('bs.recent')}</h3>
            {recentList}
          </>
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
            {recentList}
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
                {PAPERS[app.page.paper].label} ({size.w} × {size.h} cm), {orient}
              </span>
            </div>
          </>
        )}
        {view === 'print' && (
          <>
            <h1>{t('bs.print')}</h1>
            <button type="button" className="bs-primary" onClick={run(app.print)}>
              <Printer size={18} /> {t('bs.printBtn')}
            </button>
            <p className="muted">{t('bs.printDesc', { paper: PAPERS[app.page.paper].label, orient, t: m.top, b: m.bottom, l: m.left, r: m.right })}</p>
            <button type="button" className="link-btn" onClick={() => { close(); app.openModal({ kind: 'page' }); }}>
              {t('bs.pageSetup')}
            </button>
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
        {view === 'options' && (
          <>
            <h1>{t('bs.options')}</h1>
            <h3>{t('bs.langTitle')}</h3>
            <p className="muted">{t('bs.langDesc')}</p>
            <div className="lang-choices">
              {LANGS.map((l) => (
                <label key={l.id} className={`lang-choice ${lang === l.id ? 'active' : ''}`}>
                  <input type="radio" name="ui-lang" checked={lang === l.id} onChange={() => setLang(l.id)} />
                  <span className="lang-code">{l.id.toUpperCase()}</span>
                  {l.label}
                </label>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
