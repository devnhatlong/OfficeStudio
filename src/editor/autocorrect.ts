// Tự sửa khi gõ (như AutoCorrect của Word), điều khiển bằng Tệp ▸ Tùy chọn ▸ Soát lỗi:
//  • Tự thay thế: "(c)" → ©, "->" → →... (bảng sửa được trong Tùy chọn).
//  • Viết hoa chữ đầu câu: làm khi gõ xong từ (dấu cách / dấu câu) — không can thiệp lúc bộ gõ Telex/VNI đang ghép dấu;
//    bỏ qua sau các chữ viết tắt hay gặp trong tiếng Việt (TP., Q., P., TS., ThS., v.v.).
//  • Tắt "Tự tạo danh sách": gõ "1. " / "- " / "* " ở đầu đoạn thì giữ nguyên chữ, không đổi thành danh sách.
// Ctrl+Z ngay sau khi tự sửa chỉ hoàn tác phần tự sửa (giữ lại ký tự vừa gõ), như Word.
import { Extension } from '@tiptap/react';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { closeHistory } from '@tiptap/pm/history';
import { getOptions } from '../lib/options';

/** Ký tự kết thúc một từ. */
const BOUNDARY = /^[\s.,;:!?)\]}"'”’…]$/;
/** Chữ viết tắt không kết thúc câu (so sánh không phân biệt hoa thường). */
const ABBREV = new Set(
  [
    'tp', 'q', 'p', 'tx', 'tt', 'h', 'x', 'đ', 'ts', 'ths', 'pgs', 'gs', 'bs', 'ks', 'cn', 'ls', 'nxb', 'tr', 'st', 'vd', 'v.v', 'v/v', 'k/g',
    'mr', 'mrs', 'ms', 'dr', 'prof', 'no', 'vs', 'etc', 'e.g', 'i.e', 'jr', 'sr', 'co', 'ltd', 'inc', 'fig', 'tel',
  ].map((s) => s.toLowerCase()),
);

const isLower = (ch: string) => ch !== ch.toUpperCase() && ch === ch.toLowerCase();

/** Từ cuối trong đoạn chữ phía trước con trỏ có đứng đầu câu không. */
function startsSentence(before: string) {
  const t = before.replace(/[\s"'“‘(\[]+$/, '');
  if (!t) return true; // đầu đoạn
  if (!/[.!?…]$/.test(t)) return false;
  if (before.length === t.length) return false; // "a.b" — chưa có dấu cách sau dấu chấm
  const prev = t.match(/(\S+)$/)?.[1] ?? '';
  const core = prev.replace(/^[("'“‘[]+/, '').replace(/[.!?…]+$/, '').toLowerCase();
  if (/[!?…]$/.test(prev)) return true;
  if (ABBREV.has(core)) return false;
  if (/^\p{L}$/u.test(core)) return false; // chữ cái đầu của tên: "Nguyễn V. An"
  return true;
}

export const AutoCorrect = Extension.create({
  name: 'autoCorrect',
  priority: 1100, // trước các input rule của TipTap
  addKeyboardShortcuts() {
    return {
      // Như Word: Backspace ở đầu đoạn có thụt đầu dòng thì bỏ phần thụt trước; bấm thêm lần nữa mới nối với đoạn trên.
      Backspace: () => {
        const { view, state } = this.editor;
        const { selection } = state;
        const $from = selection.$from;
        if (!selection.empty || $from.parentOffset !== 0 || !$from.parent.isTextblock) return false;
        for (let d = $from.depth - 1; d > 0; d--) if ($from.node(d).type.name === 'listItem') return false; // danh sách: để lệnh danh sách xử lý
        const pos = $from.before();
        const dom = view.nodeDOM(pos);
        const own = $from.parent.attrs.indentFirst as number | null | undefined;
        const shown = dom instanceof HTMLElement ? parseFloat(getComputedStyle(dom).textIndent) || 0 : 0;
        if (!(own != null ? own > 0 : shown > 0.5)) return false;
        view.dispatch(state.tr.setNodeMarkup(pos, undefined, { ...$from.parent.attrs, indentFirst: 0 }));
        return true;
      },
    };
  },
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('autoCorrect'),
        props: {
          handleTextInput(view, from, to, text) {
            const o = getOptions();
            const { state } = view;
            const $from = state.doc.resolve(from);
            const parent = $from.parent;
            if (!parent.isTextblock || parent.type.spec.code || from !== to) return false;
            const before = parent.textBetween(0, $from.parentOffset, undefined, '￼');

            // Không tự tạo danh sách: chặn input rule "1. ", "- ", "* ", "+ " ở đầu đoạn.
            if (!o.autoLists && text === ' ' && /^(\d+[.)]|[-+*])$/.test(before) && parent.type.name === 'paragraph') {
              view.dispatch(state.tr.insertText(' ', from, to));
              return true;
            }

            // Tự thay thế ký hiệu: thay ngay khi gõ ký tự cuối (vd. ")" của "(c)", ">" của "->").
            if (o.replaceText) {
              const typed = before + text;
              for (const [k, v] of o.replacements) {
                if (!k || !v || /[\p{L}\p{N}]$/u.test(k)) continue;
                if (!typed.endsWith(k) || !k.endsWith(text)) continue;
                const at = typed.length - k.length;
                if (at > 0 && /[\p{L}\p{N}]/u.test(typed[at - 1]) && /^[\p{L}\p{N}]/u.test(k)) continue;
                const start = from - (k.length - text.length);
                if (start < $from.start()) continue;
                view.dispatch(state.tr.insertText(text, from, to));
                view.dispatch(closeHistory(view.state.tr).insertText(v, start, start + k.length));
                return true;
              }
            }

            if (!BOUNDARY.test(text)) return false;
            const word = before.match(/([^\s]+)$/)?.[1];
            if (!word) return false;
            const wStart = from - word.length;
            let repl: string | null = null;

            // Tự thay thế từ (mục kết thúc bằng chữ/số): làm khi gõ xong từ.
            if (o.replaceText) {
              for (const [k, v] of o.replacements) {
                if (!k || !v || !/[\p{L}\p{N}]$/u.test(k)) continue;
                if (word === k || word.toLowerCase() === k.toLowerCase()) {
                  repl = /^\p{Lu}/u.test(word) && !/^\p{Lu}/u.test(v) ? v[0].toUpperCase() + v.slice(1) : v;
                  break;
                }
              }
            }

            // Viết hoa chữ đầu câu.
            if (o.autoCapitalize && (text === ' ' || /[.!?,;:]/.test(text))) {
              const w = repl ?? word;
              const lead = w.match(/^[("'“‘[]*/)?.[0].length ?? 0;
              const ch = w[lead];
              const urlish = /[@/\\]|^\w+\.\w+/.test(w) || /\d/.test(w);
              if (ch && isLower(ch) && !urlish && startsSentence(before.slice(0, before.length - word.length))) {
                repl = w.slice(0, lead) + ch.toUpperCase() + w.slice(lead + 1);
              }
            }

            if (repl == null || repl === word) return false;
            view.dispatch(state.tr.insertText(text, from, to));
            view.dispatch(closeHistory(view.state.tr).insertText(repl, wStart, wStart + word.length));
            return true;
          },
        },
      }),
    ];
  },
});
