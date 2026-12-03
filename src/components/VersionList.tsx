// Tệp ▸ Thông tin ▸ Phiên bản trước: các bản đã được giữ lại mỗi khi tệp bị ghi đè (Tùy chọn ▸ Lưu).
import { useEffect, useState } from 'react';
import { ExternalLink, History, RotateCcw, Trash2 } from 'lucide-react';
import type { AppApi } from '../appTypes';
import { desktop } from '../lib/desktop';
import { stripExt, baseName } from '../lib/files';
import { useOptions } from '../lib/options';
import { useI18n } from '../i18n';
import { relDate } from './FileList';

type Version = { id: string; time: number; size: number };

const fmtSize = (n: number) => (n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`);

export function VersionList({ app, path, close }: { app: AppApi; path: string; close: () => void }) {
  const { t, lang } = useI18n();
  const opts = useOptions();
  const [list, setList] = useState<Version[] | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const load = () => void desktop?.listVersions?.(path).then(setList, () => setList([]));
  useEffect(load, [path]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!desktop?.listVersions) return null;
  const stamp = (ms: number) =>
    new Date(ms).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });

  return (
    <section className="ver">
      <h3>
        <History size={18} /> {t('ver.title')}
      </h3>
      <p className="muted">{opts.keepVersions ? t('ver.desc', { n: opts.versionDays }) : t('ver.off')}</p>
      {list && !list.length && <p className="ver-empty">{t('ver.none')}</p>}
      {!!list?.length && (
        <div className="ver-list">
          {list.map((v) => (
            <div key={v.id} className={`ver-row ${confirm === v.id ? 'confirm' : ''}`}>
              <div className="ver-when">
                <b>{relDate(v.time, lang, t)}</b>
                <span className="muted">
                  {stamp(v.time)} · {fmtSize(v.size)}
                </span>
              </div>
              {confirm === v.id ? (
                <div className="ver-actions">
                  <span className="ver-q">{t('ver.confirm')}</span>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={async () => {
                      setConfirm(null);
                      if (await app.restoreVersion(path, v.id)) close();
                      else load();
                    }}
                  >
                    {t('ver.restore')}
                  </button>
                  <button type="button" className="btn-secondary" onClick={() => setConfirm(null)}>
                    {t('common.cancel')}
                  </button>
                </div>
              ) : (
                <div className="ver-actions">
                  <button
                    type="button"
                    className="btn-secondary"
                    title={t('ver.openTip')}
                    onClick={async () => {
                      close();
                      await app.openVersion(path, v.id, `${stripExt(baseName(path))} (${t('ver.copyOf', { time: stamp(v.time) })})`);
                    }}
                  >
                    <ExternalLink size={14} /> {t('ver.open')}
                  </button>
                  <button type="button" className="btn-secondary" title={t('ver.restoreTip')} onClick={() => setConfirm(v.id)}>
                    <RotateCcw size={14} /> {t('ver.restore')}
                  </button>
                  <button
                    type="button"
                    className="ver-del"
                    title={t('ver.delete')}
                    onClick={async () => {
                      await desktop!.deleteVersion?.(path, v.id);
                      load();
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
