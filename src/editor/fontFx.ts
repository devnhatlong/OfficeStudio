// Hiệu ứng ký tự của hộp thoại Phông chữ (tab Phông chữ + Nâng cao), lưu trong thuộc tính `fx` của mark textStyle.
// Gạch chân đơn không màu vẫn dùng mark underline (để nút U trên Ribbon sáng); các kiểu khác nằm trong fx.
import type { Editor } from '@tiptap/react';
import { useEffect, useState } from 'react';
import { desktop } from '../lib/desktop';
import { FONTS } from './format';

export type UnderlineStyle = 'single' | 'double' | 'thick' | 'dotted' | 'dashed' | 'wave';
export const UNDERLINE_STYLES: UnderlineStyle[] = ['single', 'double', 'thick', 'dotted', 'dashed', 'wave'];
export type Ligatures = 'none' | 'standard' | 'contextual' | 'historical' | 'all';
export type NumSpacing = 'proportional' | 'tabular';
export type NumForms = 'lining' | 'oldstyle';

export interface FontFx {
  /** Kiểu gạch chân (khi khác "đơn không màu"). */
  u?: UnderlineStyle;
  /** Màu gạch chân. */
  uc?: string;
  /** Gạch ngang đôi. */
  dstrike?: boolean;
  /** Chữ hoa nhỏ / tất cả chữ hoa. */
  caps?: 'small' | 'all';
  /** Chữ ẩn. */
  hidden?: boolean;
  /** Khoảng cách ký tự (pt, âm = co lại). */
  sp?: number;
  /** Vị trí (pt, dương = nâng lên). */
  pos?: number;
  /** Kerning cho phông từ N pt trở lên. */
  kern?: number;
  lig?: Ligatures;
  nsp?: NumSpacing;
  nform?: NumForms;
  /** Bộ kiểu (stylistic set) 1-20. */
  ss?: number;
  /** Dùng ký tự thay thế theo ngữ cảnh. */
  calt?: boolean;
}

export function parseFx(v: unknown): FontFx | null {
  try {
    const o = typeof v === 'string' ? JSON.parse(v) : v;
    if (!o || typeof o !== 'object') return null;
    const fx = clean(o as FontFx);
    return Object.keys(fx).length ? fx : null;
  } catch {
    return null;
  }
}
/** Bỏ các khoá rỗng / mặc định. */
export function clean(fx: FontFx): FontFx {
  const out: FontFx = {};
  if (fx.u && UNDERLINE_STYLES.includes(fx.u)) out.u = fx.u;
  if (fx.uc && out.u) out.uc = fx.uc;
  if (fx.dstrike) out.dstrike = true;
  if (fx.caps === 'small' || fx.caps === 'all') out.caps = fx.caps;
  if (fx.hidden) out.hidden = true;
  if (fx.sp) out.sp = Math.round(fx.sp * 10) / 10;
  if (fx.pos) out.pos = Math.round(fx.pos * 10) / 10;
  if (fx.kern) out.kern = fx.kern;
  if (fx.lig && fx.lig !== 'none') out.lig = fx.lig;
  if (fx.nsp) out.nsp = fx.nsp;
  if (fx.nform) out.nform = fx.nform;
  if (fx.ss && fx.ss >= 1 && fx.ss <= 20) out.ss = Math.round(fx.ss);
  if (fx.calt) out.calt = true;
  return out;
}

const LIG_CSS: Record<Ligatures, string> = {
  none: 'none',
  standard: 'common-ligatures no-contextual',
  contextual: 'common-ligatures contextual',
  historical: 'historical-ligatures discretionary-ligatures',
  all: 'common-ligatures discretionary-ligatures historical-ligatures contextual',
};

/** CSS của các hiệu ứng (dùng cho văn bản và khung xem trước). */
export function fxCss(fx: FontFx | null): Record<string, string> {
  const s: Record<string, string> = {};
  if (!fx) return s;
  if (fx.u) {
    s['text-decoration-line'] = 'underline';
    s['text-decoration-style'] = fx.u === 'wave' ? 'wavy' : fx.u === 'thick' ? 'solid' : fx.u === 'single' ? 'solid' : fx.u;
    if (fx.u === 'thick') s['text-decoration-thickness'] = '0.12em';
    if (fx.uc) s['text-decoration-color'] = fx.uc;
    s['text-decoration-skip-ink'] = 'none';
  }
  if (fx.dstrike) {
    // Hai vạch ngang vẽ bằng nền để không đụng tới text-decoration của gạch chân.
    const line = 'linear-gradient(currentColor, currentColor)';
    s['background-image'] = `${line}, ${line}`;
    s['background-size'] = '100% 0.06em, 100% 0.06em';
    s['background-position'] = '0 calc(55% - 0.09em), 0 calc(55% + 0.09em)';
    s['background-repeat'] = 'no-repeat';
  }
  if (fx.caps === 'small') s['font-variant-caps'] = 'small-caps';
  if (fx.caps === 'all') s['text-transform'] = 'uppercase';
  if (fx.sp) s['letter-spacing'] = `${fx.sp}pt`;
  if (fx.pos) s['vertical-align'] = `${fx.pos}pt`;
  if (fx.kern) s['font-kerning'] = 'normal';
  if (fx.lig) s['font-variant-ligatures'] = LIG_CSS[fx.lig];
  const num = [fx.nsp === 'proportional' ? 'proportional-nums' : fx.nsp === 'tabular' ? 'tabular-nums' : '', fx.nform === 'lining' ? 'lining-nums' : fx.nform === 'oldstyle' ? 'oldstyle-nums' : '']
    .filter(Boolean)
    .join(' ');
  if (num) s['font-variant-numeric'] = num;
  const feat = [fx.ss ? `"ss${String(fx.ss).padStart(2, '0')}" 1` : '', fx.calt ? '"calt" 1' : ''].filter(Boolean).join(', ');
  if (feat) s['font-feature-settings'] = feat;
  return s;
}
export const cssText = (s: Record<string, string>) => Object.entries(s).map(([k, v]) => `${k}:${v}`).join(';');
/** Dạng style của React (camelCase). */
export const reactStyle = (s: Record<string, string>) =>
  Object.fromEntries(Object.entries(s).map(([k, v]) => [k.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase()), v]));

export const fxOf = (editor: Editor): FontFx => parseFx(editor.getAttributes('textStyle').fx) ?? {};

/** Ghép các khoá fx đã đổi vào fx sẵn có của từng đoạn chữ trong vùng chọn. */
export function applyFxPatch(editor: Editor, patch: Partial<Record<keyof FontFx, unknown>>) {
  const keys = Object.keys(patch) as (keyof FontFx)[];
  if (!keys.length) return;
  const { state } = editor;
  const type = state.schema.marks.textStyle;
  const { from, to, empty } = state.selection;
  const merge = (old: unknown) => {
    const fx = clean({ ...(parseFx(old) ?? {}), ...patch } as FontFx);
    return Object.keys(fx).length ? fx : null;
  };
  const tr = state.tr;
  if (empty) {
    const cur = type.isInSet(state.storedMarks ?? state.selection.$from.marks());
    tr.addStoredMark(type.create({ ...(cur?.attrs ?? {}), fx: merge(cur?.attrs.fx) }));
  } else {
    state.doc.nodesBetween(from, to, (node, pos) => {
      if (!node.isText) return;
      const cur = type.isInSet(node.marks);
      tr.addMark(Math.max(from, pos), Math.min(to, pos + node.nodeSize), type.create({ ...(cur?.attrs ?? {}), fx: merge(cur?.attrs.fx) }));
    });
  }
  editor.view.dispatch(tr);
}

/** Bật / tắt một hiệu ứng (phím tắt Ctrl+Shift+A / K / H / D). */
export function toggleFx<K extends keyof FontFx>(editor: Editor, key: K, on: FontFx[K]) {
  const cur = fxOf(editor)[key];
  applyFxPatch(editor, { [key]: cur === on ? undefined : on });
  return true;
}

// ---------- Danh sách phông chữ của máy ----------
let systemFonts: string[] | null = null;
let loading: Promise<string[]> | null = null;
const sortFonts = (a: string[]) => [...new Set(a)].sort((x, y) => x.localeCompare(y, 'en', { sensitivity: 'base' }));

export function loadFonts(): Promise<string[]> {
  if (systemFonts) return Promise.resolve(systemFonts);
  if (!loading) {
    loading = (desktop?.listFonts?.() ?? Promise.resolve([] as string[]))
      .catch(() => [] as string[])
      .then((list) => (systemFonts = sortFonts([...list, ...(list.length ? [] : FONTS)])));
  }
  return loading;
}
/** Phông chữ cho danh sách chọn: danh sách có sẵn ngay, thay bằng phông của máy khi đọc xong. */
export function useFonts(): string[] {
  const [list, setList] = useState<string[]>(() => systemFonts ?? sortFonts(FONTS));
  useEffect(() => {
    let live = true;
    loadFonts().then((l) => live && l.length && setList(l));
    return () => {
      live = false;
    };
  }, []);
  return list;
}
