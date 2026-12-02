// Giữ nguyên định dạng khi mở lại tệp .docx do ứng dụng tạo ra:
// - Khi lưu: nhúng nội dung gốc (JSON) + thiết lập trang vào một phần riêng trong gói .docx.
//   Phần này không được tham chiếu nên Word bỏ qua nó.
// - Khi mở: nếu word/document.xml chưa bị chương trình khác sửa (so khớp mã băm) thì dùng
//   nội dung nhúng; ngược lại đọc bằng mammoth và chỉ lấy khổ giấy/lề từ tệp.
import JSZip from 'jszip';
import type { JSONContent } from '@tiptap/react';
import { matchPaper, type PageSettings } from './page';
import type { ParaDefaults } from './paraDefaults';

const PART = 'officestudio/content.xml';
const TWIP_PER_CM = 566.929;

async function sha256(text: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

function toBase64(text: string) {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
function fromBase64(b64: string) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export async function embedMeta(bytes: Uint8Array, payload: { doc: JSONContent; page: PageSettings; paraDefaults: ParaDefaults | null }) {
  const zip = await JSZip.loadAsync(bytes);
  // Lề đối xứng: thư viện docx không hỗ trợ nên tự thêm <w:mirrorMargins/> vào settings.xml
  // (đặt ngay sau displayBackgroundShape cho đúng thứ tự phần tử mà Word yêu cầu).
  // Thư viện docx không hỗ trợ lề đối xứng và gáy-ở-trên nên tự thêm vào settings.xml,
  // ngay sau displayBackgroundShape (mirrorMargins đứng trước gutterAtTop theo thứ tự Word yêu cầu).
  const settings = zip.file('word/settings.xml');
  const flags = [payload.page.mirror && '<w:mirrorMargins/>', payload.page.gutter && payload.page.gutterPos === 'top' && '<w:gutterAtTop/>']
    .filter(Boolean)
    .join('');
  if (settings) {
    let xml = await settings.async('string');
    if (flags) {
      xml = xml.includes('<w:displayBackgroundShape/>')
        ? xml.replace('<w:displayBackgroundShape/>', `<w:displayBackgroundShape/>${flags}`)
        : xml.replace(/(<w:settings\b[^>]*>)/, `$1${flags}`);
    }
    // Khoảng tab mặc định (hộp thoại Tabs).
    const tabTw = Math.round((payload.page.defaultTab ?? 1.27) * 566.929);
    xml = xml.replace(/<w:defaultTabStop w:val="\d+"\/>/, `<w:defaultTabStop w:val="${tabTw}"/>`);
    zip.file('word/settings.xml', xml);
  }
  const docXml = await zip.file('word/document.xml')!.async('string');
  const json = JSON.stringify({ v: 1, hash: await sha256(docXml), ...payload });
  zip.file(PART, `<?xml version="1.0" encoding="UTF-8"?>\n<officestudio xmlns="urn:officestudio:writer" v="1">${toBase64(json)}</officestudio>`);
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

export interface DocxMeta {
  doc?: JSONContent;
  page?: PageSettings;
  paraDefaults?: ParaDefaults | null;
}

export async function readMeta(bytes: Uint8Array): Promise<DocxMeta> {
  const zip = await JSZip.loadAsync(bytes);
  const docXml = await zip.file('word/document.xml')?.async('string');
  if (!docXml) return {};
  const part = zip.file(PART);
  if (part) {
    try {
      const xml = await part.async('string');
      const b64 = xml.match(/<officestudio[^>]*>([^<]*)<\/officestudio>/)?.[1];
      if (b64) {
        const meta = JSON.parse(fromBase64(b64.trim()));
        if (meta.v === 1 && meta.hash === (await sha256(docXml)) && meta.doc) {
          return { doc: meta.doc, page: meta.page, paraDefaults: meta.paraDefaults ?? null };
        }
      }
    } catch {
      /* phần nhúng hỏng: bỏ qua */
    }
  }
  const page = parsePage(docXml);
  const settingsXml = await zip.file('word/settings.xml')?.async('string');
  const on = (tag: string) => !!settingsXml && new RegExp(`<w:${tag}(?![^>]*w:val="(?:false|0)")`).test(settingsXml);
  if (page) {
    if (on('mirrorMargins')) page.mirror = true;
    if (on('gutterAtTop')) page.gutterPos = 'top';
    if (on('evenAndOddHeaders')) page.diffOddEven = true;
  }
  return { page };
}

/** Đọc thiết lập trang từ thẻ w:sectPr cuối cùng của tài liệu. */
function parsePage(xml: string): PageSettings | undefined {
  const sect = xml.slice(xml.lastIndexOf('<w:sectPr'));
  const pgSz = sect.match(/<w:pgSz\b[^>]*>/)?.[0];
  const pgMar = sect.match(/<w:pgMar\b[^>]*>/)?.[0];
  if (!pgSz || !pgMar) return undefined;
  const num = (tag: string, name: string) => {
    const v = tag.match(new RegExp(`w:${name}="(-?\\d+)"`))?.[1];
    return v ? Math.abs(parseInt(v, 10)) / TWIP_PER_CM : 0;
  };
  const w = num(pgSz, 'w');
  const h = num(pgSz, 'h');
  if (!w || !h) return undefined;
  const r = (v: number) => Math.round(v * 100) / 100;
  const landscape = w > h || /w:orient="landscape"/.test(pgSz);
  const paper = matchPaper(w, h);
  const vAlign = sect.match(/<w:vAlign w:val="(\w+)"/)?.[1];
  return {
    paper,
    custom: paper === 'Custom' ? { w: r(Math.min(w, h)), h: r(Math.max(w, h)) } : undefined,
    orientation: landscape ? 'landscape' : 'portrait',
    margins: { top: r(num(pgMar, 'top')), right: r(num(pgMar, 'right')), bottom: r(num(pgMar, 'bottom')), left: r(num(pgMar, 'left')) },
    gutter: r(num(pgMar, 'gutter')) || undefined,
    headerDist: r(num(pgMar, 'header')) || 1.27,
    footerDist: r(num(pgMar, 'footer')) || 1.27,
    diffFirst: /<w:titlePg(?![^>]*w:val="(?:false|0)")/.test(sect),
    vAlign: vAlign === 'center' || vAlign === 'bottom' ? vAlign : vAlign === 'both' ? 'justify' : undefined,
  };
}
