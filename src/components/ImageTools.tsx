// Công cụ ảnh kiểu Word: khung chọn (8 nút kéo, nút xoay, neo), nút "Tùy chọn Bố trí" và hộp thoại "Bố trí".
import { useEffect, useRef, useState, type MouseEvent as RMouseEvent, type ReactElement, type ReactNode, type RefObject } from 'react';
import { Anchor, X } from 'lucide-react';
import type { Editor } from '@tiptap/react';
import { NodeSelection } from '@tiptap/pm/state';
import { scheduleWrapGaps } from '../editor/wrapGaps';
import type { AppApi } from '../appTypes';
import { Modal, Popup, Select, SpinField } from './ui';
import { CM, PAGE_GAP, layoutMargins, pageSizeCm } from '../lib/page';
import { useT, type TKey } from '../i18n';
import {
  DEFAULT_DIST, DEFAULT_LAYOUT, WRAP_MODES, isPositioned, usesGaps, cmToPx, imageSize, isAbsolute, isFloating, pxToCm, selectedImage, setAnchor, setImageAttrs, setWrap,
  type HRel, type ImageAttrs, type ImageLayout, type VRel, type WrapDist, type WrapMode, type WrapSide,
} from '../editor/image';

// ---------- Biểu tượng kiểu bố trí (như Word: vòm đen nét dày = ảnh, vạch xanh = chữ) ----------
const BLUE = '#2b7cd3';
/** Một biểu tượng: các vạch chữ [x1, x2, y] + vòm (tâm x, đáy y, bán kính). Toạ độ nguyên = đúng lưới điểm ảnh. */
type IconSpec = { lines: [number, number, number][]; arch: { x: number; base: number; r: number; gray?: boolean } };

/** Bản lớn 40×32 (bảng Tùy chọn Bố trí, hộp thoại, Ribbon): các hàng cách đều 7px, mọi vạch chạy từ x=4 tới x=36. */
const BIG: Record<WrapMode, IconSpec> = {
  inline: { lines: [[4, 36, 5], [21, 36, 24], [4, 36, 28]], arch: { x: 11, base: 24, r: 5 } },
  square: { lines: [[4, 36, 5], [4, 11, 12], [29, 36, 12], [4, 11, 19], [29, 36, 19], [4, 36, 26]], arch: { x: 20, base: 23, r: 5.5 } },
  tight: { lines: [[4, 36, 5], [4, 13, 12], [27, 36, 12], [4, 13, 19], [27, 36, 19], [4, 36, 26]], arch: { x: 20, base: 23, r: 5.5 } },
  through: { lines: [[4, 36, 5], [4, 13, 12], [27, 36, 12], [4, 13, 19], [18, 22, 19], [27, 36, 19], [4, 36, 26]], arch: { x: 20, base: 23, r: 5.5 } },
  topBottom: { lines: [[4, 36, 5], [4, 36, 27]], arch: { x: 20, base: 23, r: 5.5 } },
  behind: { lines: [[4, 36, 5], [4, 36, 12], [4, 36, 19], [4, 36, 26]], arch: { x: 20, base: 24, r: 5.5, gray: true } },
  front: { lines: [[4, 36, 5], [4, 36, 12], [4, 36, 19], [4, 36, 26]], arch: { x: 20, base: 24, r: 5.5 } },
};
/** Bản nhỏ 25×20 cho nút cạnh ảnh: vẽ đúng kích thước hiển thị, các hàng cách đều 5px. */
const SMALL: Record<WrapMode, IconSpec> = {
  inline: { lines: [[2, 23, 3], [13, 23, 15], [2, 23, 18]], arch: { x: 7, base: 15, r: 3 } },
  square: { lines: [[2, 23, 3], [2, 7, 8], [18, 23, 8], [2, 7, 13], [18, 23, 13], [2, 23, 18]], arch: { x: 12.5, base: 15, r: 3.5 } },
  tight: { lines: [[2, 23, 3], [2, 8, 8], [17, 23, 8], [2, 8, 13], [17, 23, 13], [2, 23, 18]], arch: { x: 12.5, base: 15, r: 3.5 } },
  through: { lines: [[2, 23, 3], [2, 8, 8], [17, 23, 8], [2, 8, 13], [11, 14, 13], [17, 23, 13], [2, 23, 18]], arch: { x: 12.5, base: 15, r: 3.5 } },
  topBottom: { lines: [[2, 23, 3], [2, 23, 18]], arch: { x: 12.5, base: 15, r: 3.5 } },
  behind: { lines: [[2, 23, 3], [2, 23, 8], [2, 23, 13], [2, 23, 18]], arch: { x: 12.5, base: 16, r: 3.5, gray: true } },
  front: { lines: [[2, 23, 3], [2, 23, 8], [2, 23, 13], [2, 23, 18]], arch: { x: 12.5, base: 16, r: 3.5 } },
};

function IconBody({ spec, archW, legH }: { spec: IconSpec; archW: number; legH: number }) {
  const { x, base, r, gray } = spec.arch;
  // Vòm ∩: hai chân thẳng + nửa vòng tròn, nét dày như của Word.
  const arch = <path key="arch" d={`M${x - r} ${base}v-${legH}a${r} ${r} 0 0 1 ${2 * r} 0v${legH}`} fill="none" stroke={gray ? '#c2c5c9' : '#2b2b2b'} strokeWidth={archW} />;
  // Vạch 1px nằm giữa hàng điểm ảnh (y + 0.5) để luôn sắc, không có vạch nào bị dày gấp đôi.
  const lines = spec.lines.map(([x1, x2, y], i) => <line key={i} x1={x1} x2={x2} y1={y + 0.5} y2={y + 0.5} stroke={BLUE} strokeWidth={1} shapeRendering="crispEdges" />);
  return <>{gray ? [arch, ...lines] : [...lines, arch]}</>;
}

export function WrapIcon({ mode, size = 40 }: { mode: WrapMode; size?: number }) {
  return (
    <svg width={size} height={(size * 32) / 40} viewBox="0 0 40 32" aria-hidden>
      <IconBody spec={BIG[mode]} archW={3.4} legH={5} />
    </svg>
  );
}

/** Bản nhỏ cho nút Tùy chọn Bố trí cạnh ảnh. */
export function WrapIconSmall({ mode }: { mode: WrapMode }) {
  return (
    <svg className="wrap-sm" width="25" height="20" viewBox="0 0 25 20" aria-hidden>
      <IconBody spec={SMALL[mode]} archW={2.3} legH={3} />
    </svg>
  );
}
const wrapKey = (m: WrapMode) => `img.wrap.${m}` as TKey;

/** Bảng "Tùy chọn Bố trí" (nút cạnh ảnh đang chọn). */
function LayoutOptions({ app, close }: { app: AppApi; close: () => void }) {
  const t = useT();
  const img = selectedImage(app.editor);
  if (!img) return null;
  const a = img.attrs;
  const tile = (m: WrapMode) => (
    <button
      key={m}
      type="button"
      className={`lo-tile ${a.wrap === m ? 'on' : ''}`}
      title={t(wrapKey(m))}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => setWrap(app.editor, m, app.zoom)}
    >
      <WrapIcon mode={m} size={40} />
    </button>
  );
  return (
    <div className="lo">
      <div className="lo-head">
        <span>{t('img.layoutOptions')}</span>
        <button type="button" className="icon-close" onClick={close} title={t('common.close')}>
          <X size={16} />
        </button>
      </div>
      <div className="lo-sec">{t('img.inLine')}</div>
      <div className="lo-grid">{tile('inline')}</div>
      <div className="lo-sec">{t('img.withWrapping')}</div>
      <div className="lo-grid">{WRAP_MODES.slice(1).map(tile)}</div>
      <label className={`radio ${isAbsolute(a.wrap) ? '' : 'disabled'}`} title={t('img.moveTip')}>
        <input type="radio" disabled={!isAbsolute(a.wrap)} checked={a.pos === 'move'} onChange={() => setAnchor(app.editor, 'move', app.zoom)} /> {t('img.moveWithText')}
      </label>
      <label className={`radio ${isAbsolute(a.wrap) ? '' : 'disabled'}`} title={t('img.fixTip')}>
        <input type="radio" disabled={!isAbsolute(a.wrap)} checked={a.pos === 'fixed'} onChange={() => setAnchor(app.editor, 'fixed', app.zoom)} /> {t('img.fixPosition')}
      </label>
      <div className="lo-more">
        <button
          type="button"
          className="link-btn"
          onClick={() => {
            close();
            app.openModal({ kind: 'imageLayout', tab: 'position' });
          }}
        >
          {t('img.seeMore')}
        </button>
      </div>
    </div>
  );
}

// ---------- Khung chọn ảnh ----------
interface Box {
  cx: number; // tâm (toạ độ trong tờ giấy, chưa nhân zoom)
  cy: number;
  w: number;
  h: number;
  rot: number;
}
type Drag = { kind: 'resize'; hx: number; hy: number } | { kind: 'rotate' } | { kind: 'move' };

export function ImageOverlay({ app, stackRef }: { app: AppApi; stackRef: RefObject<HTMLDivElement | null> }) {
  const t = useT();
  const { editor, zoom } = app;
  const img = selectedImage(editor);
  const [live, setLive] = useState<Box | null>(null);
  const [, redraw] = useState(0);
  const [openLO, setOpenLO] = useState(false);
  const loBtn = useRef<HTMLButtonElement>(null);
  const el = img ? (editor.view.nodeDOM(img.pos) as HTMLImageElement | null) : null;
  const stack = stackRef.current;

  // Vẽ lại khi ảnh tải xong / cửa sổ đổi cỡ (vị trí ảnh đổi theo bố cục).
  useEffect(() => {
    if (!el) return;
    const ro = new ResizeObserver(() => redraw((n) => n + 1));
    ro.observe(el);
    el.addEventListener('load', () => redraw((n) => n + 1));
    return () => ro.disconnect();
  }, [el]);
  useEffect(() => setOpenLO(false), [img?.pos]);
  // Đang Ctrl+cuộn thu phóng: đóng Tùy chọn Bố trí, ẩn khung chọn; hiện lại khi ngừng thu phóng (như Word).
  const [zooming, setZooming] = useState(false);
  useEffect(() => {
    let timer = 0;
    const on = () => {
      setOpenLO(false);
      setZooming(true);
      clearTimeout(timer);
      timer = window.setTimeout(() => setZooming(false), 350);
    };
    window.addEventListener('app:zooming', on);
    return () => {
      window.removeEventListener('app:zooming', on);
      clearTimeout(timer);
    };
  }, []);
  // ---- Cắt ảnh (nút Crop của thanh công cụ nhỏ / tab Ảnh) ----
  const [cropping, setCropping] = useState(false);
  const frameRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const on = () => setCropping((v) => !v);
    window.addEventListener('image:crop', on);
    return () => window.removeEventListener('image:crop', on);
  }, []);
  useEffect(() => setCropping(false), [img?.pos]);
  useEffect(() => {
    if (!cropping) return;
    setOpenLO(false);
    // Enter / Esc hoặc bấm ra ngoài ảnh: kết thúc cắt (như Word).
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setCropping(false);
      }
    };
    const down = (e: MouseEvent) => {
      if (!frameRef.current?.contains(e.target as Node)) setCropping(false);
    };
    window.addEventListener('keydown', key, true);
    window.addEventListener('mousedown', down, true);
    return () => {
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('mousedown', down, true);
    };
  }, [cropping]);
  // Kéo thả ảnh trong dòng chữ (Cùng dòng / Hình vuông...) cũng đóng bảng.
  useEffect(() => {
    if (!openLO) return;
    const hide = () => setOpenLO(false);
    window.addEventListener('dragstart', hide, true);
    return () => window.removeEventListener('dragstart', hide, true);
  }, [openLO]);

  if (!img || !el || !stack || zooming) return null;
  const a = img.attrs;
  const sr = stack.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  const box: Box = live ?? {
    cx: (r.left + r.width / 2 - sr.left) / zoom,
    cy: (r.top + r.height / 2 - sr.top) / zoom,
    w: el.offsetWidth,
    h: el.offsetHeight,
    rot: a.rotate || 0,
  };
  const floating = isFloating(a.wrap);
  // Ảnh đặt theo toạ độ: Sau / Trước chữ, hoặc ngắt dòng cả hai bên.
  const absolute = isPositioned(a);

  /** Kéo: xem trước trực tiếp trên ảnh, ghi vào tài liệu khi thả chuột. */
  const start = (drag: Drag) => (e: RMouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    // Như Word: bắt đầu di chuyển / đổi cỡ / xoay thì đóng bảng Tùy chọn Bố trí.
    setOpenLO(false);
    const x0 = e.clientX;
    const y0 = e.clientY;
    const b0 = { ...box };
    const ax0 = a.x;
    const ay0 = a.y;
    const gapMode = usesGaps(a);
    const rad = (b0.rot * Math.PI) / 180;
    let cur = { ...b0 };
    let pos = { x: ax0, y: ay0 };
    const move = (ev: MouseEvent) => {
      const dx = (ev.clientX - x0) / zoom;
      const dy = (ev.clientY - y0) / zoom;
      if (drag.kind === 'rotate') {
        const mx = (ev.clientX - sr.left) / zoom;
        const my = (ev.clientY - sr.top) / zoom;
        let deg = (Math.atan2(my - b0.cy, mx - b0.cx) * 180) / Math.PI + 90;
        if (ev.shiftKey) deg = Math.round(deg / 15) * 15;
        deg = Math.round(((deg % 360) + 360) % 360);
        cur = { ...b0, rot: deg };
        el.style.transform = `rotate(${deg}deg)${a.flipH ? ' scaleX(-1)' : ''}${a.flipV ? ' scaleY(-1)' : ''}`;
      } else if (drag.kind === 'move') {
        pos = { x: Math.round(ax0 + dx), y: Math.round(ay0 + dy) };
        el.style.left = `${pos.x}px`;
        el.style.top = `${pos.y}px`;
        cur = { ...b0, cx: b0.cx + dx, cy: b0.cy + dy };
      } else {
        // Đổi cỡ theo trục của ảnh (kể cả khi đang xoay).
        const lx = dx * Math.cos(rad) + dy * Math.sin(rad);
        const ly = -dx * Math.sin(rad) + dy * Math.cos(rad);
        let w = Math.max(10, b0.w + drag.hx * lx);
        let h = Math.max(10, b0.h + drag.hy * ly);
        const corner = drag.hx !== 0 && drag.hy !== 0;
        // Góc: giữ tỉ lệ (như Word khi "Khoá tỉ lệ"); Shift để kéo tự do.
        if (corner && (a.lock !== false) !== ev.shiftKey) {
          const k = Math.max(w / b0.w, h / b0.h);
          w = Math.max(10, b0.w * k);
          h = Math.max(10, b0.h * k);
        }
        // Giữ cạnh đối diện đứng yên.
        const ddx = ((w - b0.w) / 2) * drag.hx;
        const ddy = ((h - b0.h) / 2) * drag.hy;
        cur = { ...b0, w, h, cx: b0.cx + ddx * Math.cos(rad) - ddy * Math.sin(rad), cy: b0.cy + ddx * Math.sin(rad) + ddy * Math.cos(rad) };
        el.style.width = `${Math.round(w)}px`;
        el.style.height = `${Math.round(h)}px`;
        if (absolute) {
          pos = { x: Math.round(ax0 + (drag.hx < 0 ? b0.w - w : 0)), y: Math.round(ay0 + (drag.hy < 0 ? b0.h - h : 0)) };
          el.style.left = `${pos.x}px`;
          el.style.top = `${pos.y}px`;
        }
      }
      setLive(cur);
      if (gapMode) scheduleWrapGaps(editor.view);
    };
    const up = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      document.body.style.cursor = '';
      setLive(null);
      if (drag.kind === 'rotate') setImageAttrs(editor, { rotate: cur.rot }, img.pos);
      else if (drag.kind === 'move') setImageAttrs(editor, { x: pos.x, y: pos.y }, img.pos);
      else {
        const keepRatio = Math.abs(cur.w / cur.h - b0.w / b0.h) < 0.01;
        setImageAttrs(editor, { width: `${Math.round(cur.w)}px`, height: keepRatio ? null : `${Math.round(cur.h)}px`, ...(absolute ? pos : {}) }, img.pos);
      }
    };
    document.body.style.cursor = drag.kind === 'move' ? 'move' : drag.kind === 'rotate' ? 'grabbing' : '';
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };

  /**
   * Kéo ảnh nổi theo dòng chữ (Hình vuông / Khít / Xuyên qua / Trên và Dưới) như Word: ảnh đi theo chuột,
   * chữ dàn lại ngay trong lúc kéo; neo chuyển sang đoạn văn dưới con trỏ, lệch ngang/dọc lưu ở Bố trí ▸ Vị trí.
   */
  const moveFloat = (e: RMouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setOpenLO(false);
    const view = editor.view;
    const root = view.dom as HTMLElement;
    const grabX = e.clientX - r.left;
    const grabY = e.clientY - r.top;
    let cur = img.pos;
    let raf = 0;
    let last: MouseEvent | null = null;
    // Trong lúc kéo giữ nguyên phía chữ (ảnh trượt mượt); thả chuột mới chọn phía rộng hơn.
    const side0: 'left' | 'right' = img.attrs.align === 'right' || img.attrs.side === 'left' ? 'right' : 'left';
    const apply = (final = false) => {
      raf = 0;
      if (!last) return;
      const ev = last;
      const node = view.state.doc.nodeAt(cur);
      if (!node || node.type.name !== 'image') return;
      const rr = root.getBoundingClientRect();
      const cs = getComputedStyle(root);
      const padL = parseFloat(cs.paddingLeft) * zoom;
      const padR = parseFloat(cs.paddingRight) * zoom;
      const contentL = rr.left + padL;
      const contentW = (rr.width - padL - padR) / zoom;
      const tx = ev.clientX - grabX; // góc trên trái mong muốn (toạ độ màn hình)
      const ty = ev.clientY - grabY;
      // Đoạn văn dưới mép trên của ảnh → neo vào đầu đoạn đó.
      const hit = view.posAtCoords({ left: contentL + 2, top: Math.max(rr.top + 1, Math.min(ty, rr.bottom - 1)) });
      if (!hit) return;
      const $p = view.state.doc.resolve(hit.pos);
      let d = $p.depth;
      while (d > 0 && !$p.node(d).isTextblock) d--;
      if (d === 0) return;
      // Neo vào đầu dòng dưới mép trên của ảnh: chữ phía trên vẫn chảy bình thường, phần lệch nhỏ trong dòng giữ theo chuột.
      const target = Math.max($p.start(d), Math.min(hit.pos, $p.end(d)));
      const lineTop = view.coordsAtPos(target).top;
      const dist = (node.attrs.dist as WrapDist | null) ?? DEFAULT_DIST;
      const vOff = Math.max(0, (ty - lineTop) / zoom);
      const w = (view.nodeDOM(cur) as HTMLElement | null)?.offsetWidth ?? el.offsetWidth;
      const hOff = Math.max(0, Math.min(contentW - w, (tx - contentL) / zoom));
      const prev = (node.attrs.layout as ImageLayout | null) ?? DEFAULT_LAYOUT;
      // Ảnh ở nửa phải vùng chữ → nổi bên phải để chữ chạy ở phía rộng hơn (như "Chỉ bên rộng nhất" của Word).
      const toRight = final ? hOff + w / 2 > contentW / 2 : side0 === 'right';
      const layout: ImageLayout = {
        ...prev,
        h: {
          ...prev.h,
          mode: 'abs',
          rel: 'column',
          value: Math.max(0, pxToCm(hOff) - dist.l),
          fromRight: Math.max(0, pxToCm(contentW - hOff - w) - dist.r),
        },
        v: { ...prev.v, mode: 'abs', rel: 'paragraph', value: Math.max(0, pxToCm(vOff) - dist.t) },
      };
      const attrs = { ...node.attrs, layout, align: toRight ? 'right' : 'left' };
      let tr = view.state.tr;
      if (target === cur || target === cur + 1) {
        tr = tr.setNodeMarkup(cur, undefined, attrs);
      } else {
        tr = tr.delete(cur, cur + node.nodeSize);
        const at = tr.mapping.map(target);
        tr = tr.insert(at, node.type.create(attrs, null, node.marks));
        cur = at;
      }
      tr.setSelection(NodeSelection.create(tr.doc, cur));
      view.dispatch(tr);
    };
    const move = (ev: MouseEvent) => {
      last = ev;
      if (!raf) raf = requestAnimationFrame(() => apply());
    };
    const up = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      document.body.style.cursor = '';
      if (raf) cancelAnimationFrame(raf);
      apply(true);
      document.body.classList.remove('img-dragging');
    };
    document.body.style.cursor = 'move';
    document.body.classList.add('img-dragging');
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };
  /** Kéo tay nắm cắt: bớt / thêm phần ảnh ở cạnh tương ứng, kích cỡ hiển thị của phần còn lại giữ nguyên tỉ lệ. */
  const cropDrag = (hx: number, hy: number) => (e: RMouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const c0 = a.crop ?? { t: 0, r: 0, b: 0, l: 0 };
    const fw = el.clientWidth / Math.max(0.02, 1 - c0.l - c0.r);
    const fh = el.clientHeight / Math.max(0.02, 1 - c0.t - c0.b);
    const x0 = e.clientX;
    const y0 = e.clientY;
    const rad0 = ((a.rotate || 0) * Math.PI) / 180;
    let raf = 0;
    let last: MouseEvent | null = null;
    const apply = () => {
      raf = 0;
      if (!last) return;
      const dx = (last.clientX - x0) / zoom;
      const dy = (last.clientY - y0) / zoom;
      const lx = dx * Math.cos(rad0) + dy * Math.sin(rad0);
      const ly = -dx * Math.sin(rad0) + dy * Math.cos(rad0);
      const k = { ...c0 };
      const MIN = 0.02;
      if (hx > 0) k.r = Math.min(1 - k.l - MIN, Math.max(0, c0.r - lx / fw));
      if (hx < 0) k.l = Math.min(1 - k.r - MIN, Math.max(0, c0.l + lx / fw));
      if (hy > 0) k.b = Math.min(1 - k.t - MIN, Math.max(0, c0.b - ly / fh));
      if (hy < 0) k.t = Math.min(1 - k.b - MIN, Math.max(0, c0.t + ly / fh));
      const round = (v: number) => Math.round(v * 10000) / 10000;
      const crop = { t: round(k.t), r: round(k.r), b: round(k.b), l: round(k.l) };
      const patch: Partial<ImageAttrs> = {
        crop: crop.t || crop.r || crop.b || crop.l ? crop : null,
        width: `${Math.round(fw * (1 - crop.l - crop.r))}px`,
        height: `${Math.round(fh * (1 - crop.t - crop.b))}px`,
      };
      // Ảnh Sau / Trước chữ: cắt cạnh trái / trên thì phần còn lại đứng yên trên trang.
      if (absolute) {
        patch.x = Math.round(a.x + (crop.l - c0.l) * fw);
        patch.y = Math.round(a.y + (crop.t - c0.t) * fh);
      }
      setImageAttrs(editor, patch, img.pos);
    };
    const move = (ev: MouseEvent) => {
      last = ev;
      if (!raf) raf = requestAnimationFrame(apply);
    };
    const up = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      if (raf) cancelAnimationFrame(raf);
      apply();
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };
  const handles: [number, number, string][] = [
    [-1, -1, 'nwse'], [0, -1, 'ns'], [1, -1, 'nesw'], [1, 0, 'ew'], [1, 1, 'nwse'], [0, 1, 'ns'], [-1, 1, 'nesw'], [-1, 0, 'ew'],
  ];
  // Nút Tùy chọn Bố trí: góc trên bên phải (theo khung bao, không xoay).
  const rad = (box.rot * Math.PI) / 180;
  const halfW = (Math.abs(box.w * Math.cos(rad)) + Math.abs(box.h * Math.sin(rad))) / 2;
  const halfH = (Math.abs(box.w * Math.sin(rad)) + Math.abs(box.h * Math.cos(rad))) / 2;
  // Neo: lề trái của đoạn chứa ảnh.
  const para = floating ? (el.closest('p, h1, h2, h3, li') as HTMLElement | null) : null;
  const pr = para?.getBoundingClientRect();
  const pageLeft = (el.closest('.ProseMirror') as HTMLElement | null)?.getBoundingClientRect();

  return (
    <div className="img-ov" style={{ ['--z' as string]: zoom }}>
      <div
        ref={frameRef}
        className={`img-frame ${floating && !cropping ? 'movable' : ''} ${cropping ? 'cropping' : ''}`}
        style={{ left: box.cx - box.w / 2, top: box.cy - box.h / 2, width: box.w, height: box.h, transform: `rotate(${box.rot}deg)` }}
        onMouseDown={cropping ? undefined : absolute ? start({ kind: 'move' }) : floating ? moveFloat : undefined}
      >
        {cropping && (() => {
          // Phần bị cắt hiện mờ quanh ảnh; tay nắm cắt màu đen ở 4 góc và 4 cạnh.
          const c0 = a.crop ?? { t: 0, r: 0, b: 0, l: 0 };
          const fw = box.w / Math.max(0.02, 1 - c0.l - c0.r);
          const fh = box.h / Math.max(0.02, 1 - c0.t - c0.b);
          return (
            <>
              <div
                className="img-ghost"
                style={{
                  left: -c0.l * fw,
                  top: -c0.t * fh,
                  width: fw,
                  height: fh,
                  padding: `${c0.t * fh}px ${c0.r * fw}px ${c0.b * fh}px ${c0.l * fw}px`,
                  backgroundImage: `url("${a.src}")`,
                }}
              />
              {handles.map(([hx, hy, cur]) => (
                <span key={`c${hx}${hy}`} className={`img-ch ${hx && hy ? 'corner' : hx ? 'v' : 'h'}`} data-h={`${hx},${hy}`} style={{ left: `${(hx + 1) * 50}%`, top: `${(hy + 1) * 50}%`, cursor: `${cur}-resize` }} onMouseDown={cropDrag(hx, hy)} />
              ))}
            </>
          );
        })()}
        {!cropping && <span className="img-rot-line" />}
        {!cropping && <span className="img-rot" title={t('img.rotate')} onMouseDown={start({ kind: 'rotate' })}>
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
            <path d="M14.5 9a5.5 5.5 0 1 1-2-4.2" fill="none" stroke="#3d3d3d" strokeWidth="1.6" />
            <path d="M12 2.5l1.2 3.2-3.3.7" fill="none" stroke="#3d3d3d" strokeWidth="1.6" strokeLinejoin="round" />
          </svg>
        </span>}
        {!cropping && handles.map(([hx, hy, cur]) => (
          <span
            key={`${hx}${hy}`}
            className="img-h"
            style={{ left: `${(hx + 1) * 50}%`, top: `${(hy + 1) * 50}%`, cursor: `${cur}-resize` }}
            onMouseDown={start({ kind: 'resize', hx, hy })}
          />
        ))}
      </div>
      {!live && !cropping && (
        <button
          ref={loBtn}
          type="button"
          className={`img-lo-btn ${openLO ? 'on' : ''}`}
          title={t('img.layoutOptions')}
          style={{ left: box.cx + halfW + 12, top: box.cy - halfH }}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setOpenLO(!openLO)}
        >
          <WrapIconSmall mode={a.wrap} />
        </button>
      )}
      {openLO && (
        <Popup anchor={loBtn} onClose={() => setOpenLO(false)} className="lo-popup">
          <LayoutOptions app={app} close={() => setOpenLO(false)} />
        </Popup>
      )}
      {pr && pageLeft && (
        <span className="img-anchor" style={{ left: (pageLeft.left - sr.left) / zoom + parseFloat(getComputedStyle(el.closest('.ProseMirror')!).paddingLeft) - 22, top: (pr.top - sr.top) / zoom }} title={t('img.anchor')}>
          <Anchor size={15} />
        </span>
      )}
    </div>
  );
}

// ---------- Hộp thoại Bố trí (như Word: Vị trí / Ngắt dòng Văn bản / Kích cỡ) ----------
type LTab = 'position' | 'wrap' | 'size';

/** Hình học trang (px, toạ độ trong vùng soạn thảo — gốc là góc trên trái trang 1). */
function pageGeometry(app: AppApi, el: HTMLElement) {
  const root = el.closest('.ProseMirror') as HTMLElement;
  const para = (el.closest('p, h1, h2, h3, li') as HTMLElement | null) ?? root;
  const z = app.zoom;
  const rr = root.getBoundingClientRect();
  const pr = para.getBoundingClientRect();
  const size = pageSizeCm(app.page);
  const m = layoutMargins(app.page);
  const W = size.w * CM;
  const H = size.h * CM;
  const paraTop = (pr.top - rr.top) / z;
  const paraLeft = (pr.left - rr.left) / z;
  const page = Math.max(0, Math.floor(paraTop / (H + PAGE_GAP)));
  const top = page * (H + PAGE_GAP);
  return { W, H, top, page, mL: m.left * CM, mR: m.right * CM, mT: m.top * CM, mB: m.bottom * CM, paraTop, paraLeft };
}
type Geo = ReturnType<typeof pageGeometry>;

/** Toạ độ ảnh (góc trên trái, px trong vùng soạn thảo) theo cài đặt Vị trí. */
function resolveLayout(l: ImageLayout, g: Geo, w: number, h: number) {
  const odd = g.page % 2 === 0; // trang 1, 3, 5... (trang phải)
  const hBox = (rel: HRel): [number, number] => {
    switch (rel) {
      case 'page': return [0, g.W];
      case 'leftMargin': return [0, g.mL];
      case 'rightMargin': return [g.W - g.mR, g.W];
      case 'insideMargin': return odd ? [0, g.mL] : [g.W - g.mR, g.W];
      case 'outsideMargin': return odd ? [g.W - g.mR, g.W] : [0, g.mL];
      case 'character': return [g.paraLeft, g.W - g.mR];
      default: return [g.mL, g.W - g.mR]; // lề / cột
    }
  };
  const vBox = (rel: VRel): [number, number] => {
    switch (rel) {
      case 'page': return [g.top, g.top + g.H];
      case 'topMargin': return [g.top, g.top + g.mT];
      case 'bottomMargin': return [g.top + g.H - g.mB, g.top + g.H];
      case 'insideMargin': case 'outsideMargin': return [g.top, g.top + g.mT];
      case 'paragraph': case 'line': return [g.paraTop, g.paraTop + h];
      default: return [g.top + g.mT, g.top + g.H - g.mB];
    }
  };
  let x: number;
  const H_ = l.h;
  if (H_.mode === 'abs') x = hBox(H_.rel)[0] + H_.value * CM;
  else if (H_.mode === 'rel') {
    const [a, b] = hBox(H_.rel);
    x = a + ((b - a) * H_.pct) / 100;
  } else if (H_.mode === 'book') {
    const [a, b] = H_.bookRel === 'page' ? [0, g.W] : [g.mL, g.W - g.mR];
    const left = (H_.book === 'inside') === odd;
    x = left ? a : b - w;
  } else {
    const [a, b] = hBox(H_.rel);
    x = H_.align === 'left' ? a : H_.align === 'right' ? b - w : a + (b - a - w) / 2;
  }
  let y: number;
  const V = l.v;
  if (V.mode === 'abs') y = vBox(V.rel)[0] + V.value * CM;
  else if (V.mode === 'rel') {
    const [a, b] = vBox(V.rel);
    y = a + ((b - a) * V.pct) / 100;
  } else {
    const [a, b] = vBox(V.rel);
    const al = V.align === 'inside' ? 'top' : V.align === 'outside' ? 'bottom' : V.align;
    y = al === 'top' ? a : al === 'bottom' ? b - h : a + (b - a - h) / 2;
  }
  return { x: Math.round(x), y: Math.round(y) };
}

/** Cài đặt Vị trí khớp với vị trí hiện tại của ảnh (khi chưa từng đặt). */
function currentLayout(a: ImageAttrs, g: Geo): ImageLayout {
  if (a.layout) return a.layout;
  const l = structuredClone(DEFAULT_LAYOUT);
  if (isAbsolute(a.wrap)) {
    const rx = a.pos === 'fixed' ? a.x : g.paraLeft + a.x;
    const ry = a.pos === 'fixed' ? a.y : g.paraTop + a.y;
    l.h = { ...l.h, mode: 'abs', rel: 'column', value: pxToCm(rx - g.mL) };
    l.v = a.pos === 'fixed' ? { ...l.v, mode: 'abs', rel: 'page', value: pxToCm(ry - g.top) } : { ...l.v, mode: 'abs', rel: 'paragraph', value: pxToCm(ry - g.paraTop) };
  } else if (a.align === 'right' || a.side === 'left') l.h.align = 'right';
  else if (a.align === 'center' && a.wrap === 'topBottom') l.h.align = 'center';
  return l;
}

/** Dòng radio + ô điều khiển + nhãn + ô chọn (bố cục lưới như hộp thoại Word). */
function PosRow({ on, label, onPick, ctrl, mid, sel }: { on: boolean; label: string; onPick: () => void; ctrl: ReactNode; mid: string; sel: ReactNode }) {
  return (
    <>
      <label className="radio">
        <input type="radio" checked={on} onChange={onPick} /> {label}
      </label>
      <div className={on ? '' : 'il-off'}>{ctrl}</div>
      <span className={on ? '' : 'muted'}>{mid}</span>
      <div className={on ? '' : 'il-off'}>{sel}</div>
    </>
  );
}

export function ImageLayoutDialog({ app, close, initialTab = 'position' }: { app: AppApi; close: () => void; initialTab?: LTab }) {
  const t = useT();
  const { editor, zoom } = app;
  const img = selectedImage(editor);
  const el = img ? (editor.view.nodeDOM(img.pos) as HTMLImageElement | null) : null;
  const sz = img ? imageSize(editor, img.pos) : null;
  const geo = el ? pageGeometry(app, el) : null;
  const [tab, setTab] = useState<LTab>(initialTab);
  const [f, setF] = useState(() => ({
    wrap: img?.attrs.wrap ?? 'inline',
    side: img?.attrs.side ?? 'both',
    dist: img?.attrs.dist ?? DEFAULT_DIST,
    pos: img?.attrs.pos ?? 'move',
    layout: img && geo ? currentLayout(img.attrs, geo) : DEFAULT_LAYOUT,
    w: pxToCm(sz?.w ?? 100),
    h: pxToCm(sz?.h ?? 100),
    rotate: img?.attrs.rotate ?? 0,
    lock: img?.attrs.lock !== false,
    relOrig: true,
  }));
  useEffect(() => {
    if (!img) close();
  }, [img, close]);
  if (!img || !sz || !geo || !el) return null;

  const ratio = sz.h / sz.w;
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((s) => ({ ...s, [k]: v }));
  const setH = (p: Partial<ImageLayout['h']>) => setF((s) => ({ ...s, layout: { ...s.layout, h: { ...s.layout.h, ...p } } }));
  const setV = (p: Partial<ImageLayout['v']>) => setF((s) => ({ ...s, layout: { ...s.layout, v: { ...s.layout.v, ...p } } }));
  const L = f.layout;
  const inline = f.wrap === 'inline';
  const absolute = isPositioned({ wrap: f.wrap, side: f.side });
  const sideOk = f.wrap === 'square' || f.wrap === 'tight' || f.wrap === 'through';
  // Khoảng cách tới chữ: Vuông = cả 4; Khít / Xuyên qua = trái, phải; Trên và Dưới = trên, dưới (như Word).
  const distOk = (k: keyof WrapDist) =>
    f.wrap === 'square' || ((f.wrap === 'tight' || f.wrap === 'through') && (k === 'l' || k === 'r')) || (f.wrap === 'topBottom' && (k === 't' || k === 'b'));

  // Tỷ lệ %: so với kích cỡ gốc hoặc kích cỡ lúc mở hộp thoại.
  const baseW = f.relOrig ? sz.natW : sz.w;
  const baseH = f.relOrig ? sz.natH : sz.h;
  const pctW = Math.round((cmToPx(f.w) / baseW) * 100);
  const pctH = Math.round((cmToPx(f.h) / baseH) * 100);
  const setW = (w: number) => setF((s) => ({ ...s, w, h: s.lock ? Math.round(w * ratio * 100) / 100 : s.h }));
  const setHt = (h: number) => setF((s) => ({ ...s, h, w: s.lock ? Math.round((h / ratio) * 100) / 100 : s.w }));

  const ok = () => {
    if (f.wrap !== img.attrs.wrap || f.side !== img.attrs.side) setWrap(editor, f.wrap, zoom, f.side);
    const cur = selectedImage(editor);
    if (!cur) return close();
    const w = cmToPx(f.w);
    const h = cmToPx(f.h);
    const keepRatio = Math.abs(f.h / f.w - ratio) < 0.01;
    const patch: Partial<ImageAttrs> = {
      side: f.side,
      dist: JSON.stringify(f.dist) === JSON.stringify(DEFAULT_DIST) ? null : f.dist,
      width: `${Math.round(w)}px`,
      height: keepRatio ? null : `${Math.round(h)}px`,
      rotate: ((Math.round(f.rotate) % 360) + 360) % 360,
      lock: f.lock,
    };
    if (!inline) {
      patch.layout = L;
      if (absolute) {
        // Toạ độ thật trong vùng soạn thảo → đổi về khối chứa (đoạn văn hoặc cả vùng soạn thảo).
        const p = resolveLayout(L, geo, w, h);
        patch.pos = f.pos;
        patch.x = f.pos === 'fixed' ? p.x : p.x - geo.paraLeft;
        patch.y = f.pos === 'fixed' ? p.y : p.y - geo.paraTop;
      } else {
        // Ảnh nổi theo dòng chữ: chỉ căn trái / giữa / phải và lệch ngang / dọc.
        patch.align = L.h.mode === 'align' ? L.h.align : L.h.mode === 'book' ? ((L.h.book === 'inside') === (geo.page % 2 === 0) ? 'left' : 'right') : 'left';
      }
    }
    setImageAttrs(editor, patch, cur.pos);
    close();
  };

  const hRelOpts: { value: HRel; label: string }[] = (['margin', 'page', 'column', 'character', 'leftMargin', 'rightMargin', 'insideMargin', 'outsideMargin'] as HRel[]).map((v) => ({ value: v, label: t(`il.rel.${v}` as TKey) }));
  const vRelOpts = (list: VRel[]) => list.map((v) => ({ value: v, label: t(`il.rel.${v}` as TKey) }));
  /** Giá trị hiện trong ô chọn: nếu không có trong danh sách của dòng đó thì hiện mặc định như Word. */
  const pickIn = <T,>(v: T, list: { value: T }[], d: T) => (list.some((o) => o.value === v) ? v : d);
  const posDisabled = inline;

  return (
    <Modal
      title={t('img.layout')}
      onClose={close}
      width={680}
      footer={
        <>
          <span className="flex" />
          <button type="button" className="btn-primary" onClick={ok}>
            {t('common.ok')}
          </button>
          <button type="button" className="btn-secondary" onClick={close}>
            {t('common.cancel')}
          </button>
        </>
      }
    >
      <div className="pd-tabs" role="tablist">
        {(['position', 'wrap', 'size'] as LTab[]).map((id) => (
          <button key={id} type="button" role="tab" className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>
            {t(`img.tab.${id}` as TKey)}
          </button>
        ))}
      </div>
      <div className="pd-panel il-panel">
        {tab === 'position' && (
          <div className={posDisabled ? 'il-off' : ''}>
            <section className="pd-section">
              <div className="pd-title">{t('img.horizontal')}</div>
              <div className="il-grid">
                <PosRow
                  on={L.h.mode === 'align'}
                  label={t('il.alignment')}
                  onPick={() => setH({ mode: 'align' })}
                  ctrl={<Select width="100%" value={L.h.align} onChange={(v) => setH({ align: v })} options={(['left', 'center', 'right'] as const).map((v) => ({ value: v, label: t(`il.a.${v}` as TKey) }))} />}
                  mid={t('il.relativeTo')}
                  sel={<Select width="100%" value={L.h.rel} onChange={(v) => setH({ rel: v })} options={hRelOpts} />}
                />
                <PosRow
                  on={L.h.mode === 'book'}
                  label={t('il.book')}
                  onPick={() => setH({ mode: 'book' })}
                  ctrl={<Select width="100%" value={L.h.book} onChange={(v) => setH({ book: v })} options={(['inside', 'outside'] as const).map((v) => ({ value: v, label: t(`il.a.${v}` as TKey) }))} />}
                  mid={t('il.of')}
                  sel={<Select width="100%" value={L.h.bookRel} onChange={(v) => setH({ bookRel: v })} options={(['margin', 'page'] as const).map((v) => ({ value: v, label: t(`il.rel.${v}` as TKey) }))} />}
                />
                <PosRow
                  on={L.h.mode === 'abs'}
                  label={t('img.absPos')}
                  onPick={() => setH({ mode: 'abs' })}
                  ctrl={<SpinField value={L.h.value} unit="cm" step={0.1} min={-55} max={55} width={160} onChange={(v) => setH({ value: v })} />}
                  mid={t('il.rightOf')}
                  sel={<Select width="100%" value={L.h.rel} onChange={(v) => setH({ rel: v })} options={hRelOpts} />}
                />
                <PosRow
                  on={L.h.mode === 'rel'}
                  label={t('il.relPos')}
                  onPick={() => setH({ mode: 'rel' })}
                  ctrl={<SpinField value={L.h.pct} unit="%" step={1} min={-1000} max={1000} width={160} onChange={(v) => setH({ pct: v })} />}
                  mid={t('il.relativeTo')}
                  sel={<Select width="100%" value={pickIn(L.h.rel, hRelOpts.filter((o) => o.value !== 'character' && o.value !== 'column'), 'margin' as HRel)} onChange={(v) => setH({ rel: v })} options={hRelOpts.filter((o) => o.value !== 'character' && o.value !== 'column')} />}
                />
              </div>
            </section>
            <section className="pd-section">
              <div className="pd-title">{t('img.vertical')}</div>
              <div className="il-grid">
                <PosRow
                  on={L.v.mode === 'align'}
                  label={t('il.alignment')}
                  onPick={() => setV({ mode: 'align', rel: L.v.rel === 'paragraph' ? 'page' : L.v.rel })}
                  ctrl={<Select width="100%" value={L.v.align} onChange={(v) => setV({ align: v })} options={(['top', 'center', 'bottom', 'inside', 'outside'] as const).map((v) => ({ value: v, label: t(`il.a.${v}` as TKey) }))} />}
                  mid={t('il.relativeTo')}
                  sel={<Select width="100%" value={pickIn(L.v.rel, vRelOpts(['margin', 'page', 'line', 'topMargin', 'bottomMargin', 'insideMargin', 'outsideMargin']), 'page' as VRel)} onChange={(v) => setV({ rel: v })} options={vRelOpts(['margin', 'page', 'line', 'topMargin', 'bottomMargin', 'insideMargin', 'outsideMargin'])} />}
                />
                <PosRow
                  on={L.v.mode === 'abs'}
                  label={t('img.absPos')}
                  onPick={() => setV({ mode: 'abs' })}
                  ctrl={<SpinField value={L.v.value} unit="cm" step={0.1} min={-55} max={55} width={160} onChange={(v) => setV({ value: v })} />}
                  mid={t('il.below')}
                  sel={<Select width="100%" value={L.v.rel} onChange={(v) => setV({ rel: v })} options={vRelOpts(['margin', 'page', 'paragraph', 'line', 'topMargin', 'bottomMargin', 'insideMargin', 'outsideMargin'])} />}
                />
                <PosRow
                  on={L.v.mode === 'rel'}
                  label={t('il.relPos')}
                  onPick={() => setV({ mode: 'rel', rel: L.v.rel === 'paragraph' || L.v.rel === 'line' ? 'page' : L.v.rel })}
                  ctrl={<SpinField value={L.v.pct} unit="%" step={1} min={-1000} max={1000} width={160} onChange={(v) => setV({ pct: v })} />}
                  mid={t('il.relativeTo')}
                  sel={<Select width="100%" value={pickIn(L.v.rel, vRelOpts(['margin', 'page', 'topMargin', 'bottomMargin', 'insideMargin', 'outsideMargin']), 'page' as VRel)} onChange={(v) => setV({ rel: v })} options={vRelOpts(['margin', 'page', 'topMargin', 'bottomMargin', 'insideMargin', 'outsideMargin'])} />}
                />
              </div>
            </section>
            <section className="pd-section">
              <div className="pd-title">{t('img.options')}</div>
              <div className="il-opts">
                <label className={`pd-check ${absolute ? '' : 'disabled'}`}>
                  <input type="checkbox" disabled={!absolute} checked={!absolute || f.pos === 'move'} onChange={(e) => set('pos', e.target.checked ? 'move' : 'fixed')} /> {t('img.moveObject')}
                </label>
                <label className="pd-check">
                  <input type="checkbox" checked={L.allowOverlap} onChange={(e) => set('layout', { ...L, allowOverlap: e.target.checked })} /> {t('il.allowOverlap')}
                </label>
                <label className="pd-check">
                  <input type="checkbox" checked={L.lockAnchor} onChange={(e) => set('layout', { ...L, lockAnchor: e.target.checked })} /> {t('il.lockAnchor')}
                </label>
                <label className="pd-check disabled">
                  <input type="checkbox" disabled checked /> {t('il.layoutInCell')}
                </label>
              </div>
            </section>
            {!absolute && !inline && <p className="muted small">{t('il.floatHint')}</p>}
          </div>
        )}
        {tab === 'wrap' && (
          <>
            <section className="pd-section">
              <div className="pd-title">{t('img.wrapStyle')}</div>
              <div className="il-wraps">
                {WRAP_MODES.map((m) => (
                  <button key={m} type="button" className={`il-wrap ${f.wrap === m ? 'on' : ''}`} onClick={() => set('wrap', m)}>
                    <span className="il-wrap-box">
                      <WrapIcon mode={m} size={80} />
                    </span>
                    <span>{t(wrapKey(m))}</span>
                  </button>
                ))}
              </div>
            </section>
            <section className="pd-section">
              <div className="pd-title">{t('img.wrapText')}</div>
              <div className="il-sides">
                {(['both', 'left', 'right', 'largest'] as WrapSide[]).map((s) => (
                  <label key={s} className={`radio ${sideOk ? '' : 'disabled'}`}>
                    <input type="radio" disabled={!sideOk} checked={f.side === s} onChange={() => set('side', s)} /> {t(`img.side.${s}` as TKey)}
                  </label>
                ))}
              </div>
            </section>
            <section className="pd-section">
              <div className="pd-title">{t('img.distance')}</div>
              <div className="il-dist">
                {(['t', 'l', 'b', 'r'] as (keyof WrapDist)[]).map((k) => (
                  <label key={k} className={distOk(k) ? '' : 'muted'}>
                    {t(`img.dist.${k}` as TKey)}
                    <SpinField value={f.dist[k]} unit="cm" step={0.1} min={0} max={20} disabled={!distOk(k)} onChange={(v) => set('dist', { ...f.dist, [k]: v })} />
                  </label>
                ))}
              </div>
            </section>
          </>
        )}
        {tab === 'size' && (
          <>
            {(['h', 'w'] as const).map((k) => (
              <section key={k} className="pd-section">
                <div className="pd-title">{t(k === 'h' ? 'img.height' : 'img.width')}</div>
                <div className="il-size">
                  <label className="radio">
                    <input type="radio" checked readOnly /> {t('img.absolute')}
                  </label>
                  <SpinField value={f[k]} unit="cm" step={0.1} min={0.1} max={55} width={130} onChange={k === 'h' ? setHt : setW} />
                  <span />
                  <span />
                  <label className="radio disabled">
                    <input type="radio" disabled /> {t('il.relative')}
                  </label>
                  <SpinField value={null} unit="%" step={1} disabled width={130} onChange={() => {}} />
                  <span className="muted">{t('il.relativeTo')}</span>
                  <Select value="margin" width={190} disabled onChange={() => {}} options={[{ value: 'margin', label: t('il.rel.margin') }]} />
                </div>
              </section>
            ))}
            <section className="pd-section">
              <div className="pd-title">{t('img.rotateTitle')}</div>
              <div className="il-row">
                <label>{t('img.rotation')}</label>
                <SpinField value={f.rotate} unit="°" step={1} min={-360} max={360} width={130} onChange={(v) => set('rotate', v)} />
              </div>
            </section>
            <section className="pd-section">
              <div className="pd-title">{t('img.scale')}</div>
              <div className="il-scale">
                <label>{t('img.height')}:</label>
                <SpinField value={pctH} unit="%" step={1} min={1} max={10000} width={130} onChange={(v) => setHt(pxToCm((baseH * v) / 100))} />
                <label>{t('img.width')}:</label>
                <SpinField value={pctW} unit="%" step={1} min={1} max={10000} width={130} onChange={(v) => setW(pxToCm((baseW * v) / 100))} />
              </div>
              <label className="pd-check">
                <input type="checkbox" checked={f.lock} onChange={(e) => set('lock', e.target.checked)} /> {t('img.lockRatio')}
              </label>
              <label className="pd-check">
                <input type="checkbox" checked={f.relOrig} onChange={(e) => set('relOrig', e.target.checked)} /> {t('il.relOrig')}
              </label>
            </section>
            <section className="pd-section">
              <div className="pd-title">{t('img.original')}</div>
              <div className="il-scale">
                <label>{t('img.height')}:</label>
                <span>{pxToCm(sz.natH)} cm</span>
                <label>{t('img.width')}:</label>
                <span>{pxToCm(sz.natW)} cm</span>
              </div>
              <div className="il-reset">
                <button type="button" className="btn-secondary" onClick={() => setF((s) => ({ ...s, w: pxToCm(sz.natW), h: pxToCm(sz.natH), rotate: 0 }))}>
                  {t('img.reset')}
                </button>
              </div>
            </section>
          </>
        )}
      </div>
    </Modal>
  );
}
/** Dùng cho tab Ảnh trên Ribbon: kích thước (cm) của ảnh đang chọn. */
export function useImageSize(editor: Editor) {
  const img = selectedImage(editor);
  return img ? imageSize(editor, img.pos) : null;
}

// ---------- Văn bản Thay thế ----------
export function AltTextDialog({ app, close }: { app: AppApi; close: () => void }) {
  const t = useT();
  const img = selectedImage(app.editor);
  const [text, setText] = useState(img?.attrs.alt ?? '');
  const [decorative, setDecorative] = useState(img?.attrs.alt === '');
  if (!img) return null;
  const ok = () => {
    setImageAttrs(app.editor, { alt: decorative ? '' : text.trim() || null });
    close();
  };
  return (
    <Modal
      title={t('img.altTitle')}
      onClose={close}
      width={440}
      footer={
        <>
          <span className="flex" />
          <button type="button" className="btn-primary" onClick={ok}>
            {t('common.ok')}
          </button>
          <button type="button" className="btn-secondary" onClick={close}>
            {t('common.cancel')}
          </button>
        </>
      }
    >
      <p className="muted small">{t('img.altHint')}</p>
      <textarea className="alt-text" rows={5} autoFocus disabled={decorative} value={decorative ? '' : text} onChange={(e) => setText(e.target.value)} placeholder={t('img.altPh')} />
      <label className="pd-check">
        <input type="checkbox" checked={decorative} onChange={(e) => setDecorative(e.target.checked)} /> {t('img.decorative')}
      </label>
    </Modal>
  );
}

// ---------- Chèn Chú thích ----------
const CAPTION_LABELS = ['figure', 'table', 'equation'] as const;
export function CaptionDialog({ app, close }: { app: AppApi; close: () => void }) {
  const t = useT();
  const { editor } = app;
  const [label, setLabel] = useState<(typeof CAPTION_LABELS)[number]>('figure');
  const [below, setBelow] = useState(true);
  const [exclude, setExclude] = useState(false);
  const [text, setText] = useState('');
  const word = t(`img.cap.${label}` as TKey);
  // Số thứ tự: đếm các chú thích cùng nhãn đã có trong tài liệu (như trường SEQ của Word).
  let n = 1;
  editor.state.doc.descendants((node) => {
    if (node.type.name === 'paragraph' && node.attrs.styleName === 'caption' && node.textContent.startsWith(word + ' ')) n++;
  });
  const caption = exclude ? text.trim() : `${word} ${n}${text.trim() ? ': ' + text.trim() : ''}`;
  const ok = () => {
    const { $from } = editor.state.selection;
    // Chèn đoạn chú thích ngay dưới (hoặc trên) đoạn chứa ảnh / con trỏ.
    let d = $from.depth;
    while (d > 0 && !$from.node(d).isTextblock) d--;
    const at = d > 0 ? (below ? $from.after(d) : $from.before(d)) : $from.pos;
    editor
      .chain()
      .focus()
      .insertContentAt(at, { type: 'paragraph', attrs: { styleName: 'caption' }, content: caption ? [{ type: 'text', text: caption }] : [] })
      .run();
    close();
  };
  return (
    <Modal
      title={t('img.capTitle')}
      onClose={close}
      width={440}
      footer={
        <>
          <span className="flex" />
          <button type="button" className="btn-primary" disabled={!caption} onClick={ok}>
            {t('common.ok')}
          </button>
          <button type="button" className="btn-secondary" onClick={close}>
            {t('common.cancel')}
          </button>
        </>
      }
    >
      <label className="field">
        {t('img.capCaption')}
        <div className="cap-preview">
          {!exclude && <span className="cap-fixed">{`${word} ${n}${text ? ':' : ''}`}</span>}
          <input autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder={exclude ? '' : t('img.capPh')} />
        </div>
      </label>
      <div className="cap-grid">
        <label>{t('img.capLabel')}</label>
        <Select width="100%" value={label} onChange={setLabel} options={CAPTION_LABELS.map((l) => ({ value: l, label: t(`img.cap.${l}` as TKey) }))} />
        <label>{t('img.capPosition')}</label>
        <Select width="100%" value={below ? 'below' : 'above'} onChange={(v) => setBelow(v === 'below')} options={[{ value: 'below', label: t('img.capBelow') }, { value: 'above', label: t('img.capAbove') }]} />
      </div>
      <label className="pd-check">
        <input type="checkbox" checked={exclude} onChange={(e) => setExclude(e.target.checked)} /> {t('img.capExclude')}
      </label>
    </Modal>
  );
}
