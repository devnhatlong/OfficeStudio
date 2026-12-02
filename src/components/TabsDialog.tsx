// Hộp thoại Tabs kiểu Word: vị trí tab, danh sách, tab mặc định, căn chỉnh, ký tự dẫn, Đặt / Xóa / Xóa Tất cả.
import { useState } from 'react';
import type { AppApi } from '../appTypes';
import { Modal, SpinField } from './ui';
import { useT, type TKey } from '../i18n';
import { sortTabs, type TabAlign, type TabLeader, type TabStop } from '../editor/tabs';

const fmt = (n: number) => `${Math.round(n * 100) / 100} cm`;
const parsePos = (s: string) => {
  const n = parseFloat(s.replace(',', '.'));
  return Number.isFinite(n) && n >= 0 && n < 60 ? Math.round(n * 100) / 100 : null;
};

export function TabsDialog({ app, close }: { app: AppApi; close: () => void }) {
  const t = useT();
  const { editor } = app;
  const initial = sortTabs(((editor.state.selection.$from.parent.attrs.tabs as TabStop[] | null) ?? []).slice());
  const [list, setList] = useState<TabStop[]>(initial);
  const [posText, setPosText] = useState(initial[0] ? fmt(initial[0].pos) : '');
  const [align, setAlign] = useState<TabAlign>(initial[0]?.align ?? 'left');
  const [leader, setLeader] = useState<TabLeader>(initial[0]?.leader ?? 'none');
  const [defTab, setDefTab] = useState(app.page.defaultTab ?? 1.27);
  const [cleared, setCleared] = useState<number[]>([]);

  const select = (s: TabStop) => {
    setPosText(fmt(s.pos));
    setAlign(s.align);
    setLeader(s.leader);
  };
  /** Đặt (hoặc thay) tab tại vị trí đang nhập; trả về danh sách mới. */
  const setTab = (base = list) => {
    const p = parsePos(posText);
    if (p == null) return base;
    const next = sortTabs([...base.filter((s) => Math.abs(s.pos - p) > 0.001), { pos: p, align, leader }]);
    setList(next);
    setCleared((c) => c.filter((x) => Math.abs(x - p) > 0.001));
    setPosText(fmt(p));
    return next;
  };
  const clearOne = () => {
    const p = parsePos(posText);
    if (p == null) return;
    if (!list.some((s) => Math.abs(s.pos - p) < 0.001)) return;
    setList(list.filter((s) => Math.abs(s.pos - p) > 0.001));
    setCleared((c) => [...c, p]);
    setPosText('');
  };
  const clearAll = () => {
    setCleared((c) => [...c, ...list.map((s) => s.pos)]);
    setList([]);
    setPosText('');
  };
  const ok = () => {
    // Như Word: vị trí đang gõ mà chưa bấm Đặt thì OK cũng đặt luôn.
    const p = parsePos(posText);
    const final = p != null && !list.some((s) => Math.abs(s.pos - p) < 0.001) ? setTab() : list;
    editor.chain().focus().setParagraphFormat({ tabs: final.length ? final : null }).run();
    if (Math.abs(defTab - (app.page.defaultTab ?? 1.27)) > 0.001) app.setPage({ ...app.page, defaultTab: defTab });
    close();
  };

  const radio = <T extends string>(name: string, value: T, cur: T, set: (v: T) => void, label: string) => (
    <label className="radio tabs-radio">
      <input type="radio" name={name} checked={cur === value} onChange={() => set(value)} /> {label}
    </label>
  );

  return (
    <Modal
      title={t('tabs.title')}
      onClose={close}
      width={500}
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
      <div className="tabs-top">
        <div className="tabs-col">
          <label htmlFor="tab-pos">{t('tabs.position')}</label>
          <input id="tab-pos" className="tabs-pos" value={posText} onChange={(e) => setPosText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && setTab()} autoFocus />
          <div className="tabs-list" role="listbox">
            {list.map((s) => (
              <button
                key={s.pos}
                type="button"
                role="option"
                aria-selected={parsePos(posText) === s.pos}
                className={parsePos(posText) === s.pos ? 'checked' : ''}
                onClick={() => select(s)}
              >
                {fmt(s.pos)}
              </button>
            ))}
          </div>
        </div>
        <div className="tabs-col">
          <label>{t('tabs.default')}</label>
          <SpinField value={defTab} unit="cm" step={0.25} min={0.1} max={20} width={150} onChange={setDefTab} />
          <label className="tabs-cleared-label">{t('tabs.toClear')}</label>
          <div className="tabs-cleared">{cleared.map(fmt).join('; ')}</div>
        </div>
      </div>

      <section className="pd-section">
        <div className="pd-title">{t('tabs.alignment')}</div>
        <div className="tabs-grid">
          {(['left', 'center', 'right', 'decimal', 'bar'] as TabAlign[]).map((a) => radio('tab-align', a, align, setAlign, t(`tabs.align.${a}` as TKey)))}
        </div>
      </section>
      <section className="pd-section">
        <div className="pd-title">{t('tabs.leader')}</div>
        <div className="tabs-grid">
          {radio('tab-leader', 'none', leader, setLeader, `1 ${t('tabs.none')}`)}
          {radio('tab-leader', 'dot', leader, setLeader, '2 .......')}
          {radio('tab-leader', 'dash', leader, setLeader, '3 -------')}
          {radio('tab-leader', 'underline', leader, setLeader, '4 ____')}
        </div>
      </section>

      <div className="tabs-buttons">
        <button type="button" className="btn-secondary" onClick={() => setTab()}>
          {t('tabs.set')}
        </button>
        <button type="button" className="btn-secondary" onClick={clearOne}>
          {t('tabs.clear')}
        </button>
        <button type="button" className="btn-secondary" onClick={clearAll}>
          {t('tabs.clearAll')}
        </button>
      </div>
    </Modal>
  );
}
