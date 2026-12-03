// Danh sách tệp kiểu màn hình Trang chủ của Word: nút "Gần đây / Yêu thích", ô tìm tệp,
// cột Tên (kèm vị trí rút gọn "Màn hình nền » a") và Ngày sửa đổi ("Vừa xong", "3 giờ trước", "Hôm qua lúc 18:23").
import { useEffect, useMemo, useState } from 'react';
import { Search, Star } from 'lucide-react';
import { baseName } from '../lib/files';
import { desktop } from '../lib/desktop';
import { useI18n, type Lang, type TFn } from '../i18n';

const FAV_KEY = 'officestudio.writer.favorites';
const loadFavs = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(FAV_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
};

/** Biểu tượng tệp riêng của OfficeStudio: tờ giấy gấp góc + dải màu theo loại tệp. */
export function FileIcon({ path, size = 32 }: { path: string; size?: number }) {
  const ext = (path.split('.').pop() ?? '').toLowerCase();
  const color = { docx: '#0f6e63', doc: '#0f6e63', html: '#d0611f', htm: '#d0611f', md: '#6b4fbb', txt: '#6b706c' }[ext] ?? '#6b706c';
  const label = ext === 'htm' ? 'HTML' : ext.slice(0, 4).toUpperCase();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className="fl-icon">
      <path d="M8 3.5h11l7 7v18a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1v-24a1 1 0 0 1 1-1z" fill="#fff" stroke="#9aa09c" />
      <path d="M19 3.5v6a1 1 0 0 0 1 1h6" fill="#eef0ed" stroke="#9aa09c" />
      <path d="M11 14h11M11 17h11M11 20h8" stroke="#c4c8c4" strokeWidth="1.2" />
      <rect x="3" y="21" width="20" height="8.5" rx="1.5" fill={color} />
      <text x="13" y="27.6" textAnchor="middle" fontSize="6.4" fontWeight="700" fill="#fff" fontFamily="Segoe UI, sans-serif">
        {label}
      </text>
    </svg>
  );
}

type Dirs = { home: string; desktop: string; documents: string; downloads: string } | null;

/** Thư mục chứa tệp, rút gọn như Word: "Màn hình nền » a", "E: » PV01 » ...". */
function locationOf(path: string, dirs: Dirs, t: TFn) {
  const dir = path.replace(/[\\/][^\\/]*$/, '');
  const norm = (s: string) => s.replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase();
  const known: [string | undefined, string][] = [
    [dirs?.desktop, t('fl.desktop')],
    [dirs?.documents, t('fl.documents')],
    [dirs?.downloads, t('fl.downloads')],
  ];
  for (const [base, name] of known) {
    if (!base) continue;
    const b = norm(base);
    const d = norm(dir);
    if (d === b || d.startsWith(b + '\\')) {
      const rest = dir.slice(base.replace(/[\\/]+$/, '').length).split(/[\\/]/).filter(Boolean);
      return [name, ...rest].join(' » ');
    }
  }
  return dir.split(/[\\/]/).filter(Boolean).join(' » ');
}

/** Ngày sửa đổi kiểu Word. */
export function relDate(ms: number, lang: Lang, t: TFn) {
  const d = new Date(ms);
  const now = new Date();
  const diff = (now.getTime() - ms) / 1000;
  const time = d.toLocaleTimeString(lang === 'vi' ? 'vi-VN' : 'en-US', { hour: 'numeric', minute: '2-digit' });
  const day0 = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((day0(now) - day0(d)) / 86400000);
  if (diff < 60) return t('fl.justNow');
  if (diff < 3600) return t('fl.minAgo', { n: Math.floor(diff / 60) });
  if (days === 0) return t('fl.hAgo', { n: Math.floor(diff / 3600) });
  if (days === 1) return t('fl.yesterday', { time });
  if (days < 7) return t('fl.weekday', { day: d.toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US', { weekday: lang === 'vi' ? 'long' : 'short' }), time });
  return d.toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US');
}

export function FileList({ files, onOpen, limit, onMore }: { files: string[]; onOpen: (path: string) => void; limit?: number; onMore?: () => void }) {
  const { t, lang } = useI18n();
  const [tab, setTab] = useState<'recent' | 'favorites'>('recent');
  const [q, setQ] = useState('');
  const [favs, setFavs] = useState(loadFavs);
  const [stats, setStats] = useState<Record<string, number | null>>({});
  const [dirs, setDirs] = useState<Dirs>(null);

  useEffect(() => {
    let live = true;
    desktop?.appPaths?.().then((d) => live && setDirs(d));
    return () => {
      live = false;
    };
  }, []);
  const key = files.join('|') + '|' + favs.join('|');
  useEffect(() => {
    let live = true;
    const all = [...new Set([...files, ...favs])];
    desktop?.fileStats?.(all).then((list) => live && setStats(Object.fromEntries(list.map((s) => [s.path, s.mtime]))));
    return () => {
      live = false;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleFav = (p: string) => {
    const next = favs.includes(p) ? favs.filter((x) => x !== p) : [p, ...favs];
    localStorage.setItem(FAV_KEY, JSON.stringify(next));
    setFavs(next);
  };

  const source = tab === 'recent' ? files : favs;
  const list = useMemo(() => {
    const f = q.trim().toLowerCase();
    return f ? source.filter((p) => baseName(p).toLowerCase().includes(f)) : source;
  }, [source, q]);
  const shown = limit && !q ? list.slice(0, limit) : list;

  return (
    <div className="fl">
      <div className="fl-bar">
        <div className="fl-pills" role="tablist">
          {(['recent', 'favorites'] as const).map((id) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} className={`fl-pill ${tab === id ? 'on' : ''}`} onClick={() => setTab(id)}>
              {t(id === 'recent' ? 'fl.recent' : 'fl.favorites')}
            </button>
          ))}
        </div>
        <label className="fl-search">
          <Search size={16} />
          <input placeholder={t('fl.search')} value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </div>
      <div className="fl-head">
        <span>{t('fl.name')}</span>
        <span>{t('fl.modified')}</span>
      </div>
      {shown.length === 0 && <div className="fl-empty">{q ? t('fl.noMatch') : t(tab === 'recent' ? 'bs.noRecent' : 'fl.noFavs')}</div>}
      {shown.map((p) => {
        const m = stats[p];
        const missing = m === null;
        const fav = favs.includes(p);
        return (
          <div key={p} className={`fl-row ${missing ? 'missing' : ''}`} role="button" tabIndex={0} title={p} onClick={() => onOpen(p)} onKeyDown={(e) => e.key === 'Enter' && onOpen(p)}>
            <FileIcon path={p} />
            <span className="fl-name">
              <b>{baseName(p)}</b>
              <small>{missing ? t('fl.missing') : locationOf(p, dirs, t)}</small>
            </span>
            <button
              type="button"
              className={`fl-fav ${fav ? 'on' : ''}`}
              title={t(fav ? 'fl.unfav' : 'fl.fav')}
              onClick={(e) => {
                e.stopPropagation();
                toggleFav(p);
              }}
            >
              <Star size={16} fill={fav ? 'currentColor' : 'none'} />
            </button>
            <span className="fl-date">{m ? relDate(m, lang, t) : ''}</span>
          </div>
        );
      })}
      {onMore && list.length > (limit ?? Infinity) && !q && (
        <div className="fl-more">
          <button type="button" className="bs-more" onClick={onMore}>
            {t('fl.moreDocs')} <span aria-hidden>→</span>
          </button>
        </div>
      )}
    </div>
  );
}
