// Thanh Ribbon: các tab chức năng giống trình soạn thảo văn bản quen thuộc.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Editor } from '@tiptap/react';
import {
  ArrowDownAZ, Baseline, Bold, BookOpen, CalendarDays, CaseSensitive, Check, ChevronDown, ClipboardPaste, Code,
  Columns3, Copy, FileText, Globe, Hash, Highlighter, Image, Info, Italic, Languages, Link, List, ListIndentDecrease,
  ListIndentIncrease, ListOrdered, Minus, Monitor, MousePointer2, Omega, PaintBucket, Paintbrush, Pilcrow, Quote, SquareDashed,
  RectangleHorizontal, RectangleVertical, RemoveFormatting, Replace, Rows3, Ruler, Scissors, ScissorsLineDashed, Search,
  SpellCheck, Square, StickyNote, Strikethrough, Subscript, Superscript, Table, TableCellsMerge, TableCellsSplit,
  TextAlignCenter, TextAlignEnd, TextAlignJustify, TextAlignStart, Trash, Underline, ZoomIn, ArrowUpDown,
  BetweenHorizontalStart, BetweenHorizontalEnd, BetweenVerticalStart, BetweenVerticalEnd, AArrowUp, AArrowDown,
  Maximize2, Expand, RotateCw, RotateCcw, FlipVertical2, FlipHorizontal2, MoveVertical, MoveHorizontal,
} from 'lucide-react';
import type { AppApi, RibbonMode } from '../appTypes';
import {
  BigBtn, Btn, Col, Combo, Dropdown, Group, MenuBtn, MenuItem, MenuSep, MenuTitle, Popup, Row, Sep, SpinField, SplitBtn,
} from './ui';
import {
  FONTS, FONT_SIZES, STYLES, applyStyle, changeCase, currentFontFamily, currentFontSize, currentStyle, growFont, indent,
  lastUsed, outdent, setFontSize,
} from '../editor/format';
import { PAPERS, STD_PAPERS } from '../lib/page';
import { MarginMenu } from './MarginMenu';
import { ND30_PARA, nd30Page } from '../lib/nd30';
import { setOptions, useOptions } from '../lib/options';
import { PasteIcon, PasteMenu } from './PasteMenu';
import { ColorPicker } from './ColorPicker';
import { HighlightMenu } from './HighlightMenu';
import { BulletMenu, MultilevelMenu, NumberingMenu } from './ListMenus';
import { useFonts } from '../editor/fontFx';
import { WRAP_MODES, cmToPx, imageSize, pxToCm, selectedImage, setImageAttrs, setWrap } from '../editor/image';
import { WrapIconSmall } from './ImageTools';
import {
  AlignIcon, BoldIcon, BordersIcon, BulletsIcon, ChangeCaseIcon, ClearFormatIcon, CopyIcon, CutIcon, FontColorGlyph,
  FormatPainterIcon, GrowFontIcon, HighlighterGlyph, IndentIcon, ItalicIcon, LineSpacingIcon, MultilevelIcon, NumberingIcon,
  OutdentIcon, PilcrowIcon, ShadingGlyph, ShrinkFontIcon, SortIcon, StrikeIcon, SubscriptIcon, SuperscriptIcon, UnderlineIcon,
} from './icons';

import { desktop } from '../lib/desktop';
import { LANGS, fmtNum, useI18n, useT, type Lang, type TKey } from '../i18n';

type Tab = 'home' | 'insert' | 'layout' | 'review' | 'view' | 'table' | 'picture';

/** Chú thích kiểu Word: "Đậm (Ctrl+B)". */
const tip = (label: string, keys: string) => `${label} (${keys})`;

const I = 16; // cỡ biểu tượng nhỏ
const B = 26; // cỡ biểu tượng lớn

/** Menu "Hiển thị Ribbon" (mũi tên ở góc phải Ribbon), giống Word. */
function RibbonDisplayMenu({ app, close }: { app: AppApi; close: () => void }) {
  const t = useT();
  const pick = (m: RibbonMode) => {
    app.setRibbonMode(m);
    close();
  };
  return (
    <div className="rd-menu">
      <div className="rd-title">{t('rd.title')}</div>
      <MenuItem icon={app.ribbonMode === 'full' ? <Check size={14} /> : null} label={t('rd.full')} onClick={() => pick('full')} />
      <MenuItem icon={app.ribbonMode === 'tabs' ? <Check size={14} /> : null} label={t('rd.tabs')} hint="Ctrl+F1" onClick={() => pick('tabs')} />
      <MenuItem icon={app.ribbonMode === 'always' ? <Check size={14} /> : null} label={t('rd.always')} onClick={() => pick('always')} />
      <MenuSep />
      <MenuItem
        label={app.showQAT ? t('rd.hideQat') : t('rd.showQat')}
        onClick={() => {
          app.setShowQAT(!app.showQAT);
          close();
        }}
      />
    </div>
  );
}

const RibbonDisplayButton = ({ app }: { app: AppApi }) => {
  const t = useT();
  return (
    <Dropdown
      className="rd-popup"
      trigger={(toggle, open) => (
        <button type="button" className={`collapse-btn ${open ? 'open' : ''}`} title={t('rd.title')} onMouseDown={(e) => e.preventDefault()} onClick={toggle}>
          <ChevronDown size={14} />
        </button>
      )}
    >
      {(close) => <RibbonDisplayMenu app={app} close={close} />}
    </Dropdown>
  );
};

export function Ribbon({ app }: { app: AppApi }) {
  const { editor } = app;
  const { t } = useI18n();
  const [tab, setTab] = useState<Tab>('home');
  const ref = useRef<HTMLDivElement>(null);
  const mode = app.ribbonMode;
  const peek = app.ribbonPeek;
  const showPanel = mode === 'always' || peek;

  // Ctrl+Shift+F / Ctrl+Shift+P (như Word): chuyển sang tab Trang đầu rồi đưa con trỏ vào ô Phông / Cỡ chữ.
  useEffect(() => {
    const focus = (e: Event) => {
      const name = (e as CustomEvent<string>).detail;
      setTab('home');
      setTimeout(() => {
        const input = document.querySelector<HTMLInputElement>(`.ribbon [data-combo="${name}"] input`);
        input?.focus();
        input?.select();
      }, 0);
    };
    window.addEventListener('ribbon:focus', focus);
    return () => window.removeEventListener('ribbon:focus', focus);
  }, []);

  // Ribbon đang tạm hiện: bấm ra ngoài thì ẩn lại (như Word).
  useEffect(() => {
    if (!peek) return;
    const down = (e: MouseEvent) => {
      const el = e.target as HTMLElement;
      if (ref.current?.contains(el) || el.closest('.popup, .modal-backdrop')) return;
      app.setRibbonPeek(false);
    };
    document.addEventListener('mousedown', down);
    return () => document.removeEventListener('mousedown', down);
  }, [peek, app]);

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

  // Toàn màn hình: Ribbon ẩn hẳn cho tới khi bấm "•••".
  if (mode === 'full' && !peek) return null;

  return (
    <div ref={ref} className={`ribbon mode-${mode} ${peek ? 'peek' : ''}`}>
      <div className="ribbon-tabs">
        {tabs.map((tb) => (
          <button
            key={tb.id}
            type="button"
            className={`rtab ${tb.id === 'file' ? 'file' : ''} ${tb.id === active && showPanel ? 'active' : ''} ${tb.ctx ? 'ctx' : ''}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              if (tb.id === 'file') return app.openBackstage('home');
              setTab(tb.id);
              if (mode !== 'always') app.setRibbonPeek(!(peek && tb.id === active));
            }}
            // Như Word: nhấp đúp vào tab để chuyển giữa "Luôn hiện Ribbon" và "Chỉ hiện các tab".
            onDoubleClick={() => tb.id !== 'file' && app.setRibbonMode(mode === 'always' ? 'tabs' : 'always')}
          >
            {tb.label}
          </button>
        ))}
        {!showPanel && (
          <>
            <span className="flex" />
            <RibbonDisplayButton app={app} />
          </>
        )}
      </div>
      {showPanel && (
        <div className="ribbon-panel">
          {active === 'home' && <HomeTab app={app} />}
          {active === 'insert' && <InsertTab app={app} />}
          {active === 'layout' && <LayoutTab app={app} />}
          {active === 'review' && <ReviewTab app={app} />}
          {active === 'view' && <ViewTab app={app} />}
          {active === 'table' && <TableTab app={app} />}
          {active === 'picture' && <PictureTab app={app} />}
          <span className="flex" />
          <RibbonDisplayButton app={app} />
        </div>
      )}
    </div>
  );
}

// ======================= TRANG ĐẦU =======================
function HomeTab({ app }: { app: AppApi }) {
  const { editor } = app;
  const t = useT();
  const c = () => editor.chain().focus();
  const [fontColor, setFontColorState] = useState(lastUsed.fontColor);
  const setFontColor = (col: string) => {
    lastUsed.fontColor = col;
    setFontColorState(col);
  };
  const [hlColor, setHlColorState] = useState(lastUsed.highlight);
  const setHlColor = (col: string) => {
    lastUsed.highlight = col;
    setHlColorState(col);
  };
  const [shade, setShade] = useState('#fff2cc');
  const edit = (cmd: 'cut' | 'copy' | 'paste' | 'pasteAndMatchStyle' | 'selectAll') => {
    editor.commands.focus();
    if (desktop) desktop.edit(cmd);
    else document.execCommand(cmd === 'pasteAndMatchStyle' ? 'paste' : cmd);
  };
  const align = (a: string) => c().setTextAlign(a).run();
  const isAlign = (a: string) => editor.isActive({ textAlign: a }) || (a === 'left' && !['center', 'right', 'justify'].some((x) => editor.isActive({ textAlign: x })));
  const lineHeight = editor.state.selection.$from.parent.attrs.lineHeight as string | null;

  const fonts = useFonts();
  const listStyle = (type: 'bulletList' | 'orderedList', style: string) => {
    if (!editor.isActive(type)) (type === 'bulletList' ? c().toggleBulletList() : c().toggleOrderedList()).run();
    c().updateAttributes(type, { listStyle: style }).run();
  };

  return (
    <>
      <Group label={t('g.clipboard')} onLauncher={app.toggleClipboardPane}>
        <Dropdown
          className="paste-popup"
          trigger={(toggle, open) => (
            <div className={`big-split ${open ? 'open' : ''}`}>
              <BigBtn icon={<PasteIcon variant="keep" size={B + 4} />} label={t('paste')} title={t('paste.tip')} onClick={() => edit('paste')} />
              <button type="button" className="big-split-arrow" onMouseDown={(e) => e.preventDefault()} onClick={toggle} title={t('paste.options')}>
                <ChevronDown size={11} />
              </button>
            </div>
          )}
        >
          {(close) => <PasteMenu app={app} close={close} />}
        </Dropdown>
        <Col>
          <Btn icon={<CutIcon />} label={t('cut')} title={t('cut.tip')} onClick={() => edit('cut')} disabled={editor.state.selection.empty} />
          <Btn icon={<CopyIcon />} label={t('copy')} title={t('copy.tip')} onClick={() => edit('copy')} disabled={editor.state.selection.empty} />
          <Btn icon={<FormatPainterIcon />} label={t('painter')} title={`${tip(t('painter'), 'Ctrl+Shift+C')}\n${t('painter.tip')}`} active={!!app.painter} onClick={app.togglePainter} />
        </Col>
      </Group>

      <Group label={t('g.font')} onLauncher={() => app.openModal({ kind: 'font' })}>
        <Col>
          <Row>
            <Combo
              width={150}
              name="font"
              title={tip(t('font'), 'Ctrl+Shift+F')}
              value={currentFontFamily(editor)}
              options={fonts}
              renderOption={(f) => <span style={{ fontFamily: `'${f}'` }}>{f}</span>}
              onCommit={(f) => (f ? c().setFontFamily(f.includes(' ') ? `'${f}'` : f).run() : editor.commands.focus())}
            />
            <Combo
              width={56}
              numeric
              name="fontSize"
              title={tip(t('fontSize'), 'Ctrl+Shift+P')}
              value={String(currentFontSize(editor))}
              options={FONT_SIZES.map(String)}
              onCommit={(v) => (v ? setFontSize(editor, parseFloat(v.replace(',', '.'))) : editor.commands.focus())}
            />
            <Sep />
            <Btn icon={<GrowFontIcon />} title={tip(t('grow'), 'Ctrl+Shift+>')} onClick={() => growFont(editor, 1)} />
            <Btn icon={<ShrinkFontIcon />} title={tip(t('shrink'), 'Ctrl+Shift+<')} onClick={() => growFont(editor, -1)} />
            <Sep />
            <MenuBtn icon={<ChangeCaseIcon />} title={tip(t('case'), 'Shift+F3')}>
              {(close) => (
                <>
                  {(['sentence', 'lower', 'upper', 'title', 'toggle'] as const).map((m) => (
                    <MenuItem key={m} label={t(`case.${m}`)} onClick={() => { changeCase(editor, m); close(); }} />
                  ))}
                </>
              )}
            </MenuBtn>
            <Sep />
            <Btn icon={<ClearFormatIcon />} title={t('clearFormat')} onClick={() => c().unsetAllMarks().clearNodes().setParagraphStyle(null).run()} />
          </Row>
          <Row>
            <Btn icon={<BoldIcon />} title={tip(t('bold'), 'Ctrl+B')} active={editor.isActive('bold')} onClick={() => c().toggleBold().run()} />
            <Btn icon={<ItalicIcon />} title={tip(t('italic'), 'Ctrl+I')} active={editor.isActive('italic')} onClick={() => c().toggleItalic().run()} />
            <Btn icon={<UnderlineIcon />} title={tip(t('underline'), 'Ctrl+U')} active={editor.isActive('underline')} onClick={() => c().toggleUnderline().run()} />
            <Btn icon={<StrikeIcon />} title={t('strike')} active={editor.isActive('strike')} onClick={() => c().toggleStrike().run()} />
            <Btn icon={<SubscriptIcon />} title={tip(t('sub'), 'Ctrl+Shift+_')} active={editor.isActive('subscript')} onClick={() => c().toggleSubscript().run()} />
            <Btn icon={<SuperscriptIcon />} title={tip(t('sup'), 'Ctrl+Shift++')} active={editor.isActive('superscript')} onClick={() => c().toggleSuperscript().run()} />
            <Sep />
            <SplitBtn
              className="hl-popup"
              title={tip(t('highlight'), 'Ctrl+Alt+H')}
              active={!!app.highlightPen}
              icon={<ColorIcon icon={<HighlighterGlyph />} color={hlColor} />}
              // Như Word: có vùng chọn thì tô ngay; không có thì bật/tắt chế độ "bút tô sáng".
              onClick={() => {
                if (!editor.state.selection.empty) c().setHighlight({ color: hlColor }).run();
                else app.setHighlightPen(app.highlightPen ? null : hlColor);
              }}
              menu={(close) => (
                <HighlightMenu
                  current={hlColor}
                  penActive={!!app.highlightPen}
                  onPick={(col) => {
                    setHlColor(col);
                    if (!editor.state.selection.empty) c().setHighlight({ color: col }).run();
                    else app.setHighlightPen(col);
                    close();
                  }}
                  onNone={() => {
                    if (!editor.state.selection.empty) c().unsetHighlight().run();
                    else app.setHighlightPen('none'); // bút xóa tô sáng
                    close();
                  }}
                  onStop={() => {
                    app.setHighlightPen(null);
                    close();
                  }}
                />
              )}
            />
            <SplitBtn
              className="cp-popup"
              title={t('fontColor')}
              icon={<ColorIcon icon={<FontColorGlyph />} color={fontColor} />}
              onClick={() => c().setColor(fontColor).setMark('textStyle', { gradient: null }).run()}
              menu={(close) => (
                <ColorPicker
                  empty="auto"
                  highContrast
                  current={editor.getAttributes('textStyle').color ?? null}
                  onPick={(col) => {
                    if (col) {
                      setFontColor(col);
                      c().setColor(col).setMark('textStyle', { gradient: null }).run();
                    } else c().unsetColor().setMark('textStyle', { gradient: null }).run();
                    close();
                  }}
                  onGradient={(g) => {
                    c().setMark('textStyle', { gradient: g }).run();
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
              className="lg-popup"
              title={t('bullets')}
              icon={<BulletsIcon />}
              active={editor.isActive('bulletList')}
              onClick={() => c().toggleBulletList().run()}
              menu={(close) => <BulletMenu app={app} close={close} />}
            />
            <SplitBtn
              className="lg-popup"
              title={t('numbering')}
              icon={<NumberingIcon />}
              active={editor.isActive('orderedList')}
              onClick={() => c().toggleOrderedList().run()}
              menu={(close) => <NumberingMenu app={app} close={close} />}
            />
            <MenuBtn className="lg-popup" icon={<MultilevelIcon />} title={t('ml.title')}>
              {(close) => <MultilevelMenu app={app} close={close} />}
            </MenuBtn>
            <Sep />
            <Btn icon={<OutdentIcon />} title={t('outdent')} onClick={() => outdent(editor)} />
            <Btn icon={<IndentIcon />} title={t('indent')} onClick={() => indent(editor)} />
            <Sep />
            <Btn icon={<SortIcon />} title={t('sort')} onClick={() => app.openModal({ kind: 'sort' })} />

            <Sep />
            <Btn icon={<PilcrowIcon />} title={tip(t('marks'), 'Ctrl+*')} active={app.showMarks} onClick={() => app.setShowMarks(!app.showMarks)} />
          </Row>
          <Row>
            <Btn icon={<AlignIcon align="left" />} title={t('align.left')} active={isAlign('left')} onClick={() => align('left')} />
            <Btn icon={<AlignIcon align="center" />} title={t('align.center')} active={isAlign('center')} onClick={() => align('center')} />
            <Btn icon={<AlignIcon align="right" />} title={t('align.right')} active={isAlign('right')} onClick={() => align('right')} />
            <Btn icon={<AlignIcon align="justify" />} title={t('align.justify')} active={isAlign('justify')} onClick={() => align('justify')} />
            <Sep />
            <MenuBtn icon={<LineSpacingIcon />} title={t('spacing')}>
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
            <Sep />
            <SplitBtn
              className="cp-popup"
              title={t('shading')}
              icon={<ColorIcon icon={<ShadingGlyph />} color={shade} />}
              onClick={() => c().setParagraphShading(shade).run()}
              menu={(close) => (
                <ColorPicker
                  empty="none"
                  current={editor.getAttributes(editor.isActive('heading') ? 'heading' : 'paragraph').shading ?? null}
                  onPick={(col) => {
                    if (col) setShade(col);
                    c().setParagraphShading(col).run();
                    close();
                  }}
                />
              )}
            />
            <MenuBtn icon={<BordersIcon />} title={t('borders')}>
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
        <StylesGallery editor={editor} app={app} />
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

export function ColorIcon({ icon, color }: { icon: ReactNode; color: string }) {
  return (
    <span className="color-icon">
      {icon}
      <span className="color-bar" style={{ background: color }} />
    </span>
  );
}

/** Lưới các Kiểu (dùng cho nút "Kiểu" của thanh công cụ nhỏ khi chuột phải). */
export function StylesGrid({ editor, close }: { editor: Editor; close: () => void }) {
  const t = useT();
  const cur = currentStyle(editor);
  return (
    <>
      <div className="styles-grid">
        {STYLES.map((s) => {
          const label = t(`style.${s.id}` as TKey);
          return (
            <button key={s.id} type="button" className={`style-item ${cur === s.id ? 'active' : ''}`} title={label} onMouseDown={(e) => e.preventDefault()} onClick={() => { applyStyle(editor, s.id); close(); }}>
              <span style={s.preview}>{label}</span>
            </button>
          );
        })}
      </div>
      <MenuSep />
      <MenuItem icon={<RemoveFormatting size={I} />} label={t('clearFormat.short')} onClick={() => { editor.chain().focus().unsetAllMarks().clearNodes().setParagraphStyle(null).run(); close(); }} />
    </>
  );
}

function StylesGallery({ editor, app }: { editor: Editor; app: AppApi }) {
  const t = useT();
  const cur = currentStyle(editor);
  const galleryRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [w, setW] = useState(0);
  const close = () => setOpen(false);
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
    <div className="styles-gallery" ref={galleryRef}>
      <div className="styles-strip">{STYLES.map((s) => item(s))}</div>
      <button
        type="button"
        className="styles-more"
        title={t('styles.all')}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          // Như Word: bảng mở rộng phủ lên đúng dải Kiểu, rộng ít nhất bằng dải và đủ chỗ cho 8 kiểu mỗi hàng.
          setW(Math.max(galleryRef.current?.offsetWidth ?? 0, 8 * 114 + 8));
          setOpen((o) => !o);
        }}
      >
        <ChevronDown size={12} />
      </button>
      {open && (
        <Popup anchor={galleryRef} onClose={close} className="styles-popup" width={w} cover>
          <div className="styles-grid">{STYLES.map((s) => item(s, close))}</div>
          <MenuSep />
          <MenuItem
            icon={<RemoveFormatting size={I} />}
            label={t('clearFormat.short')}
            onClick={() => {
              editor.chain().focus().unsetAllMarks().clearNodes().setParagraphStyle(null).run();
              close();
            }}
          />
          <MenuItem
            icon={<ApplyStylesIcon />}
            label={t('styles.applyStyles')}
            hint="Ctrl+Shift+S"
            onClick={() => {
              close();
              app.openModal({ kind: 'applyStyles' });
            }}
          />
        </Popup>
      )}
    </div>
  );
}

/** Biểu tượng "Áp dụng Kiểu": chữ A với mũi tên (như Word). */
const ApplyStylesIcon = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
    <path d="M1.5 13 5.5 2h1L10.5 13M3 9h5" fill="none" stroke="currentColor" strokeWidth="1.1" />
    <path d="M9 12.5h5.5M12.5 10.5l2 2-2 2" fill="none" stroke="#2b7cd3" strokeWidth="1.2" />
  </svg>
);

// ======================= CHÈN =======================
const SYMBOLS = '© ® ™ € £ ¥ ₫ ° ± × ÷ ≠ ≈ ≤ ≥ ∞ √ ∑ ∏ ∫ π Ω α β γ δ λ µ σ φ → ← ↑ ↓ ↔ ⇒ ⇔ • … – - « » “ ” ‘ ’ ¶ § † ‡ ✓ ✔ ✗ ✘ ★ ☆ ♥ ♦ ♣ ♠ ☎ ✉ ☐ ☑ ☒ ½ ¼ ¾ ² ³ ‰ ∆ ∈ ∉ ∩ ∪ ⊂ ⊃ ∀ ∃'.split(' ');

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
        <MenuBtn big className="mm-popup" icon={<Maximize2 size={B} />} label={t('margins')} title={t('margins.tip')}>
          {(close) => (
            <MarginMenu
              page={page}
              lastCustom={app.lastMargins}
              onPick={(s) => setPage({ ...page, margins: s.m, mirror: !!s.mirror })}
              onCustom={() => app.openModal({ kind: 'page' })}
              onNd30={() => {
                setPage(nd30Page(page));
                app.setParaDefaults(ND30_PARA, 'doc');
              }}
              close={close}
            />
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
              {STD_PAPERS.map((k) => (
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
              <MenuSep />
              <MenuItem label={t('paper.more')} checked={page.paper === 'Custom'} onClick={() => { app.openModal({ kind: 'page', tab: 'paper' }); close(); }} />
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
/** Biểu tượng dấu góc lề: hai góc chữ L như trên trang. */
const CropMarkIcon = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden shapeRendering="crispEdges">
    <path d="M1 4.5H4.5V1M13 9.5H9.5V13" fill="none" stroke="currentColor" />
  </svg>
);

function ViewTab({ app }: { app: AppApi }) {
  const t = useT();
  const opts = useOptions();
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
        <Col>
          {/* Cùng tùy chọn với Tệp ▸ Tùy chọn ▸ Hiển thị. */}
          <label className="check">
            <input type="checkbox" checked={opts.cropMarks} onChange={(e) => setOptions({ cropMarks: e.target.checked })} /> <CropMarkIcon /> {t('cropMarks')}
          </label>
          <label className="check">
            <input type="checkbox" checked={opts.textBoundaries} onChange={(e) => setOptions({ textBoundaries: e.target.checked })} /> <SquareDashed size={14} /> {t('textBoundaries')}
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
        <Dropdown className="cp-popup" trigger={(toggle, open) => <BigBtn icon={<PaintBucket size={B} />} label={t('cellShading')} caret active={open} onClick={toggle} />}>
          {(close) => (
            <ColorPicker
              empty="none"
              current={(editor.getAttributes('tableCell').backgroundColor ?? editor.getAttributes('tableHeader').backgroundColor) ?? null}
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
  const img = selectedImage(editor);
  const size = img ? imageSize(editor, img.pos) : null;
  if (!img || !size) return null;
  const a = img.attrs;
  const ratio = size.h / size.w;
  const setSize = (w: number, h: number) => {
    const keep = Math.abs(h / w - ratio) < 0.01;
    setImageAttrs(editor, { width: `${Math.round(w)}px`, height: keep ? null : `${Math.round(h)}px` });
  };
  return (
    <>
      <Group label={t('img.arrange')}>
        <MenuBtn big icon={<WrapIconSmall mode={a.wrap} />} label={t('img.wrapBtn')}>
          {(close) => (
            <>
              {WRAP_MODES.map((m) => (
                <MenuItem key={m} icon={<WrapIconSmall mode={m} />} label={t(`img.wrap.${m}` as TKey)} checked={a.wrap === m} onClick={() => { setWrap(editor, m, app.zoom); close(); }} />
              ))}
              <MenuSep />
              <MenuItem label={t('img.moreLayout')} onClick={() => { close(); app.openModal({ kind: 'imageLayout', tab: 'wrap' }); }} />
            </>
          )}
        </MenuBtn>
        <MenuBtn big icon={<RotateCw size={B} />} label={t('img.rotateBtn')}>
          {(close) => (
            <>
              <MenuItem icon={<RotateCw size={I} />} label={t('img.rotR')} onClick={() => { setImageAttrs(editor, { rotate: ((a.rotate || 0) + 90) % 360 }); close(); }} />
              <MenuItem icon={<RotateCcw size={I} />} label={t('img.rotL')} onClick={() => { setImageAttrs(editor, { rotate: ((a.rotate || 0) + 270) % 360 }); close(); }} />
              <MenuItem icon={<FlipVertical2 size={I} />} label={t('img.flipV')} checked={a.flipV} onClick={() => { setImageAttrs(editor, { flipV: !a.flipV }); close(); }} />
              <MenuItem icon={<FlipHorizontal2 size={I} />} label={t('img.flipH')} checked={a.flipH} onClick={() => { setImageAttrs(editor, { flipH: !a.flipH }); close(); }} />
              <MenuSep />
              <MenuItem label={t('img.moreRotate')} onClick={() => { close(); app.openModal({ kind: 'imageLayout', tab: 'size' }); }} />
            </>
          )}
        </MenuBtn>
      </Group>
      <Group label={t('img.sizeGroup')} onLauncher={() => app.openModal({ kind: 'imageLayout', tab: 'size' })}>
        <Col>
          <label className="pic-size">
            <MoveVertical size={14} />
            <SpinField value={pxToCm(size.h)} unit="cm" step={0.1} min={0.1} max={55} width={90} title={t('img.height')} onChange={(h) => setSize(a.lock !== false ? cmToPx(h) / ratio : size.w, cmToPx(h))} />
          </label>
          <label className="pic-size">
            <MoveHorizontal size={14} />
            <SpinField value={pxToCm(size.w)} unit="cm" step={0.1} min={0.1} max={55} width={90} title={t('img.width')} onChange={(w) => setSize(cmToPx(w), a.lock !== false ? cmToPx(w) * ratio : size.h)} />
          </label>
        </Col>
        <BigBtn icon={<Image size={B} />} label={t('img.resetSize')} onClick={() => setImageAttrs(editor, { width: null, height: null, rotate: 0, flipH: false, flipV: false })} />
      </Group>
      <Group label={t('g.delete')}>
        <BigBtn icon={<Trash size={B} />} label={t('picture.delete')} onClick={() => editor.chain().focus().deleteSelection().run()} />
      </Group>
    </>
  );
}