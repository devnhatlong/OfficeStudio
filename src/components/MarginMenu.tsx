// Menu Lề kiểu Word (biểu tượng trang có đường lề màu xanh + bảng thông số) và biểu tượng "trang mỗi tờ".
import type { ReactNode } from 'react';
import { Landmark } from 'lucide-react';
import { useT, type TKey } from '../i18n';
import { MARGIN_PRESETS, sameMargins, type MarginSetting, type PageSettings } from '../lib/page';

const BLUE = '#2b88d8';

/** Biểu tượng trang với các đường lề (tỷ lệ theo khổ A4). Đối xứng: hai trang cạnh nhau. */
export function MarginIcon({ s, star, size = 1 }: { s: MarginSetting; star?: boolean; size?: number }) {
  const W = 26;
  const H = 34;
  const k = W / 21; // px trên 1 cm
  const page = (x: number, left: number, right: number) => (
    <g key={x}>
      <rect x={x + 0.5} y={0.5} width={W} height={H} fill="#f8f9fa" stroke="#3d3d3d" />
      <line x1={x + 0.5 + left * k} y1={0.5} x2={x + 0.5 + left * k} y2={H + 0.5} stroke={BLUE} />
      <line x1={x + 0.5 + W - right * k} y1={0.5} x2={x + 0.5 + W - right * k} y2={H + 0.5} stroke={BLUE} />
      <line x1={x + 0.5} y1={0.5 + s.m.top * k} x2={x + W + 0.5} y2={0.5 + s.m.top * k} stroke={BLUE} />
      <line x1={x + 0.5} y1={0.5 + H - s.m.bottom * k} x2={x + W + 0.5} y2={0.5 + H - s.m.bottom * k} stroke={BLUE} />
    </g>
  );
  const total = s.mirror ? W * 2 + 2 : W + 1;
  return (
    <svg width={total * size} height={(H + 1) * size} viewBox={`0 0 ${total} ${H + 1}`} aria-hidden>
      {s.mirror ? [page(0, s.m.right, s.m.left), page(W + 1, s.m.left, s.m.right)] : page(0, s.m.left, s.m.right)}
      {star && (
        <path
          transform={`translate(${W / 2 - 6 + 0.5} ${H / 2 - 6})`}
          d="M6 0.6l1.6 3.6 3.9.4-2.9 2.6.8 3.9L6 9.1 2.6 11.1l.8-3.9L.5 4.6l3.9-.4z"
          fill="none"
          stroke="#e8710a"
        />
      )}
    </svg>
  );
}

/** Bảng thông số 2×2 giống Word: Trên/Dưới, Trái/Phải (hoặc Trong/Ngoài). */
export function MarginDetail({ s }: { s: MarginSetting }) {
  const t = useT();
  const cell = (k: TKey, v: number) => (
    <>
      <span>{t(k)}</span>
      <span>{v} cm</span>
    </>
  );
  return (
    <span className="mm-grid">
      {cell('margin.top', s.m.top)}
      {cell('margin.bottom', s.m.bottom)}
      {cell(s.mirror ? 'margin.inside' : 'margin.left', s.m.left)}
      {cell(s.mirror ? 'margin.outside' : 'margin.right', s.m.right)}
    </span>
  );
}

export function MarginMenu({
  page,
  lastCustom,
  onPick,
  onCustom,
  onNd30,
  close,
}: {
  page: PageSettings;
  lastCustom: MarginSetting | null;
  onPick: (s: MarginSetting) => void;
  onCustom: () => void;
  onNd30?: () => void;
  close: () => void;
}) {
  const t = useT();
  const current: MarginSetting = { m: page.margins, mirror: page.mirror };
  const items: { key: string; name: string; s: MarginSetting; star?: boolean }[] = [];
  if (lastCustom) items.push({ key: 'last', name: t('margin.lastCustom'), s: lastCustom, star: true });
  for (const p of MARGIN_PRESETS) items.push({ key: p.id, name: t(`margin.${p.id}` as TKey), s: { m: p.m, mirror: p.mirror } });
  return (
    <div className="mm">
      <div className="mm-list">
        {items.map((it) => (
          <button
            key={it.key}
            type="button"
            className={`mm-item ${sameMargins(it.s, current) ? 'checked' : ''}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onPick(it.s);
              close();
            }}
          >
            <span className="mm-icon">
              <MarginIcon s={it.s} star={it.star} />
            </span>
            <span className="mm-text">
              <b>{it.name}</b>
              <MarginDetail s={it.s} />
            </span>
          </button>
        ))}
      </div>
      <button
        type="button"
        className="mm-custom"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          close();
          onCustom();
        }}
      >
        {t('margins.custom')}
      </button>
      {onNd30 && (
        // Chỉ đổi tài liệu đang mở sang thể thức NĐ30 (khổ, lề, phông, thụt đầu dòng) — không đổi mặc định.
        <button
          type="button"
          className="mm-custom mm-nd30"
          title={t('nd30.tip')}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            close();
            onNd30();
          }}
        >
          <Landmark size={15} /> {t('nd30.apply')}
        </button>
      )}
    </div>
  );
}

/** Biểu tượng "n trang mỗi tờ": một tờ giấy chứa lưới các trang nhỏ. */
export function PerSheetIcon({ n }: { n: number }): ReactNode {
  const grid: Record<number, [number, number]> = { 1: [1, 1], 2: [2, 1], 4: [2, 2], 6: [3, 2], 9: [3, 3], 16: [4, 4] };
  const [cols, rows] = grid[n] ?? [1, 1];
  const landscape = n === 2 || n === 6;
  const W = landscape ? 32 : 24;
  const H = landscape ? 24 : 32;
  const pad = 3;
  const gap = 1.5;
  const cw = (W - pad * 2 - gap * (cols - 1)) / cols;
  const ch = (H - pad * 2 - gap * (rows - 1)) / rows;
  const cells: ReactNode[] = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const x = pad + c * (cw + gap);
      const y = pad + r * (ch + gap);
      cells.push(<rect key={`${r}-${c}`} x={x} y={y} width={cw} height={ch} fill="#fff" stroke="#3d3d3d" strokeWidth={0.8} />);
      // Các dòng chữ giả trong trang nhỏ
      if (n <= 4)
        for (let l = 1; l <= (n === 1 ? 6 : 3); l++) {
          const ly = y + (ch * l) / ((n === 1 ? 6 : 3) + 1);
          cells.push(<line key={`${r}-${c}-${l}`} x1={x + cw * 0.2} x2={x + cw * 0.8} y1={ly} y2={ly} stroke="#3d3d3d" strokeWidth={0.7} />);
        }
    }
  return (
    <svg width={W + 1} height={H + 1} viewBox={`-0.5 -0.5 ${W + 1} ${H + 1}`} aria-hidden>
      <rect x={0} y={0} width={W} height={H} fill="#f8f9fa" stroke="#3d3d3d" />
      {cells}
    </svg>
  );
}
