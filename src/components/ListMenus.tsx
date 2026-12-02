// Menu thả xuống của nhóm Đoạn văn: Thư viện dấu đầu dòng, Thư viện đánh số, Danh sách nhiều cấp, Thay đổi cấp danh sách.
import { useState, type ReactNode } from 'react';
import type { Editor } from '@tiptap/react';
import { ChevronRight } from 'lucide-react';
import type { AppApi } from '../appTypes';
import { useI18n, useT, type TKey } from '../i18n';
import {
  BULLET_LIBRARY, NUMBER_LIBRARY, MAX_LEVELS, applyFamily, applyListStyle, currentFamily, familyLevels, headingLevels,
  headingNumberingOf, levelLabel, listChain, nearestList, removeList, setHeadingNumbering, setListLevel,
  type HeadingNumbering, type HeadingNumberingAttr, type LevelDef, type MultilevelKind,
} from '../editor/lists';

const keep = (e: { preventDefault(): void }) => e.preventDefault();

export function headingWords(lang: string) {
  return lang === 'vi' ? { article: 'Điều', section: 'Mục', chapter: 'Chương' } : { article: 'Article', section: 'Section', chapter: 'Chapter' };
}

/** Ô trong thư viện. */
function Tile({ selected, title, onClick, className = '', children }: { selected?: boolean; title?: string; onClick: () => void; className?: string; children: ReactNode }) {
  return (
    <button type="button" className={`lg-tile ${className} ${selected ? 'selected' : ''}`} title={title} onMouseDown={keep} onClick={onClick}>
      {children}
    </button>
  );
}
/** Dòng mẫu: nhãn + gạch ngang (có thể kèm chữ xám "Đầu đề 1"). */
const Line = ({ label, indent = 0, note }: { label: string; indent?: number; note?: string }) => (
  <span className="lg-line" style={{ paddingLeft: indent }}>
    <b>{label}</b>
    {note && <em>{note}</em>}
    <i />
  </span>
);
/** Mẫu 3 cấp của một họ danh sách. */
const FamilySample = ({ levels }: { levels: LevelDef[] }) => (
  <>
    {levels.slice(0, 3).map((d, i) => (
      <Line key={i} label={levelLabel(d, Array(i + 1).fill(1))} indent={i * 9} />
    ))}
  </>
);

/** Mục menu có menu con mở khi rê chuột (Thay đổi cấp danh sách ▸). */
function SubMenuItem({ icon, label, disabled, children }: { icon?: ReactNode; label: string; disabled?: boolean; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="lg-sub" onMouseEnter={() => !disabled && setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button type="button" className={`lg-item ${open ? 'open' : ''}`} disabled={disabled} onMouseDown={keep} onClick={() => setOpen(true)}>
        <span className="lg-ico">{icon}</span>
        <span className="lg-lbl">{label}</span>
        <ChevronRight size={14} className="lg-arrow" />
      </button>
      {open && <div className="popup lg-submenu">{children(() => setOpen(false))}</div>}
    </div>
  );
}
function Item({ icon, label, disabled, onClick }: { icon?: ReactNode; label: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" className="lg-item" disabled={disabled} onMouseDown={keep} onClick={onClick}>
      <span className="lg-ico">{icon}</span>
      <span className="lg-lbl">{label}</span>
    </button>
  );
}

const ChangeLevelIcon = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.1">
    <path d="M2 5.5h3M2 9h6M2 12.5h3M10 5.5h6M10 12.5h6M3.5 3.8 2 5.5l1.5 1.7M14.5 7.3 16 9l-1.5 1.7M9 9h7" />
  </svg>
);
const SetValueIcon = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
    <text x="1" y="7" fontSize="6" fill="#1f6fd1">1</text>
    <text x="1" y="12" fontSize="6" fill="#1f6fd1">2</text>
    <text x="1" y="17" fontSize="6" fill="#1f6fd1">3</text>
    <path d="M7 5h4M7 10h3M7 15h4" stroke="#555" strokeWidth="1.1" />
    <path d="m11 12 5-5 1.3 1.3-5 5-1.8.5z" fill="#fff" stroke="#555" strokeWidth="1" />
  </svg>
);

/** Menu con "Thay đổi cấp danh sách": 9 cấp với nhãn của họ hiện tại. */
function ChangeLevel({ editor, close }: { editor: Editor; close: () => void }) {
  const fam = currentFamily(editor.state);
  const depth = listChain(editor.state).length - 1;
  if (!fam) return null;
  const base = depth - fam.rel; // độ sâu của danh sách gốc của họ
  return (
    <div className="lg-levels">
      {Array.from({ length: MAX_LEVELS }, (_, l) => {
        const r = Math.max(0, l - base);
        const d = fam.levels[Math.min(r, MAX_LEVELS - 1)];
        return (
          <button
            key={l}
            type="button"
            className={`lg-level ${l === depth ? 'current' : ''}`}
            onMouseDown={keep}
            onClick={() => {
              setListLevel(editor, l);
              close();
            }}
          >
            <span style={{ paddingLeft: l * 10 }}>
              <b>{levelLabel(d, Array(r + 1).fill(1))}</b>
              <i />
            </span>
          </button>
        );
      })}
    </div>
  );
}

// ---------- Dấu đầu dòng ----------
export function BulletMenu({ app, close }: { app: AppApi; close: () => void }) {
  const t = useT();
  const { editor } = app;
  const near = nearestList(editor.state);
  const cur = near?.node.type.name === 'bulletList' ? (near.node.attrs.listStyle ?? 'disc') : null;
  return (
    <div className="lg-menu lg-bullets">
      <div className="lg-title">{t('list.bulletLib')}</div>
      <div className="lg-grid">
        <Tile className="none" selected={!cur} onClick={() => { removeList(editor); close(); }}>
          {t('ml.none')}
        </Tile>
        {BULLET_LIBRARY.map((b) => (
          <Tile key={b.id} selected={cur === b.id} title={b.ch} onClick={() => { applyListStyle(editor, 'bulletList', { listStyle: b.id }); close(); }}>
            <span className="lg-bullet">{b.ch}</span>
          </Tile>
        ))}
      </div>
      <div className="lg-sep" />
      <SubMenuItem icon={<ChangeLevelIcon />} label={t('list.changeLevel')} disabled={!near}>
        {(c) => <ChangeLevel editor={editor} close={() => { c(); close(); }} />}
      </SubMenuItem>
      <Item label={t('list.defineBullet')} onClick={() => { close(); app.openModal({ kind: 'defineBullet' }); }} />
    </div>
  );
}

// ---------- Đánh số ----------
export function NumberingMenu({ app, close }: { app: AppApi; close: () => void }) {
  const t = useT();
  const { editor } = app;
  const near = nearestList(editor.state);
  const ordered = near?.node.type.name === 'orderedList';
  const cur = ordered && !near.node.attrs.levels && !near.node.attrs.multilevel ? (near.node.attrs.listStyle ?? 'decimal') : null;
  return (
    <div className="lg-menu lg-numbers">
      <div className="lg-title">{t('list.numberLib')}</div>
      <div className="lg-grid">
        <Tile className="none" selected={!ordered} onClick={() => { removeList(editor); close(); }}>
          {t('ml.none')}
        </Tile>
        {NUMBER_LIBRARY.map((s) => (
          <Tile key={s.id} selected={cur === s.id} onClick={() => { applyListStyle(editor, 'orderedList', { listStyle: s.id }); close(); }}>
            {s.labels.map((l) => (
              <Line key={l} label={l} />
            ))}
          </Tile>
        ))}
      </div>
      <div className="lg-sep" />
      <SubMenuItem icon={<ChangeLevelIcon />} label={t('list.changeLevel')} disabled={!near}>
        {(c) => <ChangeLevel editor={editor} close={() => { c(); close(); }} />}
      </SubMenuItem>
      <Item label={t('list.defineNumber')} onClick={() => { close(); app.openModal({ kind: 'defineNumber' }); }} />
      <Item icon={<SetValueIcon />} label={t('list.setValue')} disabled={!ordered} onClick={() => { close(); app.openModal({ kind: 'numberingValue' }); }} />
    </div>
  );
}

// ---------- Danh sách nhiều cấp ----------
export function MultilevelMenu({ app, close }: { app: AppApi; close: () => void }) {
  const { t, lang } = useI18n();
  const { editor } = app;
  const fam = currentFamily(editor.state);
  const hn = headingNumberingOf(editor.state.doc);
  const words = headingWords(lang);
  const rootAttrs = fam?.root.node.attrs;
  const curKind: MultilevelKind | null = (rootAttrs?.multilevel as MultilevelKind | null) ?? null;

  const family = (kind: MultilevelKind) => {
    applyFamily(editor, kind === 'symbols' ? 'bulletList' : 'orderedList', { multilevel: kind });
    close();
  };
  const heading = (style: HeadingNumbering) => {
    setHeadingNumbering(editor, { style, ...words });
    // Như Word: đoạn đang đứng (không trong danh sách) trở thành Đầu đề 1.
    const p = editor.state.selection.$from.parent;
    if (p.type.name === 'paragraph' && !nearestList(editor.state)) editor.chain().focus().setNode('heading', { level: 1 }).run();
    close();
  };
  const hName = (l: number) => t(`style.heading${l}` as TKey);
  const headingTile = (style: HeadingNumbering) => {
    const lv = headingLevels({ style, ...words } as HeadingNumberingAttr);
    return (
      <Tile key={style} selected={hn?.style === style} onClick={() => heading(style)} className="ml-heading">
        {lv.map((d, i) => (
          <Line key={i} label={d.text([1, 1, 1])} indent={style === 'outline' || style === 'numbered' ? i * 7 : 0} note={hName(i + 1)} />
        ))}
      </Tile>
    );
  };

  return (
    <div className="lg-menu lg-multi">
      {fam && (
        <>
          <div className="lg-title">{t('ml.current')}</div>
          <div className="lg-grid">
            <Tile onClick={close}>
              <FamilySample levels={familyLevels(fam.type, rootAttrs!)} />
            </Tile>
          </div>
          <div className="lg-sep" />
        </>
      )}
      <div className="lg-title">{t('ml.library')}</div>
      <div className="lg-grid">
        <Tile
          className="none"
          selected={!curKind && !hn}
          onClick={() => {
            if (hn) setHeadingNumbering(editor, null);
            if (fam) removeList(editor);
            close();
          }}
        >
          {t('ml.none')}
        </Tile>
        <Tile selected={curKind === 'paren'} onClick={() => family('paren')}>
          <FamilySample levels={familyLevels('orderedList', { multilevel: 'paren' })} />
        </Tile>
        <Tile selected={curKind === 'legal'} onClick={() => family('legal')}>
          <FamilySample levels={familyLevels('orderedList', { multilevel: 'legal' })} />
        </Tile>
        <Tile selected={curKind === 'symbols'} onClick={() => family('symbols')}>
          <FamilySample levels={familyLevels('bulletList', { multilevel: 'symbols' })} />
        </Tile>
        {(['article', 'numbered', 'outline', 'chapter'] as const).map(headingTile)}
      </div>
      <div className="lg-sep" />
      <SubMenuItem icon={<ChangeLevelIcon />} label={t('list.changeLevel')} disabled={!fam}>
        {(c) => <ChangeLevel editor={editor} close={() => { c(); close(); }} />}
      </SubMenuItem>
      <Item label={t('ml.define')} onClick={() => { close(); app.openModal({ kind: 'defineMultilevel' }); }} />
    </div>
  );
}
