// Tab Chèn: Trang bìa, WordArt, Chữ cái lớn đầu đoạn (Drop Cap) và các biểu tượng của chúng.
import type { Editor } from '@tiptap/react';
import type { AppApi } from '../appTypes';
import { useI18n } from '../i18n';
import { TEXT_PRESETS, applyTextPreset, presetStyle } from './TextEffectsMenu';

const keep = (e: { preventDefault(): void }) => e.preventDefault();

// ---------- Trang bìa ----------
interface Cover {
  id: string;
  name: { vi: string; en: string };
  html: (lang: 'vi' | 'en', year: number) => string;
}
const C = 'text-align:center;text-indent:0cm';
const COVERS: Cover[] = [
  {
    id: 'report',
    name: { vi: 'Báo cáo', en: 'Report' },
    html: (lang, y) =>
      lang === 'vi'
        ? `<p style="${C}"><strong>TÊN CƠ QUAN, ĐƠN VỊ</strong></p><p style="${C}"></p><p style="${C}"></p><p style="${C}"></p><p style="${C}"><span style="font-size:26pt"><strong>BÁO CÁO</strong></span></p><p style="${C}"><span style="font-size:16pt"><strong>[Tên báo cáo]</strong></span></p><p style="${C}"><em>[Tóm tắt nội dung chính của báo cáo]</em></p><p style="${C}"></p><p style="${C}"></p><p style="${C}"></p><p style="${C}">Người thực hiện: [Họ và tên]</p><p style="${C}">[Địa danh], năm ${y}</p>`
        : `<p style="${C}"><strong>ORGANIZATION NAME</strong></p><p style="${C}"></p><p style="${C}"></p><p style="${C}"></p><p style="${C}"><span style="font-size:26pt"><strong>REPORT</strong></span></p><p style="${C}"><span style="font-size:16pt"><strong>[Report title]</strong></span></p><p style="${C}"><em>[Short summary of the report]</em></p><p style="${C}"></p><p style="${C}"></p><p style="${C}"></p><p style="${C}">Prepared by: [Name]</p><p style="${C}">[City], ${y}</p>`,
  },
  {
    id: 'thesis',
    name: { vi: 'Đồ án / Luận văn', en: 'Thesis' },
    html: (lang, y) =>
      lang === 'vi'
        ? `<p style="${C}"><strong>BỘ GIÁO DỤC VÀ ĐÀO TẠO</strong></p><p style="${C}"><strong>TRƯỜNG [TÊN TRƯỜNG]</strong></p><p style="${C}"><strong>KHOA [TÊN KHOA]</strong></p><p style="${C}"></p><p style="${C}"></p><p style="${C}"><span style="font-size:18pt"><strong>ĐỒ ÁN TỐT NGHIỆP</strong></span></p><p style="${C}"></p><p style="${C}"><span style="font-size:16pt"><strong>ĐỀ TÀI: [TÊN ĐỀ TÀI]</strong></span></p><p style="${C}"></p><p style="${C}"></p><p style="text-indent:0cm;margin-left:6cm">Giảng viên hướng dẫn: [Họ và tên]</p><p style="text-indent:0cm;margin-left:6cm">Sinh viên thực hiện: [Họ và tên]</p><p style="text-indent:0cm;margin-left:6cm">Mã số sinh viên: [MSSV]</p><p style="text-indent:0cm;margin-left:6cm">Lớp: [Lớp]</p><p style="${C}"></p><p style="${C}"></p><p style="${C}"><strong>[Địa danh], năm ${y}</strong></p>`
        : `<p style="${C}"><strong>[UNIVERSITY NAME]</strong></p><p style="${C}"><strong>[FACULTY]</strong></p><p style="${C}"></p><p style="${C}"></p><p style="${C}"><span style="font-size:18pt"><strong>GRADUATION THESIS</strong></span></p><p style="${C}"></p><p style="${C}"><span style="font-size:16pt"><strong>[THESIS TITLE]</strong></span></p><p style="${C}"></p><p style="${C}"></p><p style="text-indent:0cm;margin-left:6cm">Supervisor: [Name]</p><p style="text-indent:0cm;margin-left:6cm">Student: [Name]</p><p style="text-indent:0cm;margin-left:6cm">Student ID: [ID]</p><p style="${C}"></p><p style="${C}"></p><p style="${C}"><strong>[City], ${y}</strong></p>`,
  },
  {
    id: 'simple',
    name: { vi: 'Đơn giản', en: 'Simple' },
    html: (lang, y) =>
      `<p style="${C}"></p><p style="${C}"></p><p style="${C}"></p><p style="${C}"></p><p style="${C}"><span style="font-size:28pt;color:#1d4f91">${lang === 'vi' ? '[Tiêu đề tài liệu]' : '[Document title]'}</span></p><p style="${C}" data-border="bottom"><span style="font-size:14pt;color:#595959">${lang === 'vi' ? '[Phụ đề tài liệu]' : '[Document subtitle]'}</span></p><p style="${C}"></p><p style="${C}"><span style="color:#595959">${lang === 'vi' ? '[Tên tác giả]' : '[Author name]'} · ${y}</span></p>`,
  },
];

/** Thu nhỏ bản xem trước trang bìa. */
function CoverThumb({ html }: { html: string }) {
  return (
    <span className="cover-thumb">
      <span className="doc" dangerouslySetInnerHTML={{ __html: html }} />
    </span>
  );
}

export function CoverPageMenu({ app, close }: { app: AppApi; close: () => void }) {
  const { lang } = useI18n();
  const y = new Date().getFullYear();
  return (
    <div className="cover-menu">
      {COVERS.map((cv) => (
        <button
          key={cv.id}
          type="button"
          className="cover-tile"
          onMouseDown={keep}
          onClick={() => {
            // Như Word: trang bìa luôn đặt ở đầu tài liệu, kèm ngắt trang.
            app.editor.chain().focus().insertContentAt(0, cv.html(lang, y) + '<div data-page-break></div>').setTextSelection(1).run();
            close();
          }}
        >
          <CoverThumb html={cv.html(lang, y)} />
          <span>{cv.name[lang]}</span>
        </button>
      ))}
    </div>
  );
}

// ---------- WordArt ----------
export function WordArtGallery({ editor, close }: { editor: Editor; close: () => void }) {
  const { t } = useI18n();
  return (
    <div className="te-gallery wordart">
      {TEXT_PRESETS.map((p, i) => (
        <button
          key={i}
          type="button"
          className="te-tile"
          title={p.name}
          onMouseDown={keep}
          onClick={() => {
            // Như Word: chèn đoạn chữ mẫu cỡ lớn đã áp hiệu ứng và chọn sẵn để gõ đè.
            const text = t('wordArt.placeholder');
            const { from } = editor.state.selection;
            const empty = editor.state.selection.$from.parent.content.size === 0;
            const chain = editor.chain().focus();
            if (!empty) chain.splitBlock();
            chain.insertContent({ type: 'text', text, marks: [{ type: 'textStyle', attrs: { fontSize: '36pt' } }] }).run();
            const end = editor.state.selection.from;
            editor.commands.setTextSelection({ from: end - text.length, to: end });
            editor.chain().setTextAlign('center').run();
            applyTextPreset(editor, i);
            void from;
            close();
          }}
        >
          <span className="te-a" style={presetStyle(p)}>
            A
          </span>
        </button>
      ))}
    </div>
  );
}

// Biểu tượng của tab Chèn: xem insertIcons.tsx.
