// Bảng màu dùng chung kiểu Word: công tắc "Chỉ màu tương phản cao", Tự động / Không màu,
// Màu chủ đề (10 màu + 5 sắc độ xếp theo cột), Màu chuẩn, Màu gần đây, Màu khác..., Chuyển màu ▸.
import { useState, type MouseEvent as RMouseEvent, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { useT, type TKey } from '../i18n';
import { Dropdown } from './ui';

const keep = (e: { preventDefault(): void }) => e.preventDefault();

// ---------- Màu ----------
export const THEME_COLORS = ['#ffffff', '#000000', '#e7e6e6', '#44546a', '#4472c4', '#ed7d31', '#a5a5a5', '#ffc000', '#5b9bd5', '#70ad47'];
export const STANDARD_COLORS = ['#c00000', '#ff0000', '#ffc000', '#ffff00', '#92d050', '#00b050', '#00b0f0', '#0070c0', '#002060', '#7030a0'];

function toHsl(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}
function fromHsl(h: number, s: number, l: number) {
  const f = (p: number, q: number, t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  let r = l, g = l, b = l;
  if (s) {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = f(p, q, h + 1 / 3); g = f(p, q, h); b = f(p, q, h - 1 / 3);
  }
  return '#' + [r, g, b].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
}
/** Sáng hơn (amount > 0) hoặc tối hơn (amount < 0) theo độ sáng HSL — cách Word tính sắc độ. */
export function tint(hex: string, amount: number) {
  const [h, s, l] = toHsl(hex);
  return fromHsl(h, s, amount > 0 ? l + (1 - l) * amount : l * (1 + amount));
}
/** 5 sắc độ của một màu chủ đề, giống thứ tự trong Word. */
function shadesOf(hex: string): number[] {
  const l = toHsl(hex)[2];
  if (l >= 0.99) return [-0.05, -0.15, -0.25, -0.35, -0.5]; // trắng
  if (l <= 0.01) return [0.5, 0.35, 0.25, 0.15, 0.05]; // đen
  if (l > 0.8) return [-0.1, -0.25, -0.5, -0.75, -0.9]; // rất sáng
  if (l < 0.2) return [0.9, 0.75, 0.5, 0.25, 0.1]; // rất tối
  return [0.8, 0.6, 0.4, -0.25, -0.5];
}

function luminance(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
}
/** Tỉ lệ tương phản WCAG giữa hai màu. */
export function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

/** Các kiểu chuyển màu (sáng / tối) dựa trên một màu gốc. */
const DIRS = ['135deg', '180deg', '225deg', '90deg', '270deg', '0deg', '45deg', '315deg'];
export function gradientsOf(base: string, dark: boolean) {
  const a = dark ? base : tint(base, 0.6);
  const b = dark ? tint(base, -0.5) : base;
  return DIRS.map((d) => `linear-gradient(${d}, ${a}, ${b})`);
}

// ---------- Màu gần đây ----------
const RECENT_KEY = 'officestudio.recentColors';
const loadRecent = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, 10) : [];
  } catch {
    return [];
  }
};
const pushRecent = (c: string) => localStorage.setItem(RECENT_KEY, JSON.stringify([c, ...loadRecent().filter((x) => x !== c)].slice(0, 10)));

const HC_KEY = 'officestudio.colorHC';

export interface ColorPickerProps {
  onPick: (color: string | null) => void;
  /** Màu đang dùng: ô tương ứng được đánh dấu. */
  current?: string | null;
  /** 'auto' = dòng "Tự động" (ô đen) — màu chữ; 'none' = dòng "Không màu" — tô nền. */
  empty?: 'auto' | 'none';
  /** Hiện công tắc "Chỉ màu tương phản cao" (lọc màu đọc được trên nền trắng). */
  highContrast?: boolean;
  /** Hiện mục "Chuyển màu ▸" (chỉ màu chữ); gradient = null là bỏ chuyển màu. */
  onGradient?: (gradient: string | null) => void;
  /** Rê chuột lên một màu (xem trước trực tiếp); undefined = rời khỏi ô màu. */
  onHover?: (color: string | null | undefined) => void;
}

export function ColorPicker({ onPick, current, empty = 'auto', highContrast, onGradient, onHover }: ColorPickerProps) {
  const t = useT();
  const [more, setMore] = useState(false);
  const [hc, setHc] = useState(() => !!highContrast && localStorage.getItem(HC_KEY) === '1');
  const [recent] = useState(loadRecent);
  const [grad, setGrad] = useState(false);
  const cur = current?.toLowerCase();
  // Màu chữ cần tương phản với nền trắng; màu nền cần tương phản với chữ đen.
  const readable = (c: string) => contrast(c, empty === 'auto' ? '#ffffff' : '#000000') >= 4.5;

  const swatch = (c: string, title: string, cls = '') => {
    const hidden = hc && !readable(c);
    return (
      <button
        key={c + title}
        type="button"
        className={`cp-swatch ${cls} ${cur === c ? 'current' : ''} ${hidden ? 'hidden' : ''}`}
        style={{ background: c }}
        title={title}
        aria-label={title}
        disabled={hidden}
        onMouseDown={keep}
        onClick={() => onPick(c)}
        onMouseEnter={() => onHover?.(c)}
        onMouseLeave={() => onHover?.(undefined)}
      />
    );
  };
  const pct = (a: number) => t(a > 0 ? 'cp.lighter' : 'cp.darker', { v: Math.round(Math.abs(a) * 100) });
  const themeName = (i: number) => t(`cp.t${i}` as TKey);

  if (more)
    return (
      <MoreColors
        initial={cur && /^#[0-9a-f]{6}$/.test(cur) ? cur : '#4472c4'}
        onCancel={() => setMore(false)}
        onOk={(c) => {
          pushRecent(c);
          onPick(c);
        }}
      />
    );

  return (
    <div className="cp" onMouseLeave={() => setGrad(false)}>
      {highContrast && (
        <div className="cp-hc">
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
      )}
      <button type="button" className={`cp-row cp-empty ${current === null ? 'current' : ''}`} onMouseDown={keep} onClick={() => onPick(null)} onMouseEnter={() => { setGrad(false); onHover?.(null); }} onMouseLeave={() => onHover?.(undefined)}>
        <span className={`cp-box ${empty}`} />
        {t(empty === 'auto' ? 'color.auto' : 'color.none')}
      </button>

      <div className="cp-sec" onMouseEnter={() => setGrad(false)}>
        <div className="cp-title">{t('color.theme')}</div>
        <div className="cp-grid">{THEME_COLORS.map((c, i) => swatch(c, themeName(i)))}</div>
        <div className="cp-grid cp-shades">
          {THEME_COLORS.map((c, i) => (
            <div key={c} className="cp-col">
              {shadesOf(c).map((a) => swatch(tint(c, a), `${themeName(i)}, ${pct(a)}`))}
            </div>
          ))}
        </div>
      </div>

      <div className="cp-sec" onMouseEnter={() => setGrad(false)}>
        <div className="cp-title">{t('color.standard')}</div>
        <div className="cp-grid">{STANDARD_COLORS.map((c, i) => swatch(c, t(`cp.s${i}` as TKey)))}</div>
      </div>

      {recent.length > 0 && (
        <div className="cp-sec" onMouseEnter={() => setGrad(false)}>
          <div className="cp-title">{t('cp.recent')}</div>
          <div className="cp-grid">{recent.map((c) => swatch(c, c.toUpperCase()))}</div>
        </div>
      )}

      <div className="cp-foot">
        <button type="button" className="cp-row" onMouseDown={keep} onClick={() => setMore(true)} onMouseEnter={() => setGrad(false)}>
          <PaletteGlyph />
          {t('color.more')}
        </button>
        {onGradient && (
          <div className="cp-sub-wrap" onMouseEnter={() => setGrad(true)}>
            <button type="button" className={`cp-row ${grad ? 'open' : ''}`} onMouseDown={keep} onClick={() => setGrad(true)}>
              <span className="cp-box gradient" />
              {t('cp.gradient')}
              <ChevronRight size={14} className="cp-arrow" />
            </button>
            {grad && <GradientMenu base={cur && /^#[0-9a-f]{6}$/.test(cur) ? cur : '#4472c4'} onGradient={onGradient} />}
          </div>
        )}
      </div>
    </div>
  );
}

function GradientMenu({ base, onGradient }: { base: string; onGradient: (g: string | null) => void }) {
  const t = useT();
  const cell = (g: string, i: number) => (
    <button key={i} type="button" className="cp-grad" title={t('cp.gradient')} onMouseDown={keep} onClick={() => onGradient(g)}>
      <span style={{ backgroundImage: g }}>A</span>
    </button>
  );
  return (
    <div className="popup cp-submenu">
      <button type="button" className="cp-row" onMouseDown={keep} onClick={() => onGradient(null)}>
        {t('cp.noGradient')}
      </button>
      <div className="cp-title">{t('cp.light')}</div>
      <div className="cp-grads">{gradientsOf(base, false).map(cell)}</div>
      <div className="cp-title">{t('cp.dark')}</div>
      <div className="cp-grads">{gradientsOf(base, true).map(cell)}</div>
    </div>
  );
}

function toHsv(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  const h = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, max ? d / max : 0, max];
}
function fromHsv(h: number, s: number, v: number) {
  const f = (k: number) => {
    const x = (k + h * 6) % 6;
    return v - v * s * Math.max(0, Math.min(x, 4 - x, 1));
  };
  return '#' + [f(5), f(3), f(1)].map((c) => Math.round(c * 255).toString(16).padStart(2, '0')).join('');
}

/** "Màu khác...": chọn màu tuỳ ý (ô bão hoà/độ sáng, thanh sắc độ, mã hex, RGB). */
function MoreColors({ initial, onOk, onCancel }: { initial: string; onOk: (c: string) => void; onCancel: () => void }) {
  const t = useT();
  const [hsv, setHsv] = useState(() => toHsv(initial));
  const color = fromHsv(...hsv);
  const [hex, setHex] = useState(color.slice(1).toUpperCase());
  const set = (h: number, s: number, v: number) => {
    setHsv([h, s, v]);
    setHex(fromHsv(h, s, v).slice(1).toUpperCase());
  };
  const drag = (fn: (x: number, y: number) => void) => (e: RMouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    const el = e.currentTarget.getBoundingClientRect();
    const at = (ev: { clientX: number; clientY: number }) =>
      fn(Math.min(1, Math.max(0, (ev.clientX - el.left) / el.width)), Math.min(1, Math.max(0, (ev.clientY - el.top) / el.height)));
    at(e);
    const up = () => {
      window.removeEventListener('mousemove', at);
      window.removeEventListener('mouseup', up);
    };
    window.addEventListener('mousemove', at);
    window.addEventListener('mouseup', up);
  };
  const rgb = [0, 8, 16].map((sh) => (parseInt(color.slice(1), 16) >> (16 - sh)) & 255);
  const setRgb = (i: number, v: number) => {
    const c = [...rgb];
    c[i] = Math.max(0, Math.min(255, v || 0));
    const h = '#' + c.map((x) => x.toString(16).padStart(2, '0')).join('');
    setHsv(toHsv(h));
    setHex(h.slice(1).toUpperCase());
  };
  return (
    <div className="cp cp-more">
      <div className="cp-title">{t('cp.custom')}</div>
      <div className="cp-more-body">
        <div className="cp-sv" style={{ background: fromHsv(hsv[0], 1, 1) }} onMouseDown={drag((x, y) => set(hsv[0], x, 1 - y))}>
          <span style={{ left: `${hsv[1] * 100}%`, top: `${(1 - hsv[2]) * 100}%` }} />
        </div>
        <div className="cp-hue" onMouseDown={drag((_, y) => set(Math.min(0.999, y), hsv[1], hsv[2]))}>
          <span style={{ top: `${hsv[0] * 100}%` }} />
        </div>
      </div>
      <div className="cp-more-fields">
        <label>
          Hex
          <input
            value={hex}
            maxLength={6}
            onChange={(e) => {
              const v = e.target.value.replace(/[^0-9a-f]/gi, '').toUpperCase();
              setHex(v);
              if (v.length === 6) setHsv(toHsv('#' + v.toLowerCase()));
            }}
          />
        </label>
        {['R', 'G', 'B'].map((n, i) => (
          <label key={n}>
            {n}
            <input type="number" min={0} max={255} value={rgb[i]} onChange={(e) => setRgb(i, parseInt(e.target.value, 10))} />
          </label>
        ))}
      </div>
      <div className="cp-more-preview">
        <span>{t('cp.new')}</span>
        <div>
          <i style={{ background: color }} />
          <i style={{ background: initial }} />
        </div>
        <span>{t('cp.currentColor')}</span>
      </div>
      <div className="cp-more-btns">
        <button type="button" className="btn-primary" onMouseDown={keep} onClick={() => onOk(color)}>
          {t('common.ok')}
        </button>
        <button type="button" className="btn-secondary" onMouseDown={keep} onClick={onCancel}>
          {t('common.cancel')}
        </button>
      </div>
    </div>
  );
}

/** Bảng pha màu nhỏ cho mục "Màu khác...". */
const PaletteGlyph = () => (
  <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden className="cp-glyph">
    <path d="M10 2.5c-4.4 0-7.5 3.1-7.5 7 0 3.9 3.2 7.5 6.9 7.5 1.3 0 1.8-.8 1.5-1.8-.3-1-.1-2 1.3-2h2.2c2 0 3.1-1.3 3.1-3.3 0-4-3.4-7.4-7.5-7.4Z" fill="#fff" stroke="#444" strokeWidth="1.1" />
    <circle cx="6" cy="9.5" r="1.3" fill="#e03b3b" />
    <circle cx="8" cy="6" r="1.3" fill="#f2b632" />
    <circle cx="12" cy="5.6" r="1.3" fill="#3fae4a" />
    <circle cx="14.6" cy="8.4" r="1.3" fill="#2f7ad8" />
    <circle cx="6.8" cy="13" r="1.3" fill="#8a4fc9" />
  </svg>
);

/** Nút mở bảng màu trong hộp thoại (ô màu + mũi tên), thay cho input type=color. */
export function ColorButton({ value, onChange, empty = 'auto', label, disabled }: { value: string | null; onChange: (c: string | null) => void; empty?: 'auto' | 'none'; label?: ReactNode; disabled?: boolean }) {
  const t = useT();
  return (
    <Dropdown
      className="cp-popup"
      trigger={(toggle, open) => (
        <button type="button" className={`cp-button ${open ? 'open' : ''}`} disabled={disabled} onClick={toggle}>
          <span className="cp-button-sw" style={{ background: value ?? (empty === 'auto' ? '#000' : 'transparent') }} />
          <span className="cp-button-lbl">{label ?? (value ? value.toUpperCase() : t(empty === 'auto' ? 'color.auto' : 'color.none'))}</span>
          <svg className="sel-chev" width="10" height="6" viewBox="0 0 10 6" aria-hidden>
            <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.3" />
          </svg>
        </button>
      )}
    >
      {(close) => (
        <ColorPicker
          current={value}
          empty={empty}
          onPick={(c) => {
            onChange(c);
            close();
          }}
        />
      )}
    </Dropdown>
  );
}
