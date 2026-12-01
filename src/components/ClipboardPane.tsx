// Ngăn "Bộ nhớ tạm" (giống Office Clipboard của Word): tối đa 24 mục để dán lại bất kỳ lúc nào.
// Nguồn dữ liệu: lịch sử bộ nhớ tạm của Windows (Win+V) nếu đang bật — giống những gì Word hiển thị;
// nếu không, ứng dụng tự thu thập các lần Sao chép/Cắt và nội dung chép từ chương trình khác.
import { useEffect, useRef, useState } from 'react';
import type { Editor } from '@tiptap/react';
import { DOMSerializer } from '@tiptap/pm/model';
import { ClipboardList, FileText, Image as ImageIcon, Loader2, X } from 'lucide-react';
import { useT } from '../i18n';
import { desktop } from '../lib/desktop';
import { insertPlainText, pasteHtml } from '../editor/paste';
import { PasteIcon } from './PasteMenu';

export interface ClipItem {
  id: number;
  html: string;
  text: string;
  image: string | null;
}

const MAX_ITEMS = 24;
let seq = 0;

/** Chữ ký nội dung để so trùng / nhận biết thay đổi. */
const sigOf = (it: { text: string; image: string | null }) => `${it.text}\u0000${it.image?.length ?? 0}:${it.image?.slice(-64) ?? ''}`;

/** CF_HTML (Windows) -> đoạn HTML giữa StartFragment và EndFragment. */
function fragmentOf(cfHtml: string) {
  if (!cfHtml) return '';
  const a = cfHtml.indexOf('<!--StartFragment-->');
  const b = cfHtml.indexOf('<!--EndFragment-->');
  if (a >= 0 && b > a) return cfHtml.slice(a + 20, b);
  const i = cfHtml.indexOf('<');
  return i >= 0 ? cfHtml.slice(i) : '';
}

/** Đọc nội dung hiện tại của bộ nhớ tạm (Electron nếu có, nếu không dùng API của trình duyệt). */
async function readCurrent(): Promise<Omit<ClipItem, 'id'> | null> {
  try {
    if (desktop?.readClipboard) {
      const c = await desktop.readClipboard();
      return { html: c.html, text: c.text, image: c.image };
    }
    const out = { html: '', text: '', image: null as string | null };
    for (const item of await navigator.clipboard.read()) {
      if (!out.html && item.types.includes('text/html')) out.html = await (await item.getType('text/html')).text();
      if (!out.text && item.types.includes('text/plain')) out.text = await (await item.getType('text/plain')).text();
    }
    return out;
  } catch {
    return null;
  }
}

export type ClipSource = 'windows' | 'app';

export function useClipboardHistory(editor: Editor | null) {
  const [items, setItemsState] = useState<ClipItem[]>([]);
  const [source, setSource] = useState<ClipSource>('app');
  const [loading, setLoading] = useState(false);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const sourceRef = useRef(source);
  sourceRef.current = source;
  const dismissed = useRef(new Set<string>()); // mục người dùng đã xóa (không hiện lại)
  const lastSig = useRef<string | null>(null);
  const busy = useRef(false);

  const setItems = (f: (l: ClipItem[]) => ClipItem[]) =>
    setItemsState((cur) => {
      const next = f(cur);
      for (const it of cur) if (!next.includes(it)) dismissed.current.add(sigOf(it));
      return next;
    });

  const add = (it: Omit<ClipItem, 'id'>) => {
    if (!it.text.trim() && !it.image) return;
    const sig = sigOf(it);
    if (dismissed.current.has(sig)) return;
    const same = (x: ClipItem) => sigOf(x) === sig;
    if (itemsRef.current[0] && same(itemsRef.current[0])) return;
    setItemsState((list) => [{ ...it, id: ++seq }, ...list.filter((x) => !same(x))].slice(0, MAX_ITEMS));
  };

  /** Tải lịch sử Win+V; trả về false nếu Windows không cho (tắt lịch sử / không phải Windows). */
  const loadWindowsHistory = async () => {
    if (!desktop?.clipboardHistory || busy.current) return sourceRef.current === 'windows';
    busy.current = true;
    try {
      const h = await desktop.clipboardHistory();
      if (!h.enabled) {
        setSource('app');
        return false;
      }
      const list = h.items
        .map((x) => ({ text: x.text, html: fragmentOf(x.html), image: x.image ? `data:${x.type || 'image/png'};base64,${x.image}` : null }))
        .filter((x) => !dismissed.current.has(sigOf(x)));
      // Giữ id cũ cho các mục không đổi để danh sách không nhấp nháy.
      const prev = new Map(itemsRef.current.map((x) => [sigOf(x), x.id]));
      setItemsState(list.map((x) => ({ ...x, id: prev.get(sigOf(x)) ?? ++seq })));
      setSource('windows');
      return true;
    } finally {
      busy.current = false;
    }
  };

  /** Gọi khi mở ngăn và định kỳ khi ngăn đang mở. */
  const refresh = async (initial = false) => {
    if (initial) {
      setLoading(true);
      const ok = await loadWindowsHistory();
      setLoading(false);
      const c = await readCurrent();
      if (c) lastSig.current = sigOf(c);
      if (!ok && c) add(c);
      return;
    }
    const c = await readCurrent();
    if (!c) return;
    const sig = sigOf(c);
    if (sig === lastSig.current) return; // bộ nhớ tạm không đổi
    lastSig.current = sig;
    if (sourceRef.current === 'windows') await loadWindowsHistory();
    else add(c);
  };

  // Chế độ tự thu thập: ghi nhận các lần Sao chép/Cắt trong trình soạn thảo.
  useEffect(() => {
    if (!editor) return;
    const dom = editor.view.dom;
    const capture = () => {
      if (sourceRef.current === 'windows') return; // lịch sử Windows sẽ tự có mục này
      const { from, to, empty } = editor.state.selection;
      if (empty) return;
      const div = document.createElement('div');
      div.appendChild(DOMSerializer.fromSchema(editor.schema).serializeFragment(editor.state.doc.slice(from, to).content));
      add({ html: div.innerHTML, text: editor.state.doc.textBetween(from, to, '\n', ' '), image: null });
    };
    dom.addEventListener('copy', capture);
    dom.addEventListener('cut', capture);
    return () => {
      dom.removeEventListener('copy', capture);
      dom.removeEventListener('cut', capture);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);

  return { items, setItems, refresh, source, loading };
}

export function ClipboardPane({
  editor,
  items,
  setItems,
  refresh,
  source,
  loading,
  close,
}: {
  editor: Editor;
  items: ClipItem[];
  setItems: (f: (l: ClipItem[]) => ClipItem[]) => void;
  refresh: (initial?: boolean) => Promise<void>;
  source: ClipSource;
  loading: boolean;
  close: () => void;
}) {
  const t = useT();
  // Như Word: khi ngăn đang mở, liên tục cập nhật những gì được chép (kể cả từ chương trình khác).
  useEffect(() => {
    void refresh(true);
    const timer = window.setInterval(() => void refresh(), 1500);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pasteItem = (it: ClipItem) => {
    if (it.image && !it.html && !it.text) editor.chain().focus().setImage({ src: it.image }).run();
    else if (it.html) pasteHtml(editor, it.html, it.text, 'keep');
    else insertPlainText(editor, it.text);
  };

  return (
    <aside className="clip-pane">
      <div className="clip-head">
        <span>{t('clip.title')}</span>
        <button type="button" className="icon-close" title={t('common.close')} onClick={close}>
          <X size={15} />
        </button>
      </div>
      <div className="clip-actions">
        <button type="button" className="btn-secondary" disabled={!items.length} onMouseDown={(e) => e.preventDefault()} onClick={() => [...items].reverse().forEach(pasteItem)}>
          <PasteIcon variant="keep" size={18} /> {t('clip.pasteAll')}
        </button>
        <button type="button" className="btn-secondary" disabled={!items.length} onClick={() => setItems(() => [])}>
          {t('clip.clearAll')}
        </button>
      </div>
      <div className="clip-hint">{items.length ? t('clip.hint') : ''}</div>
      <div className="clip-list">
        {loading && !items.length && (
          <div className="clip-empty">
            <Loader2 size={24} className="spin-anim" />
            <p>{t('clip.loading')}</p>
          </div>
        )}
        {!loading && !items.length && (
          <div className="clip-empty">
            <ClipboardList size={36} strokeWidth={1.2} />
            <p>{t('clip.empty')}</p>
          </div>
        )}
        {items.map((it) => {
          const pic = !!it.image && !it.text;
          return (
            <div key={it.id} className={`clip-item ${pic ? 'pic' : ''}`} role="button" tabIndex={0} title={t('clip.click')} onMouseDown={(e) => e.preventDefault()} onClick={() => pasteItem(it)}>
              <span className="clip-kind">{pic ? <ImageIcon size={16} /> : <FileText size={16} />}</span>
              {pic ? <img src={it.image!} alt="" className="clip-thumb" /> : <span className="clip-text">{it.text}</span>}
              <button
                type="button"
                className="clip-del"
                title={t('clip.delete')}
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  e.stopPropagation();
                  setItems((l) => l.filter((x) => x.id !== it.id));
                }}
              >
                <X size={13} />
              </button>
            </div>
          );
        })}
      </div>
      <div className="clip-count">
        {t('clip.count', { n: items.length, max: MAX_ITEMS })}
        {source === 'app' && desktop?.clipboardHistory && <div className="clip-tip">{t('clip.enableHistory')}</div>}
      </div>
    </aside>
  );
}
