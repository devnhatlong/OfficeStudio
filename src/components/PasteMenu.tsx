// Menu Dán kiểu Word: "Tùy chọn Dán" (biểu tượng) + Dán Đặc biệt... + Đặt Dán Mặc định...
// cùng hai hộp thoại tương ứng.
import { useEffect, useState } from 'react';
import type { Editor } from '@tiptap/react';
import type { AppApi } from '../appTypes';
import { Modal, Select } from './ui';
import { useT, type TKey } from '../i18n';
import { desktop, type ClipboardContent } from '../lib/desktop';
import {
  forceNextPaste, getPasteDefaults, insertPlainText, isInternalHtml, pasteHtml, setPasteDefaults, type PasteMode,
} from '../editor/paste';

/** Biểu tượng bìa kẹp hồ sơ màu cam như Word; phần bên phải đổi theo kiểu dán. */
export function PasteIcon({ variant, size = 28 }: { variant: PasteMode | 'picture' | 'plain'; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden>
      <rect x="3.5" y="4.5" width="15" height="20" rx="1.5" fill="#f2b440" stroke="#b5761b" />
      <rect x="7.5" y="2.5" width="7" height="4" rx="1" fill="#fff" stroke="#6b6b6b" />
      <rect x="11.5" y="10.5" width="13" height="15" fill="#fff" stroke="#3d3d3d" />
      {variant === 'keep' && (
        <>
          <line x1="14" y1="14" x2="22" y2="14" stroke="#3d3d3d" />
          <line x1="14" y1="17" x2="22" y2="17" stroke="#3d3d3d" />
          <line x1="14" y1="20" x2="20" y2="20" stroke="#3d3d3d" />
        </>
      )}
      {variant === 'merge' && (
        <>
          <line x1="14" y1="14" x2="22" y2="14" stroke="#3d3d3d" />
          <path d="M15 23l5-6 2 2-5 6h-2z" fill="#2b88d8" stroke="#1d5f99" strokeWidth="0.8" />
        </>
      )}
      {variant === 'text' && <text x="18" y="22.5" textAnchor="middle" fontSize="11" fontWeight="700" fill="#3d3d3d" fontFamily="Segoe UI, sans-serif">A</text>}
      {variant === 'picture' && (
        <>
          <rect x="13.5" y="13.5" width="9" height="9" fill="#e7f1fb" stroke="#2b88d8" />
          <path d="M14 22l3-4 2 2 1.5-1.5 2 3.5z" fill="#2b88d8" />
        </>
      )}
    </svg>
  );
}

export function useClipboard() {
  const [clip, setClip] = useState<ClipboardContent | null>(null);
  useEffect(() => {
    let alive = true;
    if (desktop?.readClipboard) void desktop.readClipboard().then((c) => alive && setClip(c));
    else setClip({ html: '', text: '', image: null, formats: [] });
    return () => {
      alive = false;
    };
  }, []);
  return clip;
}

/** Nội dung menu khi bấm mũi tên dưới nút Dán. */
export function PasteMenu({ app, close }: { app: AppApi; close: () => void }) {
  const t = useT();
  const clip = useClipboard();
  const { editor } = app;
  const run = (fn: () => void) => () => {
    close();
    fn();
  };
  const nativePaste = (m: PasteMode) => {
    editor.commands.focus();
    forceNextPaste(m);
    desktop?.edit('paste');
  };

  const opts: { id: string; icon: PasteMode | 'picture'; tip: TKey; act: () => void }[] = [];
  if (clip) {
    if (clip.html) {
      opts.push({ id: 'keep', icon: 'keep', tip: 'paste.keep', act: () => nativePaste('keep') });
      opts.push({ id: 'merge', icon: 'merge', tip: 'paste.merge', act: () => pasteHtml(editor, clip.html, clip.text, 'merge') });
    } else if (clip.image) {
      opts.push({ id: 'picture', icon: 'picture', tip: 'paste.picture', act: () => editor.chain().focus().setImage({ src: clip.image! }).run() });
    }
    if (clip.text) opts.push({ id: 'text', icon: 'text', tip: 'paste.text', act: () => insertPlainText(editor, clip.text) });
  }

  return (
    <div className="paste-menu">
      <div className="paste-title">{t('paste.options')}</div>
      <div className="paste-icons">
        {clip === null ? (
          <span className="muted small">…</span>
        ) : opts.length ? (
          opts.map((o) => (
            <button key={o.id} type="button" className="paste-opt" title={t(o.tip)} onMouseDown={(e) => e.preventDefault()} onClick={run(o.act)}>
              <PasteIcon variant={o.icon} size={22} />
            </button>
          ))
        ) : (
          <span className="muted small">{t('paste.empty')}</span>
        )}
      </div>
      <div className="menu-sep" />
      <button type="button" className="paste-link" onMouseDown={(e) => e.preventDefault()} onClick={run(() => app.openModal({ kind: 'pasteSpecial' }))}>
        {t('paste.special')}
      </button>
      <button type="button" className="paste-link" onMouseDown={(e) => e.preventDefault()} onClick={run(() => app.openModal({ kind: 'pasteDefaults' }))}>
        {t('paste.setDefault')}
      </button>
    </div>
  );
}

type AsId = 'html' | 'text' | 'unicode' | 'picture';

/** Hộp thoại Dán Đặc biệt. */
export function PasteSpecialDialog({ editor, close }: { editor: Editor; close: () => void }) {
  const t = useT();
  const clip = useClipboard();
  const options: AsId[] = [];
  if (clip?.html) options.push('html');
  if (clip?.image) options.push('picture');
  if (clip?.text) options.push('text', 'unicode');
  const [as, setAs] = useState<AsId | null>(null);
  const sel = as && options.includes(as) ? as : options[0] ?? null;
  const source = !clip ? '' : clip.html && isInternalHtml(clip.html) ? t('ps2.sourceThis') : clip.html || clip.text || clip.image ? t('ps2.sourceOther') : t('ps2.sourceNone');

  const ok = (which: AsId | null = sel) => {
    if (!clip || !which) return close();
    if (which === 'html') pasteHtml(editor, clip.html, clip.text, 'keep');
    else if (which === 'picture') editor.chain().focus().setImage({ src: clip.image! }).run();
    else insertPlainText(editor, clip.text);
    close();
  };

  return (
    <Modal
      title={t('ps2.title')}
      onClose={close}
      width={520}
      footer={
        <>
          <span className="flex" />
          <button type="button" className="btn-primary" disabled={!sel} onClick={() => ok()}>
            {t('common.ok')}
          </button>
          <button type="button" className="btn-secondary" onClick={close}>
            {t('common.cancel')}
          </button>
        </>
      }
    >
      <div className="psp-source">
        {t('ps2.source')} <b>{source}</b>
      </div>
      <div className="psp-body">
        <div className="psp-radios">
          <label className="radio">
            <input type="radio" checked readOnly /> {t('ps2.paste')}
          </label>
          <label className="radio disabled" title={t('ps2.linkNo')}>
            <input type="radio" disabled /> {t('ps2.pasteLink')}
          </label>
        </div>
        <div className="psp-as">
          <div>{t('ps2.as')}</div>
          <div className="psp-list" role="listbox">
            {options.length === 0 && <div className="muted small psp-empty">{t('paste.empty')}</div>}
            {options.map((o) => (
              <button key={o} type="button" role="option" aria-selected={sel === o} className={sel === o ? 'checked' : ''} onClick={() => setAs(o)} onDoubleClick={() => ok(o)}>
                {t(`ps2.as.${o}` as TKey)}
              </button>
            ))}
          </div>
        </div>
      </div>
      <fieldset className="psp-result">
        <legend>{t('ps2.result')}</legend>
        <div className="psp-result-body">
          {sel && <PasteIcon variant={sel === 'html' ? 'keep' : sel === 'picture' ? 'picture' : 'text'} />}
          <span>{sel ? t(`ps2.desc.${sel}` as TKey) : ''}</span>
        </div>
      </fieldset>
    </Modal>
  );
}

/** Hộp thoại Đặt Dán Mặc định (kiểu dán cho Ctrl+V). */
export function PasteDefaultsDialog({ close }: { close: () => void }) {
  const t = useT();
  const [d, setD] = useState(getPasteDefaults());
  const select = (k: 'within' | 'other') => (
    <Select<PasteMode>
      value={d[k]}
      onChange={(v) => setD({ ...d, [k]: v })}
      options={[
        { value: 'keep', label: t('paste.keep') },
        { value: 'merge', label: t('paste.merge') },
        { value: 'text', label: t('paste.text') },
      ]}
    />
  );
  return (
    <Modal
      title={t('pd2.title')}
      onClose={close}
      width={500}
      footer={
        <>
          <span className="flex" />
          <button type="button" className="btn-primary" onClick={() => { setPasteDefaults(d); close(); }}>
            {t('common.ok')}
          </button>
          <button type="button" className="btn-secondary" onClick={close}>
            {t('common.cancel')}
          </button>
        </>
      }
    >
      <p className="muted small" style={{ margin: 0 }}>{t('pd2.desc')}</p>
      <div className="pd2-grid">
        <label>{t('pd2.within')}</label>
        {select('within')}
        <label>{t('pd2.other')}</label>
        {select('other')}
      </div>
    </Modal>
  );
}
