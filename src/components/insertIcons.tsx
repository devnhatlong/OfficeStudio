// Biểu tượng tab Chèn theo phong cách Office (tự vẽ): trang giấy viền xám đậm có góc gấp,
// điểm nhấn xanh dương / cam / xanh lá như Word — không dùng biểu tượng gốc của Microsoft.
import type { ReactNode } from 'react';

const INK = '#3b3b3b'; // nét viền
const PAPER = '#fbfbfb'; // nền trang
const BLUE = '#1e88d9';
const BLUE_LIGHT = '#8dc3ef';
const ORANGE = '#f0a830';
const ORANGE_DARK = '#d9822b';
const GRAY = '#9a9a9a';

/** Khung SVG 32×32 cho nút lớn (hiển thị 30 px). */
const Big = ({ children }: { children: ReactNode }) => (
  <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden shapeRendering="geometricPrecision">
    {children}
  </svg>
);
/** Khung SVG cho nút nhỏ (16 px). */
const Small = ({ children }: { children: ReactNode }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
    {children}
  </svg>
);

/** Trang giấy có góc gấp ở trên-phải. */
const Page = ({ x = 7.5, y = 2.5, w = 18, h = 27 }: { x?: number; y?: number; w?: number; h?: number }) => (
  <>
    <path d={`M${x} ${y}h${w - 6}l6 6v${h - 6}h${-w}z`} fill={PAPER} stroke={INK} strokeLinejoin="round" />
    <path d={`M${x + w - 6} ${y}v6h6`} fill="none" stroke={INK} strokeLinejoin="round" />
  </>
);

export const CoverPageIcon = () => (
  <Big>
    <Page />
    <rect x="10.5" y="9.5" width="7" height="2" fill="#5f5f5f" />
    <path d="M10.5 14.5h12M10.5 17.5h12M10.5 20.5h9" stroke={GRAY} strokeWidth="1.2" />
  </Big>
);

export const BlankPageIcon = () => (
  <Big>
    <Page />
  </Big>
);

export const PageBreakIcon = () => (
  <Big>
    <path d="M8.5 2.5v6.5h15V2.5" fill={PAPER} stroke={INK} strokeLinejoin="round" />
    <path d="M4 15.5h24" stroke={BLUE} strokeWidth="1.4" strokeDasharray="2.6 1.8" />
    <path d="M8.5 29.5V22.5h15v7" fill={PAPER} stroke={INK} strokeLinejoin="round" />
  </Big>
);

export const TableIcon = () => (
  <Big>
    <rect x="4.5" y="5.5" width="23" height="21" fill="#fff" stroke={INK} />
    <rect x="5" y="6" width="22" height="3.5" fill="#bdbdbd" />
    <path d="M4.5 9.5h23M4.5 15.17h23M4.5 20.83h23M10.25 9.5v17M16 9.5v17M21.75 9.5v17" stroke={INK} strokeWidth="0.9" />
  </Big>
);

export const PicturesIcon = () => (
  <Big>
    <rect x="3.5" y="6.5" width="25" height="19" fill="#eef6fd" stroke={INK} />
    <path d="M4 25 11.5 15.5 18 23l3.2-3.6L28 25z" fill={BLUE_LIGHT} stroke={BLUE} strokeLinejoin="round" />
    <circle cx="22.5" cy="11.5" r="1.7" fill={ORANGE_DARK} />
  </Big>
);

export const IconsIcon = () => (
  <Big>
    {/* Chim xanh + chiếc lá viền đậm, như ô Biểu tượng của Office */}
    <path d="M4 15c0-2.5 2.3-3.6 4.6-2.6l2.2 1.1c.4-4.2 2.6-7 6-7 2.8 0 4.6 2 4.6 4.3 0 1-.3 1.8-.8 2.5l3.4.6-3.6 1.6C19 21 14.5 23 10.6 21.6 6.7 20.3 4 18 4 15z" fill={BLUE_LIGHT} stroke={BLUE} strokeLinejoin="round" />
    <circle cx="18.6" cy="10.3" r="0.9" fill={BLUE} />
    <path d="M13 29.5c0-6.5 5.4-12 14-12.5.4 8.6-5 13-11.3 13" fill="#fff" stroke={INK} strokeLinejoin="round" />
    <path d="M12 30.5c3.5-4.8 7.4-8.1 11.5-10" fill="none" stroke={INK} />
  </Big>
);

export const LinkIcon = () => (
  <Big>
    <rect x="3" y="9.5" width="15" height="9" rx="4.5" fill="none" stroke={INK} strokeWidth="1.6" />
    <rect x="14" y="13.5" width="15" height="9" rx="4.5" fill="none" stroke={INK} strokeWidth="1.6" />
  </Big>
);

export const HeaderIcon = () => (
  <Big>
    <Page />
    <rect x="10.5" y="6.5" width="8" height="3.5" fill={ORANGE} stroke={ORANGE_DARK} />
  </Big>
);

export const FooterIcon = () => (
  <Big>
    <Page />
    <rect x="11.5" y="22.5" width="10" height="3.5" fill={ORANGE} stroke={ORANGE_DARK} />
  </Big>
);

export const PageNumberIcon = () => (
  <Big>
    <Page />
    <path d="M14.2 13.5l-1.4 9M18.6 13.5l-1.4 9M11.8 16.3h8.4M11.2 19.7h8.4" stroke={BLUE} strokeWidth="1.5" strokeLinecap="round" />
  </Big>
);

export const WordArtIcon = () => (
  <Big>
    {/* Chữ A nghiêng nét đậm xanh với nét ngang cong */}
    <path d="M4.5 25.5 24.5 4.5 22.5 28" fill="none" stroke={BLUE} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M9.5 20.5c4.6-2.7 9-3.6 14.2-3" fill="none" stroke={BLUE} strokeWidth="2.6" strokeLinecap="round" />
  </Big>
);

export const DropCapIcon = ({ kind = 'drop', size = 30 }: { kind?: 'drop' | 'margin' | null; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
    {kind === null ? (
      <path d="M4 7h24M4 12.5h24M4 18h24M4 23.5h17" stroke={INK} strokeWidth="1.4" />
    ) : kind === 'margin' ? (
      <>
        <path d="M1.5 20 6 6h1l4.5 14M3.2 15.2h6.6" fill="none" stroke={BLUE} strokeWidth="1.6" />
        <path d="M14 7h15M14 12.5h15M14 18h15M14 23.5h11" stroke={INK} strokeWidth="1.4" />
      </>
    ) : (
      <>
        <path d="M3.5 21 9.5 4.5h1.2L16.5 21M5.8 15.5h8.6" fill="none" stroke={BLUE} strokeWidth="1.6" />
        <path d="M19 7h9.5M19 12h9.5M19 17h9.5" stroke={INK} strokeWidth="1.4" />
        <path d="M3 26.5h25.5" stroke={INK} strokeWidth="1.4" />
      </>
    )}
  </svg>
);

export const SignatureLineIcon = () => (
  <Small>
    <path d="M2.5 1.5h7l3 3v10h-10z" fill={PAPER} stroke={INK} strokeLinejoin="round" />
    <path d="M5 12.5h6" stroke={INK} strokeWidth="0.8" />
    <path d="M7.2 10.6 13.6 4.2l1.6 1.6-6.4 6.4-2.2.6z" fill="#fff" stroke={BLUE} strokeLinejoin="round" />
  </Small>
);

export const DateTimeIcon = () => (
  <Small>
    <rect x="1.5" y="2.5" width="11" height="11" fill={PAPER} stroke={INK} />
    <path d="M1.5 5.5h11M4.5 1v3M9.5 1v3" stroke={INK} />
    <circle cx="11" cy="11" r="3.8" fill="#fff" stroke={BLUE} strokeWidth="1.3" />
    <path d="M11 9v2.2l1.4.9" fill="none" stroke={BLUE} strokeWidth="1.1" strokeLinecap="round" />
  </Small>
);

export const SymbolIcon = () => (
  <Big>
    <path d="M5 27.5h6.5v-3.2C7.4 22.4 5.2 18.6 5.2 14.4 5.2 8.4 10 4 16 4s10.8 4.4 10.8 10.4c0 4.2-2.2 8-6.3 9.9v3.2H27" fill="none" stroke={INK} strokeWidth="1.7" strokeLinejoin="round" />
  </Big>
);
