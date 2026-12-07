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

- Trang tra cứu học phần tham chiếu `/courses` và lối tắt `/academic` đã được gỡ; hệ thống này không cấu hình môn học, trọng số hoặc thang GPA.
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
- Bỏ cấu hình chương trình đào tạo và GPA; `/api/academic` trả HTTP 410. Chưa triển khai kết nối hệ thống bên ngoài.
- Giảng viên vẫn nhập và lưu điểm thành phần. Chỉ tính tổng kết/điểm chữ khi có quy chế tham chiếu đã lưu; không dùng quy chế thử nghiệm thay thế. Điểm tổng kết cũ giữ nguyên khi các điểm thành phần không đổi. Không tự tính GPA, tín chỉ tích lũy hoặc điều kiện tốt nghiệp.
- Quản lý hồ sơ, giảng viên, phân công, nhập Excel lịch, nhập điểm, luận văn và thông báo tiếp tục hoạt động.

## Nguồn danh mục chương trình đào tạo

Trang `/chuong-trinh-dao-tao` tra cứu danh mục thạc sĩ từ https://pgd.agu.edu.vn/trainings/majors (đối chiếu ngày 27/11/2026). Dữ liệu tham chiếu tại `UI/data/agu_training_programmes.json` giữ riêng từng trường đào tạo, chương trình liên thông và các phiên bản được công bố; không đồng nhất hai ngành trùng tên ở hai trường. Các phiên bản có nút Xem nội dung ngay trong trang tra cứu, không chuyển sang website trường. Đây là ảnh chụp danh mục, không tự đồng bộ hoặc tích hợp API.

Danh mục học phần hiện có đã chuẩn hóa tên/mã ngành và bổ sung liên kết nguồn theo ngành. Nội dung học phần trích từ scan vẫn giữ cờ cần đối chiếu, chưa tự coi là quy chế áp dụng cho mọi khóa; không thay đổi điểm hoặc hồ sơ cũ.

Chi tiết chương trình được lưu tại `UI/public/training-programmes`, gồm HTML đã loại bỏ mã thực thi/liên kết ngoài và PDF gốc; chỉ mục tại `UI/data/agu_programme_documents.json`. Hiện có 37/38 phiên bản có nội dung; Công nghệ thực phẩm 2021–2023 chưa có nội dung ở nguồn, không dùng tài liệu khóa khác thay thế. Khi triển khai cần giữ cả thư mục tài liệu này. Cập nhật thủ công bằng `python scripts/sync-training-details.py` (cần truy cập mạng); đây không phải chức năng cấu hình chương trình hoặc GPA.

## Quản lý tài khoản theo cấp quyền

- Admin dùng `/admin/tai-khoan` để quản lý cả bốn vai trò cố định: Admin, Phòng đào tạo, giảng viên và học viên. Có thể thêm tài khoản thủ công hoặc nhập tối đa 500 dòng Excel/CSV bằng mẫu `role,email,name`; các vai trò và hồ sơ liên kết được kiểm tra trên máy chủ. Tài khoản Admin gốc cấu hình máy chủ là chỉ đọc; Admin có thể cấp thêm tài khoản Admin.
- Phòng đào tạo dùng `/phong-dao-tao/tai-khoan` để cấp tài khoản cho hồ sơ giảng viên/học viên có sẵn, sửa email đăng nhập giảng viên, khóa/mở khóa và đặt lại mật khẩu. Phòng đào tạo không được quản lý tài khoản Admin hoặc Phòng đào tạo.
- Danh sách tìm/lọc trạng thái, 20 tài khoản mỗi trang, dạng bảng. Hồ sơ chọn cấp tài khoản có tìm kiếm; không tạo trùng hoặc liên kết tới nhiều hồ sơ cùng mã.
- Tên đăng nhập của tài khoản là email. Mật khẩu khởi tạo và đặt lại là họ tên viết liền, chữ thường, bỏ dấu và ký tự phân cách (ví dụ Nguyễn Văn Đạt → `nguyenvandat`); buộc đổi mật khẩu ở lần đăng nhập đầu. Khóa, mở khóa, đổi email đăng nhập hoặc đặt lại mật khẩu tăng sessionVersion, khiến cookie cũ mất hiệu lực. Mật khẩu chỉ lưu scrypt; không trả hash hoặc mật khẩu qua API danh sách. Tài khoản cũ không tự đổi mật khẩu/trạng thái; Admin có thể đặt lại để áp dụng quy tắc mới.
- Trang chủ dùng chung `/api/auth/login`; máy chủ nhận diện Admin theo cấu hình và xác thực tài khoản còn lại qua `/api/account-management/login`, không đoán quyền ở trình duyệt. Đăng nhập thành công xóa cookie của các vai trò cũ.
- Mặc định đăng nhập không tự cấp tài khoản mới. Những hồ sơ chưa có tài khoản cần được cấp trước. `ENABLE_LEGACY_ACCOUNT_PROVISIONING=true` chỉ là lựa chọn tương thích luồng demo cũ, không bật trong vận hành có quản lý cấp tài khoản.
- Dùng chung các tệp tài khoản hiện có tại `api/`; ghi file nguyên tử với khóa và kiểm tra bản đọc cũ. Metadata cập nhật và managementHistory nằm trong bản ghi tài khoản, không ghi mật khẩu vào lịch sử. Tệp riêng tư không được commit.
- Kiểm tra HTTP chức năng này trên dữ liệu tạm: `npm run build:api` rồi `node api/test/accounts.http.cjs`.

## Phân chia quyền quản lý hiện tại

| Quyền | Khu vực và trách nhiệm |
|---|---|
| Admin | `/admin`: thống kê trạng thái tài khoản hệ thống; `/admin/tai-khoan`: quản lý tài khoản mọi vai trò; `/admin/nhat-ky`: nhật ký thao tác chỉ đọc, không trả bản chụp hồ sơ/điểm hoặc mật khẩu. |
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
- Mật khẩu khởi tạo là toàn bộ họ tên viết liền, chữ thường, bỏ dấu (ví dụ Nguyễn Văn Đạt → `nguyenvandat`); người dùng phải đổi mật khẩu ở lần đăng nhập đầu.
- Mật khẩu được băm scrypt, không trả mật khẩu/hash trong phản hồi và không lưu trong lịch sử.
- Kiểm tra email trùng tài khoản/hồ sơ, kể cả khác vai trò; không ghi đè tài khoản đã có. Khi lưu hồ sơ thất bại, tài khoản vừa tạo được hoàn tác trong cùng khóa ghi tài khoản.

Quy tắc này áp dụng hồ sơ thêm mới. Tài khoản cũ không tự đổi mật khẩu; Admin có thể nhập bổ sung những tài khoản còn thiếu tại `/admin/tai-khoan`, còn tài khoản đã có chỉ đổi theo thao tác đặt lại. Email hồ sơ giảng viên cần lấy từ thông tin chính thức; không tự suy đoán email trong hồ sơ. Việc đăng nhập vẫn không tự tạo tài khoản.


## Các nhóm quản lý theo file Excel

Phòng đào tạo có các trang riêng trong sidebar, trang chủ vẫn chỉ hiện tổng quan:
- `/students`: hồ sơ cá nhân/học tập; luận văn/đề án bổ sung loại đề tài, số quyết định giao đề tài, số/ngày quyết định chấm, ngày quyết định gia hạn và căn cứ miễn bảo vệ.
- `/thesis`: cùng dữ liệu luận văn/đề án, cập nhật có kiểm tra phiên bản; các trường bổ sung có trong bảng, chi tiết và Excel. Miễn bảo vệ cần căn cứ chính thức, không tự xác định từ điểm hoặc tự xét tốt nghiệp.
- `/phong-dao-tao/tot-nghiep`: bảng quyết định/kết quả tốt nghiệp, lọc đã ghi nhận hoặc chưa đủ thông tin quyết định.
- `/phong-dao-tao/ngoai-ngu`: bảng kết quả công nhận ngoại ngữ, lọc đã/chưa công nhận. Hai trang dùng hồ sơ học viên gốc, không nhân bản dữ liệu; chỉ Phòng đào tạo chỉnh sửa.
- `/teachers`: hồ sơ giảng viên phục vụ phân công, thông tin liên hệ và tài khoản tự động. Form đã bỏ các trường quản trị nhân sự, ngạch, quốc gia đào tạo và phân loại TT74; dữ liệu lịch sử vẫn được giữ khi sửa hồ sơ.
- Các màn hình chỉ tiêu/năng lực tuyển sinh, thống kê đội ngũ và chỉnh sửa TT74 đã gỡ. Đường dẫn cũ chuyển về tổng quan; API nghiệp vụ tương ứng trả 410 sau khi kiểm tra quyền. Danh mục TT74 cũ chỉ còn đọc tham chiếu để giữ liên kết metadata lịch sử.

Phạm vi chính thức và các phần còn thiếu được ghi trong [docs/FUNCTIONAL_SCOPE.md](docs/FUNCTIONAL_SCOPE.md). Các nghiệp vụ điểm, tín chỉ, cấu hình quy định theo khóa và xét tốt nghiệp thuộc phạm vi mới; tài liệu này không đồng nghĩa đã triển khai đầy đủ chúng. Dữ liệu cũ trong `classifications`, `admissionPlans`, `trainingManagementHistory` không bị xóa. Thời khóa biểu vẫn chỉ nhập Excel.



## Auto test chức năng

Chạy `npm test` để kiểm tra toàn bộ logic UI/API và các luồng liên thông trên dữ liệu tạm. Chạy `npm run test:release` để kiểm tra thêm build frontend production. Báo cáo nằm tại `.test-results/<thời-gian>-<pid>/summary.json`; mã thoát khác 0 nếu có lỗi. Xem [hướng dẫn kiểm thử và phạm vi bao phủ](docs/TESTING.md). GitHub Actions được cấu hình để chạy khi mở PR hoặc cập nhật main.


## Khóa phiên Admin giữa frontend và backend

Next và Nest dùng chung `shared/admin-session-secret.cjs`. Khi chạy `npm run dev`, cả hai tiến trình dùng NODE_ENV=development và cùng đọc AGU_SESSION_SECRET trong `UI/.env.local`; nếu chưa cấu hình khóa, giao diện tạo khóa tại `UI/.agu-session-secret` và backend đọc đúng tệp này. Không thử nhiều khóa cho một cookie. Production ưu tiên biến môi trường triển khai, có thể đọc khóa được cấu hình rõ trong `UI/.env.local` của cùng dự án, nhưng không dùng khóa dev tự sinh. Nếu dùng các host riêng, cần cấu hình cùng AGU_SESSION_SECRET cho cả hai dịch vụ.


## Cấp bổ sung tài khoản học viên hiện có

Chạy `node api/scripts/seed-student-accounts.cjs` để xem trước và thêm `--apply` để cấp tài khoản còn thiếu. Chỉ áp dụng hồ sơ thạc sĩ trong phạm vi hệ thống, bao gồm các trạng thái học khác nhau. Tên đăng nhập dùng email đã lưu; nếu chưa có thì dùng mã học viên viết thường + `@student.agu.edu.vn`; mật khẩu là họ tên viết liền, bỏ dấu và buộc đổi ở lần đăng nhập đầu. Không sửa hồ sơ, không đặt lại mật khẩu hoặc mở khóa tài khoản đã có. Có kiểm tra trùng mã/email và bản sao lưu riêng trong `api/.student-auth-backups`; các tệp tài khoản và bản sao lưu được Git bỏ qua. Chạy lại sẽ không tạo trùng.


## Hồ sơ điện tử do học viên nộp

- Học viên tải PDF/JPG/PNG (tối đa 10 MB) tại hồ sơ cá nhân. Máy chủ tự xác định người nộp từ phiên đăng nhập, lưu thời điểm nộp và chuyển bản ghi vào danh sách tiếp nhận của Phòng đào tạo. Phòng đào tạo không nộp thay học viên trong luồng này.
- Phòng đào tạo vào Hồ sơ và nhập học → Hồ sơ điện tử và minh chứng, chọn Từ ngày nộp/Đến ngày nộp, loại hồ sơ, trạng thái hoặc từ khóa rồi bấm Xuất Excel theo bộ lọc.
- Khoảng ngày bao gồm cả hai ngày theo giờ Việt Nam (UTC+7), căn cứ `createdAt`, không phải ngày cấp chứng chỉ hoặc ngày xét duyệt. Bỏ trống một đầu khoảng cho phép lọc một phía; bỏ cả hai để lấy mọi thời điểm.
- Excel xuất toàn bộ bản ghi khớp bộ lọc, loại hồ sơ thu hồi, kèm thông tin học viên và xử lý hồ sơ. Tệp minh chứng không được nhúng vào Excel; học viên sở hữu và Phòng đào tạo tải qua đường dẫn có xác thực trên giao diện.
- API danh sách: `GET /api/student-documents?from=YYYY-MM-DD&to=YYYY-MM-DD`. API Excel dành cho Phòng đào tạo: `GET /api/export?entity=studentDocuments&from=YYYY-MM-DD&to=YYYY-MM-DD`, hỗ trợ thêm `search`, `kind`, `status`, `student`.


## Biểu mẫu văn bằng, chứng chỉ và minh chứng

- Học viên vào **Nộp hồ sơ** (`/ho-so`), chọn biểu mẫu để mở trang điền riêng. Có năm mẫu: nhập học, văn bằng đại học, ngoại ngữ, tin học và minh chứng khác.
- Phòng đào tạo vào **Hồ sơ và nhập học → Biểu mẫu hồ sơ** để thêm trường và phát hành phiên bản mới. Hồ sơ đã nộp giữ nguyên phiên bản, bản chụp biểu mẫu và câu trả lời cũ.
- Máy chủ xác thực chủ sở hữu, kiểm tra phiên bản và các trường theo mẫu; không nhận trường không khai báo. Trang tiếp nhận và Excel đọc câu trả lời từ phiên bản đã nộp.
- Thiết kế dữ liệu hiện tại và phương án SQL: [database/design/document_forms.md](database/design/document_forms.md).


## Biểu mẫu từ tài liệu của trường

Trang Nộp hồ sơ đã bổ sung 14 mục từ 10 tệp Word do người dùng cung cấp, có các bảng thêm/bỏ dòng và thông tin học viên điền gợi ý. Xem danh sách đối chiếu và phạm vi học viên được điền tại [docs/STUDENT_FORM_TEMPLATES.md](docs/STUDENT_FORM_TEMPLATES.md). Phần nhận xét/phê duyệt của cán bộ không được kê khai thay bởi học viên; hồ sơ cũ và biểu mẫu tùy chỉnh vẫn giữ nguyên phiên bản.


## Thời hạn đào tạo tự động

Đối với học viên thạc sĩ có ngày nhập học đầy đủ, kho dữ liệu dùng chung tự tính `ngayDuKienTotNghiep = ngày nhập học + 730 ngày` và `ngayHetHan = ngày nhập học + 1460 ngày`. Phép cộng dùng ngày UTC để không lệch múi giờ hoặc đổi thành năm lịch khi có năm nhuận. Hai mốc hiển thị chỉ đọc trong form; API kiểm tra và tính lại khi đổi ngày nhập học; hồ sơ cá nhân và Excel dùng cùng giá trị. `thoiGianDaoTao` hiển thị 24 tháng nhưng không dùng để cộng tháng khi tính mốc ngày.

Dữ liệu chỉ có năm nhập học không được tự gán ngày 01/01. Các giá trị thời hạn thủ công cũ khác công thức được giữ trong `thoiHanTruocTinhTuDong`; không tự thay đổi trạng thái học viên. Hạn bảo vệ được gia hạn lưu riêng ở `hanGiaHanLuanVan`, không ghi đè mốc tối đa và không vượt mốc tối đa đã tính. Hồ sơ tiến sĩ ngoài phạm vi không bị áp dụng công thức này.

Mô tả chức năng chi tiết người dùng cung cấp ngày 02/12/2026 là tài liệu tham chiếu nghiệp vụ; thay đổi này chỉ thực hiện công thức thời hạn, không coi các luồng công bố/chốt điểm hoặc xét tốt nghiệp trong tài liệu là đã triển khai đầy đủ.

### Phân loại thông báo

Thông báo có ba loại: tin tuyển sinh (`tuyen_sinh`), tin đào tạo (`dao_tao`) và tin khác (`khac`). Phòng đào tạo chọn loại khi thêm/sửa; cổng thông tin có bộ lọc theo loại. Tiêu đề dẫn đến `/thong-bao/{id}`, chỉ đọc thông báo đã công bố.

Với cơ sở dữ liệu cũ, chạy một lần `database/mysql/20261202_notice_categories.sql` trước khi triển khai phiên bản này. Migration chỉ bổ sung cột, giữ nguyên dữ liệu hiện có với loại mặc định `khac`; không suy đoán loại từ tiêu đề.

### Trạng thái học viên

Danh sách trạng thái hiện hành dùng chung tại `shared/student-status.cjs`: Đang học, Đã tốt nghiệp, Quá hạn. Bộ lọc, biểu mẫu, báo cáo và API sử dụng cùng danh sách; trạng thái luận văn và hồ sơ được quản lý riêng.

Chạy `node scripts/migrate-student-statuses.cjs --date=YYYY-MM-DD` để kiểm tra dữ liệu, thêm `--apply` để chuyển hồ sơ Xóa tên sang Quá hạn theo quy tắc đã duyệt. Công cụ giữ trạng thái cũ trong `studentHistory`, không mở lại tài khoản bị khóa và không tự chuyển các trạng thái không nhận biết.
