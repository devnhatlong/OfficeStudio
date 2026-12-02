// Menu "Màu tô sáng văn bản" kiểu Word: công tắc "Chỉ màu tương phản cao", lưới 15 màu, Không màu, Ngừng tô sáng.
import { useState } from 'react';
import { useT, type TKey } from '../i18n';

/** 15 màu tô sáng của Word (theo thứ tự hiển thị). */
export const HIGHLIGHT_COLORS: { id: string; color: string }[] = [
  { id: 'yellow', color: '#ffff00' },
  { id: 'brightGreen', color: '#00ff00' },
  { id: 'turquoise', color: '#00ffff' },
  { id: 'pink', color: '#ff00ff' },
  { id: 'blue', color: '#0000ff' },
  { id: 'red', color: '#ff0000' },
  { id: 'darkBlue', color: '#000080' },
  { id: 'teal', color: '#008080' },
  { id: 'green', color: '#008000' },
  { id: 'violet', color: '#800080' },
  { id: 'darkRed', color: '#800000' },
  { id: 'darkYellow', color: '#808000' },
  { id: 'gray50', color: '#808080' },
  { id: 'gray25', color: '#c0c0c0' },
  { id: 'black', color: '#000000' },
];

/** Độ tương phản (WCAG) giữa màu nền và chữ đen. */
function contrastWithBlack(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const L = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return (L + 0.05) / 0.05;
}
/** Màu đủ tương phản để đọc chữ đen (≥ 4.5:1). */
export const isHighContrast = (hex: string) => contrastWithBlack(hex) >= 4.5;

const HC_KEY = 'officestudio.writer.highlightHC';

export function HighlightMenu({
  current,
  penActive,
  onPick,
  onNone,
  onStop,
}: {
  current: string;
  penActive: boolean;
  onPick: (color: string) => void;
  onNone: () => void;
  onStop: () => void;
}) {
  const t = useT();
  const [hc, setHc] = useState(() => localStorage.getItem(HC_KEY) === '1');
  const colors = hc ? HIGHLIGHT_COLORS.filter((c) => isHighContrast(c.color)) : HIGHLIGHT_COLORS;
  const keep = (e: { preventDefault(): void }) => e.preventDefault();

  return (
    <div className="hl-menu">
      <div className="hl-hc">
        <span>{t('hl.highContrast')}</span>
        <button
          type="button"
          role="switch"
          aria-checked={hc}
          className={`hl-switch ${hc ? 'on' : ''}`}
          onMouseDown={keep}
          onClick={() => {
            localStorage.setItem(HC_KEY, hc ? '0' : '1');
            setHc(!hc);
          }}
        >
          <span className="hl-knob" />
          <span className="hl-state">{hc ? t('hl.on') : t('hl.off')}</span>
        </button>
      </div>
      <div className="hl-grid">
        {colors.map((c) => (
          <button
            key={c.id}
            type="button"
            className={`hl-swatch ${c.color === current ? 'current' : ''}`}
            style={{ background: c.color }}
            title={t(`hl.c.${c.id}` as TKey)}
            aria-label={t(`hl.c.${c.id}` as TKey)}
            onMouseDown={keep}
            onClick={() => onPick(c.color)}
          />
        ))}
      </div>
      <button type="button" className="hl-row" onMouseDown={keep} onClick={onNone}>
        <span className="hl-none-box" />
        {t('hl.none')}
      </button>
      <button type="button" className="hl-row hl-stop" disabled={!penActive} onMouseDown={keep} onClick={onStop}>
        {t('hl.stop')}
      </button>
    </div>
  );
}

/** Màu tô sáng tối: chữ đổi sang trắng để đọc được (như Word). */
export const DARK_HIGHLIGHTS = HIGHLIGHT_COLORS.filter((c) => contrastWithBlack(c.color) < 4.5).map((c) => c.color);
