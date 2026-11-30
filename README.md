# HeThongQuanLySauDaiHoc
## 📖 Giới thiệu
Dự án xây dựng hệ thống quản lý đào tạo sau đại học.
Repository này lưu trữ toàn bộ source code, tài liệu phân tích nghiệp vụ và quản lý tiến độ của nhóm.

## Cấu trúc hiện tại

```text
UI/                     Next.js: các trang, API phía giao diện, component và kiểm thử
api/                    NestJS: xác thực theo vai trò, phân công, lịch và điểm
shared/                 Logic dùng chung giữa Next.js và NestJS
database/mysql/         Cấu trúc database MySQL
docs/requirements/      Tài liệu phân tích và yêu cầu
archive/                Mã cũ được giữ để đối chiếu, không chạy trong ứng dụng
```

Component trong `UI/components` được nhóm theo chức năng: `auth`, `layout`, `public`, `students`, `teachers`, `schedule`, `training-office`, `grades`, `thesis`, `catalogs`, `upload` và `shared`. CSS module nằm cùng component tương ứng.

Xem [hướng dẫn tổ chức dự án](docs/PROJECT_STRUCTURE.md), [database](database/README.md) và [logic dùng chung](shared/README.md). Các tài liệu trong `docs/requirements` có thể mô tả yêu cầu hoặc thiết kế ban đầu, không đồng nghĩa mọi chức năng đã được triển khai.

## Lệnh từ thư mục gốc

```text
npm run install:apps     Cài thư viện theo lockfile của UI và API
npm run dev:api          Chạy API ở cổng 3001
npm run dev:ui           Chạy giao diện ở cổng 3000, trong terminal khác
npm test                Chạy kiểm thử UI và API
npm run build           Build API và UI
```

`UI` và `api` vẫn quản lý dependency và lockfile riêng; các lệnh ở gốc chỉ điều phối hai ứng dụng.

## Chạy hệ thống trên máy tính

Mở hai cửa sổ terminal tại thư mục dự án và giữ cả hai cùng chạy.

Máy chủ API (cổng 3001), xử lý đăng nhập học viên, giảng viên và Phòng đào tạo:

```powershell
cd api
npm run start:dev
```

Giao diện (cổng 3000):

```powershell
cd UI
npm run dev
```

Truy cập http://localhost:3000. Nếu chỉ chạy giao diện, các tài khoản học viên, giảng viên và Phòng đào tạo sẽ không đăng nhập được. Tài khoản quản trị cần cấu hình `AGU_ADMIN_USERNAME`, `AGU_ADMIN_PASSWORD_HASH` và `AGU_SESSION_SECRET` trong `UI/.env.local`.

## Hồ sơ học viên và thống kê điểm

- Quản trị và Phòng đào tạo quản lý thông tin cá nhân, học tập tại `/students`, lọc theo ngành, khóa, lớp, trạng thái và xuất Excel theo bộ lọc hiện tại.
- Trong chi tiết học viên có hồ sơ nhập học, văn bằng, chứng chỉ và minh chứng. Trang `/kiem-tra-van-bang` dùng để tra cứu, duyệt hoặc từ chối hồ sơ. Học viên tự nộp và xem hồ sơ của mình trong trang cá nhân.
- Học viên được cập nhật thông tin liên hệ; thông tin ngành, lớp và trạng thái học do cán bộ quản lý.
- Thống kê điểm tại `/admin/thong-ke-diem` và `/phong-dao-tao/thong-ke-diem`: lọc theo năm học, học kỳ, ngành, khóa, lớp; xem phân bố điểm, tỷ lệ đạt và xuất Excel. Chỉ tính điểm đã công bố; điểm trung bình thống kê không phải GPA theo tín chỉ.

Hồ sơ chấp nhận PDF, JPEG, PNG tối đa 10 MB mỗi file, lưu riêng tại `api/storage/student-documents` hoặc `QLDT_UPLOAD_DIR`. Tải file yêu cầu xác thực đúng quyền. Khi triển khai host cần ổ đĩa bền vững cho file và dữ liệu JSON; lưu trữ Supabase chưa được tích hợp. Không đưa thư mục hồ sơ vào `public` hoặc Git.

## 👥 Danh sách thành viên và Vai trò
| STT | Họ và Tên | MSSV | Vai trò | Trách nhiệm chính trong Tuần 1 |
|:---:|---|---|---|---|
| 1 | Cao Yến Khoa | DPM235434 | **Product Owner / Team Lead** | Điều phối chung, viết README, nộp báo cáo |
| 2 | Nguyễn Thị Hồng Ngọc | DPM235434 | **DevOps / Cloud Engineer** | Khởi tạo Git Repo, phân quyền thành viên |
| 3 | Dư Thị Trúc Hòa | DPM235434 | **QA / Data Specialist** | Tổng hợp User Stories, Mô tả hệ thống |
| 4 | Nguyễn Trần Thùy Lam | DPM235440 | **Backend Developer** | Bóc tách logic, thiết kế API Contract |
| 5 | Lê Thị Kim Liên | DPM235441 | **Backend Developer** | Bóc tách logic, thiết kế API Contract |
| 6 | Dương Tuấn Kiệt | DPM235438 | **Frontend Developer** | Bóc tách luồng UI/UX, hỗ trợ chốt API |
| 7 | Nguyễn Thị Cẩm Tú | DPM235519 | **Frontend Developer** | Bóc tách luồng UI/UX, hỗ trợ chốt API |

## Nghiệp vụ quản lý đã bổ sung

- `/teachers`: thêm, sửa, xóa có kiểm tra liên kết, xem chi tiết, lọc và xuất Excel. Mã giảng viên không đổi khi sửa; không đổi tên khi còn hồ sơ liên kết.
- `/assignment`: Phòng đào tạo quản lý phân công `teachingAssignments`; cho đổi giảng viên khi chưa có điểm và không trùng lịch, hoặc hủy phân công chưa phát sinh điểm.
- `/schedule`: chỉ nhập Excel, không xếp lịch trực tiếp. Tải mẫu, mỗi dòng là một ngày học; nhập mã phân công hoặc đầy đủ năm học/học kỳ/lớp/học phần/giảng viên, ngày học, tiết bắt đầu/kết thúc, phòng. Kiểm tra và xem trước rồi xác nhận; giữ lịch cũ, bỏ trùng, không lưu nếu có lỗi.
- `/thesis`: nút Xét duyệt mở đăng ký đề tài, gia hạn, đề nghị bảo vệ và hội đồng (chủ tịch, phản biện). Chặn giảng viên hướng dẫn làm chủ tịch/phản biện. Duyệt bảo vệ cần cán bộ đối chiếu điều kiện và ghi ý kiến xác nhận; chưa phải bộ máy tự xét đầy đủ mọi điều kiện tốt nghiệp.
- Học viên gửi và theo dõi yêu cầu luận văn. Chương trình đào tạo, quy chế GPA và tiến độ tín chỉ thuộc hệ thống riêng, chưa tích hợp API.
- `/phong-dao-tao/thong-bao`: tải PDF/DOCX/XLSX/JPG/PNG tối đa 10 MB. File lưu tại `api/storage/notice-attachments`; khách chỉ tải được file gắn với thông báo đã công bố. Thông báo vẫn cần database MySQL hiện có.

Phòng đào tạo có quyền với các nghiệp vụ trên qua menu riêng. Dữ liệu và tệp hồ sơ cần ổ đĩa bền vững trên host; các thay đổi này chưa chuyển dữ liệu sang Supabase.

Kiểm thử HTTP nghiệp vụ trên dữ liệu giả riêng: `npm run build:api` rồi `node api/test/management.http.cjs`. Bộ kiểm thử tự mở cổng localhost ngẫu nhiên và dọn dữ liệu tạm.

## Thay đổi quy trình điểm và môn học

- `/courses` là danh mục môn học tham chiếu chỉ đọc; không thêm/sửa môn, cấu hình trọng số hoặc thang GPA tại hệ thống này.
- Điểm lưu trực tiếp bởi giảng viên được học viên và thống kê sử dụng ngay, không gửi duyệt, công bố hoặc mở khóa. Giữ kiểm tra quyền lớp được phân công, phiên bản chống ghi đè và lịch sử sửa điểm. Các ảnh chụp điểm công bố cũ chỉ giữ để đối chiếu lịch sử.
- Chức năng nhập và ánh xạ dữ liệu chung đã bị bỏ; `/api/upload` trả HTTP 410. Nhập Excel thời khóa biểu tại `/schedule` và nhập Excel điểm trong Bảng điểm giảng viên vẫn được giữ riêng.

Các hướng dẫn cũ về gửi duyệt/công bố điểm hoặc nhập dữ liệu bằng ánh xạ không còn áp dụng.

## Kiểm soát nghiệp vụ sau rà soát

- Các API tổng quát Next/Nest không còn cho ghi đè, sửa hoặc xóa giảng viên; dùng `/api/teachers/manage` với kiểm tra liên kết, trùng mã và phiên bản.
- Danh sách nhập điểm mới chỉ tự lấy học viên đang học/quá hạn, chỉ áp dụng cho thạc sĩ. Danh sách và điểm đã lưu trước đây không bị xóa khi học viên đổi trạng thái.
- Luận văn không tự chuyển sang đã bảo vệ/hoàn thành khi một ngày dự kiến trôi qua; cần trạng thái được xác nhận. Đã bảo vệ vẫn chưa đồng nghĩa đã hoàn tất đào tạo.
- Trước khi nhập Excel lịch, khai báo khoảng ngày học kỳ tại `/schedule`. File có ngày ngoài khoảng hoặc chưa có lịch học kỳ sẽ không được nhập. Không có chức năng trực tiếp xếp lịch.

## Phạm vi thạc sĩ và hệ thống chương trình đào tạo riêng

- Gỡ chức năng quản lý nghiên cứu sinh/tiến sĩ khỏi danh sách, phân công, thời khóa biểu và quy trình luận văn đang hoạt động. Giữ nguyên bản ghi và tệp lịch sử; giảng viên có trình độ tiến sĩ vẫn được quản lý bình thường.
- Bỏ cấu hình chương trình đào tạo và GPA; `/academic` chuyển về danh mục môn học, `/api/academic` trả HTTP 410. Chưa triển khai kết nối hệ thống bên ngoài.
- Giảng viên vẫn nhập và lưu điểm thành phần. Chỉ tính tổng kết/điểm chữ khi có quy chế tham chiếu đã lưu; không dùng quy chế thử nghiệm thay thế. Điểm tổng kết cũ giữ nguyên khi các điểm thành phần không đổi. Không tự tính GPA, tín chỉ tích lũy hoặc điều kiện tốt nghiệp.
- Quản lý hồ sơ, giảng viên, phân công, nhập Excel lịch, nhập điểm, luận văn và thông báo tiếp tục hoạt động.

## Nguồn danh mục chương trình đào tạo

Trang `/chuong-trinh-dao-tao` tra cứu danh mục thạc sĩ từ https://pgd.agu.edu.vn/trainings/majors (đối chiếu ngày 27/11/2026). Dữ liệu tham chiếu tại `UI/data/agu_training_programmes.json` giữ riêng từng trường đào tạo, chương trình liên thông và các phiên bản được công bố; không đồng nhất hai ngành trùng tên ở hai trường. Các phiên bản có nút Xem nội dung ngay trong trang tra cứu, không chuyển sang website trường. Đây là ảnh chụp danh mục, không tự đồng bộ hoặc tích hợp API.

Danh mục học phần hiện có đã chuẩn hóa tên/mã ngành và bổ sung liên kết nguồn theo ngành. Nội dung học phần trích từ scan vẫn giữ cờ cần đối chiếu, chưa tự coi là quy chế áp dụng cho mọi khóa; không thay đổi điểm hoặc hồ sơ cũ.

Chi tiết chương trình được lưu tại `UI/public/training-programmes`, gồm HTML đã loại bỏ mã thực thi/liên kết ngoài và PDF gốc; chỉ mục tại `UI/data/agu_programme_documents.json`. Hiện có 37/38 phiên bản có nội dung; Công nghệ thực phẩm 2021–2023 chưa có nội dung ở nguồn, không dùng tài liệu khóa khác thay thế. Khi triển khai cần giữ cả thư mục tài liệu này. Cập nhật thủ công bằng `python scripts/sync-training-details.py` (cần truy cập mạng); đây không phải chức năng cấu hình chương trình hoặc GPA.

## Quản lý tài khoản theo cấp quyền

- Admin dùng `/admin/tai-khoan` để cấp/sửa tài khoản cán bộ Phòng đào tạo, khóa/mở khóa và đặt lại mật khẩu. Hỗ trợ nhiều cán bộ; tệp tài khoản Phòng đào tạo cũ dạng object vẫn đọc được, lần cập nhật sẽ lưu thành mảng.
- Phòng đào tạo dùng `/phong-dao-tao/tai-khoan` để cấp tài khoản cho hồ sơ giảng viên/học viên có sẵn, sửa tên đăng nhập giảng viên, khóa/mở khóa và đặt lại mật khẩu. API chặn Admin quản lý tài khoản giảng viên/học viên và chặn Phòng đào tạo quản lý tài khoản Phòng đào tạo/Admin.
- Danh sách tìm/lọc trạng thái, 20 tài khoản mỗi trang, dạng bảng Excel. Hồ sơ chọn cấp tài khoản có tìm kiếm; không tạo trùng hoặc liên kết tới nhiều hồ sơ cùng mã.
- Khóa, mở khóa, đổi tên đăng nhập hoặc đặt lại mật khẩu tăng sessionVersion, khiến cookie cũ mất hiệu lực. Mật khẩu chỉ lưu scrypt; không trả hash hoặc mật khẩu qua API danh sách. Để trống mật khẩu khi cấp/đặt lại cho học viên hoặc giảng viên sẽ dùng mã hồ sơ; cán bộ Phòng đào tạo phải nhập mật khẩu từ 8–128 ký tự.
- Trang chủ dùng chung `/api/auth/login`; máy chủ nhận diện Admin theo cấu hình và xác thực tài khoản còn lại qua `/api/account-management/login`, không đoán quyền ở trình duyệt. Đăng nhập thành công xóa cookie của các vai trò cũ.
- Mặc định đăng nhập không tự cấp tài khoản mới. Những hồ sơ chưa có tài khoản cần Phòng đào tạo cấp trước. `ENABLE_LEGACY_ACCOUNT_PROVISIONING=true` chỉ là lựa chọn tương thích luồng demo cũ, không bật trong vận hành có quản lý cấp tài khoản. Không bắt buộc đổi mật khẩu ở lần đầu đăng nhập.
- Dùng chung các tệp tài khoản hiện có tại `api/`; ghi file nguyên tử với khóa và kiểm tra bản đọc cũ. Metadata cập nhật và managementHistory nằm trong bản ghi tài khoản, không ghi mật khẩu vào lịch sử. Tệp riêng tư không được commit.
- Kiểm tra HTTP chức năng này trên dữ liệu tạm: `npm run build:api` rồi `node api/test/accounts.http.cjs`.

## Phân chia quyền quản lý hiện tại

| Quyền | Khu vực và trách nhiệm |
|---|---|
| Admin | `/admin`: thống kê trạng thái tài khoản hệ thống; `/admin/tai-khoan`: quản lý tài khoản Phòng đào tạo; `/admin/nhat-ky`: nhật ký thao tác chỉ đọc, không trả bản chụp hồ sơ/điểm hoặc mật khẩu. |
| Phòng đào tạo | `/phong-dao-tao`: báo cáo tổng hợp; hồ sơ học viên, giảng viên, danh mục ngành/khóa/lớp, phân công, nhập lịch Excel, thống kê điểm, luận văn, minh chứng và thông báo. Quản lý tài khoản giảng viên/học viên tại `/phong-dao-tao/tai-khoan`. |
| Giảng viên | Xem lịch và hồ sơ của mình; nhập/sửa điểm lớp được phân công. |
| Học viên | Xem lịch, điểm và hồ sơ của mình; nộp minh chứng và đề nghị luận văn; cập nhật thông tin liên hệ được phép. |

Các API nghiệp vụ chỉ xác thực Phòng đào tạo, không dùng Admin làm quyền bao trùm. API hệ thống chỉ nhận Admin; API tài khoản vẫn giữ quan hệ Admin → Phòng đào tạo → giảng viên/học viên. Các API điểm/hồ sơ cá nhân giữ giới hạn theo người đang đăng nhập.

Danh mục đào tạo ở `/phong-dao-tao/danh-muc`. Các đường dẫn nghiệp vụ cũ dưới `/admin` chuyển về khu vực Phòng đào tạo, không mở lại quyền nghiệp vụ cho Admin. Đăng nhập Phòng đào tạo đi đến báo cáo tổng hợp. Sidebar quản lý không tải lại khi đổi trang được phép.

`/api/clear` và `/api/reset` đã ngừng sử dụng (Admin nhận HTTP 410, các quyền khác bị từ chối); không có thao tác xóa toàn bộ dữ liệu đào tạo từ khu vực Admin. Chưa bổ sung giao diện cấu hình máy chủ hoặc sao lưu/khôi phục; những công việc kỹ thuật đó tiếp tục nằm ở vận hành máy chủ.

## Đăng nhập và menu quản lý

Mọi tài khoản đăng nhập cùng biểu mẫu ở trang chủ. Admin đến `/admin`; cán bộ Phòng đào tạo đến `/phong-dao-tao`; giảng viên và học viên tiếp tục dùng cổng thông tin của mình. Tên Admin cấu hình riêng vẫn đăng nhập được; thiếu cấu hình Admin trên production không chặn tài khoản Phòng đào tạo/giảng viên/học viên.

Menu quản lý định nghĩa tại `UI/lib/management-navigation.ts`: Admin có Tổng quan, Quản trị và Điều hướng; Phòng đào tạo có Tổng quan, Hồ sơ đào tạo, Tổ chức giảng dạy, Kết quả đào tạo, Danh mục và thông báo, Tài khoản, Điều hướng. Header và sidebar ghi rõ tên khu vực, không dùng chung nhãn Admin Phòng đào tạo. Sidebar giữ trạng thái khi chuyển trang được phép.

## Khởi động giao diện và backend

Chạy `npm run dev` từ thư mục gốc để mở frontend cổng 3000 và backend cổng 3001. Lệnh kiểm tra cổng và giữ nguyên tiến trình đã chạy; Ctrl+C chỉ dừng các dịch vụ do lệnh đó khởi động. Khi chỉ chạy `npm run dev:ui`, vẫn cần backend (`npm run dev:api`) để đăng nhập học viên/giảng viên/Phòng đào tạo và xem trang quản trị. Các dịch vụ chạy mới bởi lệnh chung được đặt đúng PORT tương ứng.


## Hồ sơ bổ sung, tốt nghiệp và chuẩn đầu ra ngoại ngữ

Phòng đào tạo cập nhật tại Học viên → Thêm/Sửa hồ sơ:
- Dân tộc (nhập theo hồ sơ), năm tuyển sinh và ngày hiệu lực trạng thái học. Khi đổi trạng thái học của hồ sơ hiện có phải ghi ngày hiệu lực.
- Phần Quyết định và kết quả tốt nghiệp tách ngày tốt nghiệp, số/ngày quyết định tốt nghiệp và loại/xếp loại. Số và ngày quyết định phải nhập cùng nhau.
- Phần Công nhận chuẩn đầu ra ngoại ngữ ghi trạng thái, chuẩn được công nhận, ngày công nhận, số quyết định và căn cứ/ghi chú. Đã công nhận bắt buộc có chuẩn và ngày hợp lệ. Duyệt tệp chứng chỉ không tự công nhận chuẩn đầu ra; ghi nhận ngoại ngữ hay quyết định không tự đổi trạng thái tốt nghiệp.

Các trường được lưu trong hồ sơ học viên với lịch sử sửa, hiển thị trong chi tiết và xuất Excel theo bộ lọc. Học viên xem kết quả trên trang thông tin cá nhân, không được tự sửa trường công nhận hoặc tốt nghiệp. Các bản ghi cũ được giữ nguyên; chưa tự nhập dữ liệu từ workbook mới, không suy đoán dân tộc, năm tuyển sinh hoặc ngày/số quyết định còn thiếu. Chức năng này không tính GPA hoặc tự xét điều kiện tốt nghiệp.


## Tự tạo tài khoản khi thêm hồ sơ

Thêm học viên tại `/students` hoặc giảng viên tại `/teachers` yêu cầu email hợp lệ và tạo tài khoản ngay khi lưu hồ sơ thành công:
- Tên đăng nhập là email được chuẩn hóa chữ thường.
- Mật khẩu học viên là mã học viên; mật khẩu giảng viên là toàn bộ họ tên viết liền, chữ thường, bỏ dấu (ví dụ Nguyễn Văn Đạt → nguyenvandat).
- Mật khẩu được băm scrypt, không trả mật khẩu/hash trong phản hồi và không lưu trong lịch sử.
- Kiểm tra email trùng tài khoản/hồ sơ, kể cả khác vai trò; không ghi đè tài khoản đã có. Khi lưu hồ sơ thất bại, tài khoản vừa tạo được hoàn tác trong cùng khóa ghi tài khoản.

Quy tắc này áp dụng hồ sơ thêm mới, không cấp lại hàng loạt hoặc đổi mật khẩu các tài khoản cũ. Email và tên giảng viên bắt buộc điền từ thông tin chính thức; không tự đoán email từ họ tên. Việc đăng nhập vẫn không tự tạo tài khoản. Tài khoản cũ chưa được cấp vẫn có thể được Phòng đào tạo quản lý riêng.


## Các nhóm quản lý theo file Excel

Phòng đào tạo có các trang riêng trong sidebar, trang chủ vẫn chỉ hiện tổng quan:
- `/students`: hồ sơ cá nhân/học tập; luận văn/đề án bổ sung loại đề tài, số quyết định giao đề tài, số/ngày quyết định chấm, ngày quyết định gia hạn và căn cứ miễn bảo vệ.
- `/thesis`: cùng dữ liệu luận văn/đề án, cập nhật có kiểm tra phiên bản; các trường bổ sung có trong bảng, chi tiết và Excel. Miễn bảo vệ cần căn cứ chính thức, không tự xác định từ điểm hoặc tự xét tốt nghiệp.
- `/phong-dao-tao/tot-nghiep`: bảng quyết định/kết quả tốt nghiệp, lọc đã ghi nhận hoặc chưa đủ thông tin quyết định.
- `/phong-dao-tao/ngoai-ngu`: bảng kết quả công nhận ngoại ngữ, lọc đã/chưa công nhận. Hai trang dùng hồ sơ học viên gốc, không nhân bản dữ liệu; chỉ Phòng đào tạo chỉnh sửa.
- `/teachers`: thêm ngày sinh, đơn vị cấp trên, mã/tên ngạch, quốc gia đào tạo; chọn mã ngành chuyên môn TT74 để tự hiện lĩnh vực/nhóm ngành/ngành. Chọn nhiều ngành tham gia giảng dạy từ danh mục ngành thạc sĩ. Giảng viên xem metadata của chính mình trong hồ sơ cá nhân.
- `/phong-dao-tao/tt74`: danh mục 553 mã từ sheet TT74 của workbook người dùng cung cấp, phân cấp 2/4/6 chữ số. Tham chiếu tại `UI/data/tt74.json`, không tự xác nhận đây là phiên bản văn bản pháp luật mới nhất. Thêm/sửa/xóa có kiểm tra mã cha, phiên bản và liên kết; mã đang có mục con hoặc giảng viên sử dụng không xóa được. Đây là mã phân loại chuyên môn, không đồng nhất với mã ngành tuyển sinh thạc sĩ.
- `/phong-dao-tao/tuyen-sinh`: kế hoạch theo năm/ngành, chỉ tiêu cả năm, đợt 1/2, trúng tuyển, nhập học, số đang đào tạo trước tuyển sinh và năng lực được xác nhận. Tỷ lệ đợt lấy nhập học/chỉ tiêu đợt; tỷ lệ năm lấy tổng nhập học/chỉ tiêu cả năm (không cộng hai chỉ tiêu đợt vì đợt 2 có thể là chỉ tiêu còn lại). Quy mô = đang đào tạo trước tuyển sinh + tổng nhập học. Năng lực còn lại có thể âm; chưa biết năng lực thì để trống, không suy ra từ số tiến sĩ hoặc dùng hệ số thử nghiệm. Chặn số nhập học lớn hơn trúng tuyển cùng đợt; giữ kế hoạch cũ, chống ghi đè phiên bản.
- `/phong-dao-tao/thong-ke-doi-ngu`: lọc đơn vị và thống kê học hàm, học vị, đơn vị, TT74, ngành tham gia giảng dạy. Một giảng viên có thể thuộc nhiều ngành; không cộng các nhóm thành tổng đội ngũ.

Các bảng mới có tìm kiếm, lọc, cuộn, phân trang 20 dòng và xuất Excel theo bộ lọc. Lưu bổ sung tại `classifications`, `admissionPlans`, `trainingManagementHistory` trong kho JSON hiện tại; chưa chuyển sang SQL/Supabase. Không tự nạp hồ sơ cá nhân, quyết định hoặc chỉ tiêu từ workbook; các giá trị chưa có được giữ trống để cán bộ đối chiếu nhập chính thức. GPA/chương trình đào tạo tiếp tục thuộc hệ thống riêng; thời khóa biểu vẫn chỉ nhập Excel.
