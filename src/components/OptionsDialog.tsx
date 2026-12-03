// Tệp ▸ Tùy chọn: bản rút gọn của "Word Options", chỉ giữ những gì người dùng Việt Nam hay phải chỉnh.
import { useState, type ReactNode } from 'react';
import { FolderOpen, Landmark, Plus, Settings2, Trash2 } from 'lucide-react';
import type { AppApi } from '../appTypes';
import { Modal, Select, SpinField, type SelectOption } from './ui';
import { LANGS, useI18n, type Lang, type TKey } from '../i18n';
import { desktop } from '../lib/desktop';
import { DEFAULT_OPTIONS, getOptions, setOptions, type AppOptions, type SaveFormat, type Unit } from '../lib/options';
import { getPasteDefaults, setPasteDefaults, type PasteDefaults, type PasteMode } from '../editor/paste';
import { DEFAULT_PAGE, PAPERS, type PageSettings, type PaperKey } from '../lib/page';
import { BASE_PARA_DEFAULTS, type ParaDefaults } from '../lib/paraDefaults';
import { FONT_SIZES } from '../editor/format';
import { useFonts } from '../editor/fontFx';

type Tab = 'general' | 'display' | 'proofing' | 'save' | 'language' | 'advanced';
const TABS: { id: Tab; key: TKey }[] = [
  { id: 'general', key: 'opt.general' },
  { id: 'display', key: 'opt.display' },
  { id: 'proofing', key: 'opt.proofing' },
  { id: 'save', key: 'opt.save' },
  { id: 'language', key: 'opt.language' },
  { id: 'advanced', key: 'opt.advanced' },
];

/** Mặc định cho tài liệu mới (mục Nâng cao). */
interface NewDocDefaults {
  font: string;
  size: number;
  paper: PaperKey;
  margins: PageSettings['margins'];
  lineHeight: string;
  indentFirst: number;
  spaceBefore: number;
  spaceAfter: number;
  justify: boolean;
}

/** Thể thức văn bản hành chính theo Nghị định 30/2020/NĐ-CP (Phụ lục I). */
const ND30: NewDocDefaults = {
  font: 'Times New Roman',
  size: 14,
  paper: 'A4',
  margins: { top: 2, bottom: 2, left: 3, right: 1.5 },
  lineHeight: '1.15',
  indentFirst: 1.27,
  spaceBefore: 6,
  spaceAfter: 0,
  justify: true,
};

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="opt-sec">
      <h3>{title}</h3>
      <div className="opt-sec-body">{children}</div>
    </section>
  );
}

function Check({ checked, onChange, children, note }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode; note?: string }) {
  return (
    <label className="pd-check opt-check" title={note}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{children}</span>
      {note && <small className="opt-note">{note}</small>}
    </label>
  );
}

export function OptionsDialog({ app, close, initialTab = 'general' }: { app: AppApi; close: () => void; initialTab?: Tab }) {
  const { t, lang, setLang } = useI18n();
  const fonts = useFonts();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [o, setO] = useState<AppOptions>(getOptions);
  const set = <K extends keyof AppOptions>(k: K, v: AppOptions[K]) => setO((p) => ({ ...p, [k]: v }));
  const [uiLang, setUiLang] = useState<Lang>(lang);
  const [spell, setSpell] = useState(app.spellcheck);
  const [ruler, setRuler] = useState(app.showRuler);
  const [paste, setPaste] = useState<PasteDefaults>(getPasteDefaults);
  const [repl, setRepl] = useState<{ from: string; to: string }>({ from: '', to: '' });

  const basePage = app.defaultPage ?? DEFAULT_PAGE;
  const basePara = app.globalDefaults ?? BASE_PARA_DEFAULTS;
  const [nd, setNd] = useState<NewDocDefaults>(() => ({
    font: basePara.fontFamily || 'Times New Roman',
    size: basePara.fontSize || 13,
    paper: basePage.paper,
    margins: { ...basePage.margins },
    lineHeight: basePara.lineHeight || '1.15',
    indentFirst: basePara.indentFirst,
    spaceBefore: basePara.spaceBefore,
    spaceAfter: basePara.spaceAfter,
    justify: basePara.textAlign === 'justify',
  }));
  const setN = <K extends keyof NewDocDefaults>(k: K, v: NewDocDefaults[K]) => setNd((p) => ({ ...p, [k]: v }));
  const setM = (k: keyof PageSettings['margins'], v: number) => setNd((p) => ({ ...p, margins: { ...p.margins, [k]: v } }));
  const [ndTouched, setNdTouched] = useState(false);
  const [applyCurrent, setApplyCurrent] = useState(false);
  const touch = <T,>(fn: (v: T) => void) => (v: T) => {
    setNdTouched(true);
    fn(v);
  };

  const ok = () => {
    const prevMarks = getOptions().showMarks;
    setOptions(o);
    if (o.showMarks !== prevMarks) app.setShowMarks(o.showMarks);
    if (uiLang !== lang) setLang(uiLang);
    if (spell !== app.spellcheck) app.setSpellcheck(spell);
    if (ruler !== app.showRuler) app.setShowRuler(ruler);
    setPasteDefaults(paste);
    if (ndTouched || applyCurrent) {
      const page: PageSettings = { ...basePage, paper: nd.paper, margins: nd.margins };
      const para: ParaDefaults = {
        ...basePara,
        fontFamily: nd.font,
        fontSize: nd.size,
        lineHeight: nd.lineHeight,
        lineRule: null,
        linePt: null,
        indentFirst: nd.indentFirst,
        spaceBefore: nd.spaceBefore,
        spaceAfter: nd.spaceAfter,
        textAlign: nd.justify ? 'justify' : null,
      };
      app.setDefaultPage(page);
      if (applyCurrent) {
        app.setParaDefaults(para, 'all');
        app.setPage({ ...app.page, paper: nd.paper, margins: nd.margins });
      } else app.setGlobalDefaults(para);
    }
    close();
  };

  const pasteOpts: SelectOption<PasteMode>[] = [
    { value: 'keep', label: t('paste.keep') },
    { value: 'merge', label: t('paste.merge') },
    { value: 'text', label: t('paste.text') },
  ];
  const lineOpts: SelectOption<string>[] = ['1', '1.15', '1.5', '2'].map((v) => ({ value: v, label: v === '1' ? t('opt.single') : v }));

  const body = () => {
    switch (tab) {
      case 'general':
        return (
          <>
            <div className="opt-intro">
              <Settings2 size={30} strokeWidth={1.4} />
              {t('opt.generalIntro')}
            </div>
            <Section title={t('opt.uiOptions')}>
              <Check checked={o.livePreview} onChange={(v) => set('livePreview', v)} note={t('opt.livePreviewNote')}>
                {t('opt.livePreview')}
              </Check>
            </Section>
            <Section title={t('opt.personalize')}>
              <div className="opt-grid">
                <span>{t('opt.userName')}</span>
                <input className="opt-input" style={{ width: 260 }} value={o.userName} onChange={(e) => set('userName', e.target.value)} />
                <span>{t('opt.initials')}</span>
                <input className="opt-input" style={{ width: 90 }} maxLength={9} value={o.initials} onChange={(e) => set('initials', e.target.value)} />
              </div>
              <p className="opt-hint">{t('opt.userNameNote')}</p>
            </Section>
          </>
        );
      case 'display':
        return (
          <>
            <div className="opt-intro">{t('opt.displayIntro')}</div>
            <Section title={t('opt.pageDisplay')}>
              <Check checked={ruler} onChange={setRuler}>{t('opt.showRuler')}</Check>
              <Check checked={o.textBoundaries} onChange={(v) => set('textBoundaries', v)}>{t('opt.textBoundaries')}</Check>
            </Section>
            <Section title={t('opt.marks')}>
              <Check checked={o.showMarks} onChange={(v) => set('showMarks', v)} note={t('opt.showMarksNote')}>
                {t('opt.showMarks')}
              </Check>
            </Section>
          </>
        );
      case 'proofing':
        return (
          <>
            <div className="opt-intro">{t('opt.proofingIntro')}</div>
            <Section title={t('opt.autoCorrect')}>
              <Check checked={o.autoCapitalize} onChange={(v) => set('autoCapitalize', v)} note={t('opt.autoCapNote')}>
                {t('opt.autoCap')}
              </Check>
              <Check checked={o.autoLists} onChange={(v) => set('autoLists', v)} note={t('opt.autoListsNote')}>
                {t('opt.autoLists')}
              </Check>
              <Check checked={o.replaceText} onChange={(v) => set('replaceText', v)}>{t('opt.replaceText')}</Check>
              <div className={`opt-repl ${o.replaceText ? '' : 'disabled'}`}>
                <div className="opt-repl-add">
                  <input className="opt-input" placeholder={t('opt.replFrom')} value={repl.from} disabled={!o.replaceText} onChange={(e) => setRepl({ ...repl, from: e.target.value })} />
                  <input className="opt-input" placeholder={t('opt.replTo')} value={repl.to} disabled={!o.replaceText} onChange={(e) => setRepl({ ...repl, to: e.target.value })} />
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={!o.replaceText || !repl.from.trim() || !repl.to}
                    onClick={() => {
                      const from = repl.from.trim();
                      set('replacements', [[from, repl.to], ...o.replacements.filter(([k]) => k !== from)]);
                      setRepl({ from: '', to: '' });
                    }}
                  >
                    <Plus size={14} /> {t('opt.replAdd')}
                  </button>
                </div>
                <div className="opt-repl-list">
                  {o.replacements.map(([k, v]) => (
                    <div key={k} className="opt-repl-row" onClick={() => setRepl({ from: k, to: v })}>
                      <span>{k}</span>
                      <span>{v}</span>
                      <button
                        type="button"
                        title={t('opt.replDelete')}
                        disabled={!o.replaceText}
                        onClick={(e) => {
                          e.stopPropagation();
                          set('replacements', o.replacements.filter(([x]) => x !== k));
                        }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
                <button type="button" className="link-btn" disabled={!o.replaceText} onClick={() => set('replacements', DEFAULT_OPTIONS.replacements)}>
                  {t('opt.replReset')}
                </button>
              </div>
            </Section>
            <Section title={t('opt.spelling')}>
              <Check checked={spell} onChange={setSpell} note={t('opt.spellNote')}>
                {t('opt.spellAsType')}
              </Check>
            </Section>
          </>
        );
      case 'save':
        return (
          <>
            <div className="opt-intro">{t('opt.saveIntro')}</div>
            <Section title={t('opt.saveDocs')}>
              <div className="opt-grid">
                <span>{t('opt.defaultFormat')}</span>
                <Select<SaveFormat>
                  value={o.defaultFormat}
                  width={260}
                  onChange={(v) => set('defaultFormat', v)}
                  options={[
                    { value: 'docx', label: t('filter.docx') },
                    { value: 'html', label: t('filter.html') },
                    { value: 'txt', label: t('filter.txt') },
                  ]}
                />
              </div>
              <div className="opt-inline">
                <Check checked={o.autoRecover} onChange={(v) => set('autoRecover', v)}>{t('opt.autoRecover')}</Check>
                <SpinField value={o.autoRecoverMin} unit="" step={1} min={1} max={120} width={64} disabled={!o.autoRecover} onChange={(v) => set('autoRecoverMin', Math.round(v))} />
                <span className={o.autoRecover ? '' : 'muted'}>{t('opt.minutes')}</span>
              </div>
              <p className="opt-hint opt-indent">{t('opt.autoRecoverNote')}</p>
              <div className="opt-inline">
                <Check checked={o.keepVersions} onChange={(v) => set('keepVersions', v)}>{t('opt.keepVersions')}</Check>
                <SpinField value={o.versionDays} unit="" step={1} min={1} max={365} width={64} disabled={!o.keepVersions} onChange={(v) => set('versionDays', Math.round(v))} />
                <span className={o.keepVersions ? '' : 'muted'}>{t('opt.days')}</span>
              </div>
              <p className="opt-hint opt-indent">{t('opt.keepVersionsNote')}</p>
              <div className="opt-grid">
                <span>{t('opt.defaultFolder')}</span>
                <span className="opt-inline">
                  <input className="opt-input" style={{ width: 340 }} value={o.defaultFolder} placeholder={t('opt.documentsFolder')} onChange={(e) => set('defaultFolder', e.target.value)} />
                  {desktop?.folderDialog && (
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={async () => {
                        const p = await desktop!.folderDialog!(t('opt.defaultFolder'), o.defaultFolder || undefined);
                        if (p) set('defaultFolder', p);
                      }}
                    >
                      <FolderOpen size={14} /> {t('opt.browse')}
                    </button>
                  )}
                </span>
              </div>
            </Section>
          </>
        );
      case 'language':
        return (
          <>
            <div className="opt-intro">{t('opt.languageIntro')}</div>
            <Section title={t('bs.langTitle')}>
              <div className="lang-choices">
                {LANGS.map((l) => (
                  <label key={l.id} className={`lang-choice ${uiLang === l.id ? 'active' : ''}`}>
                    <input type="radio" name="opt-ui-lang" checked={uiLang === l.id} onChange={() => setUiLang(l.id)} />
                    <span className="lang-code">{l.id.toUpperCase()}</span>
                    {l.label}
                  </label>
                ))}
              </div>
            </Section>
            <Section title={t('opt.units')}>
              <div className="opt-grid">
                <span>{t('opt.unitsLabel')}</span>
                <Select<Unit>
                  value={o.units}
                  width={200}
                  onChange={(v) => set('units', v)}
                  options={[
                    { value: 'cm', label: t('opt.unit.cm') },
                    { value: 'mm', label: t('opt.unit.mm') },
                    { value: 'in', label: t('opt.unit.in') },
                    { value: 'pt', label: t('opt.unit.pt') },
                  ]}
                />
              </div>
              <p className="opt-hint">{t('opt.unitsNote')}</p>
            </Section>
          </>
        );
      case 'advanced':
        return (
          <>
            <div className="opt-intro">{t('opt.advancedIntro')}</div>
            <Section title={t('opt.cutPaste')}>
              <div className="opt-grid">
                <span>{t('pd2.within')}</span>
                <Select<PasteMode> value={paste.within} width={260} options={pasteOpts} onChange={(v) => setPaste({ ...paste, within: v })} />
                <span>{t('pd2.other')}</span>
                <Select<PasteMode> value={paste.other} width={260} options={pasteOpts} onChange={(v) => setPaste({ ...paste, other: v })} />
              </div>
            </Section>
            <Section title={t('opt.newDocs')}>
              <div className="opt-nd30">
                <Landmark size={22} strokeWidth={1.5} />
                <div>
                  <b>{t('opt.nd30')}</b>
                  <small>{t('opt.nd30Desc')}</small>
                </div>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setNd(ND30);
                    setNdTouched(true);
                  }}
                >
                  {t('opt.nd30Apply')}
                </button>
              </div>
              <div className="opt-grid">
                <span>{t('opt.font')}</span>
                <span className="opt-inline">
                  <Select<string> value={nd.font} width={220} options={fonts.map((f) => ({ value: f, label: <span style={{ fontFamily: `'${f}'` }}>{f}</span> }))} onChange={touch((v: string) => setN('font', v))} />
                  <Select<number> value={nd.size} width={70} options={FONT_SIZES.map((s) => ({ value: s, label: String(s) }))} onChange={touch((v: number) => setN('size', v))} />
                </span>
                <span>{t('opt.paper')}</span>
                <Select<PaperKey>
                  value={nd.paper}
                  width={220}
                  options={(Object.keys(PAPERS) as PaperKey[]).filter((k) => k !== 'Custom').map((k) => ({ value: k, label: PAPERS[k as keyof typeof PAPERS].label }))}
                  onChange={touch((v: PaperKey) => setN('paper', v))}
                />
                <span>{t('opt.margins')}</span>
                <span className="opt-margins">
                  {(['top', 'bottom', 'left', 'right'] as const).map((k) => (
                    <label key={k}>
                      {t(`margin.${k}` as TKey)}
                      <SpinField value={nd.margins[k]} unit="cm" step={0.1} min={0} max={10} width={86} onChange={touch((v: number) => setM(k, v))} />
                    </label>
                  ))}
                </span>
                <span>{t('opt.lineSpacing')}</span>
                <span className="opt-inline">
                  <Select<string> value={nd.lineHeight} width={90} options={lineOpts} onChange={touch((v: string) => setN('lineHeight', v))} />
                  <span className="opt-sub">{t('opt.before')}</span>
                  <SpinField value={nd.spaceBefore} unit="pt" step={6} min={0} max={200} width={70} onChange={touch((v: number) => setN('spaceBefore', v))} />
                  <span className="opt-sub">{t('opt.after')}</span>
                  <SpinField value={nd.spaceAfter} unit="pt" step={6} min={0} max={200} width={70} onChange={touch((v: number) => setN('spaceAfter', v))} />
                </span>
                <span>{t('opt.firstIndent')}</span>
                <span className="opt-inline">
                  <SpinField value={nd.indentFirst} unit="cm" step={0.1} min={0} max={5} width={86} onChange={touch((v: number) => setN('indentFirst', v))} />
                  <Check checked={nd.justify} onChange={touch((v: boolean) => setN('justify', v))}>{t('opt.justify')}</Check>
                </span>
              </div>
              <Check checked={applyCurrent} onChange={setApplyCurrent}>{t('opt.applyCurrent')}</Check>
            </Section>
          </>
        );
    }
  };

  return (
    <Modal
      title={t('opt.title')}
      onClose={close}
      width={900}
      footer={
        <>
          <span className="flex" />
          <button type="button" className="btn-primary" onClick={ok}>
            {t('common.ok')}
          </button>
          <button type="button" className="btn-secondary" onClick={close}>
            {t('common.cancel')}
          </button>
        </>
      }
    >
      <div className="opt-wrap">
        <nav className="opt-nav" role="tablist">
          {TABS.map((x) => (
            <button key={x.id} type="button" role="tab" aria-selected={tab === x.id} className={tab === x.id ? 'on' : ''} onClick={() => setTab(x.id)}>
              {t(x.key)}
            </button>
          ))}
        </nav>
        <div className="opt-body" key={tab}>
          {body()}
        </div>
      </div>
    </Modal>
  );
}
