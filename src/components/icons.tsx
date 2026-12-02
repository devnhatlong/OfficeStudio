// Biểu tượng theo phong cách Office: nhóm Bộ nhớ tạm (có màu) và nhóm Phông chữ (vẽ bằng chữ thật).
import type { ReactNode } from 'react';

const FONT = "'Segoe UI', 'Segoe UI Variable Text', system-ui, sans-serif";
const INK = '#2b2b2b';
const BLUE = '#1f6fd1';

/** Khung 20×20 chứa chữ thật thay cho biểu tượng nét mảnh. */
function Glyph({ children, size = 20 }: { children: ReactNode; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden style={{ overflow: 'visible' }}>
      {children}
    </svg>
  );
}

export const GrowFontIcon = () => (
  <Glyph>
    <text x="1" y="17" fontFamily={FONT} fontSize="18" fill={INK}>A</text>
    <path d="M13.2 6.2 15.4 3.6 17.6 6.2" fill="none" stroke={BLUE} strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
  </Glyph>
);

export const ShrinkFontIcon = () => (
  <Glyph>
    <text x="2" y="17" fontFamily={FONT} fontSize="14.5" fill={INK}>A</text>
    <path d="M12.4 4 14.6 6.6 16.8 4" fill="none" stroke={BLUE} strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
  </Glyph>
);

export const ChangeCaseIcon = () => (
  <Glyph>
    <text x="0" y="16" fontFamily={FONT} fontSize="15" fill={INK}>Aa</text>
  </Glyph>
);

export const ClearFormatIcon = () => (
  <Glyph>
    <text x="0.5" y="15.5" fontFamily={FONT} fontSize="16" fill={INK}>A</text>
    <path d="M10.6 15.4 15.2 10.8 18.6 14.2 14 18.8z" fill="#e875d6" stroke="#9c2b8a" strokeWidth="0.9" strokeLinejoin="round" />
    <path d="M12.4 13.6l3.4 3.4" stroke="#9c2b8a" strokeWidth="0.9" />
  </Glyph>
);

export const BoldIcon = () => (
  <Glyph>
    <text x="4.5" y="16" fontFamily={FONT} fontSize="16" fontWeight="700" fill={INK}>B</text>
  </Glyph>
);

/** Chữ I nghiêng có chân (gạch đầu/cuối) như biểu tượng Nghiêng của Word. */
export const ItalicIcon = () => (
  <Glyph>
    <path d="M9.3 5h4.6M6.1 15h4.6M11.6 5 8.4 15" fill="none" stroke={INK} strokeWidth="1.1" strokeLinecap="round" />
  </Glyph>
);

export const UnderlineIcon = () => (
  <Glyph>
    <text x="4.5" y="15" fontFamily={FONT} fontSize="15" fill={INK}>U</text>
    <line x1="4" y1="18" x2="15.5" y2="18" stroke={INK} strokeWidth="1.2" />
  </Glyph>
);

export const StrikeIcon = () => (
  <Glyph>
    <text x="2.5" y="15" fontFamily={FONT} fontSize="14" fill={INK}>ab</text>
    <line x1="1.5" y1="10.6" x2="18.5" y2="10.6" stroke={INK} strokeWidth="1.2" />
  </Glyph>
);

export const SubscriptIcon = () => (
  <Glyph>
    <text x="2" y="14" fontFamily={FONT} fontSize="15" fontWeight="600" fill={INK}>x</text>
    <text x="11.5" y="18.5" fontFamily={FONT} fontSize="9.5" fontWeight="700" fill={BLUE}>2</text>
  </Glyph>
);

export const SuperscriptIcon = () => (
  <Glyph>
    <text x="2" y="16" fontFamily={FONT} fontSize="15" fontWeight="600" fill={INK}>x</text>
    <text x="11.5" y="8.5" fontFamily={FONT} fontSize="9.5" fontWeight="700" fill={BLUE}>2</text>
  </Glyph>
);

/** Chữ A dùng cho nút Màu phông chữ (thanh màu được vẽ bên dưới bởi ColorIcon). */
export const FontColorGlyph = () => (
  <Glyph size={18}>
    <text x="3" y="16" fontFamily={FONT} fontSize="17" fill={INK}>A</text>
  </Glyph>
);

/** Bút tô sáng nghiêng như Word. */
export const HighlighterGlyph = () => (
  <Glyph size={18}>
    <path d="M6.2 13.6 13.8 6l3 3-7.6 7.6-3.6.6z" fill="#fff" stroke={INK} strokeWidth="1.1" strokeLinejoin="round" />
    <path d="M13.8 6 15.6 4.2a1.2 1.2 0 0 1 1.7 0l1.3 1.3a1.2 1.2 0 0 1 0 1.7L16.8 9" fill="none" stroke={INK} strokeWidth="1.1" />
    <path d="M5.6 14.2 3.6 16.6h3.2" fill="none" stroke={INK} strokeWidth="1.1" strokeLinejoin="round" />
  </Glyph>
);

// ---------- Nhóm Đoạn văn (điểm nhấn xanh như Word) ----------
const LINE = { stroke: INK, strokeWidth: 1.2, strokeLinecap: 'butt' as const };

/** Các dòng kẻ ngang (đại diện văn bản). rows: [x1, x2, y]. */
const Lines = ({ rows }: { rows: [number, number, number][] }) => (
  <>
    {rows.map(([a, b, y], i) => (
      <line key={i} x1={a} x2={b} y1={y} y2={y} {...LINE} />
    ))}
  </>
);

export const BulletsIcon = () => (
  <Glyph>
    {[3, 9, 15].map((y) => (
      <rect key={y} x="2" y={y} width="3" height="3" fill={BLUE} />
    ))}
    <Lines rows={[[7.5, 18, 4.5], [7.5, 18, 10.5], [7.5, 18, 16.5]]} />
  </Glyph>
);

export const NumberingIcon = () => (
  <Glyph>
    {['1', '2', '3'].map((d, i) => (
      <text key={d} x="1.6" y={6.6 + i * 6} fontFamily={FONT} fontSize="6.6" fontWeight="700" fill={BLUE}>
        {d}
      </text>
    ))}
    <Lines rows={[[7.5, 18, 4.5], [7.5, 18, 10.5], [7.5, 18, 16.5]]} />
  </Glyph>
);

export const MultilevelIcon = () => (
  <Glyph>
    <text x="1.4" y="6.6" fontFamily={FONT} fontSize="6.6" fontWeight="700" fill={BLUE}>1</text>
    <text x="5" y="12.4" fontFamily={FONT} fontSize="6.6" fontWeight="700" fill={BLUE}>a</text>
    <text x="9" y="18.2" fontFamily={FONT} fontSize="6.6" fontWeight="700" fill={BLUE}>i</text>
    <Lines rows={[[7, 18, 4.5], [10.5, 18, 10.5], [12.5, 18, 16.5]]} />
  </Glyph>
);

export const OutdentIcon = () => (
  <Glyph>
    <Lines rows={[[2, 18, 3.5], [9, 18, 8], [9, 18, 12.5], [2, 18, 17]]} />
    <path d="M7 10.2H2.2M4.6 7.8 2.2 10.2l2.4 2.4" fill="none" stroke={BLUE} strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
  </Glyph>
);

export const IndentIcon = () => (
  <Glyph>
    <Lines rows={[[2, 18, 3.5], [9, 18, 8], [9, 18, 12.5], [2, 18, 17]]} />
    <path d="M2 10.2h4.8M4.4 7.8l2.4 2.4-2.4 2.4" fill="none" stroke={BLUE} strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
  </Glyph>
);

export const SortIcon = () => (
  <Glyph>
    <text x="1.5" y="8.6" fontFamily={FONT} fontSize="9" fontWeight="600" fill={BLUE}>A</text>
    <text x="1.8" y="18.4" fontFamily={FONT} fontSize="9" fontWeight="600" fill={INK}>Z</text>
    <path d="M14 2.5v14.5M11 14l3 3 3-3" fill="none" stroke={INK} strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
  </Glyph>
);

export const PilcrowIcon = () => (
  <Glyph>
    <path d="M14.5 3H8.6a3.6 3.6 0 0 0 0 7.2H10.2" fill={INK} stroke={INK} strokeWidth="1.1" />
    <path d="M10.6 3v14M14 3v14" stroke={INK} strokeWidth="1.4" strokeLinecap="round" />
  </Glyph>
);

const ALIGN_ROWS: Record<'left' | 'center' | 'right' | 'justify', [number, number, number][]> = {
  left: [[2, 18, 3.5], [2, 13, 8], [2, 18, 12.5], [2, 13, 17]],
  center: [[2, 18, 3.5], [5, 15, 8], [2, 18, 12.5], [5, 15, 17]],
  right: [[2, 18, 3.5], [7, 18, 8], [2, 18, 12.5], [7, 18, 17]],
  justify: [[2, 18, 3.5], [2, 18, 8], [2, 18, 12.5], [2, 18, 17]],
};
export const AlignIcon = ({ align }: { align: keyof typeof ALIGN_ROWS }) => (
  <Glyph>
    <Lines rows={ALIGN_ROWS[align]} />
  </Glyph>
);

export const LineSpacingIcon = () => (
  <Glyph>
    <path d="M4 3v14M1.8 5.2 4 3l2.2 2.2M1.8 14.8 4 17l2.2-2.2" fill="none" stroke={BLUE} strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    <Lines rows={[[9, 18, 4], [9, 18, 8], [9, 18, 12], [9, 18, 16]]} />
  </Glyph>
);

/** Xô sơn (tô nền đoạn văn) - thanh màu được vẽ bên dưới bởi ColorIcon. */
export const ShadingGlyph = () => (
  <Glyph size={18}>
    <path d="M3.4 9.4 9 3.8l5.6 5.6-5.2 5.2a1.4 1.4 0 0 1-2 0L3.4 11.4a1.4 1.4 0 0 1 0-2z" fill="#fff" stroke={INK} strokeWidth="1.1" strokeLinejoin="round" />
    <path d="M6.2 1.8 9 4.6" stroke={INK} strokeWidth="1.1" strokeLinecap="round" />
    <path d="M14.6 9.4c.9 1.4 1.6 2.3 1.6 3.1a1.6 1.6 0 0 1-3.2 0c0-.8.7-1.7 1.6-3.1z" fill={BLUE} />
  </Glyph>
);

/** Viền: ô vuông nét chấm, cạnh dưới nét liền. */
export const BordersIcon = () => (
  <Glyph>
    <rect x="2.5" y="2.5" width="15" height="15" fill="none" stroke={INK} strokeWidth="1" strokeDasharray="1.2 1.4" />
    <path d="M10 2.5v15M2.5 10h15" stroke={INK} strokeWidth="1" strokeDasharray="1.2 1.4" />
    <path d="M2 17.5h16" stroke={INK} strokeWidth="1.4" />
  </Glyph>
);

// ---------- Nhóm Bộ nhớ tạm ----------
export function CutIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden>
      <path d="M5.2 1.5 L10 10.2 M10.8 1.5 L6 10.2" stroke="#4a4a4a" strokeWidth="1.2" strokeLinecap="round" fill="none" />
      <circle cx="4.6" cy="12.3" r="2.3" fill="none" stroke="#1f5fa8" strokeWidth="1.3" />
      <circle cx="11.4" cy="12.3" r="2.3" fill="none" stroke="#1f5fa8" strokeWidth="1.3" />
    </svg>
  );
}

export function CopyIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden>
      <path d="M2.5 1.5h5l2 2v7.5h-7z" fill="#fff" stroke="#4a4a4a" />
      <path d="M6.5 5.5h4.5l2.5 2.5v6.5h-7z" fill="#fff" stroke="#4a4a4a" />
      <path d="M8 9.5h4M8 11.5h4M8 13h2.5" stroke="#4a4a4a" strokeWidth="0.9" />
    </svg>
  );
}

export function FormatPainterIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden>
      <path d="M8.6 1.6l5.6 5.6-2.4 2.4-5.6-5.6z" fill="#f29130" stroke="#c4600e" strokeWidth="0.9" strokeLinejoin="round" />
      <path d="M6.5 4.3l5 5" stroke="#c4600e" strokeWidth="0.9" />
      <path d="M8.9 8.6l-1.5 1.5-1.2-1.2-4.3 4.3a1 1 0 0 0 1.4 1.4l4.3-4.3" fill="none" stroke="#4a4a4a" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
