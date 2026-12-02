// Các thành phần giao diện dùng chung: nút Ribbon, nhóm, menu thả xuống, bảng màu, hộp thoại.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, X } from 'lucide-react';
import { useT } from '../i18n';

const keepFocus = (e: { preventDefault(): void }) => e.preventDefault();

interface BtnProps {
  icon?: ReactNode;
  label?: string;
  title?: string;
  active?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  className?: string;
}

/** Nút nhỏ (biểu tượng, có thể kèm chữ). Không lấy focus khỏi trình soạn thảo. */
export function Btn({ icon, label, title, active, disabled, onClick, className = '' }: BtnProps) {
  return (
    <button
      type="button"
      className={`btn ${active ? 'active' : ''} ${label ? 'with-label' : ''} ${className}`}
      title={title ?? label}
      disabled={disabled}
      onMouseDown={keepFocus}
      onClick={onClick}
    >
      {icon}
      {label && <span>{label}</span>}
    </button>
  );
}

/** Nút lớn: biểu tượng trên, chữ dưới. */
export function BigBtn({ icon, label, title, active, disabled, onClick, caret }: BtnProps & { caret?: boolean }) {
  return (
    <button
      type="button"
      className={`big-btn ${active ? 'active' : ''}`}
      title={title ?? label}
      disabled={disabled}
      onMouseDown={keepFocus}
      onClick={onClick}
    >
      <span className="big-icon">{icon}</span>
      <span className="big-label">
        {label}
        {caret && <ChevronDown size={11} />}
      </span>
    </button>
  );
}

export function Group({ label, children, onLauncher, className = '' }: { label: string; children: ReactNode; onLauncher?: () => void; className?: string }) {
  const t = useT();
  return (
    <div className={`group ${className}`}>
      <div className="group-body">{children}</div>
      <div className="group-label">
        {label}
        {onLauncher && (
          <button type="button" className="launcher" title={t('common.options', { name: label })} onMouseDown={keepFocus} onClick={onLauncher}>
            {/* Biểu tượng mở hộp thoại kiểu Word: góc trên-trái + mũi tên chéo chỉ vào góc dưới-phải */}
            <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden shapeRendering="crispEdges">
              <path d="M0.5 5V0.5H5" stroke="currentColor" fill="none" />
              <path d="M2.5 2.5 8.6 8.6" stroke="currentColor" strokeWidth="1.1" fill="none" shapeRendering="geometricPrecision" />
              <path d="M9.5 4.5v5h-5" stroke="currentColor" fill="none" />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
}

export const Row = ({ children }: { children: ReactNode }) => <div className="row">{children}</div>;
export const Col = ({ children }: { children: ReactNode }) => <div className="col">{children}</div>;
export const Sep = () => <span className="sep" />;

/** Khung nổi gắn với một phần tử (vẽ qua portal để không bị Ribbon cắt). */
export function Popup({ anchor, onClose, children, className = '', width }: { anchor: RefObject<HTMLElement | null>; onClose: () => void; children: ReactNode; className?: string; width?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ top: -9999, left: -9999 });

  useLayoutEffect(() => {
    const a = anchor.current?.getBoundingClientRect();
    const el = ref.current;
    if (!a || !el) return;
    let left = a.left;
    let top = a.bottom + 2;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    if (left + w > window.innerWidth - 6) left = Math.max(6, window.innerWidth - w - 6);
    if (top + h > window.innerHeight - 6) top = Math.max(6, a.top - h - 2);
    setPos({ top, left });
  }, [anchor]);

  useEffect(() => {
    const down = (e: MouseEvent) => {
      const t = e.target as Node;
      if (ref.current?.contains(t) || anchor.current?.contains(t)) return;
      onClose();
    };
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key);
    window.addEventListener('blur', onClose);
    return () => {
      document.removeEventListener('mousedown', down);
      document.removeEventListener('keydown', key);
      window.removeEventListener('blur', onClose);
    };
  }, [anchor, onClose]);

  return createPortal(
    <div ref={ref} className={`popup ${className}`} style={width ? { ...pos, width, minWidth: 0 } : pos}>
      {children}
    </div>,
    document.body,
  );
}

/** Menu thả xuống: trigger tự vẽ, nội dung nhận hàm close. */
export function Dropdown({ trigger, children, className }: { trigger: (toggle: () => void, open: boolean) => ReactNode; children: (close: () => void) => ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLSpanElement>(null);
  const close = () => setOpen(false);
  return (
    <span ref={anchor} className="dd-anchor">
      {trigger(() => setOpen((o) => !o), open)}
      {open && (
        <Popup anchor={anchor} onClose={close} className={className}>
          {children(close)}
        </Popup>
      )}
    </span>
  );
}

/** Nút tách đôi: bấm phần chính để áp dụng, bấm mũi tên để mở menu. */
export function SplitBtn({ icon, title, onClick, active, menu, className }: { icon: ReactNode; title: string; onClick: () => void; active?: boolean; menu: (close: () => void) => ReactNode; className?: string }) {
  return (
    <Dropdown
      className={className}
      trigger={(toggle, open) => (
        <span className={`split ${active ? 'active' : ''} ${open ? 'open' : ''}`}>
          <button type="button" className="split-main" title={title} onMouseDown={keepFocus} onClick={onClick}>
            {icon}
          </button>
          <button type="button" className="split-arrow" title={title} onMouseDown={keepFocus} onClick={toggle}>
            <ChevronDown size={10} />
          </button>
        </span>
      )}
    >
      {menu}
    </Dropdown>
  );
}

/** Nút mở menu (biểu tượng + mũi tên). */
export function MenuBtn({ icon, label, title, children, big, className }: { icon: ReactNode; label?: string; title?: string; children: (close: () => void) => ReactNode; big?: boolean; className?: string }) {
  return (
    <Dropdown
      className={className}
      trigger={(toggle, open) =>
        big ? (
          <button type="button" className={`big-btn ${open ? 'active' : ''}`} title={title ?? label} onMouseDown={keepFocus} onClick={toggle}>
            <span className="big-icon">{icon}</span>
            <span className="big-label">
              {label}
              <ChevronDown size={11} />
            </span>
          </button>
        ) : (
          <button type="button" className={`btn menu-btn ${open ? 'active' : ''} ${label ? 'with-label' : ''}`} title={title ?? label} onMouseDown={keepFocus} onClick={toggle}>
            {icon}
            {label && <span>{label}</span>}
            <ChevronDown size={10} />
          </button>
        )
      }
    >
      {children}
    </Dropdown>
  );
}

export function MenuItem({ icon, label, hint, onClick, checked, disabled }: { icon?: ReactNode; label: ReactNode; hint?: string; onClick: () => void; checked?: boolean; disabled?: boolean }) {
  return (
    <button type="button" className={`menu-item ${checked ? 'checked' : ''}`} disabled={disabled} onMouseDown={keepFocus} onClick={onClick}>
      <span className="mi-icon">{icon}</span>
      <span className="mi-label">{label}</span>
      {hint && <span className="mi-hint">{hint}</span>}
    </button>
  );
}
export const MenuSep = () => <div className="menu-sep" />;
export const MenuTitle = ({ children }: { children: ReactNode }) => <div className="menu-title">{children}</div>;

// ---------- Bảng màu ----------
const THEME = ['#ffffff', '#000000', '#e7e6e6', '#44546a', '#4472c4', '#ed7d31', '#a5a5a5', '#ffc000', '#5b9bd5', '#70ad47'];
const STANDARD = ['#c00000', '#ff0000', '#ffc000', '#ffff00', '#92d050', '#00b050', '#00b0f0', '#0070c0', '#002060', '#7030a0'];

function mix(hex: string, target: number, amount: number) {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (target - v) * amount));
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
}
const SHADES = [
  (c: string) => mix(c, 255, 0.8),
  (c: string) => mix(c, 255, 0.6),
  (c: string) => mix(c, 255, 0.4),
  (c: string) => mix(c, 0, 0.25),
  (c: string) => mix(c, 0, 0.5),
];

export function ColorPalette({ onPick, noneLabel, simple }: { onPick: (c: string | null) => void; noneLabel?: string; simple?: string[] }) {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const swatch = (c: string) => <button key={c} type="button" className="swatch" title={c} style={{ background: c }} onMouseDown={keepFocus} onClick={() => onPick(c)} />;
  return (
    <div className="palette">
      <button type="button" className="palette-none" onMouseDown={keepFocus} onClick={() => onPick(null)}>
        <span className="swatch" style={{ background: 'linear-gradient(135deg,#fff 45%,#d33 46%,#d33 54%,#fff 55%)' }} />
        {noneLabel ?? t('color.auto')}
      </button>
      {simple ? (
        <div className="palette-grid">{simple.map(swatch)}</div>
      ) : (
        <>
          <div className="menu-title">{t('color.theme')}</div>
          <div className="palette-grid">{THEME.map(swatch)}</div>
          <div className="palette-grid shades">{SHADES.flatMap((f) => THEME.map((c) => swatch(f(c))))}</div>
          <div className="menu-title">{t('color.standard')}</div>
          <div className="palette-grid">{STANDARD.map(swatch)}</div>
          <button type="button" className="palette-none" onMouseDown={keepFocus} onClick={() => input.current?.click()}>
            <span className="swatch" style={{ background: 'conic-gradient(red,yellow,lime,cyan,blue,magenta,red)' }} />
            {t('color.more')}
          </button>
          <input ref={input} type="color" className="hidden-input" onChange={(e) => onPick(e.target.value)} />
        </>
      )}
    </div>
  );
}

// ---------- Hộp thoại ----------
export function Modal({ title, onClose, children, footer, width = 420 }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; width?: number }) {
  const t = useT();
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [onClose]);
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ width }} role="dialog" aria-label={title}>
        <div className="modal-head">
          <span>{title}</span>
          <button type="button" className="icon-close" onClick={onClose} title={t('common.close')}>
            <X size={16} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

/** Ô số kèm đơn vị và nút tăng/giảm, giống ô "0 cm" / "6 pt" của Word. value = null: để trống. */
export function SpinField({
  value,
  unit,
  step,
  min = -Infinity,
  max = Infinity,
  onChange,
  width = 96,
  disabled,
  title,
}: {
  value: number | null;
  unit: string;
  step: number;
  min?: number;
  max?: number;
  onChange: (v: number) => void;
  width?: number;
  disabled?: boolean;
  title?: string;
}) {
  const show = (v: number | null) => (v == null ? '' : `${Math.round(v * 100) / 100}${unit ? ` ${unit}` : ''}`);
  const [text, setText] = useState(show(value));
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (!editing) setText(show(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, unit, editing]);
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v * 100) / 100));
  const commit = () => {
    setEditing(false);
    const n = parseFloat(text.replace(',', '.'));
    if (Number.isNaN(n)) setText(show(value));
    else onChange(clamp(n));
  };
  const bump = (d: 1 | -1) => {
    // Như Word: làm tròn về bội số của bước rồi cộng/trừ một bước.
    const cur = value ?? 0;
    const snapped = d > 0 ? Math.floor(cur / step + 1e-6) * step + step : Math.ceil(cur / step - 1e-6) * step - step;
    onChange(clamp(snapped));
  };
  return (
    <span className={`spin-field ${disabled ? 'disabled' : ''}`} style={{ width }} title={title}>
      <input
        value={text}
        disabled={disabled}
        onFocus={(e) => {
          setEditing(true);
          e.target.select();
        }}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            commit();
          } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            bump(e.key === 'ArrowUp' ? 1 : -1);
            setEditing(false);
          }
        }}
      />
      <span className="spin-btns">
        <button type="button" tabIndex={-1} disabled={disabled} onMouseDown={keepFocus} onClick={() => bump(1)}>
          <svg width="7" height="4" viewBox="0 0 7 4"><path d="M0 4L3.5 0 7 4z" fill="currentColor" /></svg>
        </button>
        <button type="button" tabIndex={-1} disabled={disabled} onMouseDown={keepFocus} onClick={() => bump(-1)}>
          <svg width="7" height="4" viewBox="0 0 7 4"><path d="M0 0L3.5 4 7 0z" fill="currentColor" /></svg>
        </button>
      </span>
    </span>
  );
}

/** Ô nhập có danh sách gợi ý (dùng cho phông chữ và cỡ chữ). */
export function Combo({ value, options, onCommit, width, title, renderOption, numeric }: { value: string; options: string[]; onCommit: (v: string) => void; width: number; title: string; renderOption?: (o: string) => ReactNode; numeric?: boolean }) {
  const [text, setText] = useState(value);
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState(false);
  const anchor = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) setText(value);
  }, [value, open]);

  const list = filter && !numeric ? options.filter((o) => o.toLowerCase().includes(text.toLowerCase())) : options;
  const commit = (v: string) => {
    setOpen(false);
    setFilter(false);
    if (v.trim()) onCommit(v.trim());
    else setText(value);
  };

  return (
    <div ref={anchor} className="combo" style={{ width }} title={title}>
      <input
        ref={inputRef}
        value={text}
        onFocus={(e) => {
          e.target.select();
          setOpen(true);
        }}
        onChange={(e) => {
          setText(e.target.value);
          setFilter(true);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            commit(text);
          } else if (e.key === 'Escape') {
            setOpen(false);
            setText(value);
            onCommit('');
          }
        }}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
      />
      <button
        type="button"
        className="combo-arrow"
        tabIndex={-1}
        onMouseDown={(e) => {
          e.preventDefault();
          if (open) setOpen(false);
          else inputRef.current?.focus();
        }}
      >
        <ChevronDown size={11} />
      </button>
      {open && list.length > 0 && (
        <Popup anchor={anchor} onClose={() => setOpen(false)} className={`combo-list ${numeric ? 'numeric' : ''}`} width={numeric ? width : undefined}>
          {list.map((o) => (
            <button key={o} type="button" className={`combo-item ${o === value ? 'checked' : ''}`} onMouseDown={(e) => { e.preventDefault(); commit(o); }}>
              {renderOption ? renderOption(o) : o}
            </button>
          ))}
        </Popup>
      )}
    </div>
  );
}
