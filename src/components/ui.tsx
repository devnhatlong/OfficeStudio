// Các thành phần giao diện dùng chung: nút Ribbon, nhóm, menu thả xuống, bảng màu, hộp thoại.
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as RKeyboardEvent, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, X } from 'lucide-react';
import { useT } from '../i18n';
import { UNIT_LABEL, UNIT_STEP, cmTo, parseLength, toCm, useOptions, type Unit } from '../lib/options';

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
export function Popup({
  anchor,
  onClose,
  children,
  className = '',
  width,
  cover,
}: {
  anchor: RefObject<HTMLElement | null>;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  width?: number;
  /** Phủ lên đúng phần tử gốc (như bảng Kiểu mở rộng của Word) thay vì mở ngay bên dưới. */
  cover?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ top: -9999, left: -9999 });

  useLayoutEffect(() => {
    const a = anchor.current?.getBoundingClientRect();
    const el = ref.current;
    if (!a || !el) return;
    let left = a.left;
    let top = cover ? a.top : a.bottom + 2;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    if (left + w > window.innerWidth - 6) left = Math.max(6, window.innerWidth - w - 6);
    if (top + h > window.innerHeight - 6) top = Math.max(6, a.top - h - 2);
    setPos({ top, left });
  }, [anchor, cover]);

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

// ---------- Hộp thoại ----------
/** Các hộp thoại đang mở (hộp thoại con mở chồng lên): Esc chỉ đóng cái trên cùng. */
const modalStack: object[] = [];

export function Modal({ title, onClose, children, footer, width = 420 }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; width?: number }) {
  const t = useT();
  const [id] = useState(() => ({}));
  useEffect(() => {
    modalStack.push(id);
    return () => {
      modalStack.splice(modalStack.indexOf(id), 1);
    };
  }, [id]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && modalStack.at(-1) === id) onClose();
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [onClose, id]);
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
  // Ô đo bằng cm hiển thị theo đơn vị trong Tùy chọn (cm / mm / inch / pt); giá trị vẫn lưu bằng cm.
  const opts = useOptions();
  const u: Unit = unit === 'cm' ? opts.units : 'cm';
  const conv = unit === 'cm' && u !== 'cm';
  const label = conv ? UNIT_LABEL[u] : unit;
  const digits = u === 'mm' || u === 'pt' ? 10 : 100;
  const show = (v: number | null) => {
    if (v == null) return '';
    const n = Math.round((conv ? cmTo(v, u) : v) * digits) / digits;
    return `${n}${label ? (label === '"' ? label : ` ${label}`) : ''}`;
  };
  const [text, setText] = useState(show(value));
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (!editing) setText(show(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, unit, editing, u]);
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v * (conv ? 10000 : 100)) / (conv ? 10000 : 100)));
  const commit = () => {
    setEditing(false);
    const n = unit === 'cm' ? parseLength(text, u) : parseFloat(text.replace(',', '.'));
    if (n == null || Number.isNaN(n)) setText(show(value));
    else onChange(clamp(n));
  };
  const bump = (d: 1 | -1) => {
    // Như Word: làm tròn về bội số của bước rồi cộng/trừ một bước (theo đơn vị đang hiển thị).
    const s = conv ? UNIT_STEP[u] : step;
    const cur = conv ? cmTo(value ?? 0, u) : (value ?? 0);
    const snapped = d > 0 ? Math.floor(cur / s + 1e-6) * s + s : Math.ceil(cur / s - 1e-6) * s - s;
    onChange(clamp(conv ? toCm(snapped, u) : snapped));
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

/** Cuộn danh sách để mục đang chọn hiện ra (lần mở đầu: đặt giữa danh sách). */
function scrollToActive(box: HTMLElement | null) {
  const el = box?.querySelector<HTMLElement>('.sel-item.active');
  if (!box || !el) return;
  const top = el.offsetTop - box.offsetTop;
  if (top < box.scrollTop) box.scrollTop = top;
  else if (top + el.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = top - (box.clientHeight - el.offsetHeight) / 2;
}

export interface SelectOption<T> {
  value: T;
  label: ReactNode;
  disabled?: boolean;
}

/**
 * Ô chọn (dropdown) dùng chung cho mọi hộp thoại — thay cho <select> để đồng bộ giao diện.
 * Bàn phím như ô chọn của Windows: ↑/↓ đổi giá trị, Alt+↓ / Enter / Space mở danh sách, gõ chữ để nhảy tới mục.
 */
export function Select<T extends string | number>({
  value,
  options,
  onChange,
  disabled,
  width,
  title,
  className = '',
  placeholder,
  'aria-label': ariaLabel,
}: {
  value: T | null | undefined;
  options: SelectOption<T>[];
  onChange: (v: T) => void;
  disabled?: boolean;
  width?: number | string;
  title?: string;
  className?: string;
  placeholder?: ReactNode;
  'aria-label'?: string;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const anchor = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const typed = useRef({ s: '', t: 0 });
  const idx = options.findIndex((o) => o.value === value);
  const cur = idx >= 0 ? options[idx] : null;

  const enabled = (i: number) => i >= 0 && i < options.length && !options[i].disabled;
  const step = (from: number, d: 1 | -1) => {
    for (let i = from + d; i >= 0 && i < options.length; i += d) if (enabled(i)) return i;
    return from;
  };
  const pick = (i: number) => {
    if (!enabled(i)) return;
    setOpen(false);
    if (options[i].value !== value) onChange(options[i].value);
    anchor.current?.focus();
  };
  const openList = () => {
    if (disabled) return;
    setActive(idx >= 0 ? idx : step(-1, 1));
    setOpen(true);
  };
  /** Gõ chữ: nhảy tới mục bắt đầu bằng chuỗi vừa gõ. */
  const typeAhead = (ch: string, from: number) => {
    const now = Date.now();
    typed.current = { s: now - typed.current.t < 700 ? typed.current.s + ch.toLowerCase() : ch.toLowerCase(), t: now };
    const text = (o: SelectOption<T>) => (typeof o.label === 'string' ? o.label : String(o.value)).toLowerCase();
    const n = options.length;
    for (let k = 1; k <= n; k++) {
      const i = (from + (typed.current.s.length > 1 ? 0 : 1) + k - 1 + n) % n;
      if (enabled(i) && text(options[i]).startsWith(typed.current.s)) return i;
    }
    return -1;
  };

  useEffect(() => {
    if (open) scrollToActive(listRef.current);
  }, [open, active]);

  const onKey = (e: RKeyboardEvent) => {
    if (disabled) return;
    if (!open) {
      if ((e.altKey && e.key === 'ArrowDown') || e.key === 'Enter' || e.key === ' ' || e.key === 'F4') {
        e.preventDefault();
        openList();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const i = idx < 0 ? step(-1, 1) : step(idx, e.key === 'ArrowDown' ? 1 : -1);
        if (enabled(i) && i !== idx) onChange(options[i].value);
      } else if (e.key === 'Home' || e.key === 'End') {
        e.preventDefault();
        const i = e.key === 'Home' ? step(-1, 1) : step(options.length, -1);
        if (enabled(i) && i !== idx) onChange(options[i].value);
      } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
        const i = typeAhead(e.key, idx);
        if (i >= 0 && i !== idx) onChange(options[i].value);
      }
      return;
    }
    // Danh sách đang mở.
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation(); // không đóng luôn hộp thoại
      setOpen(false);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => step(a, e.key === 'ArrowDown' ? 1 : -1));
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      setActive(e.key === 'Home' ? step(-1, 1) : step(options.length, -1));
    } else if (e.key === 'Enter' || e.key === ' ' || e.key === 'Tab') {
      if (e.key !== 'Tab') e.preventDefault();
      pick(active);
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
      const i = typeAhead(e.key, active);
      if (i >= 0) setActive(i);
    }
  };

  return (
    <>
      <button
        ref={anchor}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-label={ariaLabel}
        className={`sel ${open ? 'open' : ''} ${className}`}
        style={width !== undefined ? { width } : undefined}
        title={title}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={onKey}
      >
        <span className="sel-text">{cur ? cur.label : placeholder ?? ''}</span>
        <svg className="sel-chev" width="10" height="6" viewBox="0 0 10 6" aria-hidden>
          <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.3" />
        </svg>
      </button>
      {open && (
        <Popup anchor={anchor} onClose={() => setOpen(false)} className="sel-list" width={Math.max(anchor.current?.offsetWidth ?? 0, 60)}>
          <div ref={listRef} role="listbox" className="sel-scroll">
            {options.map((o, i) => (
              <div
                key={String(o.value)}
                role="option"
                aria-selected={i === idx}
                className={`sel-item ${i === idx ? 'checked' : ''} ${i === active ? 'active' : ''} ${o.disabled ? 'disabled' : ''}`}
                onMouseEnter={() => !o.disabled && setActive(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(i)}
              >
                {o.label}
              </div>
            ))}
          </div>
        </Popup>
      )}
    </>
  );
}

/**
 * Ô nhập có danh sách gợi ý (phông chữ, cỡ chữ) — cùng giao diện với Select: mũi tên, khoảng đệm và danh sách xổ xuống.
 * Gõ để lọc, ↑/↓ chọn trong danh sách, Enter áp dụng, Esc huỷ, Alt+↓ / F4 mở danh sách.
 */
export function Combo({ value, options, onCommit, width, title, renderOption, numeric, name }: { value: string; options: string[]; onCommit: (v: string) => void; width: number | string; title: string; renderOption?: (o: string) => ReactNode; numeric?: boolean; name?: string }) {
  const [text, setText] = useState(value);
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState(false);
  const [active, setActive] = useState(-1);
  const anchor = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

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
  const openList = () => {
    setActive(Math.max(0, list.indexOf(value)));
    setOpen(true);
  };

  useEffect(() => {
    if (open) scrollToActive(listRef.current);
  }, [open, active]);

  return (
    <div ref={anchor} className={`combo ${open ? 'open' : ''}`} style={{ width }} title={title} data-combo={name}>
      <input
        ref={inputRef}
        value={text}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          setText(e.target.value);
          setFilter(true);
          setOpen(true);
          setActive(0);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'F4') {
            e.preventDefault();
            if (!open || e.key === 'F4' || e.altKey) return open && e.key === 'F4' ? setOpen(false) : openList();
            const n = Math.min(list.length - 1, Math.max(0, active + (e.key === 'ArrowDown' ? 1 : -1)));
            setActive(n);
            if (list[n]) setText(list[n]);
          } else if (e.key === 'Enter') {
            e.preventDefault();
            commit(open && active >= 0 && list[active] && filter ? list[active] : text);
          } else if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation(); // không đóng luôn hộp thoại
            if (open) {
              setOpen(false);
              setText(value);
            } else {
              setText(value);
              onCommit('');
            }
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
          else {
            inputRef.current?.focus();
            openList();
          }
        }}
      >
        <svg className="sel-chev" width="10" height="6" viewBox="0 0 10 6" aria-hidden>
          <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.3" />
        </svg>
      </button>
      {open && list.length > 0 && (
        <Popup
          anchor={anchor}
          onClose={() => setOpen(false)}
          className="sel-list"
          width={Math.max(anchor.current?.offsetWidth ?? 0, numeric ? 0 : 230)}
        >
          <div ref={listRef} role="listbox" className={`sel-scroll ${numeric ? '' : 'tall'}`}>
            {list.map((o, i) => (
              <div
                key={o}
                role="option"
                aria-selected={o === value}
                className={`sel-item ${o === value ? 'checked' : ''} ${i === active ? 'active' : ''}`}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  commit(o);
                }}
              >
                {renderOption ? renderOption(o) : o}
              </div>
            ))}
          </div>
        </Popup>
      )}
    </div>
  );
}