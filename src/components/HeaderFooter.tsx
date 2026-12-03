// Đầu trang / Chân trang trên từng tờ giấy, và trình sửa ngay tại chỗ (nhấp đúp vào lề trên/dưới như Word).
import { useEffect, useRef, type ReactElement } from 'react';
import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { TextAlign } from '@tiptap/extension-text-align';
import { TextStyleKit } from '@tiptap/extension-text-style';
import { CM, layoutMargins, mirrorShift, type PageSettings } from '../lib/page';
import { PageField, hfOf, partFor, renderHF, setHF, type HFKey } from '../editor/headerFooter';
import { useT } from '../i18n';

export interface HFEditState {
  kind: 'header' | 'footer';
  /** Trang đang sửa (0 = trang đầu). */
  page: number;
}

interface Geo {
  pages: number;
  W: number;
  H: number;
  page: PageSettings;
  sheetPos: (i: number) => { left: number; top: number };
}

/** Vị trí vùng đầu trang / chân trang của trang i (toạ độ trong page-stack). */
export function hfBox(g: Geo, kind: 'header' | 'footer', i: number) {
  const m = layoutMargins(g.page);
  const shift = mirrorShift(g.page, i);
  const [l, r] = shift ? [m.right, m.left] : [m.left, m.right];
  const { left, top } = g.sheetPos(i);
  const x = left + shift + l * CM;
  const width = g.W - (l + r) * CM;
  if (kind === 'header') return { left: x, width, top: top + (g.page.headerDist ?? 1.27) * CM, bottom: undefined as number | undefined };
  return { left: x, width, top: undefined as number | undefined, bottom: top + g.H - (g.page.footerDist ?? 1.27) * CM };
}

/** Đầu trang / chân trang hiển thị (mờ) trên mọi trang. */
export function HFLayer({ editor, editing, ...g }: Geo & { editor: Editor; editing: HFEditState | null }) {
  const hf = hfOf(editor.state.doc);
  const items: ReactElement[] = [];
  for (let i = 0; i < g.pages; i++) {
    for (const kind of ['header', 'footer'] as const) {
      const key = partFor(g.page.diffFirst, kind, i);
      const part = hf[key];
      // Phần đang được sửa ở chính trang này do trình sửa vẽ.
      if (editing && editing.kind === kind && editing.page === i) continue;
      if (!part?.html || !part.html.replace(/<[^>]+>/g, '').trim()) continue;
      const b = hfBox(g, kind, i);
      items.push(
        <div
          key={`${kind}-${i}`}
          className={`hf-area doc ${kind} ${editing ? 'active' : ''}`}
          style={{ left: b.left, width: b.width, top: b.top, ...(b.bottom != null ? { top: b.bottom, transform: 'translateY(-100%)' } : {}) }}
          dangerouslySetInnerHTML={{ __html: renderHF(part.html, i + 1, g.pages, hf) }}
        />,
      );
    }
  }
  return <>{items}</>;
}

/** Trình sửa đầu trang / chân trang đặt đúng chỗ trên trang (chế độ sửa như Word). */
export function HFEditor({ app, editing, onEditor, onClose, ...g }: Geo & {
  app: { editor: Editor };
  editing: HFEditState;
  onEditor: (e: Editor | null) => void;
  onClose: () => void;
}) {
  const t = useT();
  const key: HFKey = partFor(g.page.diffFirst, editing.kind, editing.page);
  const hf = hfOf(app.editor.state.doc);
  const initial = hf[key]?.json ?? { type: 'doc', content: [{ type: 'paragraph' }] };
  const keyRef = useRef(key);
  keyRef.current = key;
  const ed = useEditor(
    {
      extensions: [
        StarterKit.configure({ heading: false, codeBlock: false, blockquote: false, horizontalRule: false }),
        TextStyleKit.configure({ lineHeight: false, backgroundColor: false }),
        TextAlign.configure({ types: ['paragraph'], alignments: ['left', 'center', 'right', 'justify'] }),
        PageField.configure({ page: editing.page + (hf.numStart ?? 1), total: g.pages, fmt: hf.numFormat ?? 'decimal' }),
      ],
      content: initial,
      autofocus: 'end',
      editorProps: {
        attributes: { class: 'doc hf-editor' },
        handleKeyDown: (_v, e) => {
          if (e.key === 'Escape') {
            onClose();
            return true;
          }
          return false;
        },
      },
      onUpdate: ({ editor }) => setHF(app.editor, { [keyRef.current]: { json: editor.getJSON(), html: editor.getHTML() } }),
    },
    [key, editing.page, g.pages],
  );
  useEffect(() => {
    onEditor(ed);
    return () => onEditor(null);
  }, [ed]); // eslint-disable-line react-hooks/exhaustive-deps

  const b = hfBox(g, editing.kind, editing.page);
  const first = g.page.diffFirst && editing.page === 0;
  const label = t(editing.kind === 'header' ? (first ? 'hf.firstHeader' : 'hf.header') : first ? 'hf.firstFooter' : 'hf.footer');
  const { top: pageTop } = g.sheetPos(editing.page);
  // Đường kẻ phân cách vùng đầu/chân trang với thân bài (đúng mép lề trên / dưới), kèm nhãn như Word.
  const m = layoutMargins(g.page);
  const lineY = editing.kind === 'header' ? pageTop + m.top * CM : pageTop + g.H - m.bottom * CM;
  const sheetLeft = g.sheetPos(editing.page).left + mirrorShift(g.page, editing.page);
  return (
    <>
      <div className={`hf-line ${editing.kind}`} style={{ left: sheetLeft, width: g.W, top: lineY }}>
        <span className="hf-tag">{label}</span>
      </div>
      <div
        className={`hf-edit ${editing.kind}`}
        style={{ left: b.left, width: b.width, top: b.top, ...(b.bottom != null ? { top: b.bottom, transform: 'translateY(-100%)' } : {}) }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <EditorContent editor={ed} />
      </div>
    </>
  );
}
