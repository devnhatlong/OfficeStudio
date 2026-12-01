// Biểu tượng có màu cho nhóm Bộ nhớ tạm (theo phong cách biểu tượng Office).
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
