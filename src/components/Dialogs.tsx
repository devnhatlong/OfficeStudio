// Các hộp thoại: liên kết, đếm từ, thu phóng, đoạn văn, thiết lập trang, phông chữ, bảng, giới thiệu.
import { useRef, useState, type ReactNode } from 'react';
import type { AppApi, ModalState } from '../appTypes';
import { Combo, Modal, Select, SpinField } from './ui';
import { FontDialog } from './FontDialog';
import { IconPickerDialog } from './IconPicker';
import { OptionsDialog } from './OptionsDialog';
import { NUM_FORMATS, hfOf, setHF, type NumFmt } from '../editor/headerFooter';
import { pageNumberSamples } from './HeaderFooterMenus';
import { rememberLink } from '../editor/image';
import { AltTextDialog, CaptionDialog, ImageLayoutDialog } from './ImageTools';
import { PageSetupDialog } from './PageSetupDialog';
import { PasteDefaultsDialog, PasteSpecialDialog } from './PasteMenu';
import { TabsDialog } from './TabsDialog';
import { DefineBulletDialog, DefineMultilevelDialog, DefineNumberDialog, NumberingValueDialog, SortDialog } from './ListDialogs';
import { AppLogo } from './TitleBar';
import { ParagraphDialog } from './ParagraphDialog';
import { FONTS, FONT_SIZES, STYLES, applyStyle, currentFontFamily, currentFontSize, currentStyle, setFontSize } from '../editor/format';
import { PAPERS, pageSizeCm, type PaperKey, type PageSettings } from '../lib/page';
import { fmtNum, useI18n, useT, type TKey } from '../i18n';

interface Props {
  modal: ModalState;
  close: () => void;
  app: AppApi;
  pages: number;
}

function Buttons({ onOk, close, extra }: { onOk: () => void; close: () => void; extra?: ReactNode }) {
  const t = useT();
  return (
    <>
      {extra}
      <span className="flex" />
      <button type="button" className="btn-primary" onClick={onOk}>
        {t('common.ok')}
      </button>
      <button type="button" className="btn-secondary" onClick={close}>
        {t('common.cancel')}
      </button>
    </>
  );
}

function CloseOnly({ close }: { close: () => void }) {
  const t = useT();
  return (
    <>
      <span className="flex" />
      <button type="button" className="btn-primary" onClick={close}>
        {t('common.close')}
      </button>
    </>
  );
}

export function Dialogs(props: Props) {
  switch (props.modal.kind) {
    case 'link':
      return <LinkDialog {...props} />;
    case 'wordcount':
      return <WordCountDialog {...props} />;
    case 'zoom':
      return <ZoomDialog {...props} />;
    case 'paragraph':
      return <ParagraphDialogHost {...props} />;
    case 'page':
      return <PageSetupDialog app={props.app} close={props.close} initialTab={props.modal.tab} />;
    case 'font':
      return <FontDialog app={props.app} close={props.close} />;
    case 'table':
      return <TableDialog {...props} />;
    case 'about':
      return <AboutDialog {...props} />;
    case 'pasteSpecial':
      return <PasteSpecialDialog editor={props.app.editor} close={props.close} />;
    case 'pasteDefaults':
      return <PasteDefaultsDialog close={props.close} />;
    case 'tabs':
      return <TabsDialog app={props.app} close={props.close} />;
    case 'defineBullet':
      return <DefineBulletDialog editor={props.app.editor} close={props.close} />;
    case 'defineNumber':
      return <DefineNumberDialog editor={props.app.editor} close={props.close} />;
    case 'numberingValue':
      return <NumberingValueDialog editor={props.app.editor} close={props.close} />;
    case 'defineMultilevel':
      return <DefineMultilevelDialog editor={props.app.editor} close={props.close} />;
    case 'sort':
      return <SortDialog editor={props.app.editor} close={props.close} />;
    case 'imageLayout':
      return <ImageLayoutDialog app={props.app} close={props.close} initialTab={props.modal.tab} />;
    case 'altText':
      return <AltTextDialog app={props.app} close={props.close} />;
    case 'caption':
      return <CaptionDialog app={props.app} close={props.close} />;
    case 'iconPicker':
      return <IconPickerDialog app={props.app} close={props.close} />;
    case 'options':
      return <OptionsDialog app={props.app} close={props.close} />;
    case 'recover':
      return <RecoverDialog {...props} />;
    case 'applyStyles':
      return <ApplyStylesDialog {...props} />;
    case 'pageNumberFormat':
      return <PageNumberFormatDialog {...props} />;
    case 'signatureLine':
      return <SignatureLineDialog {...props} />;
  }
}

/** Định dạng Số trang: kiểu số + bắt đầu từ. */
function PageNumberFormatDialog({ app, close }: Props) {
  const t = useT();
  const hf = hfOf(app.editor.state.doc);
  const [fmt, setFmt] = useState<NumFmt>(hf.numFormat ?? 'decimal');
  const [start, setStart] = useState(hf.numStart ?? 1);
  return (
    <Modal
      title={t('hf.formatTitle')}
      onClose={close}
      width={360}
      footer={
        <Buttons
          onOk={() => {
            setHF(app.editor, { numFormat: fmt, numStart: start });
            close();
          }}
          close={close}
        />
      }
    >
      <div className="opt-grid">
        <span>{t('hf.numFormat')}</span>
        <Select<NumFmt> value={fmt} width={180} options={NUM_FORMATS.map((f) => ({ value: f, label: pageNumberSamples(f) }))} onChange={setFmt} />
        <span>{t('hf.startAt')}</span>
        <SpinField value={start} unit="" step={1} min={0} max={9999} width={80} onChange={(v) => setStart(Math.round(v))} />
      </div>
    </Modal>
  );
}

/** Dòng chữ ký theo thể thức văn bản hành chính (NĐ 30/2020): TM./KT./TL. + chức vụ + họ tên, ở nửa phải trang. */
function SignatureLineDialog({ app, close }: Props) {
  const t = useT();
  const [auth, setAuth] = useState<'' | 'TM.' | 'KT.' | 'TL.' | 'Q.'>('');
  const [org, setOrg] = useState('');
  const [title, setTitle] = useState('');
  const [name, setName] = useState('');
  const [note, setNote] = useState(true);
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const insert = () => {
    const p = (inner: string) => `<p style="text-align:center;text-indent:0cm;margin-left:8cm;margin-top:0;margin-bottom:0">${inner}</p>`;
    let html = '';
    if (auth) html += p(`<strong>${esc(auth)} ${esc(org.toUpperCase() || (auth === 'TM.' ? t('sig.orgPh').toUpperCase() : ''))}</strong>`);
    html += p(`<strong>${esc(title.toUpperCase() || t('sig.titlePh').toUpperCase())}</strong>`);
    if (note) html += p(`<em>${esc(t('sig.note'))}</em>`);
    html += p('') + p('') + p('');
    html += p(`<strong>${esc(name || t('sig.namePh'))}</strong>`);
    app.editor.chain().focus().insertContent(html).run();
    close();
  };
  return (
    <Modal title={t('sig.title')} onClose={close} width={460} footer={<Buttons onOk={insert} close={close} />}>
      <div className="opt-grid">
        <span>{t('sig.auth')}</span>
        <Select<'' | 'TM.' | 'KT.' | 'TL.' | 'Q.'>
          value={auth}
          width={240}
          onChange={setAuth}
          options={[
            { value: '', label: t('sig.authNone') },
            { value: 'TM.', label: t('sig.authTM') },
            { value: 'KT.', label: t('sig.authKT') },
            { value: 'TL.', label: t('sig.authTL') },
            { value: 'Q.', label: t('sig.authQ') },
          ]}
        />
        {auth && (
          <>
            <span>{t('sig.org')}</span>
            <input className="opt-input" style={{ width: 240 }} value={org} placeholder={t('sig.orgPh')} onChange={(e) => setOrg(e.target.value)} />
          </>
        )}
        <span>{t('sig.position')}</span>
        <input className="opt-input" style={{ width: 240 }} value={title} placeholder={t('sig.titlePh')} onChange={(e) => setTitle(e.target.value)} />
        <span>{t('sig.name')}</span>
        <input className="opt-input" style={{ width: 240 }} value={name} placeholder={t('sig.namePh')} onChange={(e) => setName(e.target.value)} />
      </div>
      <label className="pd-check">
        <input type="checkbox" checked={note} onChange={(e) => setNote(e.target.checked)} /> {t('sig.showNote')}
      </label>
    </Modal>
  );
}

/** Áp dụng Kiểu (Ctrl+Shift+S) như Word: gõ hoặc chọn tên kiểu rồi Áp dụng. */
function ApplyStylesDialog({ app, close }: Props) {
  const t = useT();
  const names = STYLES.map((s) => ({ id: s.id, label: t(`style.${s.id}` as TKey) }));
  const curId = currentStyle(app.editor);
  const [name, setNameState] = useState(names.find((n) => n.id === curId)?.label ?? names[0].label);
  // Enter trong ô vừa chốt tên vừa áp dụng ngay trong cùng một sự kiện → đọc tên mới nhất qua ref.
  const nameRef = useRef(name);
  const setName = (v: string) => {
    nameRef.current = v;
    setNameState(v);
  };
  const apply = () => {
    const v = nameRef.current;
    const hit = names.find((n) => n.label.toLowerCase() === v.trim().toLowerCase());
    if (!hit) return;
    close();
    applyStyle(app.editor, hit.id);
  };
  return (
    <Modal title={t('styles.applyTitle')} onClose={close} width={340} footer={<Buttons onOk={() => apply()} close={close} />}>
      <div className="as-row" onKeyDown={(e) => e.key === 'Enter' && apply()}>
        <span>{t('styles.styleName')}</span>
        <Combo
          value={name}
          options={names.map((n) => n.label)}
          width={210}
          title={t('styles.styleName')}
          onCommit={(v) => setName(v)}
        />
      </div>
    </Modal>
  );
}

/** Khởi động sau khi đóng bất thường: khôi phục bản tự lưu của tài liệu chưa lưu. */
function RecoverDialog({ app, close, modal }: Props) {
  const { t, lang } = useI18n();
  if (modal.kind !== 'recover') return null;
  const d = modal.data;
  const time = new Date(d.time).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US');
  return (
    <Modal
      title={t('rec.title')}
      onClose={close}
      width={460}
      footer={
        <>
          <span className="flex" />
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              close();
              app.restoreRecovery(d);
            }}
          >
            {t('rec.restore')}
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              close();
              void window.desktop?.recoveryClear?.();
            }}
          >
            {t('rec.discard')}
          </button>
        </>
      }
    >
      <p>{t('rec.desc')}</p>
      <div className="rec-item">
        <b>{d.name ?? t('common.untitled', { n: 1 })}</b>
        <span className="muted">{t('rec.saved', { time })}</span>
      </div>
    </Modal>
  );
}

function LinkDialog({ app, close }: Props) {
  const t = useT();
  const { editor } = app;
  const { from, to, empty } = editor.state.selection;
  const [href, setHref] = useState<string>(editor.getAttributes('link').href ?? 'https://');
  const [text, setText] = useState(empty ? '' : editor.state.doc.textBetween(from, to, ' '));
  const hasLink = editor.isActive('link');
  const ok = () => {
    let url = href.trim();
    if (!url || url === 'https://') return close();
    if (!/^[a-z]+:/i.test(url)) url = 'https://' + url;
    rememberLink(url);
    const c = editor.chain().focus().extendMarkRange('link');
    if (empty && !hasLink) {
      c.insertContent({ type: 'text', text: text || url, marks: [{ type: 'link', attrs: { href: url } }] }).run();
    } else c.setLink({ href: url }).run();
    close();
  };
  return (
    <Modal
      title={t('dlg.link')}
      onClose={close}
      footer={
        <Buttons
          onOk={ok}
          close={close}
          extra={
            hasLink && (
              <button type="button" className="btn-secondary" onClick={() => { editor.chain().focus().extendMarkRange('link').unsetLink().run(); close(); }}>
                {t('dlg.removeLink')}
              </button>
            )
          }
        />
      }
    >
      <label className="field">
        {t('dlg.linkText')}
        <input value={text} disabled={!empty || hasLink} onChange={(e) => setText(e.target.value)} placeholder={t('dlg.linkTextPh')} />
      </label>
      <label className="field">
        {t('dlg.address')}
        <input autoFocus value={href} onChange={(e) => setHref(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && ok()} />
      </label>
      <p className="muted small">{t('dlg.linkTip')}</p>
    </Modal>
  );
}

function WordCountDialog({ app, close, pages }: Props) {
  const { t, lang } = useI18n();
  const { editor } = app;
  const text = editor.state.doc.textBetween(0, editor.state.doc.content.size, '\n', ' ');
  let paragraphs = 0;
  editor.state.doc.descendants((n) => {
    if (n.isTextblock && n.textContent.trim()) paragraphs++;
  });
  const rows: [TKey, number][] = [
    ['dlg.statPages', pages],
    ['dlg.statWords', editor.storage.characterCount.words()],
    ['dlg.statCharsNoSpace', text.replace(/\s/g, '').length],
    ['dlg.statChars', text.replace(/\n/g, '').length],
    ['dlg.statParas', paragraphs],
    ['dlg.statLines', text.split('\n').length],
  ];
  return (
    <Modal title={t('dlg.stats')} onClose={close} width={360} footer={<CloseOnly close={close} />}>
      <table className="stats">
        <tbody>
          {rows.map(([k, v]) => (
            <tr key={k}>
              <td>{t(k)}</td>
              <td>{fmtNum(lang, v)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Modal>
  );
}

function ZoomDialog({ app, close }: Props) {
  const t = useT();
  const [pct, setPct] = useState(Math.round(app.zoom * 100));
  const presets = [200, 150, 125, 100, 75, 50];
  return (
    <Modal title={t('dlg.zoom')} onClose={close} width={340} footer={<Buttons onOk={() => { app.setZoom(Math.min(500, Math.max(10, pct)) / 100); close(); }} close={close} />}>
      <div className="zoom-presets">
        {presets.map((p) => (
          <label key={p} className="radio">
            <input type="radio" checked={pct === p} onChange={() => setPct(p)} /> {p}%
          </label>
        ))}
      </div>
      <button type="button" className="link-btn" onClick={() => { app.fitWidth(); close(); }}>
        {t('dlg.pageWidth')}
      </button>
      <label className="field inline">
        {t('dlg.percent')}
        <input type="number" min={10} max={500} value={pct} onChange={(e) => setPct(parseInt(e.target.value || '100', 10))} /> %
      </label>
    </Modal>
  );
}

function ParagraphDialogHost({ app, close }: Props) {
  return <ParagraphDialog editor={app.editor} close={close} onSetDefault={app.setParaDefaults} onTabs={() => app.openModal({ kind: 'tabs' })} />;
}


function TableDialog({ app, close }: Props) {
  const t = useT();
  const [rows, setRows] = useState(3);
  const [cols, setCols] = useState(3);
  const [header, setHeader] = useState(true);
  const ok = () => {
    app.editor.chain().focus().insertTable({ rows: Math.max(1, rows), cols: Math.max(1, cols), withHeaderRow: header }).run();
    close();
  };
  return (
    <Modal title={t('dlg.insertTable')} onClose={close} width={320} footer={<Buttons onOk={ok} close={close} />}>
      <label className="field inline">
        {t('dlg.cols')} <input type="number" min={1} max={63} value={cols} onChange={(e) => setCols(parseInt(e.target.value || '1', 10))} />
      </label>
      <label className="field inline">
        {t('dlg.rows')} <input type="number" min={1} max={500} value={rows} onChange={(e) => setRows(parseInt(e.target.value || '1', 10))} />
      </label>
      <label className="check">
        <input type="checkbox" checked={header} onChange={(e) => setHeader(e.target.checked)} /> {t('dlg.hasHeader')}
      </label>
    </Modal>
  );
}

function AboutDialog({ close }: Props) {
  const t = useT();
  return (
    <Modal title={t('dlg.about')} onClose={close} width={380} footer={<CloseOnly close={close} />}>
      <div className="about">
        <AppLogo size={48} />
        <div>
          <b>{t('app.name')}</b>
          <div className="muted">{t('dlg.version', { v: __APP_VERSION__ })}</div>
          <p>{t('dlg.aboutDesc')}</p>
        </div>
      </div>
    </Modal>
  );
}
