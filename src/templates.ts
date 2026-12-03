// Mẫu tài liệu có sẵn khi tạo mới.
import type { Lang, TFn } from './i18n';
import type { PageSettings } from './lib/page';
import type { ParaDefaults } from './lib/paraDefaults';
import { ND30_PARA, nd30Page } from './lib/nd30';

export interface Template {
  id: string;
  name: string;
  html: string;
  /** Thiết lập riêng của mẫu (chỉ cho tài liệu tạo từ mẫu này); bỏ trống = theo mặc định cho tài liệu mới. */
  page?: PageSettings;
  para?: ParaDefaults;
}

const pad = (n: number) => String(n).padStart(2, '0');

function official() {
  const d = new Date();
  const today = `ngày ${pad(d.getDate())} tháng ${pad(d.getMonth() + 1)} năm ${d.getFullYear()}`;
  // Đoạn nội dung dùng thể thức NĐ30 của mẫu (thụt đầu dòng 1,27 cm, canh đều);
  // các dòng tiêu đề/ký tên đặt "không thụt" để căn giữa/phải cho đúng.
  const c = 'text-align:center;text-indent:0cm';
  const r = 'text-align:right;text-indent:0cm';
  return `
<p data-style="no-spacing" style="${c}"><strong><span style="font-size:13pt">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</span></strong></p>
<p style="${c}" data-border="bottom"><strong>Độc lập - Tự do - Hạnh phúc</strong></p>
<p style="${r}"><em>Hà Nội, ${today}</em></p>
<p style="${c}"><strong>TÊN LOẠI VĂN BẢN</strong></p>
<p style="${c}"><strong>Về việc ......................................</strong></p>
<p style="${c}">Kính gửi: ......................................</p>
<p>Căn cứ ...................................................................................................................</p>
<p>Nội dung văn bản ...................................................................................................</p>
<p>Trân trọng./.</p>
<p style="${r}"><strong>NGƯỜI KÝ</strong></p>
<p style="${r}"><em>(Ký, ghi rõ họ tên)</em></p>`;
}

const LETTER: Record<Lang, string> = {
  vi: `
<p>Kính gửi: [Tên người nhận]</p>
<p>[Địa chỉ người nhận]</p>
<p></p>
<p style="text-align:justify">Thưa [Anh/Chị],</p>
<p style="text-align:justify">Tôi viết thư này để ...</p>
<p style="text-align:justify">Rất mong nhận được phản hồi từ [Anh/Chị].</p>
<p></p>
<p>Trân trọng,</p>
<p><strong>[Họ và tên]</strong></p>`,
  en: `
<p>[Recipient name]</p>
<p>[Recipient address]</p>
<p></p>
<p style="text-align:justify">Dear [Name],</p>
<p style="text-align:justify">I am writing to ...</p>
<p style="text-align:justify">I look forward to hearing from you.</p>
<p></p>
<p>Sincerely,</p>
<p><strong>[Your name]</strong></p>`,
};

function report(lang: Lang) {
  const d = new Date();
  if (lang === 'en') {
    const today = d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
    return `
<p data-style="title">Report title</p>
<p data-style="subtitle">Subtitle or short summary · ${today}</p>
<h1>1. Introduction</h1>
<p style="text-align:justify">Describe the background and goals of this report.</p>
<h1>2. Main content</h1>
<h2>2.1. Results</h2>
<ul><li><p>First result</p></li><li><p>Second result</p></li></ul>
<h2>2.2. Figures</h2>
<table><tbody>
<tr><th><p>Item</p></th><th><p>Planned</p></th><th><p>Actual</p></th></tr>
<tr><td><p>A</p></td><td><p>100</p></td><td><p>95</p></td></tr>
<tr><td><p>B</p></td><td><p>200</p></td><td><p>210</p></td></tr>
</tbody></table>
<h1>3. Conclusion</h1>
<p data-style="quote">"A key quote or highlight."</p>
<p style="text-align:justify">Summary and recommendations.</p>`;
  }
  const today = `ngày ${pad(d.getDate())} tháng ${pad(d.getMonth() + 1)} năm ${d.getFullYear()}`;
  return `
<p data-style="title">Tiêu đề báo cáo</p>
<p data-style="subtitle">Phụ đề hoặc tóm tắt ngắn · ${today}</p>
<h1>1. Giới thiệu</h1>
<p style="text-align:justify">Mô tả bối cảnh và mục tiêu của báo cáo.</p>
<h1>2. Nội dung chính</h1>
<h2>2.1. Kết quả</h2>
<ul><li><p>Kết quả thứ nhất</p></li><li><p>Kết quả thứ hai</p></li></ul>
<h2>2.2. Số liệu</h2>
<table><tbody>
<tr><th><p>Hạng mục</p></th><th><p>Kế hoạch</p></th><th><p>Thực hiện</p></th></tr>
<tr><td><p>A</p></td><td><p>100</p></td><td><p>95</p></td></tr>
<tr><td><p>B</p></td><td><p>200</p></td><td><p>210</p></td></tr>
</tbody></table>
<h1>3. Kết luận</h1>
<p data-style="quote">"Một câu trích dẫn hoặc điểm nhấn quan trọng."</p>
<p style="text-align:justify">Tóm tắt và đề xuất.</p>`;
}

export function getTemplates(lang: Lang, t: TFn): Template[] {
  return [
    { id: 'blank', name: t('tpl.blank'), html: '<p></p>' },
    { id: 'official', name: t('tpl.official'), html: official(), page: nd30Page(), para: ND30_PARA },
    { id: 'letter', name: t('tpl.letter'), html: LETTER[lang] },
    { id: 'report', name: t('tpl.report'), html: report(lang) },
  ];
}
