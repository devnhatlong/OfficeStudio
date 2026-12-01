# OfficeStudio Writer

Trình soạn thảo văn bản cho máy tính (Windows), chạy **hoàn toàn offline**, giao diện Ribbon **Tiếng Việt / English**
(đổi ở Tệp → Tùy chọn, tab Xem / Xem lại, hoặc nút ngôn ngữ trên thanh trạng thái; chuỗi giao diện nằm trong `src/i18n.tsx`).
Xây dựng bằng Electron + React + TipTap.

## Chạy và đóng gói

```bash
npm install            # lần đầu
npm run dev            # chạy chế độ phát triển (tự nạp lại khi sửa code)
npm start              # build rồi chạy như bản thật
npm run dist           # tạo file cài đặt: release/OfficeStudio Writer Setup x.y.z.exe
npm run typecheck      # kiểm tra kiểu TypeScript
```

> Nếu `npm install` không tải được Electron (lỗi thiếu `node_modules/electron/dist`), chạy: `node node_modules/electron/install.js`

## Chức năng

| Tab | Chức năng |
|---|---|
| **Tệp** | Mới (kèm mẫu: trống, văn bản hành chính, thư, báo cáo), Mở, Gần đây, Thông tin, Lưu, Lưu thành, In, Xuất PDF |
| **Trang đầu** | Dán / Dán chỉ văn bản, Cắt, Sao chép, Sao định dạng · Phông, cỡ chữ, tăng/giảm cỡ, đổi hoa/thường, xóa định dạng · Đậm, nghiêng, gạch chân, gạch ngang, chỉ số trên/dưới, tô sáng, màu chữ · Đầu dòng, đánh số (nhiều kiểu), thụt lề, sắp xếp A→Z, hiện ¶, căn lề, giãn dòng, tô nền, viền đoạn · Bộ kiểu (Normal, Đầu đề 1–3, Tiêu đề, Phụ đề, Trích dẫn…) · Tìm, Thay thế, Chọn tất cả |
| **Chèn** | Trang trống, ngắt trang, bảng (chọn nhanh theo lưới), ảnh, liên kết, ngày giờ, khối trích dẫn, khối mã, đường kẻ ngang, ký hiệu |
| **Bố trí** | Lề (có mẫu theo Nghị định 30), hướng giấy, khổ giấy (A3/A4/A5/Letter/Legal), thụt lề & giãn cách đoạn |
| **Xem lại** | Bật/tắt kiểm tra chính tả, đếm từ |
| **Xem** | Bố cục in / web, thước kẻ, dấu định dạng, thu phóng |
| **Thiết kế bảng** *(khi con trỏ ở trong bảng)* | Thêm/xóa hàng cột, gộp/tách ô, hàng/cột tiêu đề, tô màu ô, xóa bảng |
| **Định dạng ảnh** *(khi chọn ảnh)* | Kích thước, căn chỉnh, xóa |

Ngoài ra: chia trang trực quan như khi in, thước kẻ kéo được để đổi lề, thanh trạng thái (trang, số từ, thu phóng), Ctrl+lăn chuột để thu phóng,
dán hoặc kéo thả ảnh, kéo thả tệp để mở, hỏi lưu khi đóng, menu chuột phải có gợi ý chính tả.

### Định dạng tệp
- **.docx**: mở và lưu. Tệp do ứng dụng lưu sẽ mở lại giữ nguyên 100% định dạng. Với tệp .docx từ nơi khác, ứng dụng giữ được
  tiêu đề, đậm/nghiêng, danh sách, bảng, ảnh, liên kết, khổ giấy và lề; màu chữ, phông và căn lề có thể bị mất.
- **.html, .txt, .md**: mở và lưu. **.pdf**: xuất.

### Phím tắt
Ctrl+N/O/S mới/mở/lưu · F12 hoặc Ctrl+Shift+S lưu thành · Ctrl+P in · Ctrl+F tìm · Ctrl+H thay thế · Ctrl+K liên kết ·
Ctrl+B/I/U · Ctrl+L/E/R/J căn trái/giữa/phải/đều · Ctrl+1/2/5 giãn dòng · Ctrl+]/[ tăng/giảm cỡ chữ · Ctrl+M thụt lề ·
Ctrl+Alt+1/2/3 đầu đề · Ctrl+Enter ngắt trang · Ctrl+Shift+V dán chỉ văn bản · Ctrl+0 thu phóng 100%

## Cấu trúc mã nguồn

```
electron/main.cjs        Cửa sổ, hộp thoại tệp, đọc/ghi đĩa, in & xuất PDF
electron/preload.cjs     Cầu nối an toàn window.desktop
src/App.tsx              Trạng thái tài liệu, mở/lưu, phím tắt, khung trang
src/components/          Ribbon, thanh tiêu đề, thước kẻ, tìm kiếm, thanh trạng thái, màn hình Tệp, hộp thoại
src/editor/              Phần mở rộng trình soạn thảo: chia trang, tìm/thay thế, định dạng đoạn
src/lib/                 Xuất .docx, nhúng/đọc metadata .docx, đọc tệp, khổ giấy
src/styles/doc.css       Kiểu hiển thị nội dung (dùng chung cho màn hình và xuất HTML)
```

## Kiểm thử tự động
Đặt `OS_SHOT=<đường dẫn png>` (và tùy chọn `OS_EVAL_FILE=<script.js>`) rồi chạy `npx electron .`: ứng dụng chạy script,
chụp màn hình rồi tự thoát. Script truy cập được `window.__writer`.
