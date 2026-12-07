# Kiểm thử tự động chức năng

Từ thư mục gốc, dùng Node.js 24 và cài dependencies bằng `npm run install:apps`.

| Lệnh | Phạm vi |
|---|---|
| `npm test` hoặc `npm run test:all` | Test UI/route handlers, API unit, build backend, các luồng tích hợp và HTTP |
| `npm run test:unit` | Test UI/logic/route handlers và API unit, không mở server tích hợp |
| `npm run test:functional` | Build backend và chạy các luồng chức năng tích hợp/HTTP |
| `npm run test:release` | Toàn bộ test cùng build giao diện production |
| `npm run test:ui` | Chạy riêng bộ test trong UI/tests |
| `npm run test:api` | Chạy riêng Jest API |
| `npm --prefix api run test:e2e` | Lối vào tương thích cho bộ functional/HTTP hiện tại |

Không cần tắt frontend/backend đang chạy: server kiểm thử dùng cổng localhost ngẫu nhiên. Các tệp và tài khoản thử nghiệm nằm trong thư mục tạm riêng, tự dọn khi kết thúc; không cần biết tài khoản thật hoặc chạy MySQL.

## Những luồng đã kiểm tra

`api/test/functional.integration.cjs` chạy các route handlers Next thật với kho dữ liệu tạm và backend Nest HTTP thật. Các vai trò đăng nhập qua `/api/auth/login` với cookie do server cấp, không giả lập kết quả đăng nhập.

| Nhóm | Kịch bản |
|---|---|
| Đăng nhập và tài khoản | Sai mật khẩu; Admin cấp tài khoản Phòng đào tạo; thêm học viên/giảng viên tự tạo tài khoản email; mật khẩu theo quy tắc hiện tại; khóa tài khoản thu hồi phiên |
| Phân quyền | Khách, Admin, học viên, giảng viên không gọi được API nghiệp vụ Phòng đào tạo; học viên không tự công nhận ngoại ngữ; yêu cầu khác nguồn bị chặn |
| Hồ sơ | Trùng mã; lưu thông tin giảng viên theo TT74; học viên chỉ đọc hồ sơ/minh chứng của mình; dữ liệu gốc không mất |
| Phân công và điểm | Phân công lớp/học phần hợp lệ; không tạo trùng; giảng viên lưu điểm; chặn điểm ngoài 0–10 và phiên bản cũ; học viên thấy điểm đã lưu |
| Thời khóa biểu | Excel thật; xem trước chưa ghi; xác nhận lưu; bỏ trùng; chặn ngày ngoài học kỳ; lịch học viên và giảng viên có cùng tiết/phòng |
| Minh chứng | Nộp và tải PDF riêng tư; chặn học viên xét duyệt; cán bộ xét duyệt; duyệt tệp không tự công nhận chuẩn đầu ra |
| Luận văn và tốt nghiệp | Ghi loại đề tài/quyết định; cập nhật công nhận ngoại ngữ và quyết định tốt nghiệp; xuất Excel khớp bộ lọc |
| Tuyển sinh | Hai đợt tuyển; tỷ lệ đúng mẫu số; quy mô/năng lực còn lại; chống ghi đè kế hoạch |
| TT74 và đội ngũ | Tạo phân cấp, chặn xóa mục đang liên kết; thống kê dựa trên hồ sơ đã lưu |
| Phạm vi hệ thống | Endpoint nhập/ánh xạ cũ trả 410; không khôi phục duyệt/công bố điểm hay tự tính GPA |

Các unit test hiện có kiểm tra thêm phiên đăng nhập khi chuyển trang, thu hồi phiên, ngày không hợp lệ, xung đột lịch, tính toàn vẹn dữ liệu, file tải lên, truy vấn thông báo và chống ghi đè. Các HTTP suite `accounts.http.cjs` và `management.http.cjs` vẫn được chạy như kiểm tra hồi quy bổ sung.

`student-management.integration.cjs` là lối vào tương thích cho luồng mới; các giả định Admin được quản lý hồ sơ và nhập ánh xạ Excel trong script cũ đã được thay thế theo quyền/phạm vi hiện tại.

## Kết quả và chẩn đoán

Runner `scripts/test-all.cjs` tạo `.test-results/<thời-gian>-<pid>/`:
- `summary.json`: tên từng bước, trạng thái passed/failed/skipped, mã thoát và thời gian chạy.
- Mỗi bước có tệp `.log`; riêng Jest có `api-unit.json`.

Exit code bằng 0 khi tất cả bước được yêu cầu đều đạt, khác 0 nếu lỗi/bị ngắt. Nếu build backend lỗi, các test tích hợp phụ thuộc sẽ được đánh dấu skipped, không dùng bản build cũ. Runner giới hạn 180 giây mỗi bước để tránh treo; từng request HTTP có timeout.

Các báo cáo được Git bỏ qua. GitHub Actions tại `.github/workflows/functional-tests.yml` chạy trên Windows/Node 24 khi mở PR, đẩy lên main hoặc bấm Run workflow, và lưu báo cáo 7 ngày. Workflow chỉ được cấu hình trong mã nguồn; cần push lên GitHub để thực thi trên CI.

## Giới hạn của bộ test

- Đây là kiểm thử logic, route handlers và HTTP; chưa có tự động click giao diện bằng trình duyệt hoặc so sánh ảnh chụp.
- Thông báo dùng các bài test với SQL mock: chưa chứng minh lưu/đọc trên máy chủ MySQL thật. Upload hồ sơ và các nghiệp vụ dùng kho JSON được chạy tích hợp thật trên dữ liệu tạm.
- Quy chế điểm trong fixture chỉ để kiểm tra phép tính, không phải quy chế chính thức của trường. Không kiểm thử tích hợp chương trình đào tạo/GPA bên ngoài vì hệ thống chưa kết nối API đó.
- `api/test/jest-e2e.json` và starter `app.e2e-spec.ts` cũ không phải lối chạy bộ functional hiện tại; sử dụng các lệnh ở bảng trên.
