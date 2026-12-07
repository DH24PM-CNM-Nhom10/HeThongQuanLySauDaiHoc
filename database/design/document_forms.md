# Biểu mẫu hồ sơ có phiên bản

## Thiết kế đang chạy

Dự án hiện lưu hồ sơ trong JSON qua `shared/system-store.cjs`, chưa chuyển sang SQL/Supabase. `documentForms` lưu các phiên bản đã phát hành; `studentDocuments` lưu lượt nộp và bản chụp biểu mẫu. Không thêm cột mới vào hồ sơ học viên khi thêm trường biểu mẫu.

| Đối tượng | Thuộc tính | Ý nghĩa |
| --- | --- | --- |
| Phiên bản biểu mẫu | id, version | Khóa biểu mẫu ổn định và số phiên bản tăng dần |
| Phiên bản biểu mẫu | kind, name, fields | Loại hồ sơ, tên và danh sách trường |
| Trường | key, label, type, required, options | Khóa trường ổn định; kiểu text/textarea/date/number/select; quy tắc bắt buộc và lựa chọn |
| Phiên bản biểu mẫu | publishedAt, publishedBy | Thời điểm và người phát hành |
| Lượt nộp | formId, formVersion | Phiên bản mà học viên sử dụng |
| Lượt nộp | formSnapshot | Bản chụp đầy đủ tên, trường và quy tắc lúc nộp |
| Lượt nộp | formValues | Câu trả lời theo khóa trường |
| Lượt nộp | id, maHocVien, createdAt, status | Mã tiếp nhận, chủ sở hữu, thời điểm và tình trạng xử lý |
| Lượt nộp | storedName, checksum, fileName | Tệp riêng tư và kiểm tra trùng; không đưa đường dẫn nội bộ vào Excel |

Các cột cũ title/serial/issuer/issuedAt vẫn lưu để tương thích danh sách, lọc và Excel. Với lượt nộp mới, máy chủ kiểm tra chúng khớp câu trả lời trong formValues.

## Quy tắc bảo toàn dữ liệu

1. Học viên chọn một biểu mẫu riêng tại `/ho-so`; từng biểu mẫu có trang `/ho-so/{formId}`.
2. Khi tạo biểu mẫu mới, Phòng đào tạo tự thiết lập danh sách trường, kiểu nhập, bắt buộc và các lựa chọn. Máy chủ cấp khóa trường riêng, lưu cấu trúc cùng phiên bản 1. Khi sửa có thể thêm trường vào phiên bản tiếp theo. Giữ nguyên định nghĩa và khóa trường đã có; không sửa phiên bản đã phát hành hay câu trả lời cũ.
3. Khóa trường được định nghĩa ổn định trong migration, không tái sử dụng cho ý nghĩa khác. Không tự đổi nhãn, kiểu hoặc giá trị của lượt nộp cũ.
4. Khi nộp, máy chủ kiểm tra formId, formVersion, kiểu/giá trị/bắt buộc, rồi lưu snapshot và values cùng hồ sơ. Các trường lạ không được chấp nhận.
5. Nếu hệ thống vừa triển khai phiên bản biểu mẫu mới, form đang mở phiên bản cũ bị từ chối 409 và học viên được yêu cầu tải lại. Không âm thầm gán câu trả lời cũ vào form mới.
6. Hiển thị và xuất hồ sơ cũ từ snapshot đã lưu, không dùng định nghĩa mới nhất. Hồ sơ lịch sử chưa có snapshot tiếp tục hiển thị dữ liệu cũ, không tự gán phiên bản hoặc ép nhập trường mới.
7. Xuất Excel dùng các trường từ từng snapshot. Ô thuộc trường chưa có trong phiên bản cũ để trống; không coi là thiếu hồ sơ.
8. Kho dữ liệu kiểm tra phiên bản toàn bộ file trước khi ghi để ngăn hai cán bộ ghi đè cập nhật của nhau. Migration phiên bản cần ghi vào documentHistory cùng mã đợt triển khai.

Ví dụ: bản 1 của văn bằng có Tên, Số hiệu, Đơn vị, Ngày cấp, Ngành. Khi thêm trường bắt buộc Hình thức đào tạo, hệ thống tạo bản 2. Hồ sơ đã nộp bằng bản 1 không thay đổi; các lượt nộp mới theo bản 2 phải điền trường mới.

## Khi chuyển sang cơ sở dữ liệu quan hệ

| Bảng đề xuất | Các cột chính |
| --- | --- |
| document_forms | id varchar(64) PK; kind varchar(30); name varchar(255) |
| document_form_versions | form_id varchar(64) FK; version integer; schema_json JSONB (PostgreSQL) hoặc JSON (MySQL); published_at timestamptz/datetime; published_by FK tài khoản; PK(form_id,version) |
| student_document_submissions | id UUID PK; student_id FK học viên; form_id + form_version FK phiên bản; schema_snapshot JSONB/JSON; answers JSONB/JSON; submitted_at timestamptz/datetime; status varchar(30); revision integer; file metadata |

Dùng khóa ngoại RESTRICT, không xóa dây chuyền lượt nộp. Chỉ cho INSERT phiên bản mới; cấm UPDATE/DELETE phiên bản đã phát hành bằng quyền ứng dụng/trigger. Dữ liệu câu trả lời không phụ thuộc việc thêm cột vào bảng submissions. Khi migrate, giữ nguyên hồ sơ lịch sử chưa có snapshot và đánh dấu legacy rõ ràng, không suy diễn câu trả lời. Chưa có migration SQL nào được chạy trong thay đổi này.

## Quy trình mở rộng cấu trúc khi triển khai

- Giữ định danh biểu mẫu và khóa các trường cũ; thêm trường bằng khóa mới vào một phiên bản mới. Thay đổi kiểu hoặc ý nghĩa trường cũng phải tạo phiên bản mới.
- Ghi đầy đủ định nghĩa phiên bản cũ vào kho trước khi cập nhật định nghĩa mặc định trong mã nguồn; không sửa trực tiếp tệp định nghĩa phiên bản 1 rồi dùng nó để đọc hồ sơ đã có.
- Migration chỉ chèn phiên bản mới, có kiểm tra trùng (form_id, version), chạy trong transaction. Không ghi lại answers/formValues hay snapshot của hồ sơ đã nộp.
- Trường mới bắt buộc chỉ áp dụng cho phiên bản mới. Trường không tồn tại trong phiên bản cũ có nghĩa là chưa được thu thập, không tự gán chuỗi rỗng hoặc giá trị mặc định.
- Hồ sơ legacy chưa có phiên bản giữ nguyên dữ liệu và metadata cũ. Chỉ bổ sung liên kết phiên bản nếu xác định được chính xác nguồn gốc; không tự gán phiên bản mới nhất.
- Khi chuyển sang SQL, đối chiếu số lượng hồ sơ, định danh, checksum tệp và nội dung câu trả lời trước/sau migration; chuyển dữ liệu được thực hiện riêng, không tự chạy khi mở trang.

Trang `/phong-dao-tao/bieu-mau` cho phép tạo biểu mẫu có các trường riêng, xem, sửa tên/nhóm/hướng dẫn và tạm ngừng/mở lại. Trình thiết lập trường xuất hiện khi tạo mới; khi sửa có thể bổ sung trường mới bằng additionalFields. API POST forms nhận fields để tạo mẫu độc lập; đường dẫn tương thích templateId vẫn có thể sao chép mẫu cũ; PATCH forms/:id tạo phiên bản metadata mới; PATCH forms/:id/status với active=false tạm ngừng và active=true mở lại, mỗi lần tạo phiên bản mới. DELETE cũ chỉ là đường dẫn tương thích để tạm ngừng, không xóa biểu mẫu. Mọi lượt nộp mới kiểm tra trạng thái đang sử dụng ở máy chủ; hồ sơ cũ giữ nguyên snapshot và câu trả lời. Thao tác sửa/tạm ngừng/mở lại yêu cầu baseVersion để tránh ghi đè cập nhật đồng thời. Hàm `addFormField` trong shared là tiện ích nội bộ cho migration/kiểm thử, không có endpoint công khai.


Biểu mẫu tự thiết lập hỗ trợ text, textarea, date, month, number và select; từ 1–59 trường hiển thị. Hệ thống bổ sung trường title ẩn để đồng bộ tên hồ sơ, không thêm các trường số hiệu/đơn vị cấp/ngày cấp không liên quan. Kiểm tra nhãn trùng, kiểu nhập, số lượng và lựa chọn trên máy chủ; không nhận khóa, profileKey hay quyền readonly do trình duyệt gửi. Câu trả lời mới chỉ chấp nhận khóa thuộc đúng phiên bản. Quy trình đính kèm tài liệu hiện có vẫn được áp dụng.

## Tiếp nhận theo biểu mẫu và lưu trữ

Phòng đào tạo chọn biểu mẫu trước khi xem danh sách học viên đã nộp. Nhóm theo định danh biểu mẫu, không gộp các biểu mẫu tùy chỉnh chỉ vì cùng loại minh chứng. Hồ sơ chưa có định danh biểu mẫu nằm trong nhóm hồ sơ cũ. Biểu mẫu tạm ngừng vẫn tra cứu và xuất được lịch sử.

Mỗi dòng là một lượt nộp, giữ nguyên phiên bản và câu trả lời tại thời điểm nộp. Có bộ lọc chờ xử lý, chờ bổ sung, đã xử lý, khóa, lớp, ngày nộp và tìm kiếm. Mở dòng để xem trực tiếp tài liệu và xét duyệt. Hồ sơ mới lưu thông tin lớp, khóa, ngành tại thời điểm nộp; hồ sơ cũ chưa có thông tin này được bổ sung khi đọc từ danh sách học viên, không ghi lại dữ liệu gốc.

Excel và bộ tài liệu ZIP sử dụng cùng bộ lọc. ZIP yêu cầu chọn đúng một biểu mẫu, chứa tệp gốc của từng lượt nộp cùng danh_sach.csv và thong_tin_bo_ho_so.json. Đường dẫn theo biểu mẫu/khóa/lớp/mã học viên, tên tệp có mã tiếp nhận và phiên bản để tránh ghi đè giữa các lần nộp. CSV chứa trạng thái, câu trả lời, checksum và đường dẫn tương ứng. Máy chủ kiểm tra quyền quản lý và sự tồn tại của toàn bộ tệp trước khi bắt đầu tải; ZIP được truyền trực tiếp, không gom toàn bộ tệp vào bộ nhớ trình duyệt.
