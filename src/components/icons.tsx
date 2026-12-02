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
