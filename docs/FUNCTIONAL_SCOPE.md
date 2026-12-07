# Phạm vi quản lý đào tạo thạc sĩ

Danh sách yêu cầu người dùng cung cấp ngày 02/12/2026 là căn cứ phạm vi mới, thay cho việc mở rộng tính năng theo toàn bộ workbook.

## Các nhóm giữ lại

| Nhóm yêu cầu | Chức năng giữ trong phạm vi |
| --- | --- |
| 1. Hồ sơ và nhập học | Mã học viên, tài khoản tự động, thông tin cá nhân/học tập, hồ sơ điện tử, trạng thái, tra cứu và xuất danh sách |
| 5. Giảng dạy và học tập | Lớp được phân công, học viên trong lớp, lịch học/kiểm tra, xem điểm và thống kê điểm |
| 6. Điểm và tích lũy tín chỉ | Điểm thành phần/tổng kết, phương pháp đánh giá, điều chỉnh có thẩm quyền và lịch sử, điểm trung bình, tín chỉ được công nhận và bảng điểm |
| 12. Tốt nghiệp | Danh sách dự kiến, kiểm tra điều kiện, kết quả xét, quyết định, cấp bằng/phụ lục và hồ sơ tốt nghiệp |
| 14. Thông báo và hồ sơ điện tử | Lịch học/thi/bảo vệ, kết quả xét duyệt, nhắc hạn, biểu mẫu/đơn/quyết định |
| 15. Báo cáo | Số lượng theo ngành/khóa/trạng thái, tín chỉ, chậm tiến độ, đề tài, lọc và xuất Excel/PDF |
| 16. Quản trị | Tài khoản/vai trò/phạm vi, quy định theo khóa, mẫu biểu, nhật ký, sao lưu/khôi phục |

## Tinh gọn đã áp dụng

- Gỡ màn hình và nghiệp vụ chỉ tiêu, năng lực tuyển sinh, tỷ lệ trúng tuyển/nhập học theo đợt. Vẫn giữ hồ sơ nhập học và thống kê học viên theo khóa/ngành.
- Gỡ thống kê nhân sự và màn hình chỉnh sửa phân loại TT74. Giữ danh mục cũ làm tham chiếu chỉ đọc và giữ nguyên dữ liệu lịch sử.
- Thu gọn form giảng viên về dữ liệu phục vụ giảng dạy, phân công và tài khoản. Không quản lý ngạch, quốc gia đào tạo và phân loại TT74 trong form.
- Gộp ngành/khóa/lớp, giảng viên, phân công và thời khóa biểu trong Giảng dạy; đây là dữ liệu hỗ trợ lớp học và bảng điểm.
- Gộp ngoại ngữ và luận văn/đề án vào Tốt nghiệp. Vẫn giữ thống kê đề tài và kết quả phục vụ xét tốt nghiệp.
- Chỉ giữ một trang điểm tổng hợp/thống kê. Tài khoản học viên và giảng viên là hai tab của cùng nhóm quản lý.
- Trang cũ của chức năng đã gỡ chuyển về tổng quan; API ghi trả 410, không sửa/xóa dữ liệu lịch sử.

## Giới hạn hiện tại, chưa được coi là hoàn tất

- Chưa đủ quy trình tạo mã học viên tự động; luồng hiện có tự tạo tài khoản từ mã/email hồ sơ.
- Chưa đủ mô hình đăng ký/lớp học phần và phân biệt tín chỉ đăng ký, chờ điểm, đã được công nhận.
- Chưa có đầy đủ kỳ hạn điều chỉnh điểm và việc chốt/cập nhật tiến độ sau hạn. Ví dụ “trước công bố” trong yêu cầu mới là điều kiện nghiệp vụ cần triển khai, không phải bằng chứng đang có luồng công bố.
- Quy định theo khóa, nguồn phương pháp tính điểm, điểm trung bình và điều kiện tích lũy cần được triển khai/tiếp nhận rõ ràng. Không tự đặt công thức hoặc coi quy chế bị gỡ trước đây là đã đáp ứng yêu cầu mới.
- Tốt nghiệp hiện chủ yếu lưu thông tin và quyết định; chưa đủ kiểm tra điều kiện, xét duyệt và cấp bằng/phụ lục.
- Nhắc hạn, lịch kiểm tra, báo cáo tín chỉ/nguy cơ và quản lý mẫu biểu, sao lưu/khôi phục cần được đối chiếu và hoàn thiện riêng.
- Nguy cơ trễ hạn là chỉ báo cảnh báo có thể giao với nhóm đang học, không được cộng như trạng thái học vụ loại trừ nhau.

Lượt tinh gọn này không bổ sung tự động các nghiệp vụ còn thiếu và không xóa dữ liệu thật.
