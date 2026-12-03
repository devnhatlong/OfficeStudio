// Chèn ▸ Đầu trang / Chân trang / Số trang, và tab ngữ cảnh "Đầu trang & Chân trang" khi đang sửa (như Word).
import type { ReactNode } from 'react';
import { CalendarDays, Hash, PanelBottom, PanelTop, X } from 'lucide-react';
import type { AppApi } from '../appTypes';
import { useT, type TKey } from '../i18n';
import { BigBtn, Btn, Col, Group, MenuBtn, MenuItem, MenuSep, MenuTitle, Row, SpinField } from './ui';
import { AlignIcon, BoldIcon, ItalicIcon, UnderlineIcon } from './icons';
import { DateTimeIcon, FooterIcon, HeaderIcon, PageNumberIcon } from './insertIcons';
import { NUM_FORMATS, formatPageNum, hfOf, pageNumberPart, setHF, type HFKey, type HFPart } from '../editor/headerFooter';

const I = 16;
const B = 26;

/** Mẫu đầu trang / chân trang: một dòng chữ căn trái / giữa / phải, hoặc ba cột. */
function textPart(cells: string[]): HFPart {
  if (cells.length === 1) {
    return {
      json: { type: 'doc', content: [{ type: 'paragraph', content: cells[0] ? [{ type: 'text', text: cells[0] }] : [] }] },
      html: `<p>${cells[0]}</p>`,
    };
  }
  // Ba cột: trái / giữa / phải bằng hai tab (giống mẫu "Trống (Ba Cột)" của Word).
  const text = cells.join('\t');
  return {
    json: { type: 'doc', content: [{ type: 'paragraph', attrs: { tabs: [{ pos: 8, align: 'center' }, { pos: 16, align: 'right' }] }, content: [{ type: 'text', text }] }] },
    html: `<p style="display:flex;justify-content:space-between">${cells.map((c) => `<span>${c}</span>`).join('')}</p>`,
  };
}

function Preview({ kind, children }: { kind: 'header' | 'footer'; children: ReactNode }) {
  return <span className={`hf-preview ${kind}`}>{children}</span>;
}

/** Menu Đầu trang / Chân trang. */
export function HeaderFooterMenu({ app, kind, close }: { app: AppApi; kind: 'header' | 'footer'; close: () => void }) {
  const t = useT();
  const set = (part: HFPart | null) => {
    setHF(app.editor, { [kind]: part, [kind === 'header' ? 'firstHeader' : 'firstFooter']: null } as Partial<Record<HFKey, HFPart | null>>);
  };
  const edit = () => {
    close();
    app.setHfEdit({ kind, page: 0 });
  };
  const ph = t('hf.typeHere');
  return (
    <div className="hf-menu">
      <MenuTitle>{t('hf.builtIn')}</MenuTitle>
      <button type="button" className="hf-tile" onMouseDown={(e) => e.preventDefault()} onClick={() => { set(textPart([ph])); edit(); }}>
        <b>{t('hf.blank')}</b>
        <Preview kind={kind}><i>[{ph}]</i></Preview>
      </button>
      <button type="button" className="hf-tile" onMouseDown={(e) => e.preventDefault()} onClick={() => { set(textPart([ph, ph, ph])); edit(); }}>
        <b>{t('hf.threeCols')}</b>
        <Preview kind={kind}>
          <i>[{ph}]</i>
          <i>[{ph}]</i>
          <i>[{ph}]</i>
        </Preview>
      </button>
      <MenuSep />
      <MenuItem icon={kind === 'header' ? <PanelTop size={I} /> : <PanelBottom size={I} />} label={t(kind === 'header' ? 'hf.editHeader' : 'hf.editFooter')} onClick={edit} />
      <MenuItem
        icon={<X size={I} />}
        label={t(kind === 'header' ? 'hf.removeHeader' : 'hf.removeFooter')}
        onClick={() => {
          set(null);
          close();
        }}
      />
    </div>
  );
}

/** Menu Số trang: đầu trang / cuối trang (trái, giữa, phải), mẫu văn bản hành chính, định dạng, xóa. */
export function PageNumberMenu({ app, close }: { app: AppApi; close: () => void }) {
  const t = useT();
  const hf = hfOf(app.editor.state.doc);
  const place = (kind: 'header' | 'footer', align: 'left' | 'center' | 'right') => {
    setHF(app.editor, { [kind]: pageNumberPart(align, hf.numFormat) } as Partial<Record<HFKey, HFPart>>);
    close();
  };
  const aligns: { a: 'left' | 'center' | 'right'; k: TKey }[] = [
    { a: 'left', k: 'hf.pnLeft' },
    { a: 'center', k: 'hf.pnCenter' },
    { a: 'right', k: 'hf.pnRight' },
  ];
  return (
    <div className="hf-menu">
      <MenuTitle>{t('hf.topOfPage')}</MenuTitle>
      {aligns.map(({ a, k }) => (
        <MenuItem key={`t${a}`} icon={<PanelTop size={I} />} label={t(k)} onClick={() => place('header', a)} />
      ))}
      <MenuTitle>{t('hf.bottomOfPage')}</MenuTitle>
      {aligns.map(({ a, k }) => (
        <MenuItem key={`b${a}`} icon={<PanelBottom size={I} />} label={t(k)} onClick={() => place('footer', a)} />
      ))}
      <MenuSep />
      {/* Thể thức NĐ 30/2020: số trang ở giữa, phía trên, không đánh số trang đầu. */}
      <MenuItem
        icon={<Hash size={I} />}
        label={t('hf.pnNd30')}
        onClick={() => {
          setHF(app.editor, { header: pageNumberPart('center', hf.numFormat), firstHeader: null });
          app.setPage({ ...app.page, diffFirst: true });
          close();
        }}
      />
      <MenuSep />
      <MenuItem
        icon={<Hash size={I} />}
        label={t('hf.formatPn')}
        onClick={() => {
          close();
          app.openModal({ kind: 'pageNumberFormat' });
        }}
      />
      <MenuItem
        icon={<X size={I} />}
        label={t('hf.removePn')}
        onClick={() => {
          const strip = (p?: HFPart | null) => (p && /data-field="page"/.test(p.html) && !p.html.replace(/<span[^>]*data-field[^>]*>[\s\S]*?<\/span>/g, '').replace(/<[^>]+>/g, '').trim() ? null : p);
          setHF(app.editor, { header: strip(hf.header), footer: strip(hf.footer), firstHeader: strip(hf.firstHeader), firstFooter: strip(hf.firstFooter) });
          close();
        }}
      />
    </div>
  );
}

/** Tab ngữ cảnh khi đang sửa đầu trang / chân trang. */
export function HeaderFooterTab({ app, dateFormats }: { app: AppApi; dateFormats: string[] }) {
  const t = useT();
  const ed = app.hfEditor;
  const c = () => ed?.chain().focus();
  const page = app.page;
  return (
    <>
      <Group label={t('g.headerFooter')} icon={<PanelTop size={B} strokeWidth={1.4} />}>
        <MenuBtn big icon={<HeaderIcon />} label={t('hf.header')}>
          {(close) => <HeaderFooterMenu app={app} kind="header" close={close} />}
        </MenuBtn>
        <MenuBtn big icon={<FooterIcon />} label={t('hf.footer')}>
          {(close) => <HeaderFooterMenu app={app} kind="footer" close={close} />}
        </MenuBtn>
        <MenuBtn big icon={<PageNumberIcon />} label={t('hf.pageNumber')}>
          {(close) => <PageNumberMenu app={app} close={close} />}
        </MenuBtn>
      </Group>
      <Group label={t('g.insert')} icon={<Hash size={B} strokeWidth={1.4} />}>
        <Col>
          <Btn icon={<Hash size={I} />} label={t('hf.fieldPage')} disabled={!ed} onClick={() => c()?.insertContent({ type: 'pageField', attrs: { kind: 'page' } }).run()} />
          <Btn icon={<Hash size={I} />} label={t('hf.fieldPages')} disabled={!ed} onClick={() => c()?.insertContent({ type: 'pageField', attrs: { kind: 'pages' } }).run()} />
          <MenuBtn icon={<DateTimeIcon />} label={t('dateTime')}>
            {(close) => (
              <>
                {dateFormats.map((f) => (
                  <MenuItem key={f} label={f} onClick={() => { c()?.insertContent(f).run(); close(); }} />
                ))}
              </>
            )}
          </MenuBtn>
        </Col>
      </Group>
      <Group label={t('g.format')} icon={<BoldIcon />}>
        <Col>
          <Row>
            <Btn icon={<BoldIcon />} active={!!ed?.isActive('bold')} onClick={() => c()?.toggleBold().run()} />
            <Btn icon={<ItalicIcon />} active={!!ed?.isActive('italic')} onClick={() => c()?.toggleItalic().run()} />
            <Btn icon={<UnderlineIcon />} active={!!ed?.isActive('underline')} onClick={() => c()?.toggleUnderline().run()} />
          </Row>
          <Row>
            {(['left', 'center', 'right'] as const).map((a) => (
              <Btn key={a} icon={<AlignIcon align={a} />} active={!!ed?.isActive({ textAlign: a })} onClick={() => c()?.setTextAlign(a).run()} />
            ))}
          </Row>
        </Col>
      </Group>
      <Group label={t('g.options')} icon={<PanelTop size={B} strokeWidth={1.4} />}>
        <Col>
          <label className="check">
            <input type="checkbox" checked={!!page.diffFirst} onChange={(e) => app.setPage({ ...page, diffFirst: e.target.checked })} /> {t('hf.diffFirst')}
          </label>
        </Col>
      </Group>
      <Group label={t('g.position')} icon={<PanelTop size={B} strokeWidth={1.4} />}>
        <Col>
          <Row>
            <span className="hf-pos-lbl">{t('hf.headerFromTop')}</span>
            <SpinField value={page.headerDist ?? 1.27} unit="cm" step={0.1} min={0} max={10} width={80} onChange={(v) => app.setPage({ ...page, headerDist: v })} />
          </Row>
          <Row>
            <span className="hf-pos-lbl">{t('hf.footerFromBottom')}</span>
            <SpinField value={page.footerDist ?? 1.27} unit="cm" step={0.1} min={0} max={10} width={80} onChange={(v) => app.setPage({ ...page, footerDist: v })} />
          </Row>
        </Col>
      </Group>
      <Group label={t('g.close')} icon={<X size={B} />}>
        <BigBtn icon={<X size={B} strokeWidth={1.4} />} label={t('hf.close')} onClick={() => app.setHfEdit(null)} />
      </Group>
    </>
  );
}

/** Hộp thoại Định dạng Số trang. */
export const pageNumberSamples = (fmt: (typeof NUM_FORMATS)[number]) => `${formatPageNum(1, fmt)}, ${formatPageNum(2, fmt)}, ${formatPageNum(3, fmt)}, …`;
