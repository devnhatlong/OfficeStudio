// Thanh trạng thái: trang, số từ, ngôn ngữ, chế độ xem và thanh trượt thu phóng.
import { BookOpen, Globe, Minus, Plus, SpellCheck } from 'lucide-react';
import type { AppApi } from '../appTypes';
import { fmtNum, useI18n } from '../i18n';
import { LanguageMenu } from './Ribbon';

// Thanh trượt phi tuyến: nửa trái 10–100%, nửa phải 100–500%.
const toSlider = (z: number) => (z <= 1 ? ((z - 0.1) / 0.9) * 50 : 50 + ((z - 1) / 4) * 50);
const fromSlider = (s: number) => (s <= 50 ? 0.1 + (s / 50) * 0.9 : 1 + ((s - 50) / 50) * 4);

export function StatusBar({ app, page, pages }: { app: AppApi; page: number; pages: number }) {
  const { t, lang } = useI18n();
  const words = app.editor.storage.characterCount.words();
  const sel = app.editor.state.selection;
  const selWords = sel.empty ? 0 : app.editor.state.doc.textBetween(sel.from, sel.to, ' ').split(/\s+/).filter(Boolean).length;
  const step = (d: number) => app.setZoom(Math.min(5, Math.max(0.1, Math.round((app.zoom + d) * 10) / 10)));

  return (
    <footer className="statusbar">
      <button type="button" className="sb-item" onClick={() => app.openModal({ kind: 'wordcount' })}>
        {t('sb.page', { p: page, n: pages })}
      </button>
      <button type="button" className="sb-item" onClick={() => app.openModal({ kind: 'wordcount' })}>
        {selWords ? `${fmtNum(lang, selWords)} / ` : ''}
        {t('sb.words', { n: fmtNum(lang, words) })}
      </button>
      <span className="sb-lang">
        <LanguageMenu />
      </span>
      <button type="button" className={`sb-item sb-spell ${app.spellcheck ? '' : 'off'}`} title={t('sb.spellTip')} onClick={() => app.setSpellcheck(!app.spellcheck)}>
        <SpellCheck size={14} /> {app.spellcheck ? t('sb.spellOn') : t('sb.spellOff')}
      </button>
      <span className="flex" />
      <button type="button" className={`sb-icon ${app.viewMode === 'print' ? 'active' : ''}`} title={t('printLayout')} onClick={() => app.setViewMode('print')}>
        <BookOpen size={15} />
      </button>
      <button type="button" className={`sb-icon ${app.viewMode === 'web' ? 'active' : ''}`} title={t('webLayout')} onClick={() => app.setViewMode('web')}>
        <Globe size={15} />
      </button>
      <button type="button" className="sb-icon sb-zoom-step" title={t('sb.zoomOut')} onClick={() => step(-0.1)}>
        <Minus size={13} />
      </button>
      <input
        className="zoom-slider"
        type="range"
        min={0}
        max={100}
        step={0.5}
        value={toSlider(app.zoom)}
        onChange={(e) => {
          let z = fromSlider(parseFloat(e.target.value));
          if (Math.abs(z - 1) < 0.04) z = 1;
          app.setZoom(Math.round(z * 100) / 100);
        }}
        title={t('zoom')}
      />
      <button type="button" className="sb-icon sb-zoom-step" title={t('sb.zoomIn')} onClick={() => step(0.1)}>
        <Plus size={13} />
      </button>
      <button type="button" className="sb-item zoom-pct" title={t('sb.zoomDialog')} onClick={() => app.openModal({ kind: 'zoom' })}>
        {Math.round(app.zoom * 100)}%
      </button>
    </footer>
  );
}
