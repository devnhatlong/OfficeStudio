// Menu chuột phải kiểu Word: thanh công cụ nhỏ (phông, cỡ, B I U, tô sáng, màu chữ, danh sách, Kiểu) ở trên
// và menu bên dưới có ô "Tìm trong menu", gợi ý chính tả, Tùy chọn Dán, Phông chữ, Đoạn văn, Đọc to, Liên kết...
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as RKeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Captions, Check, ChevronRight, Crop, Globe, Link as LinkIcon, Scaling, ScanText, Search, Table } from 'lucide-react';
import type { AppApi } from '../appTypes';
import { desktop, type ContextParams } from '../lib/desktop';
import { useT, type TKey } from '../i18n';
import { BigBtn, Btn, Combo, MenuBtn, SplitBtn } from './ui';
import { NodeSelection } from '@tiptap/pm/state';
import { PICTURE_STYLES, arrangeImage, imageStyle, imageBytes, isPositioned, recentLinks, rememberLink, selectedImage, setAnchor, setDefaultWrap, setImageAttrs, setWrap, startCrop, type WrapMode } from '../editor/image';
import { WrapIconSmall } from './ImageTools';
import { scheduleWrapGaps } from '../editor/wrapGaps';
import { bytesToDataUrl } from '../lib/files';
import { ColorPicker } from './ColorPicker';
import { HighlightMenu } from './HighlightMenu';
import { BulletMenu, NumberingMenu } from './ListMenus';
import { ColorIcon, StylesGrid } from './Ribbon';
import { PasteIcon, useClipboard } from './PasteMenu';
import {
  BoldIcon, BulletsIcon, CopyIcon, CutIcon, FontColorGlyph, FormatPainterIcon, GrowFontIcon, HighlighterGlyph,
  ItalicIcon, NumberingIcon, ShrinkFontIcon, UnderlineIcon,
} from './icons';
import { FONT_SIZES, currentFontFamily, currentFontSize, growFont, lastUsed, setFontSize } from '../editor/format';
import { useFonts } from '../editor/fontFx';
import { forceNextPaste, insertPlainText, pasteHtml, type PasteMode } from '../editor/paste';
import { selectionToMarkdown } from '../lib/markdown';
import { getOptions } from '../lib/options';

const keep = (e: { preventDefault(): void }) => e.preventDefault();

type CItem =
  | {
      kind: 'item';
      id: string;
      label: string;
      icon?: ReactNode;
      hint?: string;
      /** Dòng phụ (vd. địa chỉ liên kết) dưới nhãn. */
      note?: string;
      disabled?: boolean;
      strong?: boolean;
      checked?: boolean;
      /** Nút tách (như Word): bấm chữ = thực hiện, bấm ▸ = mở menu con. */
      split?: boolean;
      act?: () => void;
      sub?: CItem[];
    }
  | { kind: 'sep' }
  | { kind: 'header'; label: string }
  | { kind: 'paste' };

/** Bỏ dấu tiếng Việt để tìm "dan" vẫn ra "Dán". */
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

// ---------- Biểu tượng nhỏ ----------
const FontA = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
    <text x="3" y="15" fontFamily="Segoe UI, sans-serif" fontSize="16" fill="#2b2b2b">A</text>
  </svg>
);
const ParagraphGlyph = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden fill="none" stroke="#2b2b2b" strokeWidth="1.1">
    <path d="M2 4.5h14M2 8.5h8M2 12.5h8M2 16.5h14" />
    <path d="M14.5 8v8M16.5 8v8M14.5 8h-1a2 2 0 0 0 0 4h1" />
  </svg>
);
const ReadAloudGlyph = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
    <text x="1" y="15" fontFamily="Segoe UI, sans-serif" fontSize="14" fill="#2b2b2b">A</text>
    <path d="M12 6.5a3 3 0 0 1 0 4M13.8 4.8a5.5 5.5 0 0 1 0 7.4M15.6 3a8 8 0 0 1 0 11" fill="none" stroke="#1f6fd1" strokeWidth="1.1" />
  </svg>
);
const StylesGlyph = () => (
  <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden>
    <text x="1" y="24" fontFamily="Segoe UI, sans-serif" fontSize="24" fill="#2b2b2b">A</text>
    <path d="M14 22c2-1 3-3 4-5l7-9 2 1.5-6 9.5c-1.5 2-3.5 3.5-7 3z" fill="#1f6fd1" />
  </svg>
);

// ---------- Đọc to ----------
function speak(text: string) {
  const ss = window.speechSynthesis;
  if (!ss) return;
  ss.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const vi = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i.test(text);
  u.lang = vi ? 'vi-VN' : 'en-US';
  const voice = ss.getVoices().find((v) => v.lang.toLowerCase().startsWith(vi ? 'vi' : 'en'));
  if (voice) u.voice = voice;
  ss.speak(u);
}

// ---------- Thanh công cụ nhỏ ----------
function MiniToolbar({ app, close }: { app: AppApi; close: () => void }) {
  const t = useT();
  const { editor } = app;
  const fonts = useFonts();
  const c = () => editor.chain().focus();
  const done = (fn: () => void) => () => {
    fn();
    close();
  };
  return (
    <div className="mini-tb">
      <div className="mini-main">
        <div className="mini-row">
          <Combo
            width={128}
            name="mini-font"
            title={t('font')}
            value={currentFontFamily(editor)}
            options={fonts}
            renderOption={(f) => <span style={{ fontFamily: `'${f}'` }}>{f}</span>}
            onCommit={(f) => {
              if (f) c().setFontFamily(f.includes(' ') ? `'${f}'` : f).run();
              close();
            }}
          />
          <Combo
            width={52}
            numeric
            name="mini-size"
            title={t('fontSize')}
            value={String(currentFontSize(editor))}
            options={FONT_SIZES.map(String)}
            onCommit={(v) => {
              if (v) setFontSize(editor, parseFloat(v.replace(',', '.')));
              close();
            }}
          />
          <Btn icon={<GrowFontIcon />} title={`${t('grow')} (Ctrl+Shift+>)`} onClick={() => growFont(editor, 1)} />
          <Btn icon={<ShrinkFontIcon />} title={`${t('shrink')} (Ctrl+Shift+<)`} onClick={() => growFont(editor, -1)} />
          <Btn icon={<FormatPainterIcon />} title={t('painter')} active={!!app.painter} onClick={done(app.togglePainter)} />
        </div>
        <div className="mini-row">
          <Btn icon={<BoldIcon />} title={`${t('bold')} (Ctrl+B)`} active={editor.isActive('bold')} onClick={() => c().toggleBold().run()} />
          <Btn icon={<ItalicIcon />} title={`${t('italic')} (Ctrl+I)`} active={editor.isActive('italic')} onClick={() => c().toggleItalic().run()} />
          <Btn icon={<UnderlineIcon />} title={`${t('underline')} (Ctrl+U)`} active={editor.isActive('underline')} onClick={() => c().toggleUnderline().run()} />
          <SplitBtn
            className="hl-popup"
            title={t('highlight')}
            icon={<ColorIcon icon={<HighlighterGlyph />} color={lastUsed.highlight} />}
            onClick={done(() => c().setHighlight({ color: lastUsed.highlight }).run())}
            menu={(cl) => (
              <HighlightMenu
                current={lastUsed.highlight}
                penActive={!!app.highlightPen}
                onPick={(col) => {
                  lastUsed.highlight = col;
                  c().setHighlight({ color: col }).run();
                  cl();
                  close();
                }}
                onNone={() => {
                  c().unsetHighlight().run();
                  cl();
                  close();
                }}
                onStop={() => {
                  app.setHighlightPen(null);
                  cl();
                  close();
                }}
              />
            )}
          />
          <SplitBtn
            className="cp-popup"
            title={t('fontColor')}
            icon={<ColorIcon icon={<FontColorGlyph />} color={lastUsed.fontColor} />}
            onClick={done(() => c().setColor(lastUsed.fontColor).run())}
            menu={(cl) => (
              <ColorPicker
                empty="auto"
                highContrast
                current={editor.getAttributes('textStyle').color ?? null}
                onPick={(col) => {
                  if (col) {
                    lastUsed.fontColor = col;
                    c().setColor(col).run();
                  } else c().unsetColor().run();
                  cl();
                  close();
                }}
              />
            )}
          />
          <SplitBtn
            className="lg-popup"
            title={t('bullets')}
            icon={<BulletsIcon />}
            active={editor.isActive('bulletList')}
            onClick={done(() => c().toggleBulletList().run())}
            menu={(cl) => <BulletMenu app={app} close={() => { cl(); close(); }} />}
          />
          <SplitBtn
            className="lg-popup"
            title={t('numbering')}
            icon={<NumberingIcon />}
            active={editor.isActive('orderedList')}
            onClick={done(() => c().toggleOrderedList().run())}
            menu={(cl) => <NumberingMenu app={app} close={() => { cl(); close(); }} />}
          />
        </div>
      </div>
      <span className="mini-sep" />
      <MenuBtn big icon={<StylesGlyph />} label={t('ctx.styles')} title={t('ctx.styles')} className="styles-popup">
        {(cl) => <StylesGrid editor={editor} close={() => { cl(); close(); }} />}
      </MenuBtn>
    </div>
  );
}

// ---------- Menu ----------
function MenuView({ app, ctx, close }: { app: AppApi; ctx: ContextParams; close: () => void }) {
  const t = useT();
  const { editor } = app;
  const clip = useClipboard();
  const [q, setQ] = useState('');
  const [active, setActive] = useState(-1);
  const [openSub, setOpenSubNow] = useState<string | null>(null);
  // Hover intent (như Word): khi một menu con đang mở, rê sang dòng khác chỉ đổi sau một chút trễ —
  // đi chéo vào menu con thì hủy, còn dừng ở dòng/mũi tên khác thì đổi sang menu con của dòng đó.
  const subRef = useRef<string | null>(null);
  const subTimer = useRef<number>(0);
  const setOpenSub = (id: string | null) => {
    window.clearTimeout(subTimer.current);
    subRef.current = id;
    setOpenSubNow(id);
  };
  const requestSub = (id: string | null) => {
    if (id === subRef.current) return window.clearTimeout(subTimer.current);
    if (subRef.current === null) return setOpenSub(id);
    window.clearTimeout(subTimer.current);
    subTimer.current = window.setTimeout(() => setOpenSub(id), 220);
  };
  useEffect(() => () => window.clearTimeout(subTimer.current), []);
  const searchRef = useRef<HTMLInputElement>(null);
  const run = (fn: () => void) => () => {
    close();
    fn();
  };
  const edit = (cmd: 'cut' | 'copy' | 'paste') => {
    editor.commands.focus();
    if (desktop) desktop.edit(cmd);
    else document.execCommand(cmd);
  };
  const empty = editor.state.selection.empty;
  const inTable = editor.isActive('table');
  const href: string = editor.getAttributes('link').href ?? ctx.linkURL ?? '';
  const speaking = typeof window.speechSynthesis !== 'undefined' && window.speechSynthesis.speaking;

  const items: CItem[] = useMemo(() => {
    if (selectedImage(editor)) return imageItems(app, t, run, edit, href, !!clip?.image);
    const L: CItem[] = [];
    // Gợi ý chính tả.
    if (ctx.misspelledWord) {
      if (ctx.suggestions.length)
        ctx.suggestions.slice(0, 6).forEach((w, i) =>
          L.push({ kind: 'item', id: `sug${i}`, label: w, strong: true, act: run(() => void desktop?.spellReplace?.(w)) }),
        );
      else L.push({ kind: 'item', id: 'nosug', label: t('ctx.noSuggestions'), disabled: true });
      L.push({ kind: 'item', id: 'addDict', label: t('ctx.addDict'), act: run(() => void desktop?.spellAdd?.(ctx.misspelledWord)) });
      L.push({ kind: 'sep' });
    }
    L.push({ kind: 'item', id: 'cut', label: t('ctx.cut'), icon: <CutIcon size={18} />, hint: 'Ctrl+X', disabled: empty, act: run(() => edit('cut')) });
    L.push({ kind: 'item', id: 'copy', label: t('ctx.copy'), icon: <CopyIcon size={18} />, hint: 'Ctrl+C', disabled: empty, act: run(() => edit('copy')) });
    L.push({
      kind: 'item',
      id: 'copyMd',
      label: t('ctx.copyMd'),
      disabled: empty,
      act: run(() => void navigator.clipboard.writeText(selectionToMarkdown(editor))),
    });
    L.push({ kind: 'paste' });
    L.push({ kind: 'sep' });
    L.push({ kind: 'item', id: 'font', label: t('ctx.font'), icon: <FontA />, hint: 'Ctrl+D', act: run(() => app.openModal({ kind: 'font' })) });
    L.push({ kind: 'item', id: 'para', label: t('ctx.paragraph'), icon: <ParagraphGlyph />, act: run(() => app.openModal({ kind: 'paragraph' })) });
    if (inTable) {
      const tc = () => editor.chain().focus();
      L.push({ kind: 'sep' });
      L.push({
        kind: 'item',
        id: 'tblInsert',
        label: t('ctx.insert'),
        icon: <Table size={16} />,
        sub: [
          { kind: 'item', id: 'colL', label: t('ctx.insColLeft'), act: run(() => tc().addColumnBefore().run()) },
          { kind: 'item', id: 'colR', label: t('ctx.insColRight'), act: run(() => tc().addColumnAfter().run()) },
          { kind: 'item', id: 'rowA', label: t('ctx.insRowAbove'), act: run(() => tc().addRowBefore().run()) },
          { kind: 'item', id: 'rowB', label: t('ctx.insRowBelow'), act: run(() => tc().addRowAfter().run()) },
        ],
      });
      L.push({
        kind: 'item',
        id: 'tblDelete',
        label: t('ctx.delete'),
        sub: [
          { kind: 'item', id: 'delRow', label: t('ctx.delRow'), act: run(() => tc().deleteRow().run()) },
          { kind: 'item', id: 'delCol', label: t('ctx.delCol'), act: run(() => tc().deleteColumn().run()) },
          { kind: 'item', id: 'delTbl', label: t('ctx.delTable'), act: run(() => tc().deleteTable().run()) },
        ],
      });
      if (editor.can().mergeCells()) L.push({ kind: 'item', id: 'merge', label: t('ctx.merge'), act: run(() => tc().mergeCells().run()) });
      if (editor.can().splitCell()) L.push({ kind: 'item', id: 'split', label: t('ctx.split'), act: run(() => tc().splitCell().run()) });
    }
    L.push({ kind: 'sep' });
    L.push({
      kind: 'item',
      id: 'read',
      label: t(speaking ? 'ctx.stopReading' : 'ctx.readAloud'),
      icon: <ReadAloudGlyph />,
      disabled: typeof window.speechSynthesis === 'undefined',
      act: run(() => {
        if (speaking) return window.speechSynthesis.cancel();
        const { from, to } = editor.state.selection;
        // Không chọn gì: đọc từ con trỏ tới hết tài liệu (như Word).
        speak(empty ? editor.state.doc.textBetween(from, editor.state.doc.content.size, '\n', ' ') : editor.state.doc.textBetween(from, to, '\n', ' '));
      }),
    });
    L.push({ kind: 'sep' });
    if (href) {
      L.push({
        kind: 'item',
        id: 'link',
        label: t('ctx.link'),
        icon: <LinkIcon size={16} />,
        sub: [
          { kind: 'item', id: 'editLink', label: t('ctx.editLink'), act: run(() => app.openModal({ kind: 'link' })) },
          { kind: 'item', id: 'openLink', label: t('ctx.openLink'), act: run(() => void (desktop?.openExternal ? desktop.openExternal(href) : window.open(href))) },
          { kind: 'item', id: 'copyLink', label: t('ctx.copyLink'), act: run(() => void navigator.clipboard.writeText(href)) },
          { kind: 'item', id: 'rmLink', label: t('ctx.removeLink'), act: run(() => editor.chain().focus().extendMarkRange('link').unsetLink().run()) },
        ],
      });
    } else L.push({ kind: 'item', id: 'link', label: t('ctx.insertLink'), icon: <LinkIcon size={16} />, hint: 'Ctrl+K', act: run(() => app.openModal({ kind: 'link' })) });
    return L;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx, empty, inTable, href, speaking, t, clip]);

  // Tùy chọn Dán (theo nội dung bộ nhớ tạm).
  const pasteOpts: { id: string; icon: PasteMode | 'picture'; tip: TKey; act: () => void }[] = [];
  if (clip) {
    if (clip.html) {
      pasteOpts.push({ id: 'keep', icon: 'keep', tip: 'paste.keep', act: () => { editor.commands.focus(); forceNextPaste('keep'); edit('paste'); } });
      pasteOpts.push({ id: 'merge', icon: 'merge', tip: 'paste.merge', act: () => pasteHtml(editor, clip.html, clip.text, 'merge') });
    } else if (clip.image) pasteOpts.push({ id: 'picture', icon: 'picture', tip: 'paste.picture', act: () => editor.chain().focus().setImage({ src: clip.image! }).run() });
    if (clip.text) pasteOpts.push({ id: 'text', icon: 'text', tip: 'paste.text', act: () => insertPlainText(editor, clip.text) });
  }

  // Kết quả tìm: danh sách phẳng các lệnh khớp (kể cả trong menu con).
  const flat: CItem[] = useMemo(() => {
    if (!q.trim()) return items;
    const f = fold(q.trim());
    const out: CItem[] = [];
    const walk = (list: CItem[], prefix = '') => {
      for (const it of list) {
        if (it.kind !== 'item') continue;
        if (it.sub) {
          if (it.split && fold(it.label).includes(f)) out.push({ ...it, sub: undefined, label: prefix + it.label });
          walk(it.sub, `${it.label} › `);
        }
        else if (fold(it.label).includes(f) || fold(prefix).includes(f)) out.push({ ...it, label: prefix + it.label });
      }
    };
    walk(items);
    if (fold(t('ctx.pasteOptions')).includes(f) || fold('paste dan').includes(f))
      pasteOpts.forEach((p) => out.push({ kind: 'item', id: `p-${p.id}`, label: t(p.tip), icon: <PasteIcon variant={p.icon} size={18} />, act: run(p.act) }));
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, items, clip]);
  const actionable = flat.filter((i): i is Extract<CItem, { kind: 'item' }> => i.kind === 'item' && !i.disabled);

  useEffect(() => {
    searchRef.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => setActive(-1), [q]);

  const onKey = (e: RKeyboardEvent) => {
    const cur = actionable[active];
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = actionable.length;
      if (!n) return;
      setActive((a) => (a < 0 ? (e.key === 'ArrowDown' ? 0 : n - 1) : (a + (e.key === 'ArrowDown' ? 1 : n - 1)) % n));
      setOpenSub(null);
    } else if (e.key === 'Enter' && cur) {
      e.preventDefault();
      if (cur.sub) setOpenSub(cur.id);
      else cur.act?.();
    } else if (e.key === 'ArrowRight' && cur?.sub) {
      e.preventDefault();
      setOpenSub(cur.id);
    } else if (e.key === 'ArrowLeft' && openSub) {
      e.preventDefault();
      setOpenSub(null);
    }
  };

  /** Menu con chạm mép cửa sổ: dịch lên trên / lật sang trái (như Word). */
  const fitSub = (el: HTMLDivElement | null) => {
    if (!el) return;
    const r = el.getBoundingClientRect();
    const over = r.bottom - (window.innerHeight - 6);
    if (over > 0) el.style.top = `${parseFloat(getComputedStyle(el).top) - Math.min(over, r.top - 6)}px`;
    if (r.right > window.innerWidth - 6) {
      el.classList.add('flip');
      el.style.left = 'auto';
      el.style.right = '100%';
      el.style.marginRight = '2px';
    }
  };
  const row = (it: Extract<CItem, { kind: 'item' }>, inSub = false): ReactNode => {
    const isActive = actionable[active]?.id === it.id;
    const open = () => it.sub && setOpenSub(it.id);
    return (
      <div
        key={it.id}
        className="cm-wrap"
        onMouseEnter={() => {
          if (!it.disabled) setActive(actionable.findIndex((a) => a.id === it.id));
          // Dòng trong menu con không được đóng menu con đang mở.
          // Nút tách (như Word): rê vào phần chữ thì KHÔNG mở menu con — chỉ phần mũi tên mới mở.
          if (!inSub) requestSub(it.sub && !it.split ? it.id : null);
        }}
      >
        <button
          type="button"
          role="menuitem"
          className={`cm-item ${isActive ? 'active' : ''} ${it.strong ? 'strong' : ''} ${it.split ? 'cm-is-split' : ''} ${it.note ? 'with-note' : ''}`}
          disabled={it.disabled}
          onMouseDown={keep}
          onClick={() => (it.sub && !it.split ? open() : it.act?.())}
          onMouseMove={(e) => {
            if (!it.split || inSub) return;
            const onArrow = !!(e.target as HTMLElement).closest('.cm-arrow-zone');
            requestSub(onArrow ? it.id : null);
          }}
        >
          <span className="cm-ico">{it.icon ?? (it.checked ? <Check size={15} /> : null)}</span>
          <span className="cm-lbl">
            {it.label}
            {it.note && <small className="cm-note">{it.note}</small>}
          </span>
          {it.hint && <span className="cm-hint">{it.hint}</span>}
          {it.sub && (
            <span
              className={`cm-arrow-zone ${it.split ? 'cm-split-arrow' : ''}`}
              onClick={(e) => {
                e.stopPropagation();
                open();
              }}
            >
              <ChevronRight size={14} className="cm-arrow" />
            </span>
          )}
        </button>
        {it.sub && openSub === it.id && (
          <div className="cm-menu cm-sub" role="menu" ref={fitSub} onMouseEnter={() => requestSub(it.id)}>
            {it.sub.map((s, i) =>
              s.kind === 'item' ? row(s, true) : s.kind === 'sep' ? <div key={`ss${i}`} className="cm-sep" /> : s.kind === 'header' ? <div key={`sh${i}`} className="cm-header">{s.label}</div> : null,
            )}
          </div>
        )}
      </div>
    );
  };
  return (
    <div className="cm-menu" role="menu" onKeyDown={onKey}>
      <div className="cm-search">
        <Search size={14} className="cm-search-ico" />
        <input ref={searchRef} placeholder={t('ctx.search')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('ctx.search')} />
      </div>
      {q.trim() && !flat.length && <div className="cm-empty">{t('ctx.noResults')}</div>}
      {flat.map((it, i) =>
        it.kind === 'sep' ? (
          i > 0 && flat[i - 1].kind !== 'sep' ? <div key={`s${i}`} className="cm-sep" /> : null
        ) : it.kind === 'paste' ? (
          <div key="paste" className="cm-paste">
            <div className="cm-paste-title">
              <span className="cm-ico">
                <PasteIcon variant="keep" size={20} />
              </span>
              <b>{t('ctx.pasteOptions')}</b>
            </div>
            <div className="cm-paste-icons">
              {clip === null ? (
                <span className="muted small">…</span>
              ) : pasteOpts.length ? (
                pasteOpts.map((p) => (
                  <button key={p.id} type="button" className="paste-opt" title={t(p.tip)} onMouseDown={keep} onClick={run(p.act)}>
                    <PasteIcon variant={p.icon} size={24} />
                  </button>
                ))
              ) : (
                <span className="muted small">{t('paste.empty')}</span>
              )}
            </div>
          </div>
        ) : it.kind === 'header' ? (
          <div key={`h${i}`} className="cm-header">{it.label}</div>
        ) : (
          row(it)
        ),
      )}
    </div>
  );
}

// ---------- Ảnh: thanh công cụ nhỏ (Kiểu, Cắt) và menu ----------
function ImageMiniToolbar({ app, close }: { app: AppApi; close: () => void }) {
  const t = useT();
  const img = selectedImage(app.editor);
  if (!img) return null;
  return (
    <div className="mini-tb img-mini">
      <MenuBtn big icon={<PictureStyleGlyph />} label={t('img.style')} title={t('img.styleTip')} className="pstyle-popup">
        {(cl) => <PictureStyleGallery app={app} close={() => { cl(); close(); }} />}
      </MenuBtn>
      <BigBtn icon={<Crop size={26} strokeWidth={1.4} />} label={t('img.crop')} title={t('img.cropTip')} onClick={() => { close(); startCrop(); }} />
    </div>
  );
}

/** Hình phong cảnh mẫu cho các ô Kiểu Ảnh (như Word). */
const SAMPLE_PIC =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80" viewBox="0 0 120 80"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5aa9e8"/><stop offset="1" stop-color="#cfe7fa"/></linearGradient></defs><rect width="120" height="80" fill="url(#s)"/><path d="M14 30c4-9 14-10 19-4 3-6 13-6 15 1 7-1 10 7 4 9H16c-5 0-6-4-2-6z" fill="#fff"/><path d="M0 62c18-14 34-12 48-4 16-12 34-16 72-2v24H0z" fill="#9ed29a"/><path d="M0 70c26-10 52-6 70 0 18-6 34-6 50-2v12H0z" fill="#58b05a"/></svg>',
  );

/** Bảng Kiểu Ảnh: rê chuột vào ô nào thì ảnh thật đổi theo ngay để xem trước; bấm mới áp dụng. */
function PictureStyleGallery({ app, close }: { app: AppApi; close: () => void }) {
  const t = useT();
  const img = selectedImage(app.editor);
  const orig = useRef<string | null>(null);
  const el = img ? (app.editor.view.nodeDOM(img.pos) as HTMLElement | null) : null;
  const restore = () => {
    if (el && orig.current !== null) {
      el.setAttribute('style', orig.current);
      orig.current = null;
      scheduleWrapGaps(app.editor.view);
    }
  };
  const preview = (id: string) => {
    // Tùy chọn ▸ Chung ▸ Bật Xem trước Trực tiếp.
    if (!el || !img || !getOptions().livePreview) return;
    if (orig.current === null) orig.current = el.getAttribute('style') ?? '';
    el.setAttribute('style', imageStyle({ ...img.attrs, pstyle: id === 'none' ? null : id }));
    scheduleWrapGaps(app.editor.view);
  };
  // Đóng bảng mà chưa chọn: trả lại kiểu cũ.
  useEffect(() => restore, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!img) return null;
  const cur = img.attrs.pstyle ?? 'none';
  return (
    <div className="pstyle-grid" onMouseLeave={restore}>
      {PICTURE_STYLES.map((s) => (
        <button
          key={s.id}
          type="button"
          className={`pstyle ${cur === s.id ? 'on' : ''}`}
          title={t(`img.ps.${s.id}` as TKey)}
          onMouseDown={(e) => e.preventDefault()}
          onMouseEnter={() => preview(s.id)}
          onClick={() => {
            orig.current = null; // đã áp dụng: không trả lại
            setImageAttrs(app.editor, { pstyle: s.id === 'none' ? null : s.id });
            close();
          }}
        >
          <img
            src={SAMPLE_PIC}
            alt=""
            style={Object.fromEntries(
              s.css
                .split(';')
                .filter(Boolean)
                .map((d) => {
                  const [k, ...v] = d.split(':');
                  const key = k.trim().replace(/^-webkit-/, 'Webkit-').replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase());
                  // Thu nhỏ độ dày khung / bóng cho vừa ô xem trước.
                  return [key, v.join(':').replace(/(\d+)px/g, (_, n: string) => `${Math.max(1, Math.round(+n / 2.2))}px`)];
                }),
            )}
          />
        </button>
      ))}
    </div>
  );
}
const PictureStyleGlyph = () => (
  <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden>
    <rect x="3" y="5" width="20" height="17" rx="1.5" fill="#fff" stroke="#3d3d3d" strokeWidth="1.3" />
    <path d="M5 19l5-6 4 4 3-3 4 5z" fill="#2f80d1" />
    <circle cx="17" cy="10" r="1.8" fill="#f2b440" />
    <path d="M19 24c2-1 3-3 4-5l5-7 1.6 1.2-4.4 7.2c-1.2 1.8-3 3-6.2 3.6z" fill="#1f6fd1" />
  </svg>
);

// ---------- Biểu tượng menu ảnh (kiểu Word: hình vuông cam = ảnh đang chọn) ----------
const OR = '#f0a030';
const ORS = '#c8761a';
function ArrangeIcon({ kind }: { kind: 'front' | 'forward' | 'inFront' | 'back' | 'backward' | 'behind' }) {
  const sq = (x: number, y: number, fill: string, stroke: string) => <rect x={x + 0.5} y={y + 0.5} width="9" height="9" fill={fill} stroke={stroke} />;
  const lines = <path d="M2 4.5h14M2 8.5h14M2 12.5h14" stroke="#3d3d3d" strokeWidth="1" />;
  const dot = <circle cx="11" cy="11" r="4" fill={OR} stroke={ORS} />;
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
      {kind === 'front' && <>{sq(7, 7, '#fff', '#3d3d3d')}{sq(2, 2, OR, ORS)}</>}
      {kind === 'forward' && <>{sq(7, 7, '#fff', '#3d3d3d')}{sq(3, 3, OR, ORS)}{sq(7, 7, 'none', '#3d3d3d')}</>}
      {kind === 'inFront' && <>{lines}{dot}</>}
      {kind === 'back' && <>{sq(7, 7, OR, ORS)}{sq(2, 2, '#fff', '#3d3d3d')}</>}
      {kind === 'backward' && <>{sq(3, 3, OR, ORS)}{sq(7, 7, '#fff', '#3d3d3d')}</>}
      {kind === 'behind' && <>{dot}{lines}</>}
    </svg>
  );
}
const ChangePicIcon = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
    <rect x="4.5" y="2.5" width="12" height="10" fill="#fff" stroke="#3d3d3d" />
    <path d="M6 11l3-3.5 2.5 2.5 2-2 2 3z" fill="#3d3d3d" />
    <path d="M2 9.5a5 5 0 0 0 5 5h2M7 12l2 2.5L7 17" fill="none" stroke="#2b7cd3" strokeWidth="1.3" />
  </svg>
);
const IconsGlyph = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
    <path d="M9 2c2 2 5 2 6 5-1 4-5 5-6 9-1-4-5-5-6-9 1-3 4-3 6-5z" fill="#2b7cd3" />
    <path d="M9 5v10" stroke="#fff" strokeWidth="1.1" />
  </svg>
);
const ClipImageGlyph = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
    <rect x="2.5" y="4.5" width="13" height="10" rx="1" fill="#fff" stroke="#8a8f8b" />
    <text x="9" y="12" textAnchor="middle" fontSize="5.5" fontWeight="700" fill="#8a8f8b" fontFamily="Segoe UI, sans-serif">JPG</text>
  </svg>
);
const linkTitle = (u: string) => {
  try {
    const x = new URL(u);
    return decodeURIComponent(x.pathname.split('/').filter(Boolean).pop() ?? '') || x.hostname;
  } catch {
    return u;
  }
};
const linkPath = (u: string) => {
  try {
    const x = new URL(u);
    return [x.hostname, ...x.pathname.split('/').filter(Boolean).slice(0, -1)].join(' » ');
  } catch {
    return '';
  }
};
function imageItems(app: AppApi, t: ReturnType<typeof useT>, run: (fn: () => void) => () => void, edit: (cmd: 'cut' | 'copy' | 'paste') => void, href: string, clipImage: boolean): CItem[] {
  const { editor, zoom } = app;
  const img = selectedImage(editor)!;
  const fromFile = async () => {
    if (!desktop) return;
    const p = await desktop.openImageDialog();
    if (p) setImageAttrs(editor, { src: bytesToDataUrl(await desktop.readFile(p), p), crop: null });
  };
  const fromClipboard = async () => {
    const c = await desktop?.readClipboard?.();
    if (c?.image) setImageAttrs(editor, { src: c.image, crop: null });
  };
  const saveAs = async () => {
    if (!desktop) return;
    const p = await desktop.saveDialog({
      title: t('img.saveAs'),
      defaultPath: 'Picture.png',
      filters: [
        { name: 'PNG', extensions: ['png'] },
        { name: 'JPEG', extensions: ['jpg', 'jpeg'] },
      ],
    });
    if (!p) return;
    const bytes = await imageBytes(img.attrs, /\.jpe?g$/i.test(p) ? 'image/jpeg' : 'image/png');
    if (bytes) await desktop.writeFile(p, bytes);
  };
  const wrapItem = (m: WrapMode): CItem => ({
    kind: 'item',
    id: `w-${m}`,
    label: t(`img.wrap.${m}` as TKey),
    icon: <WrapIconSmall mode={m} />,
    strong: img.attrs.wrap === m,
    act: run(() => setWrap(editor, m, zoom)),
  });
  // Liên kết gần đây: các liên kết đã đặt + các liên kết đang có trong tài liệu.
  const links: string[] = [...recentLinks()];
  editor.state.doc.descendants((n) => {
    for (const mk of n.marks) if (mk.type.name === 'link' && mk.attrs.href && !links.includes(mk.attrs.href)) links.push(mk.attrs.href);
  });
  links.splice(5);
  const L: CItem[] = [
    { kind: 'item', id: 'cut', label: t('ctx.cut'), icon: <CutIcon size={18} />, hint: 'Ctrl+X', act: run(() => edit('cut')) },
    { kind: 'item', id: 'copy', label: t('ctx.copy'), icon: <CopyIcon size={18} />, hint: 'Ctrl+C', act: run(() => edit('copy')) },
    { kind: 'paste' },
    { kind: 'sep' },
    {
      kind: 'item',
      id: 'change',
      label: t('img.change'),
      icon: <ChangePicIcon />,
      sub: [
        { kind: 'item', id: 'chFile', label: t('img.fromDevice'), icon: <ChangePicIcon />, act: run(() => void fromFile()) },
        { kind: 'item', id: 'chIcons', label: t('img.fromIcons'), icon: <IconsGlyph />, act: run(() => app.openModal({ kind: 'iconPicker' })) },
        { kind: 'item', id: 'chClip', label: t('img.fromClipboardDots'), icon: <ClipImageGlyph />, disabled: !clipImage, act: run(() => void fromClipboard()) },
      ],
    },
    { kind: 'sep' },
    {
      kind: 'item',
      id: 'front',
      label: t('img.bringFront'),
      icon: <ArrangeIcon kind="front" />,
      split: true,
      act: run(() => arrangeImage(editor, 'front', zoom)),
      sub: [
        { kind: 'item', id: 'toFront', label: t('img.bringFront'), icon: <ArrangeIcon kind="front" />, act: run(() => arrangeImage(editor, 'front', zoom)) },
        { kind: 'item', id: 'forward', label: t('img.bringForward'), icon: <ArrangeIcon kind="forward" />, act: run(() => arrangeImage(editor, 'forward', zoom)) },
        { kind: 'item', id: 'inFront', label: t('img.bringInFront'), icon: <ArrangeIcon kind="inFront" />, act: run(() => arrangeImage(editor, 'inFront', zoom)) },
      ],
    },
    {
      kind: 'item',
      id: 'back',
      label: t('img.sendBack'),
      icon: <ArrangeIcon kind="back" />,
      split: true,
      act: run(() => arrangeImage(editor, 'back', zoom)),
      sub: [
        { kind: 'item', id: 'toBack', label: t('img.sendBack'), icon: <ArrangeIcon kind="back" />, act: run(() => arrangeImage(editor, 'back', zoom)) },
        { kind: 'item', id: 'backward', label: t('img.sendBackward'), icon: <ArrangeIcon kind="backward" />, act: run(() => arrangeImage(editor, 'backward', zoom)) },
        { kind: 'item', id: 'behind', label: t('img.sendBehind'), icon: <ArrangeIcon kind="behind" />, act: run(() => arrangeImage(editor, 'behind', zoom)) },
      ],
    },
    { kind: 'sep' },
    {
      kind: 'item',
      id: 'link',
      label: t('ctx.link'),
      icon: <LinkIcon size={16} />,
      split: true,
      act: run(() => app.openModal({ kind: 'link' })),
      sub: [
        ...(href
          ? ([
              { kind: 'item', id: 'openLink', label: t('ctx.openLink'), act: run(() => void (desktop?.openExternal ? desktop.openExternal(href) : window.open(href))) },
              { kind: 'item', id: 'rmLink', label: t('ctx.removeLink'), act: run(() => editor.chain().focus().unsetLink().run()) },
              { kind: 'sep' },
            ] as CItem[])
          : []),
        ...(links.length
          ? ([
              { kind: 'header', label: t('img.recentItems') },
              ...links.map((u, i): CItem => ({
                kind: 'item',
                id: `rl${i}`,
                label: linkTitle(u),
                note: linkPath(u),
                icon: <Globe size={18} className="cm-globe" />,
                act: run(() => {
                  rememberLink(u);
                  editor.chain().focus().setLink({ href: u }).run();
                }),
              })),
              { kind: 'sep' },
            ] as CItem[])
          : []),
        { kind: 'item', id: 'insLink', label: t('img.insertLink'), icon: <LinkIcon size={16} />, act: run(() => app.openModal({ kind: 'link' })) },
      ],
    },
    { kind: 'sep' },    { kind: 'item', id: 'saveAs', label: t('img.saveAs'), act: run(() => void saveAs()) },
    { kind: 'sep' },
    { kind: 'item', id: 'caption', label: t('img.insertCaption'), icon: <Captions size={17} />, act: run(() => app.openModal({ kind: 'caption' })) },
    {
      kind: 'item',
      id: 'wrap',
      label: t('img.wrapBtn'),
      icon: <WrapIconSmall mode={img.attrs.wrap} />,
      sub: [
        wrapItem('inline'),
        { kind: 'sep' },
        wrapItem('square'),
        wrapItem('tight'),
        wrapItem('through'),
        wrapItem('topBottom'),
        { kind: 'sep' },
        wrapItem('behind'),
        wrapItem('front'),
        { kind: 'sep' },
        { kind: 'item', id: 'wMove', label: t('img.moveWithTextT'), checked: img.attrs.pos !== 'fixed', disabled: !isPositioned(img.attrs), act: run(() => setAnchor(editor, 'move', zoom)) },
        { kind: 'item', id: 'wFix', label: t('img.fixPositionT'), checked: img.attrs.pos === 'fixed', disabled: !isPositioned(img.attrs), act: run(() => setAnchor(editor, 'fixed', zoom)) },
        { kind: 'sep' },
        { kind: 'item', id: 'wMore', label: t('img.moreLayout'), icon: <Scaling size={16} />, act: run(() => app.openModal({ kind: 'imageLayout', tab: 'wrap' })) },
        { kind: 'item', id: 'wDefault', label: t('img.setDefaultLayout'), act: run(() => setDefaultWrap(img.attrs.wrap)) },
      ],
    },    { kind: 'sep' },
    { kind: 'item', id: 'alt', label: t('img.viewAlt'), icon: <ScanText size={17} />, act: run(() => app.openModal({ kind: 'altText' })) },
    { kind: 'item', id: 'sizePos', label: t('img.sizePos'), icon: <Scaling size={17} />, act: run(() => app.openModal({ kind: 'imageLayout', tab: 'size' })) },
  ];
  return L;
}
/** Gắn vào App: nghe sự kiện chuột phải và vẽ menu khi bấm trong vùng soạn thảo. */
export function ContextMenu({ app }: { app: AppApi }) {
  const [ctx, setCtx] = useState<ContextParams | null>(null);
  const inEditor = useRef(false);
  const appRef = useRef(app);
  appRef.current = app;
  const tbRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ tb: { left: number; top: number }; menu: { left: number; top: number } } | null>(null);
  const close = () => {
    setCtx(null);
    setPos(null);
  };

  useEffect(() => {
    // Sự kiện contextmenu của trang tới trước sự kiện của Electron: ghi lại là bấm trong vùng soạn thảo hay không.
    const onDom = (e: MouseEvent) => {
      const el = e.target as HTMLElement;
      const onFrame = !!el.closest?.('.img-ov');
      inEditor.current = !!el.closest?.('.ProseMirror') || onFrame;
      // Chuột phải vào ảnh: chọn ảnh rồi hiện menu dành cho ảnh (như Word).
      const imgEl = el instanceof HTMLImageElement && el.closest('.ProseMirror') ? el : null;
      if (imgEl) {
        const view = appRef.current.editor.view;
        const p = view.posAtDOM(imgEl, 0);
        if (view.state.doc.nodeAt(p)?.type.name === 'image') view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, p)));
      }
      if (!desktop?.onContextMenu && inEditor.current) {
        e.preventDefault();
        setCtx({ x: e.clientX, y: e.clientY, misspelledWord: '', suggestions: [], linkURL: '', editFlags: { canCut: true, canCopy: true, canPaste: true } });
      }
    };
    window.addEventListener('contextmenu', onDom, true);
    const off = desktop?.onContextMenu?.((p) => {
      if (inEditor.current) setCtx(p);
      else void desktop?.showNativeContextMenu?.(p);
    });
    return () => {
      window.removeEventListener('contextmenu', onDom, true);
      off?.();
    };
  }, []);

  // Đặt vị trí: thanh công cụ ở trên điểm bấm, menu ở dưới; lật lại khi chạm mép cửa sổ.
  useLayoutEffect(() => {
    if (!ctx) return;
    place();
    // Nội dung menu (gợi ý chính tả, tùy chọn dán...) có thể tải sau: đo lại khi kích thước đổi.
    const ro = new ResizeObserver(place);
    if (tbRef.current) ro.observe(tbRef.current);
    if (menuRef.current) ro.observe(menuRef.current);
    return () => ro.disconnect();
    function place() {
    if (!ctx) return;
    const tb = tbRef.current?.getBoundingClientRect();
    const mn = menuRef.current?.getBoundingClientRect();
    if (!tb || !mn) return;
    const W = window.innerWidth;
    const H = window.innerHeight;
    const gap = 6;
    const m = 4;
    const tH = tb.height;
    const mH = mn.height;
    const y = ctx.y;
    const fits = (top: number, h: number) => top >= m && top + h <= H - m;
    let tbTop: number;
    let menuTop: number;
    if (fits(y - tH - gap, tH) && fits(y + 2, mH)) {
      // A: thanh công cụ trên, menu dưới (mặc định như Word).
      tbTop = y - tH - gap;
      menuTop = y + 2;
    } else if (fits(y - mH - 2, mH) && fits(y + gap, tH)) {
      // B: dưới không đủ chỗ → menu lật lên trên, thanh Kiểu/Cắt xuống dưới.
      menuTop = y - mH - 2;
      tbTop = y + gap;
    } else if (fits(y + 2, tH + gap + mH)) {
      // C: cả hai ở dưới.
      tbTop = y + 2;
      menuTop = tbTop + tH + gap;
    } else if (fits(y - 2 - mH - gap - tH, tH + gap + mH)) {
      // D: cả hai ở trên.
      menuTop = y - 2 - mH;
      tbTop = menuTop - gap - tH;
    } else {
      // Cửa sổ quá thấp: ép menu vào trong, thanh công cụ sát cạnh — không bao giờ chồng lên nhau.
      menuTop = Math.max(m, Math.min(y + 2, H - m - mH));
      tbTop = menuTop - gap - tH >= m ? menuTop - gap - tH : menuTop + mH + gap;
    }
    const left = Math.max(4, Math.min(ctx.x + 2, W - 4 - Math.max(mn.width, tb.width)));
    setPos((p) =>
      p && p.tb.left === left && p.tb.top === tbTop && p.menu.top === menuTop ? p : { tb: { left, top: tbTop }, menu: { left, top: menuTop } },
    );
    }
  }, [ctx]);

  // Đóng khi bấm ra ngoài, cuộn, đổi cửa sổ, Esc.
  useEffect(() => {
    if (!ctx) return;
    const down = (e: MouseEvent) => {
      const el = e.target as HTMLElement;
      if (tbRef.current?.contains(el) || menuRef.current?.contains(el) || el.closest?.('.popup')) return;
      close();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('.popup')) {
        e.preventDefault();
        e.stopPropagation();
        close();
        app.editor.commands.focus();
      }
    };
    const wheel = (e: WheelEvent) => {
      const el = e.target as HTMLElement;
      if (!menuRef.current?.contains(el) && !tbRef.current?.contains(el) && !el.closest?.('.popup')) close();
    };
    document.addEventListener('mousedown', down, true);
    window.addEventListener('keydown', key, true);
    window.addEventListener('wheel', wheel, { passive: true });
    window.addEventListener('blur', close);
    window.addEventListener('resize', close);
    window.addEventListener('app:zooming', close);
    return () => {
      document.removeEventListener('mousedown', down, true);
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('wheel', wheel);
      window.removeEventListener('blur', close);
      window.removeEventListener('resize', close);
      window.removeEventListener('app:zooming', close);
    };
  }, [ctx, app]);

  if (!ctx) return null;
  return createPortal(
    <div className="cm-layer">
      <div ref={tbRef} className="cm-float" style={pos ? pos.tb : { left: -9999, top: -9999 }}>
        {selectedImage(app.editor) ? <ImageMiniToolbar app={app} close={close} /> : <MiniToolbar app={app} close={close} />}
      </div>
      <div ref={menuRef} className="cm-float" style={pos ? pos.menu : { left: -9999, top: -9999 }}>
        <MenuView app={app} ctx={ctx} close={close} />
      </div>
    </div>,
    document.body,
  );
}
