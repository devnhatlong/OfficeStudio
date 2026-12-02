// "Sao chép dưới dạng Markdown" (menu chuột phải như Word): chuyển vùng chọn sang Markdown.
import type { Editor, JSONContent } from '@tiptap/react';

const esc = (s: string) => s.replace(/([\\`*_[\]#|])/g, '\\$1');

function inline(nodes: JSONContent[] | undefined): string {
  let out = '';
  for (const n of nodes ?? []) {
    if (n.type === 'hardBreak') {
      out += '  \n';
      continue;
    }
    if (n.type === 'image') {
      out += `![](${n.attrs?.src?.startsWith('data:') ? '' : n.attrs?.src ?? ''})`;
      continue;
    }
    if (n.type !== 'text') continue;
    const marks = (n.marks ?? []).map((m) => m.type);
    let t = marks.includes('code') ? '`' + (n.text ?? '') + '`' : esc(n.text ?? '');
    if (marks.includes('code')) {
      out += t;
      continue;
    }
    if (marks.includes('bold')) t = `**${t}**`;
    if (marks.includes('italic')) t = `*${t}*`;
    if (marks.includes('strike')) t = `~~${t}~~`;
    const link = n.marks?.find((m) => m.type === 'link');
    if (link) t = `[${t}](${link.attrs?.href ?? ''})`;
    out += t;
  }
  return out;
}

function block(n: JSONContent, indent = ''): string {
  const c = n.content;
  switch (n.type) {
    case 'paragraph':
      return indent + inline(c);
    case 'heading':
      return '#'.repeat(n.attrs?.level ?? 1) + ' ' + inline(c);
    case 'blockquote':
      return (c ?? []).map((b) => block(b)).join('\n\n').split('\n').map((l) => '> ' + l).join('\n');
    case 'codeBlock':
      return '```\n' + (c ?? []).map((x) => x.text ?? '').join('') + '\n```';
    case 'horizontalRule':
      return '---';
    case 'bulletList':
    case 'orderedList': {
      let i = Number(n.attrs?.start ?? 1);
      return (c ?? [])
        .map((item) => {
          const mark = n.type === 'bulletList' ? '- ' : `${i++}. `;
          const parts = (item.content ?? []).map((b, k) =>
            b.type === 'bulletList' || b.type === 'orderedList' ? block(b, indent + '   ') : (k === 0 ? indent + mark : indent + '   ') + inline(b.content),
          );
          return parts.join('\n');
        })
        .join('\n');
    }
    case 'table': {
      const rows = (c ?? []).map((r) => (r.content ?? []).map((cell) => (cell.content ?? []).map((p) => inline(p.content)).join(' ').replace(/\|/g, '\\|')));
      if (!rows.length) return '';
      const w = Math.max(...rows.map((r) => r.length));
      const line = (r: string[]) => '| ' + Array.from({ length: w }, (_, k) => r[k] ?? '').join(' | ') + ' |';
      return [line(rows[0]), '|' + ' --- |'.repeat(w), ...rows.slice(1).map(line)].join('\n');
    }
    case 'pageBreak':
      return '';
    default:
      return c ? c.map((b) => block(b, indent)).join('\n\n') : '';
  }
}

/** Markdown của vùng chọn (vùng chọn trong một đoạn → chỉ phần chữ). */
export function selectionToMarkdown(editor: Editor): string {
  const slice = editor.state.selection.content();
  const nodes = slice.content.toJSON() as JSONContent[] | null;
  if (!nodes) return '';
  // Vùng chọn nằm gọn trong một đoạn: slice là một đoạn văn bị cắt — vẫn xử lý như khối.
  return nodes.map((n) => block(n)).filter((s) => s !== '').join('\n\n');
}
