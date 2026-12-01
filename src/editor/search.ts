// Tìm kiếm & thay thế: tô sáng mọi kết quả, di chuyển giữa các kết quả, thay thế một/tất cả.
import { Extension } from '@tiptap/react';
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import type { Node as PMNode } from '@tiptap/pm/model';

export interface SearchOptions {
  term: string;
  caseSensitive: boolean;
  wholeWord: boolean;
}
export interface Match {
  from: number;
  to: number;
}
export interface SearchState extends SearchOptions {
  results: Match[];
  index: number;
  deco: DecorationSet;
}

export const searchKey = new PluginKey<SearchState>('search');

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    search: {
      setSearch: (opts: SearchOptions) => ReturnType;
      clearSearch: () => ReturnType;
      gotoMatch: (delta: 1 | -1) => ReturnType;
      replaceMatch: (text: string) => ReturnType;
      replaceAllMatches: (text: string) => ReturnType;
    };
  }
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function findAll(doc: PMNode, o: SearchOptions): Match[] {
  const out: Match[] = [];
  if (!o.term) return out;
  const body = escapeRe(o.term);
  const src = o.wholeWord ? `(?<![\\p{L}\\p{N}_])${body}(?![\\p{L}\\p{N}_])` : body;
  const re = new RegExp(src, o.caseSensitive ? 'gu' : 'giu');
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    let text = '';
    const map: number[] = [];
    node.forEach((child, offset) => {
      if (child.isText && child.text) {
        for (let i = 0; i < child.text.length; i++) map.push(pos + 1 + offset + i);
        text += child.text;
      } else {
        map.push(pos + 1 + offset);
        text += '￼';
      }
    });
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) {
      if (!m[0].length) {
        re.lastIndex++;
        continue;
      }
      out.push({ from: map[m.index], to: map[m.index + m[0].length - 1] + 1 });
    }
    return false;
  });
  return out;
}

function decorate(doc: PMNode, results: Match[], index: number) {
  return DecorationSet.create(
    doc,
    results.map((r, i) => Decoration.inline(r.from, r.to, { class: i === index ? 'search-match current' : 'search-match' })),
  );
}

const EMPTY: SearchState = { term: '', caseSensitive: false, wholeWord: false, results: [], index: -1, deco: DecorationSet.empty };

export const Search = Extension.create({
  name: 'search',

  addCommands() {
    return {
      setSearch:
        (opts) =>
        ({ tr, state, dispatch }) => {
          if (dispatch) {
            const results = findAll(state.doc, opts);
            const head = state.selection.from;
            let index = results.findIndex((r) => r.from >= head);
            if (index < 0) index = results.length ? 0 : -1;
            tr.setMeta(searchKey, { ...opts, results, index });
          }
          return true;
        },
      clearSearch:
        () =>
        ({ tr, dispatch }) => {
          if (dispatch) tr.setMeta(searchKey, { term: '', caseSensitive: false, wholeWord: false, results: [], index: -1 });
          return true;
        },
      gotoMatch:
        (delta) =>
        ({ tr, state, dispatch }) => {
          const s = searchKey.getState(state);
          if (!s || !s.results.length) return false;
          const index = (s.index + delta + s.results.length) % s.results.length;
          if (dispatch) {
            const r = s.results[index];
            tr.setMeta(searchKey, { ...s, index });
            tr.setSelection(TextSelection.create(tr.doc, r.from, r.to)).scrollIntoView();
          }
          return true;
        },
      replaceMatch:
        (text) =>
        ({ tr, state, dispatch }) => {
          const s = searchKey.getState(state);
          if (!s || s.index < 0 || !s.results[s.index]) return false;
          if (dispatch) {
            const r = s.results[s.index];
            tr.insertText(text, r.from, r.to);
            const results = findAll(tr.doc, s);
            const at = r.from + text.length;
            let index = results.findIndex((m) => m.from >= at);
            if (index < 0) index = results.length ? 0 : -1;
            tr.setMeta(searchKey, { ...s, results, index });
            if (index >= 0) tr.setSelection(TextSelection.create(tr.doc, results[index].from, results[index].to)).scrollIntoView();
          }
          return true;
        },
      replaceAllMatches:
        (text) =>
        ({ tr, state, dispatch }) => {
          const s = searchKey.getState(state);
          if (!s || !s.results.length) return false;
          if (dispatch) {
            for (const r of [...s.results].reverse()) tr.insertText(text, r.from, r.to);
            tr.setMeta(searchKey, { ...s, results: findAll(tr.doc, s), index: -1 });
          }
          return true;
        },
    };
  },

  addProseMirrorPlugins() {
    return [
      new Plugin<SearchState>({
        key: searchKey,
        state: {
          init: () => EMPTY,
          apply(tr, value, _old, newState) {
            const meta = tr.getMeta(searchKey) as Omit<SearchState, 'deco'> | undefined;
            if (meta) return { ...meta, deco: decorate(newState.doc, meta.results, meta.index) };
            if (tr.docChanged && value.term) {
              const results = findAll(newState.doc, value);
              const index = Math.min(value.index, results.length - 1);
              return { ...value, results, index, deco: decorate(newState.doc, results, index) };
            }
            return value;
          },
        },
        props: { decorations: (state) => searchKey.getState(state)?.deco },
      }),
    ];
  },
});
