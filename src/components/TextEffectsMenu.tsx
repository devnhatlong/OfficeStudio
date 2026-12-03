// Nút "Hiệu ứng Văn bản và Kiểu chữ" (chữ A viền xanh) của nhóm Phông chữ, giống Word:
// 15 mẫu hiệu ứng + Viền chữ / Bóng / Phản chiếu / Phát sáng / Kiểu số / Chữ ghép / Bộ kiểu.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { TextSelection } from '@tiptap/pm/state';
import type { Slice } from '@tiptap/pm/model';
import { getOptions } from '../lib/options';
import type { Editor } from '@tiptap/react';
import { Check, ChevronRight } from 'lucide-react';
import { useT, type TKey } from '../i18n';
import { ColorPicker } from './ColorPicker';
import { applyFxPatch, fxCss, fxOf, reactStyle, type FontFx, type Ligatures, type NumForms, type NumSpacing } from '../editor/fontFx';

const keep = (e: { preventDefault(): void }) => e.preventDefault();

// ---------- Mẫu hiệu ứng (như bộ 15 mẫu của Word) ----------
interface Preset {
  name: string;
  color?: string;
  gradient?: string;
  fx: Pick<FontFx, 'ol' | 'sh' | 'gl' | 'rf'>;
}
const SOFT = 'rgba(0,0,0,0.35)';
export const TEXT_PRESETS: Preset[] = [
  { name: 'Fill: Black, Text color 1; Shadow', color: '#000000', fx: { sh: { x: 1.5, y: 1.5, b: 1.5, c: SOFT } } },
  { name: 'Fill: Blue, Accent color 1; Shadow', color: '#4472c4', fx: { sh: { x: 1.5, y: 1.5, b: 1.5, c: SOFT } } },
  { name: 'Fill: Orange, Accent color 2; Outline: Orange, Accent color 2', color: '#f8cbad', fx: { ol: { c: '#ed7d31', w: 0.75 } } },
  { name: 'Fill: White; Outline: Blue, Accent color 1; Shadow', color: '#ffffff', fx: { ol: { c: '#5b9bd5', w: 0.75 }, sh: { x: 1, y: 1.5, b: 2, c: 'rgba(0,0,0,0.25)' } } },
  { name: 'Fill: Gold, Accent color 4; Soft Bevel', gradient: 'linear-gradient(180deg, #ffe699 0%, #ffc000 55%, #bf9000 100%)', fx: { ol: { c: '#bf9000', w: 0.25 }, sh: { x: 0.75, y: 0.75, b: 1, c: 'rgba(0,0,0,0.3)' } } },
  { name: 'Gradient Fill: Gray', gradient: 'linear-gradient(180deg, #d0d0d0 0%, #808080 100%)', fx: {} },
  { name: 'Gradient Fill: Blue, Accent color 5; Reflection', gradient: 'linear-gradient(180deg, #9dc3e6 0%, #2e75b6 100%)', fx: { rf: { s: 45, d: 0 } } },
  { name: 'Gradient Fill: Gold, Accent color 4; Outline: Gold, Accent color 4', color: '#ffe699', fx: { ol: { c: '#ffc000', w: 0.75 } } },
  { name: 'Fill: White; Outline: Blue, Accent color 1; Glow: Blue, Accent color 1', color: '#ffffff', fx: { ol: { c: '#4472c4', w: 0.75 }, gl: { r: 6, c: 'rgba(68,114,196,0.6)' } } },
  { name: 'Fill: Gray 50%, Accent color 3; Sharp Bevel', gradient: 'linear-gradient(180deg, #bfbfbf 0%, #7f7f7f 60%, #595959 100%)', fx: { sh: { x: 1, y: 1, b: 0.5, c: 'rgba(0,0,0,0.4)' } } },
  { name: 'Fill: Black, Text color 1; Outline: White, Background color 1; Shadow', color: '#000000', fx: { ol: { c: '#ffffff', w: 0.5 }, sh: { x: 2.5, y: 2.5, b: 0, c: 'rgba(0,0,0,0.6)' } } },
  { name: 'Fill: Black, Text color 1; Outline: White, Background color 1; Shadow: Blue, Accent color 5', color: '#262626', fx: { ol: { c: '#ffffff', w: 0.5 }, sh: { x: 2.5, y: 2.5, b: 0, c: '#5b9bd5' } } },
  { name: 'Fill: Blue, Accent color 1; Outline: White, Background color 1; Shadow: Blue, Accent color 1', color: '#5b9bd5', fx: { ol: { c: '#ffffff', w: 0.5 }, sh: { x: 2.5, y: 2.5, b: 0, c: '#9dc3e6' } } },
  { name: 'Fill: White; Outline: Orange, Accent color 2; Shadow: Orange, Accent color 2', color: '#ffffff', fx: { ol: { c: '#ed7d31', w: 0.75 }, sh: { x: 2, y: 2, b: 0, c: '#ed7d31' } } },
  { name: 'Fill: Light Gray, Background color 2; Outline: White; Shadow', color: '#e7e6e6', fx: { ol: { c: '#ffffff', w: 0.25 }, sh: { x: 1.5, y: 1.5, b: 2, c: 'rgba(0,0,0,0.35)' } } },
];

/** Kiểu CSS để xem trước một mẫu (chữ A lớn trong bảng). */
export function presetStyle(p: Preset): CSSProperties {
  const s: CSSProperties = reactStyle(fxCss(p.fx));
  if (p.gradient) Object.assign(s, { backgroundImage: p.gradient, WebkitBackgroundClip: 'text', backgroundClip: 'text', WebkitTextFillColor: 'transparent' });
  else s.color = p.color;
  return s;
}

/** Áp một mẫu hiệu ứng lên vùng đang chọn (dùng cho WordArt). */
export function applyTextPreset(editor: Editor, i: number) {
  const p = TEXT_PRESETS[i];
  if (!p) return;
  const ch = editor.chain().focus();
  if (p.gradient) ch.setMark('textStyle', { gradient: p.gradient });
  else ch.setColor(p.color ?? '#000000').setMark('textStyle', { gradient: null });
  ch.run();
  applyFxPatch(editor, { ol: p.fx.ol, sh: p.fx.sh, gl: p.fx.gl, rf: p.fx.rf });
}

// ---------- Menu con ----------
function Sub({ icon, label, children, wide }: { icon: ReactNode; label: string; children: ReactNode; wide?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="lg-sub" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button type="button" className={`lg-item ${open ? 'open' : ''}`} onMouseDown={keep} onClick={() => setOpen(true)}>
        <span className="lg-ico">{icon}</span>
        <span className="lg-lbl">{label}</span>
        <ChevronRight size={14} className="lg-arrow" />
      </button>
      {open && <div className={`popup lg-submenu te-sub ${wide ? 'wide' : ''}`}>{children}</div>}
    </div>
  );
}
const Row = ({
  checked,
  label,
  onClick,
  onMouseEnter,
  onMouseLeave,
  children,
}: {
  checked?: boolean;
  label: ReactNode;
  onClick: () => void;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  children?: ReactNode;
}) => (
  <button type="button" className={`te-row ${checked ? 'on' : ''}`} onMouseDown={keep} onClick={onClick} onMouseEnter={onMouseEnter} onMouseLeave={onMouseLeave}>
    <span className="te-check">{checked && <Check size={13} />}</span>
    <span className="te-row-lbl">{label}</span>
    {children}
  </button>
);
const Title = ({ children }: { children: ReactNode }) => <div className="te-title">{children}</div>;

// Bóng ngoài: 9 hướng (lệch theo ô lưới 3×3, ô giữa = bóng quanh chữ).
const OUTER = [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => ({ dx, dy })));
const outerShadow = (dx: number, dy: number) => ({ x: dx * 2, y: dy * 2, b: dx === 0 && dy === 0 ? 4 : 2.5, c: 'rgba(0,0,0,0.45)' });
// Phản chiếu: 3 cỡ × 3 khoảng cách.
const REFLECT = [
  { s: 30, d: 0 }, { s: 50, d: 0 }, { s: 100, d: 0 },
  { s: 30, d: 4 }, { s: 50, d: 4 }, { s: 100, d: 4 },
  { s: 30, d: 8 }, { s: 50, d: 8 }, { s: 100, d: 8 },
];
// Phát sáng: 4 cỡ × 6 màu nhấn (độ trong 40% như Word).
const GLOW_COLORS = ['68,114,196', '237,125,49', '165,165,165', '255,192,0', '91,155,213', '112,173,71'];
const GLOW_SIZES = [5, 8, 11, 18];
const OUTLINE_WEIGHTS = [0.25, 0.5, 0.75, 1, 1.5, 2.25, 3, 4.5, 6];

/** Chữ A mẫu trong các ô của menu con. */
const Sample = ({ fx, size = 26 }: { fx: FontFx; size?: number }) => (
  <span className="te-a" style={{ ...reactStyle(fxCss(fx)), fontSize: size, color: '#4472c4' }}>
    A
  </span>
);

/** Một thay đổi định dạng của menu: màu chữ / chuyển màu / các khoá hiệu ứng. */
interface Change {
  color?: string | null;
  gradient?: string | null;
  fx: Partial<Record<keyof FontFx, unknown>>;
}

/**
 * Xem trước trực tiếp như Word: rê chuột lên một lựa chọn thì chữ đang chọn đổi theo ngay;
 * rời chuột / đóng menu thì trả lại như cũ; bấm mới áp dụng thật (có hoàn tác).
 * Phần xem trước không vào lịch sử hoàn tác và không đánh dấu tài liệu đã sửa.
 */
function useLivePreview(editor: Editor) {
  const orig = useRef<{ from: number; to: number; slice: Slice } | null>(null);
  const restore = () => {
    const o = orig.current;
    if (!o) return;
    orig.current = null;
    document.body.classList.remove('live-preview');
    const tr = editor.state.tr.replace(o.from, o.to, o.slice);
    tr.setSelection(TextSelection.create(tr.doc, o.from, o.to)).setMeta('addToHistory', false).setMeta('preview', true);
    editor.view.dispatch(tr);
  };
  const run = (ch: Change, preview: boolean) => {
    if (ch.color !== undefined || ch.gradient !== undefined) {
      let c = editor.chain();
      if (ch.gradient !== undefined) c = c.setMark('textStyle', { gradient: ch.gradient });
      if (ch.color !== undefined) c = ch.color ? c.setColor(ch.color) : c.unsetColor();
      if (preview) c = c.setMeta('addToHistory', false).setMeta('preview', true);
      c.run();
    }
    if (Object.keys(ch.fx).length) applyFxPatch(editor, ch.fx, preview);
  };
  const hover = (ch: Change) => {
    if (!getOptions().livePreview) return;
    restore();
    const { from, to, empty } = editor.state.selection;
    if (empty) return;
    orig.current = { from, to, slice: editor.state.doc.slice(from, to) };
    // Làm nhạt màu tô vùng chọn để thấy rõ hiệu ứng đang xem trước.
    document.body.classList.add('live-preview');
    run(ch, true);
  };
  const commit = (ch: Change) => {
    restore();
    editor.commands.focus();
    run(ch, false);
  };
  // Đóng menu mà chưa chọn: trả lại như cũ.
  useEffect(() => restore, []); // eslint-disable-line react-hooks/exhaustive-deps
  return { hover, leave: restore, commit };
}

export function TextEffectsMenu({ editor, close }: { editor: Editor; close: () => void }) {
  const t = useT();
  const live = useLivePreview(editor);
  // Trạng thái thật (không tính phần đang xem trước) để đánh dấu ✓.
  const [fx] = useState(() => fxOf(editor));
  const patch = (p: Change['fx']) => {
    live.commit({ fx: p });
    close();
  };
  /** Thuộc tính rê chuột / rời chuột cho một lựa chọn. */
  const prev = (p: Change['fx']) => ({ onMouseEnter: () => live.hover({ fx: p }), onMouseLeave: live.leave });
  const presetChange = (p: Preset): Change => ({
    ...(p.gradient ? { gradient: p.gradient } : { color: p.color ?? '#000000', gradient: null }),
    fx: { ol: p.fx.ol, sh: p.fx.sh, gl: p.fx.gl, rf: p.fx.rf },
  });
  const nums: { label: TKey; nsp?: NumSpacing; nform?: NumForms }[] = [
    { label: 'te.numDefault' },
    { label: 'te.numPropLining', nsp: 'proportional', nform: 'lining' },
    { label: 'te.numTabLining', nsp: 'tabular', nform: 'lining' },
    { label: 'te.numPropOld', nsp: 'proportional', nform: 'oldstyle' },
    { label: 'te.numTabOld', nsp: 'tabular', nform: 'oldstyle' },
  ];
  const ligs: { label: TKey; v: Ligatures }[] = [
    { label: 'te.ligNone', v: 'none' },
    { label: 'te.ligStandard', v: 'standard' },
    { label: 'te.ligContextual', v: 'contextual' },
    { label: 'te.ligHistorical', v: 'historical' },
    { label: 'te.ligAll', v: 'all' },
  ];

  return (
    <div className="te-menu">
      <div className="te-gallery">
        {TEXT_PRESETS.map((p, i) => (
          <button
            key={i}
            type="button"
            className="te-tile"
            title={p.name}
            onMouseDown={keep}
            onMouseEnter={() => live.hover(presetChange(p))}
            onMouseLeave={live.leave}
            onClick={() => {
              live.commit(presetChange(p));
              close();
            }}
          >
            <span className="te-a" style={presetStyle(p)}>
              A
            </span>
          </button>
        ))}
      </div>
      <div className="menu-sep" />

      <Sub icon={<OutlineIcon />} label={t('te.outline')} wide>
        <ColorPicker
          empty="none"
          current={fx.ol?.c ?? null}
          onPick={(col) => patch({ ol: col ? { c: col, w: fx.ol?.w ?? 0.75 } : undefined })}
          onHover={(col) => (col === undefined ? live.leave() : live.hover({ fx: { ol: col ? { c: col, w: fx.ol?.w ?? 0.75 } : undefined } }))}
        />
        <div className="menu-sep" />
        <Title>{t('te.weight')}</Title>
        <div className="te-weights">
          {OUTLINE_WEIGHTS.map((w) => (
            <Row key={w} checked={fx.ol?.w === w} label={`${w} pt`} onClick={() => patch({ ol: { c: fx.ol?.c ?? '#000000', w } })} {...prev({ ol: { c: fx.ol?.c ?? '#000000', w } })}>
              <span className="te-weight-line" style={{ height: Math.max(1, w * 1.33) }} />
            </Row>
          ))}
        </div>
      </Sub>

      <Sub icon={<ShadowIcon />} label={t('te.shadow')}>
        <Row checked={!fx.sh} label={t('te.noShadow')} onClick={() => patch({ sh: undefined })} {...prev({ sh: undefined })} />
        <Title>{t('te.outer')}</Title>
        <div className="te-grid g3">
          {OUTER.map(({ dx, dy }, i) => {
            const sh = outerShadow(dx, dy);
            return (
              <button key={i} type="button" className={`te-cell ${fx.sh && fx.sh.x === sh.x && fx.sh.y === sh.y ? 'on' : ''}`} onMouseDown={keep} onClick={() => patch({ sh })} {...prev({ sh })}>
                <Sample fx={{ sh }} />
              </button>
            );
          })}
        </div>
      </Sub>

      <Sub icon={<ReflectionIcon />} label={t('te.reflection')}>
        <Row checked={!fx.rf} label={t('te.noReflection')} onClick={() => patch({ rf: undefined })} {...prev({ rf: undefined })} />
        <Title>{t('te.variations')}</Title>
        <div className="te-grid g3 tall">
          {REFLECT.map((rf, i) => (
            <button key={i} type="button" className={`te-cell ${fx.rf?.s === rf.s && fx.rf?.d === rf.d ? 'on' : ''}`} onMouseDown={keep} onClick={() => patch({ rf })} {...prev({ rf })}>
              <Sample fx={{ rf }} size={22} />
            </button>
          ))}
        </div>
      </Sub>

      <Sub icon={<GlowIcon />} label={t('te.glow')} wide>
        <Row checked={!fx.gl} label={t('te.noGlow')} onClick={() => patch({ gl: undefined })} {...prev({ gl: undefined })} />
        <Title>{t('te.glowVariations')}</Title>
        <div className="te-grid g6">
          {GLOW_SIZES.flatMap((r) =>
            GLOW_COLORS.map((rgb) => {
              const gl = { r, c: `rgba(${rgb},0.6)` };
              return (
                <button key={`${r}-${rgb}`} type="button" className={`te-cell ${fx.gl?.r === r && fx.gl?.c === gl.c ? 'on' : ''}`} title={`${r} pt`} onMouseDown={keep} onClick={() => patch({ gl })} {...prev({ gl })}>
                  <Sample fx={{ gl }} size={22} />
                </button>
              );
            }),
          )}
        </div>
      </Sub>

      <Sub icon={<NumberStylesIcon />} label={t('te.numberStyles')}>
        {nums.map((n) => (
          <Row key={n.label} checked={(fx.nsp ?? undefined) === n.nsp && (fx.nform ?? undefined) === n.nform} label={t(n.label)} onClick={() => patch({ nsp: n.nsp, nform: n.nform })} {...prev({ nsp: n.nsp, nform: n.nform })}>
            <span className="te-num" style={reactStyle(fxCss({ nsp: n.nsp, nform: n.nform }))}>
              1234567890
            </span>
          </Row>
        ))}
      </Sub>

      <Sub icon={<LigaturesIcon />} label={t('te.ligatures')}>
        {ligs.map((l) => (
          <Row key={l.v} checked={(fx.lig ?? 'none') === l.v} label={t(l.label)} onClick={() => patch({ lig: l.v === 'none' ? undefined : l.v })} {...prev({ lig: l.v === 'none' ? undefined : l.v })} />
        ))}
      </Sub>

      <Sub icon={<StylisticIcon />} label={t('te.stylistic')} wide>
        <Row checked={!fx.ss} label={t('te.ssDefault')} onClick={() => patch({ ss: undefined })} {...prev({ ss: undefined })} />
        <Title>{t('te.ssIndividual')}</Title>
        <div className="te-ss">
          {Array.from({ length: 20 }, (_, i) => i + 1).map((n) => (
            <button key={n} type="button" className={`te-ss-cell ${fx.ss === n ? 'on' : ''}`} title={t('te.ssN', { n })} onMouseDown={keep} onClick={() => patch({ ss: n })} {...prev({ ss: n })}>
              <span style={reactStyle(fxCss({ ss: n }))}>abcde</span>
              <small>{n}</small>
            </button>
          ))}
        </div>
      </Sub>
    </div>
  );
}

// ---------- Biểu tượng (như Word) ----------
/** Biểu tượng nút trên Ribbon: chữ A viền xanh, ruột trắng, có bóng. */
export const TextEffectsIcon = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
    <path d="M2.4 16 8.2 1.8h1.6L15.6 16h-3l-1.3-3.4H6.7L5.4 16zM7.6 10.2h2.8L9 6.3z" fill="#fff" stroke="#2b7cd3" strokeWidth="1.1" strokeLinejoin="round" />
  </svg>
);
const OutlineIcon = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
    <path d="M4 12 8.3 2h1.4L14 12h-2.2l-1-2.6H7.2L6.2 12zM7.9 7.6h2.2L9 4.6z" fill="none" stroke="currentColor" strokeWidth="0.9" />
    <rect x="2.5" y="14" width="13" height="2.5" fill="#1f1f1f" />
  </svg>
);
const ShadowIcon = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
    <path d="M5 16 9.3 3h1.4L15 16h-2.2l-1-2.8H8.2L7.2 16zM8.9 11.4h2.2L10 7.6z" fill="#b9bdb9" />
    <path d="M3.5 14.5 7.8 1.5h1.4l4.3 13h-2.2l-1-2.8H6.7l-1 2.8zM7.4 9.9h2.2L8.5 6.1z" fill="#fff" stroke="currentColor" strokeWidth="0.9" />
  </svg>
);
const ReflectionIcon = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
    <path d="M4.5 11 8.3 1.5h1.4L13.5 11h-2l-.9-2.3H7.4L6.5 11zM7.9 6.9h2.2L9 4z" fill="#fff" stroke="currentColor" strokeWidth="0.9" />
    <path d="M4.5 12.5h9l-1.6 4h-5.8z" fill="#cfd2ce" opacity="0.7" />
  </svg>
);
const GlowIcon = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
    <path d="M3.8 15 8.3 2h1.4L14.2 15h-2.2l-1-2.8H7l-1 2.8zM7.6 10.4h2.8L9 6.2z" fill="#fff" stroke="#9dc3e6" strokeWidth="2.6" strokeLinejoin="round" />
    <path d="M3.8 15 8.3 2h1.4L14.2 15h-2.2l-1-2.8H7l-1 2.8zM7.6 10.4h2.8L9 6.2z" fill="#fff" stroke="currentColor" strokeWidth="0.9" strokeLinejoin="round" />
  </svg>
);
const NumberStylesIcon = () => (
  <svg width="20" height="18" viewBox="0 0 20 18" aria-hidden>
    <text x="0" y="12" fontSize="9" fontFamily="Segoe UI" fill="currentColor">
      12
    </text>
    <text x="10.5" y="14" fontSize="8" fontFamily="Segoe UI" fill="currentColor">
      3
    </text>
  </svg>
);
const LigaturesIcon = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
    <text x="3" y="14" fontSize="14" fontFamily="Cambria, Georgia, serif" fill="currentColor">
      ﬁ
    </text>
  </svg>
);
const StylisticIcon = () => (
  <svg width="20" height="18" viewBox="0 0 20 18" aria-hidden>
    <text x="0" y="13" fontSize="11" fontStyle="italic" fontFamily="Georgia, serif" fill="currentColor">
      abc
    </text>
  </svg>
);
