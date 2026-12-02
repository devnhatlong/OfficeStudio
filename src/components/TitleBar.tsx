// Thanh tiêu đề tuỳ biến (nút thu nhỏ/phóng to/đóng là của Windows, vẽ đè bên phải).
import { Redo2, Save, Search, Undo2 } from 'lucide-react';
import type { AppApi } from '../appTypes';
import { useT } from '../i18n';

export function AppLogo({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <rect x="2" y="2" width="20" height="20" rx="5" fill="#0f6e63" />
      <path d="M7 7.5h10M7 11h10M7 14.5h6.5" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="16.8" cy="16.6" r="2.2" fill="#7fe0c8" />
    </svg>
  );
}

export function TitleBar({ app, title, dirty, onSearch }: { app: AppApi; title: string; dirty: boolean; onSearch: (term: string) => void }) {
  const { editor } = app;
  const t = useT();
  return (
    <header className="titlebar">
      <div className="tb-left">
        <AppLogo />
        <span className="tb-app">Writer</span>
        {app.showQAT && (
          <>
        <span className="tb-divider" />
        <button type="button" className="qa" title={t('tb.save')} onMouseDown={(e) => e.preventDefault()} onClick={() => app.save()}>
          <Save size={16} />
        </button>
        <button type="button" className="qa" title={t('tb.undo')} disabled={!editor.can().undo()} onMouseDown={(e) => e.preventDefault()} onClick={() => editor.chain().focus().undo().run()}>
          <Undo2 size={16} />
        </button>
        <button type="button" className="qa" title={t('tb.redo')} disabled={!editor.can().redo()} onMouseDown={(e) => e.preventDefault()} onClick={() => editor.chain().focus().redo().run()}>
          <Redo2 size={16} />
        </button>
          </>
        )}
        <span className="tb-title" title={title}>
          {title}
          {dirty && <span className="tb-dirty" title={t('tb.unsaved')}> •</span>}
        </span>
      </div>
      <label className="tb-search">
        <Search size={14} />
        <input
          placeholder={t('tb.search')}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              onSearch((e.target as HTMLInputElement).value);
              (e.target as HTMLInputElement).value = '';
            }
          }}
        />
      </label>
      <div className="tb-right" />
    </header>
  );
}
