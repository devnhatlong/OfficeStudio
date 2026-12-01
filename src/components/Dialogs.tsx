// Các hộp thoại: liên kết, đếm từ, thu phóng, đoạn văn, thiết lập trang, phông chữ, bảng, giới thiệu.
import { useState, type ReactNode } from 'react';
import type { AppApi, ModalState } from '../appTypes';
import { Modal } from './ui';
import { AppLogo } from './TitleBar';
import { ParagraphDialog } from './ParagraphDialog';
import { FONTS, FONT_SIZES, currentFontFamily, currentFontSize, setFontSize } from '../editor/format';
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
      return <PageDialog {...props} />;
    case 'font':
      return <FontDialog {...props} />;
    case 'table':
      return <TableDialog {...props} />;
    case 'about':
      return <AboutDialog {...props} />;
  }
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
  return <ParagraphDialog editor={app.editor} close={close} onSetDefault={app.setParaDefaults} />;
}

function PageDialog({ app, close }: Props) {
  const t = useT();
  const [p, setP] = useState<PageSettings>(app.page);
  const size = pageSizeCm(p);
  const label: Record<keyof PageSettings['margins'], TKey> = { top: 'dlg.top', bottom: 'dlg.bottom', left: 'dlg.left', right: 'dlg.right' };
  const m = (k: keyof PageSettings['margins']) => (
    <label className="field inline">
      {t(label[k])}
      <input
        type="number"
        min={0}
        max={10}
        step={0.1}
        value={p.margins[k]}
        onChange={(e) => setP({ ...p, margins: { ...p.margins, [k]: Math.max(0, parseFloat(e.target.value || '0')) } })}
      />
      cm
    </label>
  );
  const valid = size.w - p.margins.left - p.margins.right > 2 && size.h - p.margins.top - p.margins.bottom > 2;
  return (
    <Modal title={t('dlg.pageSetup')} onClose={close} width={460} footer={<Buttons onOk={() => { if (valid) { app.setPage(p); close(); } }} close={close} />}>
      <fieldset>
        <legend>{t('dlg.margins')}</legend>
        <div className="grid2">
          {m('top')}
          {m('bottom')}
          {m('left')}
          {m('right')}
        </div>
        {!valid && <p className="error small">{t('dlg.marginsTooBig')}</p>}
      </fieldset>
      <fieldset>
        <legend>{t('dlg.paper')}</legend>
        <label className="field inline">
          {t('dlg.paperSize')}
          <select value={p.paper} onChange={(e) => setP({ ...p, paper: e.target.value as PaperKey })}>
            {(Object.keys(PAPERS) as PaperKey[]).map((k) => (
              <option key={k} value={k}>
                {PAPERS[k].label} ({PAPERS[k].w} × {PAPERS[k].h} cm)
              </option>
            ))}
          </select>
        </label>
        <div className="row-gap">
          <label className="radio">
            <input type="radio" checked={p.orientation === 'portrait'} onChange={() => setP({ ...p, orientation: 'portrait' })} /> {t('portrait')}
          </label>
          <label className="radio">
            <input type="radio" checked={p.orientation === 'landscape'} onChange={() => setP({ ...p, orientation: 'landscape' })} /> {t('landscape')}
          </label>
        </div>
      </fieldset>
    </Modal>
  );
}

function FontDialog({ app, close }: Props) {
  const t = useT();
  const { editor } = app;
  const ts = editor.getAttributes('textStyle');
  const [font, setFont] = useState(currentFontFamily(editor));
  const [size, setSize] = useState(currentFontSize(editor));
  const [color, setColor] = useState<string>(ts.color ?? '#000000');
  const [marks, setMarks] = useState({
    bold: editor.isActive('bold'),
    italic: editor.isActive('italic'),
    underline: editor.isActive('underline'),
    strike: editor.isActive('strike'),
    subscript: editor.isActive('subscript'),
    superscript: editor.isActive('superscript'),
  });
  const ok = () => {
    const c = editor.chain().focus().setFontFamily(font.includes(' ') ? `'${font}'` : font).setColor(color);
    for (const [k, v] of Object.entries(marks)) (v ? c.setMark(k) : c.unsetMark(k));
    c.run();
    setFontSize(editor, size);
    close();
  };
  const labels: Record<keyof typeof marks, TKey> = {
    bold: 'dlg.eBold',
    italic: 'dlg.eItalic',
    underline: 'dlg.eUnderline',
    strike: 'dlg.eStrike',
    subscript: 'dlg.eSub',
    superscript: 'dlg.eSup',
  };
  return (
    <Modal title={t('dlg.font')} onClose={close} width={480} footer={<Buttons onOk={ok} close={close} />}>
      <div className="grid2">
        <label className="field">
          {t('dlg.font')}
          <select value={font} onChange={(e) => setFont(e.target.value)}>
            {[...new Set([font, ...FONTS])].map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          {t('dlg.size')}
          <input list="font-sizes" type="number" min={1} max={400} step={0.5} value={size} onChange={(e) => setSize(parseFloat(e.target.value || '13'))} />
          <datalist id="font-sizes">
            {FONT_SIZES.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </label>
      </div>
      <label className="field inline">
        {t('dlg.fontColor')} <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
      </label>
      <fieldset>
        <legend>{t('dlg.effects')}</legend>
        <div className="grid2">
          {(Object.keys(marks) as (keyof typeof marks)[]).map((k) => (
            <label key={k} className="check">
              <input type="checkbox" checked={marks[k]} onChange={(e) => setMarks({ ...marks, [k]: e.target.checked })} /> {t(labels[k])}
            </label>
          ))}
        </div>
      </fieldset>
      <div
        className="font-preview"
        style={{
          fontFamily: `'${font}'`,
          fontSize: `${size}pt`,
          color,
          fontWeight: marks.bold ? 700 : 400,
          fontStyle: marks.italic ? 'italic' : 'normal',
          textDecoration: [marks.underline && 'underline', marks.strike && 'line-through'].filter(Boolean).join(' '),
        }}
      >
        {t('dlg.preview')}
      </div>
    </Modal>
  );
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
          <div className="muted">{t('dlg.version', { v: '0.1.0' })}</div>
          <p>{t('dlg.aboutDesc')}</p>
        </div>
      </div>
    </Modal>
  );
}
