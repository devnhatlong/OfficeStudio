// Thanh Ribbon: các tab chức năng giống trình soạn thảo văn bản quen thuộc.
import { useState, type ReactNode } from 'react';
import type { Editor } from '@tiptap/react';
import {
  ArrowDownAZ, Baseline, Bold, BookOpen, CalendarDays, CaseSensitive, ChevronDown, ChevronUp, ClipboardPaste, Code,
  Columns3, Copy, FileText, Globe, Hash, Highlighter, Image, Info, Italic, Languages, Link, List, ListIndentDecrease,
  ListIndentIncrease, ListOrdered, Minus, Monitor, MousePointer2, Omega, PaintBucket, Paintbrush, Pilcrow, Quote,
  RectangleHorizontal, RectangleVertical, RemoveFormatting, Replace, Rows3, Ruler, Scissors, ScissorsLineDashed, Search,
  SpellCheck, Square, StickyNote, Strikethrough, Subscript, Superscript, Table, TableCellsMerge, TableCellsSplit,
  TextAlignCenter, TextAlignEnd, TextAlignJustify, TextAlignStart, Trash, Underline, ZoomIn, ArrowUpDown,
  BetweenHorizontalStart, BetweenHorizontalEnd, BetweenVerticalStart, BetweenVerticalEnd, AArrowUp, AArrowDown,
  Maximize2, Expand,
} from 'lucide-react';
import type { AppApi } from '../appTypes';
import {
  BigBtn, Btn, Col, ColorPalette, Combo, Dropdown, Group, MenuBtn, MenuItem, MenuSep, MenuTitle, Row, Sep, SpinField, SplitBtn,
} from './ui';
import {
  FONTS, FONT_SIZES, STYLES, applyStyle, changeCase, currentFontFamily, currentFontSize, currentStyle, growFont, indent,
  outdent, setFontSize, sortParagraphs,
} from '../editor/format';
import { MARGIN_PRESETS, PAPERS, type PaperKey } from '../lib/page';
import { desktop } from '../lib/desktop';
import { LANGS, fmtNum, useI18n, useT, type Lang, type TKey } from '../i18n';

type Tab = 'home' | 'insert' | 'layout' | 'review' | 'view' | 'table' | 'picture';

const I = 16; // cỡ biểu tượng nhỏ
const B = 26; // cỡ biểu tượng lớn

export function Ribbon({ app }: { app: AppApi }) {
  const { editor } = app;
  const { t, lang } = useI18n();
  const [tab, setTab] = useState<Tab>('home');
  const [collapsed, setCollapsed] = useState(false);
  const inTable = editor.isActive('table');
  const onImage = editor.isActive('image');
  const active: Tab = (tab === 'table' && !inTable) || (tab === 'picture' && !onImage) ? 'home' : tab;

  const tabs: { id: Tab | 'file'; label: string; ctx?: boolean }[] = [
    { id: 'file', label: t('tab.file') },
    { id: 'home', label: t('tab.home') },
    { id: 'insert', label: t('tab.insert') },
    { id: 'layout', label: t('tab.layout') },
    { id: 'review', label: t('tab.review') },
    { id: 'view', label: t('tab.view') },
  ];
  if (inTable) tabs.push({ id: 'table', label: t('tab.table'), ctx: true });
  if (onImage) tabs.push({ id: 'picture', label: t('tab.picture'), ctx: true });

  return (
    <div className={`ribbon ${collapsed ? 'collapsed' : ''}`}>
      <div className="ribbon-tabs">
        {tabs.map((tb) => (
          <button
            key={tb.id}
            type="button"
            className={`rtab ${tb.id === 'file' ? 'file' : ''} ${tb.id === active ? 'active' : ''} ${tb.ctx ? 'ctx' : ''}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              if (tb.id === 'file') return app.openBackstage('home');
              setTab(tb.id);
              setCollapsed(false);
            }}
            onDoubleClick={() => tb.id !== 'file' && setCollapsed((c) => !c)}
          >
            {tb.label}
          </button>
        ))}
        <span className="flex" />
        <button type="button" className="rtab-tool" onClick={() => app.openModal({ kind: 'wordcount' })} title={t('ribbon.stats')}>
          <Hash size={14} />
          {t('ribbon.words', { n: fmtNum(lang, editor.storage.characterCount.words()) })}
        </button>
      </div>
      {!collapsed && (
        <div className="ribbon-panel">
          {active === 'home' && <HomeTab app={app} />}
          {active === 'insert' && <InsertTab app={app} />}
          {active === 'layout' && <LayoutTab app={app} />}
          {active === 'review' && <ReviewTab app={app} />}
          {active === 'view' && <ViewTab app={app} />}
          {active === 'table' && <TableTab app={app} />}
          {active === 'picture' && <PictureTab app={app} />}
          <span className="flex" />
          <button type="button" className="collapse-btn" title={t('ribbon.collapse')} onClick={() => setCollapsed(true)}>
            <ChevronUp size={14} />
          </button>
        </div>
      )}
      {collapsed && (
        <button type="button" className="expand-btn" title={t('ribbon.expand')} onClick={() => setCollapsed(false)}>
          <ChevronDown size={14} />
        </button>
      )}
    </div>
  );
}

// ======================= TRANG ĐẦU =======================
function HomeTab({ app }: { app: AppApi }) {
  const { editor } = app;
  const t = useT();
  const c = () => editor.chain().focus();
  const [fontColor, setFontColor] = useState('#c00000');
  const [hlColor, setHlColor] = useState('#ffff00');
  const [shade, setShade] = useState('#fff2cc');
  const edit = (cmd: 'cut' | 'copy' | 'paste' | 'pasteAndMatchStyle' | 'selectAll') => {
    editor.commands.focus();
    if (desktop) desktop.edit(cmd);
    else document.execCommand(cmd === 'pasteAndMatchStyle' ? 'paste' : cmd);
  };
  const align = (a: string) => c().setTextAlign(a).run();
  const isAlign = (a: string) => editor.isActive({ textAlign: a }) || (a === 'left' && !['center', 'right', 'justify'].some((x) => editor.isActive({ textAlign: x })));
  const lineHeight = editor.state.selection.$from.parent.attrs.lineHeight as string | null;

  const listStyle = (type: 'bulletList' | 'orderedList', style: string) => {
    if (!editor.isActive(type)) (type === 'bulletList' ? c().toggleBulletList() : c().toggleOrderedList()).run();
    c().updateAttributes(type, { listStyle: style }).run();
  };

  return (
    <>
      <Group label={t('g.clipboard')}>
        <Dropdown
          trigger={(toggle) => (
            <div className="big-split">
              <BigBtn icon={<ClipboardPaste size={B} />} label={t('paste')} onClick={() => edit('paste')} />
              <button type="button" className="big-split-arrow" onMouseDown={(e) => e.preventDefault()} onClick={toggle} title={t('paste.options')}>
                <ChevronDown size={11} />
              </button>
            </div>
          )}
        >
          {(close) => (
            <>
              <MenuTitle>{t('paste.options')}</MenuTitle>
              <MenuItem icon={<ClipboardPaste size={I} />} label={t('paste.keep')} hint="Ctrl+V" onClick={() => { edit('paste'); close(); }} />
              <MenuItem icon={<FileText size={I} />} label={t('paste.text')} hint="Ctrl+Shift+V" onClick={() => { edit('pasteAndMatchStyle'); close(); }} />
            </>
          )}
        </Dropdown>
        <Col>
          <Btn icon={<Scissors size={I} />} label={t('cut')} title={t('cut.tip')} onClick={() => edit('cut')} disabled={editor.state.selection.empty} />
          <Btn icon={<Copy size={I} />} label={t('copy')} title={t('copy.tip')} onClick={() => edit('copy')} disabled={editor.state.selection.empty} />
          <Btn icon={<Paintbrush size={I} />} label={t('painter')} title={t('painter.tip')} active={!!app.painter} onClick={app.togglePainter} />
        </Col>
      </Group>

      <Group label={t('g.font')} onLauncher={() => app.openModal({ kind: 'font' })}>
        <Col>
          <Row>
            <Combo
              width={150}
              title={t('font')}
              value={currentFontFamily(editor)}
              options={FONTS}
              renderOption={(f) => <span style={{ fontFamily: `'${f}'` }}>{f}</span>}
              onCommit={(f) => (f ? c().setFontFamily(f.includes(' ') ? `'${f}'` : f).run() : editor.commands.focus())}
            />
            <Combo
              width={56}
              numeric
              title={t('fontSize')}
              value={String(currentFontSize(editor))}
              options={FONT_SIZES.map(String)}
              onCommit={(v) => (v ? setFontSize(editor, parseFloat(v.replace(',', '.'))) : editor.commands.focus())}
            />
            <Btn icon={<AArrowUp size={I} />} title={t('grow')} onClick={() => growFont(editor, 1)} />
            <Btn icon={<AArrowDown size={I} />} title={t('shrink')} onClick={() => growFont(editor, -1)} />
            <MenuBtn icon={<CaseSensitive size={I} />} title={t('case')}>
              {(close) => (
                <>
                  {(['sentence', 'lower', 'upper', 'title', 'toggle'] as const).map((m) => (
                    <MenuItem key={m} label={t(`case.${m}`)} onClick={() => { changeCase(editor, m); close(); }} />
                  ))}
                </>
              )}
            </MenuBtn>
            <Btn icon={<RemoveFormatting size={I} />} title={t('clearFormat')} onClick={() => c().unsetAllMarks().clearNodes().setParagraphStyle(null).run()} />
          </Row>
          <Row>
            <Btn icon={<Bold size={I} />} title={t('bold')} active={editor.isActive('bold')} onClick={() => c().toggleBold().run()} />
            <Btn icon={<Italic size={I} />} title={t('italic')} active={editor.isActive('italic')} onClick={() => c().toggleItalic().run()} />
            <Btn icon={<Underline size={I} />} title={t('underline')} active={editor.isActive('underline')} onClick={() => c().toggleUnderline().run()} />
            <Btn icon={<Strikethrough size={I} />} title={t('strike')} active={editor.isActive('strike')} onClick={() => c().toggleStrike().run()} />
            <Btn icon={<Subscript size={I} />} title={t('sub')} active={editor.isActive('subscript')} onClick={() => c().toggleSubscript().run()} />
            <Btn icon={<Superscript size={I} />} title={t('sup')} active={editor.isActive('superscript')} onClick={() => c().toggleSuperscript().run()} />
            <Sep />
            <SplitBtn
              className="palette-popup"
              title={t('highlight')}
              icon={<ColorIcon icon={<Highlighter size={I} />} color={hlColor} />}
              onClick={() => c().toggleHighlight({ color: hlColor }).run()}
              menu={(close) => (
                <ColorPalette
                  noneLabel={t('color.none')}
                  simple={['#ffff00', '#00ff00', '#00ffff', '#ff00ff', '#0000ff', '#ff0000', '#000080', '#008080', '#008000', '#800080', '#800000', '#808000', '#808080', '#c0c0c0', '#000000']}
                  onPick={(col) => {
                    if (col) {
                      setHlColor(col);
                      c().setHighlight({ color: col }).run();
                    } else c().unsetHighlight().run();
                    close();
                  }}
                />
              )}
            />
            <SplitBtn
              className="palette-popup"
              title={t('fontColor')}
              icon={<ColorIcon icon={<Baseline size={I} />} color={fontColor} />}
              onClick={() => c().setColor(fontColor).run()}
              menu={(close) => (
                <ColorPalette
                  onPick={(col) => {
                    if (col) {
                      setFontColor(col);
                      c().setColor(col).run();
                    } else c().unsetColor().run();
                    close();
                  }}
                />
              )}
            />
          </Row>
        </Col>
      </Group>

      <Group label={t('g.paragraph')} onLauncher={() => app.openModal({ kind: 'paragraph' })}>
        <Col>
          <Row>
            <SplitBtn
              title={t('bullets')}
              icon={<List size={I} />}
              active={editor.isActive('bulletList')}
              onClick={() => c().toggleBulletList().run()}
              menu={(close) => (
                <div className="list-gallery">
                  {[['disc', '●'], ['circle', '○'], ['square', '■']].map(([s, ch]) => (
                    <button key={s} type="button" className="list-sample" onMouseDown={(e) => e.preventDefault()} onClick={() => { listStyle('bulletList', s); close(); }}>
                      {[0, 1, 2].map((i) => (
                        <span key={i}><b>{ch}</b><i /></span>
                      ))}
                    </button>
                  ))}
                </div>
              )}
            />
            <SplitBtn
              title={t('numbering')}
              icon={<ListOrdered size={I} />}
              active={editor.isActive('orderedList')}
              onClick={() => c().toggleOrderedList().run()}
              menu={(close) => (
                <div className="list-gallery">
                  {(
                    [
                      ['decimal', ['1.', '2.', '3.']],
                      ['lower-alpha', ['a)', 'b)', 'c)']],
                      ['upper-alpha', ['A.', 'B.', 'C.']],
                      ['lower-roman', ['i.', 'ii.', 'iii.']],
                      ['upper-roman', ['I.', 'II.', 'III.']],
                    ] as const
                  ).map(([s, labels]) => (
                    <button key={s} type="button" className="list-sample" onMouseDown={(e) => e.preventDefault()} onClick={() => { listStyle('orderedList', s); close(); }}>
                      {labels.map((l) => (
                        <span key={l}><b>{l}</b><i /></span>
                      ))}
                    </button>
                  ))}
                </div>
              )}
            />
            <Sep />
            <Btn icon={<ListIndentDecrease size={I} />} title={t('outdent')} onClick={() => outdent(editor)} />
            <Btn icon={<ListIndentIncrease size={I} />} title={t('indent')} onClick={() => indent(editor)} />
            <Sep />
            <MenuBtn icon={<ArrowDownAZ size={I} />} title={t('sort')}>
              {(close) => (
                <>
                  <MenuItem label={t('sort.az')} onClick={() => { sortParagraphs(editor); close(); }} />
                  <MenuItem label={t('sort.za')} onClick={() => { sortParagraphs(editor, true); close(); }} />
                </>
              )}
            </MenuBtn>
            <Btn icon={<Pilcrow size={I} />} title={t('marks')} active={app.showMarks} onClick={() => app.setShowMarks(!app.showMarks)} />
          </Row>
          <Row>
            <Btn icon={<TextAlignStart size={I} />} title={t('align.left')} active={isAlign('left')} onClick={() => align('left')} />
            <Btn icon={<TextAlignCenter size={I} />} title={t('align.center')} active={isAlign('center')} onClick={() => align('center')} />
            <Btn icon={<TextAlignEnd size={I} />} title={t('align.right')} active={isAlign('right')} onClick={() => align('right')} />
            <Btn icon={<TextAlignJustify size={I} />} title={t('align.justify')} active={isAlign('justify')} onClick={() => align('justify')} />
            <Sep />
            <MenuBtn icon={<ArrowUpDown size={I} />} title={t('spacing')}>
              {(close) => (
                <>
                  {['1.0', '1.15', '1.5', '2.0', '2.5', '3.0'].map((v) => (
                    <MenuItem
                      key={v}
                      label={v}
                      checked={(lineHeight ?? '1.15') === String(parseFloat(v)) || lineHeight === v}
                      onClick={() => { c().setParagraphLineHeight(String(parseFloat(v))).run(); close(); }}
                    />
                  ))}
                  <MenuSep />
                  <MenuItem label={t('spacing.before')} onClick={() => { c().setParagraphSpacing({ before: 12 }).run(); close(); }} />
                  <MenuItem label={t('spacing.noAfter')} onClick={() => { c().setParagraphSpacing({ after: 0 }).run(); close(); }} />
                  <MenuSep />
                  <MenuItem label={t('spacing.options')} onClick={() => { app.openModal({ kind: 'paragraph' }); close(); }} />
                </>
              )}
            </MenuBtn>
            <SplitBtn
              className="palette-popup"
              title={t('shading')}
              icon={<ColorIcon icon={<PaintBucket size={I} />} color={shade} />}
              onClick={() => c().setParagraphShading(shade).run()}
              menu={(close) => (
                <ColorPalette
                  noneLabel={t('color.none')}
                  onPick={(col) => {
                    if (col) setShade(col);
                    c().setParagraphShading(col).run();
                    close();
                  }}
                />
              )}
            />
            <MenuBtn icon={<Square size={I} />} title={t('borders')}>
              {(close) => (
                <>
                  {(['bottom', 'top', 'topbottom', 'box', null] as const).map((b) => (
                    <MenuItem key={String(b)} label={t(`border.${b ?? 'none'}`)} onClick={() => { c().setParagraphBorder(b).run(); close(); }} />
                  ))}
                  <MenuSep />
                  <MenuItem icon={<Minus size={I} />} label={t('hr')} onClick={() => { c().setHorizontalRule().run(); close(); }} />
                </>
              )}
            </MenuBtn>
          </Row>
        </Col>
      </Group>

      <Group label={t('g.styles')} className="styles-group">
        <StylesGallery editor={editor} />
      </Group>

      <Group label={t('g.editing')}>
        <Col>
          <Btn icon={<Search size={I} />} label={t('find')} title={t('find.tip')} onClick={() => app.openFind('find')} />
          <Btn icon={<Replace size={I} />} label={t('replace')} title={t('replace.tip')} onClick={() => app.openFind('replace')} />
          <Btn icon={<MousePointer2 size={I} />} label={t('selectAll')} title={t('selectAll.tip')} onClick={() => editor.chain().focus().selectAll().run()} />
        </Col>
      </Group>
    </>
  );
}

function ColorIcon({ icon, color }: { icon: ReactNode; color: string }) {
  return (
    <span className="color-icon">
      {icon}
      <span className="color-bar" style={{ background: color }} />
    </span>
  );
}

function StylesGallery({ editor }: { editor: Editor }) {
  const t = useT();
  const cur = currentStyle(editor);
  const item = (s: (typeof STYLES)[number], close?: () => void) => {
    const label = t(`style.${s.id}` as TKey);
    return (
      <button
        key={s.id}
        type="button"
        className={`style-item ${cur === s.id ? 'active' : ''}`}
        title={label}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          applyStyle(editor, s.id);
          close?.();
        }}
      >
        <span style={s.preview}>{label}</span>
      </button>
    );
  };
  return (
    <div className="styles-gallery">
      <div className="styles-strip">{STYLES.map((s) => item(s))}</div>
      <Dropdown
        className="styles-popup"
        trigger={(toggle) => (
          <button type="button" className="styles-more" title={t('styles.all')} onMouseDown={(e) => e.preventDefault()} onClick={toggle}>
            <ChevronDown size={12} />
          </button>
        )}
      >
        {(close) => (
          <>
            <div className="styles-grid">{STYLES.map((s) => item(s, close))}</div>
            <MenuSep />
            <MenuItem icon={<RemoveFormatting size={I} />} label={t('clearFormat.short')} onClick={() => { editor.chain().focus().unsetAllMarks().clearNodes().setParagraphStyle(null).run(); close(); }} />
          </>
        )}
      </Dropdown>
    </div>
  );
}

// ======================= CHÈN =======================
const SYMBOLS = '© ® ™ € £ ¥ ₫ ° ± × ÷ ≠ ≈ ≤ ≥ ∞ √ ∑ ∏ ∫ π Ω α β γ δ λ µ σ φ → ← ↑ ↓ ↔ ⇒ ⇔ • … – — « » “ ” ‘ ’ ¶ § † ‡ ✓ ✔ ✗ ✘ ★ ☆ ♥ ♦ ♣ ♠ ☎ ✉ ☐ ☑ ☒ ½ ¼ ¾ ² ³ ‰ ∆ ∈ ∉ ∩ ∪ ⊂ ⊃ ∀ ∃'.split(' ');

const pad = (n: number) => String(n).padStart(2, '0');
function dateFormats(lang: Lang, d = new Date()) {
  const dd = pad(d.getDate());
  const mm = pad(d.getMonth() + 1);
  const yyyy = d.getFullYear();
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (lang === 'en') {
    return [
      `${mm}/${dd}/${yyyy}`,
      d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }),
      d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }),
      `${yyyy}-${mm}-${dd}`,
      `${mm}/${dd}/${yyyy} ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`,
      d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }),
    ];
  }
  return [
    `${dd}/${mm}/${yyyy}`,
    `ngày ${dd} tháng ${mm} năm ${yyyy}`,
    `Ngày ${d.getDate()} tháng ${d.getMonth() + 1} năm ${yyyy}`,
    `${yyyy}-${mm}-${dd}`,
    `${time} ${dd}/${mm}/${yyyy}`,
    time,
  ];
}

function InsertTab({ app }: { app: AppApi }) {
  const { editor } = app;
  const { t, lang } = useI18n();
  const c = () => editor.chain().focus();
  return (
    <>
      <Group label={t('g.pages')}>
        <BigBtn icon={<StickyNote size={B} />} label={t('blankPage')} title={t('blankPage.tip')} onClick={() => c().setPageBreak().setPageBreak().run()} />
        <BigBtn icon={<ScissorsLineDashed size={B} />} label={t('pageBreak')} title={t('pageBreak.tip')} onClick={() => c().setPageBreak().run()} />
      </Group>
      <Group label={t('g.tables')}>
        <Dropdown trigger={(toggle, open) => <BigBtn icon={<Table size={B} />} label={t('table')} caret active={open} onClick={toggle} />}>
          {(close) => <TablePicker editor={editor} close={close} onMore={() => { app.openModal({ kind: 'table' }); close(); }} />}
        </Dropdown>
      </Group>
      <Group label={t('g.illustrations')}>
        <BigBtn icon={<Image size={B} />} label={t('picture')} title={t('picture.tip')} onClick={app.insertImage} />
      </Group>
      <Group label={t('g.links')}>
        <BigBtn icon={<Link size={B} />} label={t('link')} title={t('link.tip')} onClick={() => app.openModal({ kind: 'link' })} />
      </Group>
      <Group label={t('g.text')}>
        <Col>
          <MenuBtn icon={<CalendarDays size={I} />} label={t('dateTime')} title={t('dateTime.tip')}>
            {(close) => (
              <>
                {dateFormats(lang).map((f) => (
                  <MenuItem key={f} label={f} onClick={() => { c().insertContent(f).run(); close(); }} />
                ))}
              </>
            )}
          </MenuBtn>
          <Btn icon={<Quote size={I} />} label={t('quoteBlock')} active={editor.isActive('blockquote')} onClick={() => c().toggleBlockquote().run()} />
          <Btn icon={<Code size={I} />} label={t('codeBlock')} active={editor.isActive('codeBlock')} onClick={() => c().toggleCodeBlock().run()} />
        </Col>
        <Col>
          <Btn icon={<Minus size={I} />} label={t('hr')} onClick={() => c().setHorizontalRule().run()} />
        </Col>
      </Group>
      <Group label={t('g.symbols')}>
        <Dropdown className="symbol-popup" trigger={(toggle, open) => <BigBtn icon={<Omega size={B} />} label={t('symbol')} caret active={open} onClick={toggle} />}>
          {(close) => (
            <div className="symbol-grid">
              {SYMBOLS.map((s) => (
                <button key={s} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { c().insertContent(s).run(); close(); }}>
                  {s}
                </button>
              ))}
            </div>
          )}
        </Dropdown>
      </Group>
    </>
  );
}

function TablePicker({ editor, close, onMore }: { editor: Editor; close: () => void; onMore: () => void }) {
  const t = useT();
  const [hover, setHover] = useState({ r: 0, c: 0 });
  const rows = 8;
  const cols = 10;
  return (
    <div className="table-picker">
      <div className="menu-title">{hover.r ? t('table.size', { c: hover.c, r: hover.r }) : t('table.insert')}</div>
      <div className="tp-grid" style={{ gridTemplateColumns: `repeat(${cols}, 18px)` }} onMouseLeave={() => setHover({ r: 0, c: 0 })}>
        {Array.from({ length: rows * cols }, (_, i) => {
          const r = Math.floor(i / cols) + 1;
          const cc = (i % cols) + 1;
          return (
            <span
              key={i}
              className={`tp-cell ${r <= hover.r && cc <= hover.c ? 'on' : ''}`}
              onMouseEnter={() => setHover({ r, c: cc })}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                editor.chain().focus().insertTable({ rows: r, cols: cc, withHeaderRow: false }).run();
                close();
              }}
            />
          );
        })}
      </div>
      <MenuSep />
      <MenuItem icon={<Table size={I} />} label={t('table.insertMore')} onClick={onMore} />
    </div>
  );
}

// ======================= BỐ TRÍ =======================
function LayoutTab({ app }: { app: AppApi }) {
  const { editor, page, setPage } = app;
  const t = useT();
  const attrs = editor.state.selection.$from.parent.attrs;
  const num = (v: unknown, d: number) => (typeof v === 'number' ? v : d);
  return (
    <>
      <Group label={t('g.pageSetup')} onLauncher={() => app.openModal({ kind: 'page' })}>
        <MenuBtn big icon={<Maximize2 size={B} />} label={t('margins')} title={t('margins.tip')}>
          {(close) => (
            <>
              {MARGIN_PRESETS.map((p) => (
                <MenuItem
                  key={p.id}
                  label={
                    <span className="margin-item">
                      <b>{t(`margin.${p.id}` as TKey)}</b>
                      <small>{t('margins.detail', { t: p.m.top, b: p.m.bottom, l: p.m.left, r: p.m.right })}</small>
                    </span>
                  }
                  checked={JSON.stringify(p.m) === JSON.stringify(page.margins)}
                  onClick={() => { setPage({ ...page, margins: p.m }); close(); }}
                />
              ))}
              <MenuSep />
              <MenuItem label={t('margins.custom')} onClick={() => { app.openModal({ kind: 'page' }); close(); }} />
            </>
          )}
        </MenuBtn>
        <MenuBtn big icon={page.orientation === 'portrait' ? <RectangleVertical size={B} /> : <RectangleHorizontal size={B} />} label={t('orientation')} title={t('orientation.tip')}>
          {(close) => (
            <>
              <MenuItem icon={<RectangleVertical size={I} />} label={t('portrait')} checked={page.orientation === 'portrait'} onClick={() => { setPage({ ...page, orientation: 'portrait' }); close(); }} />
              <MenuItem icon={<RectangleHorizontal size={I} />} label={t('landscape')} checked={page.orientation === 'landscape'} onClick={() => { setPage({ ...page, orientation: 'landscape' }); close(); }} />
            </>
          )}
        </MenuBtn>
        <MenuBtn big icon={<FileText size={B} />} label={t('paperSize')} title={t('paperSize')}>
          {(close) => (
            <>
              {(Object.keys(PAPERS) as PaperKey[]).map((k) => (
                <MenuItem
                  key={k}
                  label={
                    <span className="margin-item">
                      <b>{PAPERS[k].label}</b>
                      <small>
                        {PAPERS[k].w} cm × {PAPERS[k].h} cm
                      </small>
                    </span>
                  }
                  checked={page.paper === k}
                  onClick={() => { setPage({ ...page, paper: k }); close(); }}
                />
              ))}
            </>
          )}
        </MenuBtn>
        <BigBtn icon={<ScissorsLineDashed size={B} />} label={t('pageBreak')} onClick={() => editor.chain().focus().setPageBreak().run()} />
      </Group>
      <Group label={t('g.paragraph')} onLauncher={() => app.openModal({ kind: 'paragraph' })}>
        <Col>
          <div className="field-label">{t('indentation')}</div>
          <label className="spin">
            <span className="spin-label">{t('left')}</span>
            <SpinField value={num(attrs.indentLeft, 0)} unit="cm" step={0.1} min={0} max={30} onChange={(v) => editor.chain().setParagraphFormat({ indentLeft: v }).run()} />
          </label>
          <label className="spin">
            <span className="spin-label">{t('right')}</span>
            <SpinField value={num(attrs.indentRight, 0)} unit="cm" step={0.1} min={0} max={30} onChange={(v) => editor.chain().setParagraphFormat({ indentRight: v }).run()} />
          </label>
        </Col>
        <Sep />
        <Col>
          <div className="field-label">{t('spacingLabel')}</div>
          <label className="spin">
            <span className="spin-label">{t('before')}</span>
            <SpinField value={num(attrs.spaceBefore, 0)} unit="pt" step={6} min={0} max={1584} onChange={(v) => editor.chain().setParagraphSpacing({ before: v }).run()} />
          </label>
          <label className="spin">
            <span className="spin-label">{t('after')}</span>
            <SpinField value={num(attrs.spaceAfter, 8)} unit="pt" step={6} min={0} max={1584} onChange={(v) => editor.chain().setParagraphSpacing({ after: v }).run()} />
          </label>
        </Col>
      </Group>
    </>
  );
}

// ======================= XEM LẠI =======================
function ReviewTab({ app }: { app: AppApi }) {
  const t = useT();
  return (
    <>
      <Group label={t('g.proofing')}>
        <BigBtn icon={<SpellCheck size={B} />} label={t('spelling')} title={t('spelling.tip')} active={app.spellcheck} onClick={() => app.setSpellcheck(!app.spellcheck)} />
        <BigBtn icon={<Hash size={B} />} label={t('wordCount')} onClick={() => app.openModal({ kind: 'wordcount' })} />
      </Group>
      <Group label={t('g.search')}>
        <BigBtn icon={<Search size={B} />} label={t('find')} onClick={() => app.openFind('find')} />
        <BigBtn icon={<Replace size={B} />} label={t('replace')} onClick={() => app.openFind('replace')} />
      </Group>
      <Group label={t('g.language')}>
        <LanguageMenu big />
      </Group>
    </>
  );
}

/** Nút chọn ngôn ngữ giao diện (dùng ở Ribbon và thanh trạng thái). */
export function LanguageMenu({ big }: { big?: boolean }) {
  const { lang, setLang, t } = useI18n();
  const current = LANGS.find((l) => l.id === lang)!;
  return (
    <MenuBtn big={big} icon={<Languages size={big ? B : 14} />} label={big ? t('language') : current.label} title={t('sb.languageTip')}>
      {(close) => (
        <>
          {LANGS.map((l) => (
            <MenuItem key={l.id} label={l.label} checked={l.id === lang} onClick={() => { setLang(l.id); close(); }} />
          ))}
        </>
      )}
    </MenuBtn>
  );
}

// ======================= XEM =======================
function ViewTab({ app }: { app: AppApi }) {
  const t = useT();
  return (
    <>
      <Group label={t('g.views')}>
        <BigBtn icon={<BookOpen size={B} />} label={t('printLayout')} active={app.viewMode === 'print'} onClick={() => app.setViewMode('print')} />
        <BigBtn icon={<Globe size={B} />} label={t('webLayout')} active={app.viewMode === 'web'} onClick={() => app.setViewMode('web')} />
      </Group>
      <Group label={t('g.show')}>
        <Col>
          <label className="check">
            <input type="checkbox" checked={app.showRuler} onChange={(e) => app.setShowRuler(e.target.checked)} /> <Ruler size={14} /> {t('ruler')}
          </label>
          <label className="check">
            <input type="checkbox" checked={app.showMarks} onChange={(e) => app.setShowMarks(e.target.checked)} /> <Pilcrow size={14} /> {t('formatMarks')}
          </label>
        </Col>
      </Group>
      <Group label={t('g.zoom')}>
        <BigBtn icon={<ZoomIn size={B} />} label={t('zoom')} onClick={() => app.openModal({ kind: 'zoom' })} />
        <BigBtn icon={<Monitor size={B} />} label="100%" onClick={() => app.setZoom(1)} />
        <BigBtn icon={<Expand size={B} />} label={t('pageWidth')} onClick={app.fitWidth} />
      </Group>
      <Group label={t('g.language')}>
        <LanguageMenu big />
      </Group>
      <Group label={t('g.info')}>
        <BigBtn icon={<Info size={B} />} label={t('about')} onClick={() => app.openModal({ kind: 'about' })} />
      </Group>
    </>
  );
}

// ======================= BẢNG (ngữ cảnh) =======================
function TableTab({ app }: { app: AppApi }) {
  const { editor } = app;
  const t = useT();
  const c = () => editor.chain().focus();
  return (
    <>
      <Group label={t('g.rowsCols')}>
        <Col>
          <Btn icon={<BetweenHorizontalStart size={I} />} label={t('row.above')} onClick={() => c().addRowBefore().run()} />
          <Btn icon={<BetweenHorizontalEnd size={I} />} label={t('row.below')} onClick={() => c().addRowAfter().run()} />
          <Btn icon={<Rows3 size={I} />} label={t('row.delete')} onClick={() => c().deleteRow().run()} />
        </Col>
        <Col>
          <Btn icon={<BetweenVerticalStart size={I} />} label={t('col.left')} onClick={() => c().addColumnBefore().run()} />
          <Btn icon={<BetweenVerticalEnd size={I} />} label={t('col.right')} onClick={() => c().addColumnAfter().run()} />
          <Btn icon={<Columns3 size={I} />} label={t('col.delete')} onClick={() => c().deleteColumn().run()} />
        </Col>
      </Group>
      <Group label={t('g.merge')}>
        <BigBtn icon={<TableCellsMerge size={B} />} label={t('cells.merge')} disabled={!editor.can().mergeCells()} onClick={() => c().mergeCells().run()} />
        <BigBtn icon={<TableCellsSplit size={B} />} label={t('cells.split')} disabled={!editor.can().splitCell()} onClick={() => c().splitCell().run()} />
      </Group>
      <Group label={t('g.tableStyle')}>
        <Col>
          <Btn icon={<Table size={I} />} label={t('headerRow')} onClick={() => c().toggleHeaderRow().run()} />
          <Btn icon={<Table size={I} />} label={t('headerCol')} onClick={() => c().toggleHeaderColumn().run()} />
        </Col>
        <Dropdown className="palette-popup" trigger={(toggle, open) => <BigBtn icon={<PaintBucket size={B} />} label={t('cellShading')} caret active={open} onClick={toggle} />}>
          {(close) => (
            <ColorPalette
              noneLabel={t('color.none')}
              onPick={(col) => {
                c().setCellAttribute('backgroundColor', col).run();
                close();
              }}
            />
          )}
        </Dropdown>
      </Group>
      <Group label={t('g.delete')}>
        <BigBtn icon={<Trash size={B} />} label={t('table.delete')} onClick={() => c().deleteTable().run()} />
      </Group>
    </>
  );
}

// ======================= ẢNH (ngữ cảnh) =======================
function PictureTab({ app }: { app: AppApi }) {
  const { editor } = app;
  const t = useT();
  const attrs = editor.getAttributes('image');
  const set = (a: Record<string, unknown>) => editor.chain().focus().updateAttributes('image', a).run();
  return (
    <>
      <Group label={t('g.size')}>
        {['25%', '50%', '75%', '100%'].map((w) => (
          <BigBtn key={w} icon={<Image size={B} />} label={w} active={attrs.width === w} onClick={() => set({ width: w })} />
        ))}
        <BigBtn icon={<Image size={B} />} label={t('original')} active={!attrs.width} onClick={() => set({ width: null })} />
      </Group>
      <Group label={t('g.align')}>
        <BigBtn icon={<TextAlignStart size={B} />} label={t('align.l')} active={attrs.align === 'left'} onClick={() => set({ align: 'left' })} />
        <BigBtn icon={<TextAlignCenter size={B} />} label={t('align.c')} active={!attrs.align || attrs.align === 'center'} onClick={() => set({ align: 'center' })} />
        <BigBtn icon={<TextAlignEnd size={B} />} label={t('align.r')} active={attrs.align === 'right'} onClick={() => set({ align: 'right' })} />
      </Group>
      <Group label={t('g.delete')}>
        <BigBtn icon={<Trash size={B} />} label={t('picture.delete')} onClick={() => editor.chain().focus().deleteSelection().run()} />
      </Group>
    </>
  );
}
