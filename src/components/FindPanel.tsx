// Khung Tìm & Thay thế nổi ở góc trên bên phải vùng soạn thảo.
import { useEffect, useRef, useState } from 'react';
import type { Editor } from '@tiptap/react';
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, X } from 'lucide-react';
import { searchKey } from '../editor/search';
import { useT } from '../i18n';

export function FindPanel({ editor, mode, initial, onClose, onMode }: { editor: Editor; mode: 'find' | 'replace'; initial: string; onClose: () => void; onMode: (m: 'find' | 'replace') => void }) {
  const t = useT();
  const [term, setTerm] = useState(initial);
  const [replace, setReplace] = useState('');
  const [caseSensitive, setCase] = useState(false);
  const [wholeWord, setWhole] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const state = searchKey.getState(editor.state);
  const count = state?.results.length ?? 0;

  useEffect(() => {
    setTerm(initial);
    input.current?.focus();
    input.current?.select();
  }, [initial, mode]);

  useEffect(() => {
    editor.commands.setSearch({ term, caseSensitive, wholeWord });
  }, [editor, term, caseSensitive, wholeWord]);

  useEffect(() => () => void editor.commands.clearSearch(), [editor]);

  const next = (d: 1 | -1) => editor.commands.gotoMatch(d);

  return (
    <div className="find-panel" onKeyDown={(e) => e.key === 'Escape' && (onClose(), editor.commands.focus())}>
      {/* Một lưới chung cho hai hàng: [mũi tên | ô nhập | nút] → ô Tìm và ô Thay bằng luôn rộng bằng nhau. */}
      <div className="fp-grid">
        <button type="button" className="fp-toggle" title={mode === 'find' ? t('fp.showReplace') : t('fp.hideReplace')} onClick={() => onMode(mode === 'find' ? 'replace' : 'find')}>
          {mode === 'replace' ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </button>
        <input ref={input} value={term} placeholder={t('fp.find')} onChange={(e) => setTerm(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && next(e.shiftKey ? -1 : 1)} />
        <div className="fp-actions">
          <span className="fp-count">{term ? (count ? `${(state?.index ?? -1) + 1}/${count}` : t('fp.notFound')) : ''}</span>
          <button type="button" title={t('fp.prev')} disabled={!count} onClick={() => next(-1)}>
            <ArrowUp size={14} />
          </button>
          <button type="button" title={t('fp.next')} disabled={!count} onClick={() => next(1)}>
            <ArrowDown size={14} />
          </button>
          <button type="button" title={t('fp.close')} onClick={() => { onClose(); editor.commands.focus(); }}>
            <X size={14} />
          </button>
        </div>
        {mode === 'replace' && (
          <>
            <span />
            <input value={replace} placeholder={t('fp.replaceWith')} onChange={(e) => setReplace(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && editor.commands.replaceMatch(replace)} />
            <div className="fp-actions">
              <button type="button" className="fp-text" disabled={!count} onClick={() => editor.commands.replaceMatch(replace)}>
                {t('fp.replace')}
              </button>
              <button type="button" className="fp-text" disabled={!count} onClick={() => editor.commands.replaceAllMatches(replace)}>
                {t('fp.replaceAll')}
              </button>
            </div>
          </>
        )}
      </div>
      <div className="fp-opts">
        <label>
          <input type="checkbox" checked={caseSensitive} onChange={(e) => setCase(e.target.checked)} /> {t('fp.case')}
        </label>
        <label>
          <input type="checkbox" checked={wholeWord} onChange={(e) => setWhole(e.target.checked)} /> {t('fp.whole')}
        </label>
      </div>
    </div>
  );
}
