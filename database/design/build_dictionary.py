"""Generate a reviewable database proposal. Never connects to a database."""
from pathlib import Path
import collections
import html
import json
import re

ROOT = Path(__file__).resolve().parents[2]
OUT = Path(__file__).resolve().parent
tables = []

def col(name, type_, note, required=False, ref=None, default=None, pk=False, unique=False):
    return dict(name=name, type=type_, note=note, required=required or pk, ref=ref, default=default, pk=pk, unique=unique)

def idcol():
    return col('id', 'uuid', 'Khóa chính nội bộ; không thay mã nghiệp vụ.', pk=True, default='gen_random_uuid()')

def fk(name, table, note, required=False, unique=False):
    return col(name, 'uuid', note, required, ref=(table, 'id'), unique=unique)

def add(name, title, source, columns, constraints=(), timestamps=True, optional=False):
    if timestamps:
        columns += [col('tao_luc', 'timestamptz', 'Thời điểm tạo.', True, default='now()'), col('cap_nhat_luc', 'timestamptz', 'Thời điểm cập nhật; ứng dụng/trigger phải cập nhật.', True, default='now()')]
    tables.append(dict(name=name, title=title, source=source, columns=columns, constraints=list(constraints), optional=optional))

add('vai_tro', 'Vai trò', 'Bốn quyền trong code: admin, student, teacher, training_office.', [
    col('ma_vai_tro','varchar(30)','admin / student / teacher / training_office.',pk=True),
    col('ten_vai_tro','varchar(100)','Tên hiển thị.',True)], timestamps=False)
add('tai_khoan', 'Tài khoản đăng nhập', 'Hợp nhất tài khoản học viên, giảng viên, Phòng đào tạo trong JSON và Admin trong biến môi trường.', [
    idcol(), col('ten_dang_nhap','varchar(255)','Chuẩn hóa không phân biệt hoa thường; mã hoặc email.',True),
    col('mat_khau_bam','text','Chỉ lưu passwordHash, không lưu mật khẩu rõ.',True),
    col('ma_vai_tro','varchar(30)','Một quyền/tài khoản theo mô hình hiện tại.',True,ref=('vai_tro','ma_vai_tro')),
    col('ten_hien_thi','varchar(150)','displayName / hoTen của tài khoản quản lý.'),
    col('email','varchar(255)','Email đăng nhập/liên hệ nếu có.'),
    col('hoat_dong','boolean','active.',True,default='true'),
    col('phien_ban_phien','integer','sessionVersion: thu hồi phiên khi đổi mật khẩu, khóa/mở khóa hoặc sửa tên đăng nhập.',True,default='0'),
    col('phien_ban','integer','revision: chống ghi đè khi quản lý tài khoản.',True,default='0'),
    col('dang_nhap_cuoi_luc','timestamptz','Đề xuất bổ sung theo dõi đăng nhập.')], ['CHECK (phien_ban_phien >= 0)', 'CHECK (phien_ban >= 0)'])
add('don_vi', 'Đơn vị/bộ môn giảng viên', 'Chuẩn hóa teachers.t_dvi; tên đơn vị trong SQL cũ.', [
    idcol(), col('ma_don_vi','varchar(50)','Mã nội bộ nếu có.',unique=True), col('ten_don_vi','varchar(255)','Tên đơn vị.',True)])
add('truong_dao_tao', 'Trường đào tạo', 'agu_training_programmes.json: institution. Phân biệt cùng ngành tại các trường khác nhau.', [
    idcol(),col('ma_truong','varchar(50)','Mã trường nội bộ.',unique=True),col('ten_truong','varchar(255)','Tên trường.',True)])
add('nganh_dao_tao', 'Ngành đào tạo', 'catalogs.kind=major, students.maNganh/tenNganh và danh mục trường.', [
    idcol(),fk('truong_id','truong_dao_tao','Trường quản lý ngành.',True),col('ma_nganh','varchar(20)','Giữ dạng chuỗi, không ép số.',True),
    col('ten_nganh','varchar(255)','Tên ngành chuẩn hóa.',True),col('ma_nguon','varchar(100)','ID ngành ở nguồn tham chiếu.'),
    col('url_nguon','text','Lưu để đối chiếu; không bắt buộc hiển thị liên kết ra ngoài.')], ['UNIQUE (truong_id, ma_nganh)'])
add('khoa_dao_tao', 'Khóa đào tạo', 'catalogs.kind=cohort, students.khoaHoc; không đồng nhất khóa với một lớp.', [
    idcol(),col('ma_khoa','varchar(50)','Mã khóa.',True,unique=True),col('ten_khoa','varchar(100)','Tên khóa.',True),col('nam_tuyen_sinh','smallint','Năm tuyển sinh; NULL nếu chưa xác định.')])
add('loai_chuong_trinh', 'Loại chương trình/định hướng', 'catalogs.kind=program; trainingTrack.', [
    col('ma_loai','varchar(30)','Ví dụ nghien_cuu, ung_dung.',pk=True),col('ten_loai','varchar(100)','Tên loại chương trình.',True)],timestamps=False)
add('hinh_thuc_dao_tao', 'Hình thức đào tạo', 'catalogs.kind=study_mode; mode trong danh mục chương trình.', [
    col('ma_hinh_thuc','varchar(30)','Mã hình thức.',pk=True),col('ten_hinh_thuc','varchar(100)','Chính quy toàn thời gian / Vừa làm vừa học.',True)],timestamps=False)
add('chuong_trinh_tham_chieu', 'Phiên bản chương trình để tra cứu', 'agu_training_programmes.json: programmes[]. Chỉ là bản tham chiếu, không cấu hình GPA.', [
    idcol(),fk('nganh_id','nganh_dao_tao','Ngành + trường đào tạo.',True),col('ma_nguon','varchar(100)','ID phiên bản tại nguồn.',unique=True),
    col('ma_chuong_trinh','varchar(50)','Mã nguồn, có thể chứa (BS-MS).'),col('ten_chuong_trinh','varchar(500)','Tên đầy đủ, gồm khóa/năm nếu nguồn công bố.',True),
    col('ma_hinh_thuc','varchar(30)','Hình thức công bố.',ref=('hinh_thuc_dao_tao','ma_hinh_thuc')),
    col('lo_trinh','varchar(30)','thong_thuong / lien_thong_bs_ms.',True,default="'thong_thuong'"),
    col('nam_bat_dau','smallint','NULL nếu nguồn không ghi năm; không tự suy đoán.'),col('nam_ket_thuc','smallint','NULL nếu chưa rõ.'),
    col('url_nguon','text','URL nguồn dùng đối chiếu.'),col('ngay_doi_chieu','date','checkedAt.')], ["CHECK (lo_trinh IN ('thong_thuong','lien_thong_bs_ms'))",'CHECK (nam_ket_thuc IS NULL OR nam_bat_dau IS NULL OR nam_ket_thuc >= nam_bat_dau)'])
add('tep_tin', 'Kho metadata tệp dùng chung', 'studentDocuments, noticeAttachments và tài liệu chương trình cục bộ. File thực đặt trong Storage/ổ đĩa.', [
    idcol(),col('ten_goc','varchar(255)','Tên file người dùng nhìn thấy.',True),col('bucket','varchar(100)','Tên bucket hoặc nhóm thư mục.',True),
    col('duong_dan_luu','varchar(1024)','Object key/đường dẫn ổn định, không lưu signed URL hết hạn.',True),
    col('duoi_tep','varchar(10)','pdf, html, jpg, png, docx, xlsx...',True),col('mime_type','varchar(150)','Loại nội dung.',True),
    col('kich_thuoc_byte','bigint','Kích thước file.',True),col('sha256','char(64)','Checksum chống trùng; có thể NULL cho file cũ.'),
    col('che_do_truy_cap','varchar(20)','rieng_tu / cong_khai; hồ sơ học viên luôn riêng tư.',True,default="'rieng_tu'"),
    fk('tai_len_boi','tai_khoan','Tài khoản tải lên; NULL nếu đồng bộ tham chiếu.'),col('xoa_luc','timestamptz','Thu hồi mềm.')],
    ['CHECK (kich_thuoc_byte >= 0)',"CHECK (che_do_truy_cap IN ('rieng_tu','cong_khai'))",'UNIQUE (bucket, duong_dan_luu)'])
add('tai_lieu_chuong_trinh', 'Tài liệu chi tiết của phiên bản chương trình', 'agu_programme_documents.json và public/training-programmes.', [
    idcol(),fk('chuong_trinh_id','chuong_trinh_tham_chieu','Phiên bản chương trình.',True),fk('tep_id','tep_tin','Tệp HTML/PDF; cho NULL khi chưa có tài liệu.'),
    col('dinh_dang','varchar(10)','html / pdf.'),col('co_noi_dung','boolean','available; không mở trang trắng khi false.',True,default='false'),
    col('ngay_doi_chieu','date','Ngày lưu/kiểm tra nguồn.')],['CHECK (NOT co_noi_dung OR tep_id IS NOT NULL)'])
add('mon_hoc_tham_chieu', 'Danh mục môn học tham chiếu', 'agu_masters_curriculum.json và courses cũ; không có màn hình cấu hình môn/GPA.', [
    idcol(),fk('nganh_id','nganh_dao_tao','Phạm vi ngành cho mã môn.',True),col('ma_mon','varchar(50)','code.',True),col('ten_mon','varchar(500)','name.',True),
    col('can_doi_chieu','boolean','needsReview, không tự coi scan là dữ liệu đã xác minh.',True,default='false'),col('ghi_chu_doi_chieu','text','reviewNote.')], ['UNIQUE (nganh_id, ma_mon)'])
add('mon_hoc_chuong_trinh', 'Liên kết môn với phiên bản/định hướng/học kỳ tham chiếu', 'Dàn phẳng semesters[] trong agu_masters_curriculum.json; không tự gán phiên bản khi chưa có bằng chứng.', [
    idcol(),fk('mon_hoc_id','mon_hoc_tham_chieu','Môn học.',True),fk('chuong_trinh_id','chuong_trinh_tham_chieu','Cho NULL khi dữ liệu cũ chưa chỉ rõ phiên bản.'),
    col('ma_loai','varchar(30)','track.',True,ref=('loai_chuong_trinh','ma_loai')),col('hoc_ky_chuong_trinh','smallint','Một dòng cho một phần tử semesters[].',True),
    col('so_tin_chi','numeric(5,2)','credits tham chiếu, không phải trọng số GPA.'),col('tu_nam_tuyen_sinh','smallint','validFromAdmissionYear.'),
    col('ten_tai_lieu_nguon','varchar(255)','source.'),col('trang_nguon','smallint','sourcePage.'),col('ma_ban_ghi_nguon','varchar(100)','id của học phần tham chiếu.')],
    ['CHECK (hoc_ky_chuong_trinh > 0)','CHECK (so_tin_chi IS NULL OR so_tin_chi >= 0)','UNIQUE (chuong_trinh_id, mon_hoc_id, ma_loai, hoc_ky_chuong_trinh)'])
add('lop_hoc', 'Lớp quản lý học viên', 'catalogs.kind=class và classes suy ra từ học viên; các thông tin chương trình chỉ tham chiếu.', [
    idcol(),col('ma_lop','varchar(50)','Mã lớp.',True,unique=True),fk('nganh_id','nganh_dao_tao','Ngành đào tạo.',True),fk('khoa_id','khoa_dao_tao','Khóa đào tạo.'),
    fk('chuong_trinh_id','chuong_trinh_tham_chieu','Phiên bản đã đối chiếu, nếu có.'),col('ma_loai','varchar(30)','Định hướng.',ref=('loai_chuong_trinh','ma_loai')),
    col('ma_hinh_thuc','varchar(30)','Hình thức.',ref=('hinh_thuc_dao_tao','ma_hinh_thuc')),col('nam_nhap_hoc','smallint','admissionYear.'),
    col('hoc_ky_bat_dau','smallint','startSemester từ dữ liệu tham chiếu nếu có.'),col('so_hoc_ky_tham_chieu','smallint','durationSemesters đã lưu; không phải màn hình cấu hình CTĐT.')],
    ['CHECK (hoc_ky_bat_dau IS NULL OR hoc_ky_bat_dau IN (1,2))','CHECK (so_hoc_ky_tham_chieu IS NULL OR so_hoc_ky_tham_chieu > 0)'])
add('hoc_vien', 'Hồ sơ cá nhân học viên', 'students: tách thông tin học tập và luận văn ra bảng riêng.', [
    idcol(),fk('tai_khoan_id','tai_khoan','Tài khoản học viên; hồ sơ có thể tồn tại trước tài khoản.',unique=True),col('ma_hoc_vien','varchar(30)','maHocVien, không đổi khi sửa.',True,unique=True),
    col('cccd','varchar(20)','CCCD/CMND, giữ số 0 đầu; cần rà soát dữ liệu cũ trước UNIQUE.'),col('ho_ten','varchar(150)','hoTen.',True),
    col('ngay_sinh','date','Ngày sinh thật, không lưu chuỗi/Excel serial.'),col('gioi_tinh','varchar(3)','Nam / Nữ; NULL nếu dữ liệu cũ thiếu.'),
    col('email','varchar(255)','Email liên hệ.'),col('so_dien_thoai','varchar(25)','Giữ số 0/+.'),col('dia_chi','varchar(1000)','Địa chỉ.'),
    col('noi_sinh','varchar(255)','Nơi sinh.'),col('dan_toc','varchar(50)','Có trong SQL cũ, chưa có trong biểu mẫu chính.'),col('don_vi_cong_tac','varchar(255)','Đơn vị công tác.'),
    col('du_lieu_cu','jsonb','Giữ alias/id/ho_lot/ten và trường ngoài luồng hiện tại khi di chuyển, không thay cột nghiệp vụ.'),col('phien_ban','integer','Chống ghi đè hồ sơ.',True,default='0')],
    ["CHECK (gioi_tinh IS NULL OR gioi_tinh IN ('Nam','Nữ'))",'CHECK (phien_ban >= 0)'])
add('ho_so_hoc_tap', 'Thông tin đào tạo của học viên', 'Phần học tập trong students; trình độ hệ thống giới hạn thạc sĩ.', [
    idcol(),fk('hoc_vien_id','hoc_vien','Một hồ sơ học tập hiện tại cho mỗi học viên.',True,True),fk('lop_id','lop_hoc','Lớp đang quản lý.'),
    col('ngay_nhap_hoc','date','ngayNhapHoc.'),col('trang_thai','varchar(30)','studying, overdue, graduated, completed, reserved, paused, left, withdrawn, other.',True,default="'other'"),
    col('ngay_chuyen_trang_thai','date','Có trong SQL cũ.'),col('thoi_gian_dao_tao_thang','smallint','thoiGianDaoTao.'),
    col('ngay_du_kien_hoan_thanh','date','ngayDuKienTotNghiep.'),col('han_dao_tao','date','ngayHetHan, cập nhật theo gia hạn được duyệt.'),
    col('ngay_tot_nghiep','date','Ngày tốt nghiệp thực tế.'),col('so_quyet_dinh_tot_nghiep','varchar(100)','so_qdtn từ dữ liệu cũ.'),
    col('ngay_quyet_dinh_tot_nghiep','date','ngay_qdtn từ dữ liệu cũ.'),col('loai_tot_nghiep','varchar(50)','Dữ liệu lịch sử, không tự tính GPA/xếp loại.'),
    col('du_lieu_cu','jsonb','Lưu chuẩn đầu ra TA/ngày công nhận, điểm TB cũ, ngày gia hạn... nếu chưa có màn hình nghiệp vụ.')],
    ["CHECK (trang_thai IN ('studying','overdue','graduated','completed','reserved','paused','left','withdrawn','other'))",'CHECK (thoi_gian_dao_tao_thang IS NULL OR thoi_gian_dao_tao_thang BETWEEN 1 AND 600)'])
add('giang_vien', 'Hồ sơ giảng viên', 'teachers; các trường bổ sung đối chiếu bảng giang_vien SQL cũ.', [
    idcol(),fk('tai_khoan_id','tai_khoan','Tài khoản giảng viên.',unique=True),col('ma_giang_vien','varchar(50)','shcc.',True,unique=True),col('ho_ten','varchar(150)','hoten.',True),
    col('gioi_tinh','varchar(3)','Nam / Nữ; NULL nếu chưa có.'),col('ngay_sinh','date','Chỉ có trong SQL cũ.'),fk('don_vi_id','don_vi','t_dvi.'),
    col('hoc_vi','varchar(100)','t_tdcmon; vẫn cho giảng viên trình độ tiến sĩ.'),col('hoc_ham','varchar(100)','t_hham.'),col('chuyen_mon','varchar(255)','t_cmdtao.'),
    col('email','varchar(255)','Email liên hệ.'),col('so_dien_thoai','varchar(25)','sdt.'),col('dang_giang_day','boolean','Đề xuất quản lý giảng viên đang giảng dạy.',True,default='true'),
    col('du_lieu_cu','jsonb','Bảo toàn dvi_ten, ma_ngach, ten_ngach, ten_qg, linh_vuc, nhom_nganh, nganh... của SQL cũ.'),
    col('phien_ban','integer','Chống ghi đè.',True,default='0')], ["CHECK (gioi_tinh IS NULL OR gioi_tinh IN ('Nam','Nữ'))",'CHECK (phien_ban >= 0)'])
add('ho_so_minh_chung', 'Hồ sơ nhập học, văn bằng, chứng chỉ, minh chứng', 'studentDocuments; metadata file chuyển sang tep_tin.', [
    idcol(),fk('hoc_vien_id','hoc_vien','Chủ hồ sơ.',True),fk('tep_id','tep_tin','Tệp riêng tư.',True),col('loai_ho_so','varchar(30)','admission / bachelor / language / informatics / evidence.',True),
    col('tieu_de','varchar(255)','title.',True),col('so_hieu','varchar(255)','serial.'),col('don_vi_cap','varchar(255)','issuer.'),col('ngay_cap','date','issuedAt.'),
    col('trang_thai','varchar(20)','submitted / approved / rejected.',True,default="'submitted'"),col('y_kien_xet_duyet','text','reviewReason.'),
    fk('xet_duyet_boi','tai_khoan','reviewedBy.'),col('xet_duyet_luc','timestamptz','reviewedAt.'),col('phien_ban','integer','revision.',True,default='0'),
    col('thu_hoi_luc','timestamptz','deletedAt: giữ lịch sử.')],
    ["CHECK (loai_ho_so IN ('admission','bachelor','language','informatics','evidence'))","CHECK (trang_thai IN ('submitted','approved','rejected'))",'CHECK (phien_ban >= 0)'])
add('hoc_ky', 'Lịch học kỳ', 'academicTerms.', [
    idcol(),col('nam_bat_dau','smallint','Tách schoolYear thành hai năm.',True),col('nam_ket_thuc','smallint','Năm bắt đầu + 1.',True),col('so_hoc_ky','smallint','semester: 1 hoặc 2.',True),
    col('ngay_bat_dau','date','startDate.',True),col('ngay_ket_thuc','date','endDate.',True),col('phien_ban','integer','revision.',True,default='0')],
    ['UNIQUE (nam_bat_dau, so_hoc_ky)','CHECK (nam_ket_thuc = nam_bat_dau + 1)','CHECK (so_hoc_ky IN (1,2))','CHECK (ngay_ket_thuc >= ngay_bat_dau)','CHECK (phien_ban >= 0)'])
add('phan_cong_giang_day', 'Phân công giảng dạy/lớp học phần', 'teachingAssignments. Một lớp + một môn + một học kỳ có một phân công hiện tại.', [
    idcol(),fk('lop_id','lop_hoc','classCode.',True),fk('mon_hoc_id','mon_hoc_tham_chieu','courseCode.',True),fk('hoc_ky_id','hoc_ky','schoolYear + semester.',True),
    fk('giang_vien_id','giang_vien','teacherId.',True),col('hoc_ky_chuong_trinh','smallint','programSemester tại lúc phân công.'),
    col('xac_nhan_mo_lop_luc','timestamptz','openingConfirmedAt.'),fk('tao_boi','tai_khoan','createdBy.'),
    col('phien_ban','integer','Đề xuất chống ghi đè; thay so sánh previousTeacherId.' ,True,default='0'),
    col('anh_chup_tham_chieu','jsonb','Bảo toàn teacherName, department, courseName, majorName, track, admissionYear tại lúc phân công.')],
    ['UNIQUE (lop_id, mon_hoc_id, hoc_ky_id)','CHECK (phien_ban >= 0)'])
add('bang_diem', 'Bảng điểm và phiên bản', 'gradebooks. Bỏ quy trình duyệt/công bố; lưu điểm trực tiếp.', [
    idcol(),fk('phan_cong_id','phan_cong_giang_day','assignmentId.',True,True),col('phien_ban','integer','revision chống ghi đè.',True,default='0'),
    col('quy_che_tham_chieu_da_luu','jsonb','Ảnh chụp gradingPolicy/publishedPolicy có sẵn; NULL nếu chưa có. Không phải cấu hình quy chế/GPA mới.'),
    col('du_lieu_diem_cong_bo_cu','jsonb','Chỉ lưu ảnh chụp publishedScores/status cũ phục vụ đối chiếu, không dùng làm quy trình mới.'),
    fk('cap_nhat_boi','tai_khoan','Giảng viên lưu điểm.')], ['CHECK (phien_ban >= 0)'])
add('danh_sach_hoc_phan', 'Danh sách học viên của bảng điểm', 'gradebooks.roster[]. Đây là roster, không bổ sung chức năng tự đăng ký môn.', [
    idcol(),fk('bang_diem_id','bang_diem','Bảng điểm.',True),fk('hoc_vien_id','hoc_vien','Học viên.',True),col('ho_ten_luc_ghi_nhan','varchar(150)','Snapshot roster.hoTen.'),
    col('ma_lop_luc_ghi_nhan','varchar(50)','Snapshot roster.lop, giữ khi chuyển lớp.')], ['UNIQUE (bang_diem_id, hoc_vien_id)'])
add('ket_qua_hoc_tap', 'Điểm từng học viên trong lớp học phần', 'gradebooks.scores[]; teacherGrades/grades cũ di chuyển sau đối chiếu.', [
    idcol(),fk('danh_sach_id','danh_sach_hoc_phan','Một bộ điểm hiện tại cho mỗi học viên của bảng điểm.',True,True),
    col('diem_qua_trinh','numeric(4,2)','processScore: NULL là chưa nhập, 0 là điểm thật.'),col('diem_thi','numeric(4,2)','examScore.'),
    col('diem_tong_ket','numeric(4,2)','totalScore, chỉ có khi có quy chế tham chiếu phù hợp hoặc điểm lịch sử.'),col('diem_chu','varchar(10)','letterGrade; NULL nếu chưa quy đổi.'),
    col('diem_lich_su','numeric(4,2)','legacyScore không đủ thành phần.'),fk('cap_nhat_boi','tai_khoan','Người lưu.')],
    [f'CHECK ({c} IS NULL OR {c} BETWEEN 0 AND 10)' for c in ['diem_qua_trinh','diem_thi','diem_tong_ket','diem_lich_su']])
add('dot_nhap_excel', 'Lần nhập Excel', 'Đề xuất chuẩn hóa scheduleHistory và lần nhập điểm; không phải ánh xạ dữ liệu chung.', [
    idcol(),col('loai_nhap','varchar(20)','thoi_khoa_bieu / diem.',True),fk('tep_id','tep_tin','Chỉ liên kết nếu có lưu file nguồn.'),col('ten_tep_nguon','varchar(255)','fileName.',True),
    fk('thuc_hien_boi','tai_khoan','Người nhập.'),col('so_dong_them','integer','Số dòng thêm.',True,default='0'),col('so_dong_trung','integer','Số dòng bỏ trùng.',True,default='0'),
    col('so_dong_loi','integer','Số dòng lỗi.',True,default='0'),col('trang_thai','varchar(20)','da_luu / tu_choi.',True),col('chi_tiet','jsonb','Danh sách lỗi/ID dòng đã nhập phục vụ đối chiếu.')],
    ["CHECK (loai_nhap IN ('thoi_khoa_bieu','diem'))","CHECK (trang_thai IN ('da_luu','tu_choi'))",'CHECK (so_dong_them >= 0 AND so_dong_trung >= 0 AND so_dong_loi >= 0)'])
add('thoi_khoa_bieu', 'Buổi học nhập từ Excel', 'schedule sau prepareSchedule; không bổ sung chức năng xếp lịch trực tiếp.', [
    idcol(),fk('phan_cong_id','phan_cong_giang_day','assignmentId, suy ra lớp/môn/học kỳ/giảng viên.',True),col('ngay_hoc','date','date.',True),
    col('tiet_bat_dau','smallint','startPeriod, từ 1 đến 20.',True),col('tiet_ket_thuc','smallint','endPeriod, từ 1 đến 20.',True),col('phong','varchar(150)','room; có thể là phòng/online.',True),
    fk('dot_nhap_id','dot_nhap_excel','Lần nhập tương ứng.')], ['UNIQUE (phan_cong_id, ngay_hoc, tiet_bat_dau, tiet_ket_thuc, phong)','CHECK (tiet_bat_dau BETWEEN 1 AND 20 AND tiet_ket_thuc BETWEEN tiet_bat_dau AND 20)'])
add('luan_van', 'Tiến độ luận văn/đề án hiện tại', 'Trường tenLuanVan, gvHuongDan*, ngayQD, trangThaiLv, ngayBaoVe trong students + revision của thesisWorkflows.', [
    idcol(),fk('hoc_vien_id','hoc_vien','Một hồ sơ luận văn hiện tại cho học viên.',True,True),col('loai_de_tai','varchar(20)','luan_van / de_an.',True,default="'luan_van'"),
    col('ten_de_tai','text','Tên đề tài; cho NULL khi chưa đăng ký.'),fk('huong_dan_1_id','giang_vien','Không dùng tên GV làm khóa liên kết.'),fk('huong_dan_2_id','giang_vien','GV hướng dẫn thứ hai nếu có.'),
    col('so_quyet_dinh_giao_de_tai','varchar(100)','Có trong SQL cũ.'),col('ngay_quyet_dinh_giao_de_tai','date','ngayQD.'),col('trang_thai','varchar(50)','Trạng thái được cán bộ xác nhận; không suy ra hoàn thành từ ngày dự kiến.',True,default="'chua_dang_ky'"),
    col('ngay_bao_ve','date','ngayBaoVe.'),col('ngay_bao_ve_cap_truong','date','Dữ liệu cũ nếu có.'),col('so_quyet_dinh_cham','varchar(100)','so_qd_cham_lv cũ.'),col('ngay_quyet_dinh_cham','date','ngay_qd_cham_lv cũ.'),
    col('phien_ban','integer','revision quy trình và chỉnh sửa tiến độ.',True,default='0')], ['CHECK (huong_dan_1_id IS NULL OR huong_dan_2_id IS NULL OR huong_dan_1_id <> huong_dan_2_id)',"CHECK (loai_de_tai IN ('luan_van','de_an'))",'CHECK (phien_ban >= 0)'])
add('yeu_cau_luan_van', 'Đăng ký đề tài, gia hạn, đề nghị bảo vệ', 'thesisWorkflows.requests[]. Duyệt luận văn vẫn có; duyệt điểm đã bỏ.', [
    idcol(),fk('luan_van_id','luan_van','Hồ sơ luận văn.',True),col('loai_yeu_cau','varchar(20)','topic / extension / defense.',True),col('trang_thai','varchar(20)','pending / approved / rejected.',True,default="'pending'"),
    col('ten_de_tai_de_nghi','text','title khi đăng ký đề tài.'),col('han_de_nghi','date','deadline khi gia hạn.'),col('noi_dung_de_nghi','text','reason khi gửi.',True),
    fk('gui_boi','tai_khoan','createdBy.'),fk('xet_duyet_boi','tai_khoan','reviewedBy.'),col('xet_duyet_luc','timestamptz','reviewedAt.'),col('y_kien_xet_duyet','text','reviewReason.'),
    col('ngay_quyet_dinh','date','Ngày quyết định khi duyệt đề tài.'),col('da_doi_chieu_dieu_kien','boolean','Đề xuất lưu xác nhận eligibilityConfirmed khi duyệt bảo vệ; không tự xét GPA.',True,default='false')],
    ["CHECK (loai_yeu_cau IN ('topic','extension','defense'))","CHECK (trang_thai IN ('pending','approved','rejected'))"])
add('hoi_dong_luan_van', 'Hội đồng luận văn', 'thesisWorkflows.council. Hiện chỉ có chủ tịch và phản biện.', [
    idcol(),fk('luan_van_id','luan_van','Hội đồng hiện tại của luận văn.',True,True),col('so_quyet_dinh','varchar(100)','decision.',True),
    col('ngay_quyet_dinh','date','Đề xuất bổ sung ngày quyết định.'),fk('lap_boi','tai_khoan','Người lập hội đồng.')])
add('thanh_vien_hoi_dong', 'Thành viên hội đồng', 'Tách council.chair/reviewer thành quan hệ có khóa ngoại.', [
    idcol(),fk('hoi_dong_id','hoi_dong_luan_van','Hội đồng.',True),fk('giang_vien_id','giang_vien','Giảng viên.',True),col('vai_tro','varchar(20)','chu_tich / phan_bien.',True)],
    ['UNIQUE (hoi_dong_id, vai_tro)','UNIQUE (hoi_dong_id, giang_vien_id)',"CHECK (vai_tro IN ('chu_tich','phan_bien'))"])
add('luan_van_thu_vien', 'Kho luận văn lịch sử', 'thesis trong JSON và luan_van_thu_vien SQL; không đồng nhất với tiến độ học viên hiện tại.', [
    idcol(),fk('hoc_vien_id','hoc_vien','Chỉ gắn khi đối chiếu chắc chắn, không dò tên rồi tự gắn.'),col('nhan_de','text','tenLuanVan / nhan_de.',True),col('tac_gia','varchar(255)','hoTen / tac_gia.',True),
    col('ten_nguoi_huong_dan','varchar(255)','Tên GV trong tư liệu lịch sử, không bắt buộc có hồ sơ GV.'),col('ten_chuyen_nganh','varchar(255)','tenNganh / chuyen_nganh.'),
    col('phan_loai','varchar(100)','Phân loại thư viện cũ.'),col('nam_xuat_ban','varchar(20)','Giữ dạng chuỗi cho dữ liệu thư viện chưa chuẩn.'),col('so_dang_ky_ca_biet','varchar(50)','Số đăng ký thư viện.'),
    col('dien_tu','boolean','Có bản điện tử.',True,default='false'),fk('tep_id','tep_tin','Bản điện tử nếu có.'),col('ma_nguon_cu','varchar(100)','id bản ghi JSON/SQL cũ.')])
add('thong_bao', 'Thông báo công khai', 'Bảng MySQL thong_bao; hợp nhất hai service đang dùng cùng một bảng.', [
    idcol(),col('ma_thong_bao_cu','bigint','ma_thong_bao MySQL, để giữ liên kết cũ.',unique=True),col('tieu_de','varchar(255)','tieu_de.',True),col('noi_dung','text','noi_dung.',True),
    col('trang_thai','varchar(20)','nhap / da_dang.',True,default="'nhap'"),col('ngay_dang','timestamptz','ngay_dang.',True,default='now()'),fk('tep_id','tep_tin','Một tệp đính kèm theo giao diện hiện tại.'),
    col('ten_tep_cu','varchar(255)','ten_file cũ nếu chưa chuyển sang tep_tin.'),col('duong_dan_tep_cu','varchar(1024)','duong_dan_file cũ nếu chưa đối chiếu được tệp.'),
    fk('tao_boi','tai_khoan','Người tạo.'),fk('cap_nhat_boi','tai_khoan','Người cập nhật.'),col('phien_ban','integer','Đề xuất chống ghi đè.',True,default='0')], ["CHECK (trang_thai IN ('nhap','da_dang'))",'CHECK (phien_ban >= 0)'])
add('nhat_ky_thay_doi', 'Lịch sử thay đổi dùng chung', 'Hợp nhất studentHistory, teacherHistory, gradeHistory, assignmentHistory, scheduleHistory, documentHistory, thesisHistory; academicHistory cũ chỉ lưu trữ.', [
    col('id','bigint generated always as identity','Khóa chính nhật ký.',pk=True),col('ten_bang','varchar(100)','Tên bảng/nhóm dữ liệu bị thay đổi.',True),col('khoa_ban_ghi','varchar(100)','UUID/mã cũ; không phải FK đa hình giả.',True),
    col('hanh_dong','varchar(50)','create/update/delete/save/sync_roster/import/reassign/approve/reject...',True),fk('thuc_hien_boi','tai_khoan','Tài khoản thực hiện; NULL nếu lịch sử cũ không có tài khoản.'),
    col('ten_tac_nhan_cu','varchar(255)','Giữ nguyên actor cũ để đối chiếu.'),col('du_lieu_truoc','jsonb','before gồm cả snapshot lồng nhau.'),col('du_lieu_sau','jsonb','after.'),
    col('ly_do','text','reason nếu có.'),col('phien_ban_ban_ghi','integer','revision tại thời điểm thay đổi.'),col('thuc_hien_luc','timestamptz','at.',True,default='now()')],timestamps=False)

NOTES = [
    'Đây là đề xuất PostgreSQL phù hợp hướng Supabase; không mô tả rằng các bảng này đã tồn tại. Chưa thực thi SQL và chưa sửa code dùng dữ liệu.',
    'Hiện có 5 bảng trong file SQL MySQL cũ; luồng hiện tại chỉ được xác nhận đọc/ghi bảng thong_bao qua SQL. Phần chính đọc UI/db.json và các tệp tài khoản.',
    'Phạm vi nghiệp vụ là quản lý đào tạo thạc sĩ. Không tạo bảng quản lý nghiên cứu sinh, quy chế GPA, duyệt/công bố điểm, xếp lịch tự động hoặc ánh xạ dữ liệu chung.',
    'Chương trình, tài liệu và môn học chỉ là dữ liệu tham chiếu phục vụ tra cứu/phân công. Không phục hồi cấu hình GPA/CTĐT đã gỡ.',
    'Mỗi cột trong thiết kế có kiểu dữ liệu và đánh dấu NULL/NOT NULL, PK, UNIQUE, FK. TIMESTAMPTZ dùng thời điểm thực, DATE chỉ dùng ngày; mã/CCCD/điện thoại dùng VARCHAR.',
    'Các bộ đếm báo cáo, GPA tính toán và tỷ lệ học viên không tạo thành bảng riêng. Lấy từ truy vấn/view; không lưu tổng học viên, phần trăm hoặc điểm trung bình thử nghiệm.',
    'Không tự gắn tài liệu 2025 cho mọi khóa, không suy ra hoàn thành luận văn từ ngày dự kiến, không dùng tên giảng viên làm khóa ngoại.',
    'Học viên chuyển lớp vẫn giữ danh sách học phần/điểm cũ. Mã ngành có thể trùng giữa trường đào tạo khác nhau; chương trình BS-MS là lộ trình riêng, không nhân đôi ngành.',
    'Giữ các dòng/trường tiến sĩ và quy chế cũ trong vùng lưu trữ khi di chuyển; không đưa vào thao tác thạc sĩ, không xóa dữ liệu lịch sử.',
    'Các bảng tham chiếu loai_chuong_trinh/hinh_thuc_dao_tao/vai_tro cần nạp dữ liệu trước hồ sơ. Trình độ Thạc sĩ là phạm vi hệ thống nên không cần bảng trinh_do độc lập.',
    'JSONB chỉ dùng cho ảnh chụp lịch sử, dữ liệu cũ chưa chuẩn và thông tin nhập Excel; danh sách học viên, điểm, yêu cầu và hội đồng đã tách thành bảng quan hệ.',
    'Kiểm tra trùng tiết giữa lớp/giảng viên/phòng, ngày thuộc học kỳ, người hướng dẫn không làm hội đồng, đúng quyền tài khoản và xác nhận điều kiện bảo vệ vẫn phải được bảo đảm trong transaction/trigger và API. Các FK/CHECK trong bản đề xuất chưa bao quát các quy tắc liên bảng này.',
    'Tài khoản đề xuất tiếp tục mô hình xác thực riêng hiện tại. Nếu chuyển sang Supabase Auth, dùng auth.users cho danh tính, không lưu thêm mật khẩu vào bảng hồ sơ; chưa tích hợp Auth trong đề xuất này.',
    'Giới hạn upload 10 MB của hồ sơ/thông báo nằm ở API; không áp lên tài liệu chương trình tham chiếu có thể lớn hơn. File đặt trong Storage, DB chỉ giữ metadata và liên kết.',
    'Các cột hoat_dong/dang_giang_day/phien_ban ở một số bảng và dot_nhap_excel là phần chuẩn hóa/bổ sung đề xuất, không khẳng định đã có đủ trong JSON hiện tại.',
    'Nghiệp vụ đào tạo thuộc Phòng đào tạo; Admin chỉ quản lý hệ thống/tài khoản Phòng đào tạo và xem metadata nhật ký, không sửa hồ sơ hoặc điểm.',
    'Quản lý tài khoản theo cấp: Admin quản lý tài khoản Phòng đào tạo; Phòng đào tạo quản lý giảng viên/học viên. Không tự cấp tài khoản mới khi đăng nhập trong cấu hình mặc định.',
    'Bản nháp phân công đang ở localStorage trình duyệt, không phải phân công đã lưu ở server. currentUser và qldt_* là trạng thái/cache, không tạo bảng phiên đăng nhập hay bảng cache bắt buộc.',
    'StudentCertificates/model.ts còn mô hình chứng chỉ thử nghiệm trong React state, nhưng không được trang hiện tại sử dụng; luồng đang dùng StudentDocuments. Không tạo thêm bộ bảng xét chứng chỉ trùng với ho_so_minh_chung.',
    'Tên đăng nhập có UNIQUE theo lower(ten_dang_nhap). Các FK dùng ON DELETE RESTRICT; không cascade xóa học viên rồi mất điểm/hồ sơ/lịch sử.',
    'Khi chuyển dữ liệu phải chuẩn hóa ngày dạng Excel serial/chuỗi Việt Nam, xử lý mã trùng, GV trùng tên, actor không còn tài khoản và liên kết thiếu. Không tự đổi dữ liệu không đối chiếu được.',
]

EXTRA_INDEXES = [
    'CREATE UNIQUE INDEX uq_tai_khoan_ten ON tai_khoan (lower(ten_dang_nhap));',
    "CREATE UNIQUE INDEX uq_yeu_cau_dang_cho ON yeu_cau_luan_van (luan_van_id, loai_yeu_cau) WHERE trang_thai = 'pending';",
    'CREATE INDEX ix_hoc_tap_lop_trang_thai ON ho_so_hoc_tap (lop_id, trang_thai);',
    'CREATE INDEX ix_tkb_ngay_tiet ON thoi_khoa_bieu (ngay_hoc, tiet_bat_dau, tiet_ket_thuc);',
    'CREATE INDEX ix_thong_bao_trang_thai_ngay ON thong_bao (trang_thai, ngay_dang DESC);',
    'CREATE INDEX ix_nhat_ky_ban_ghi ON nhat_ky_thay_doi (ten_bang, khoa_ban_ghi, thuc_hien_luc DESC);',
]

def q(value):
    return "'" + value.replace("'", "''") + "'"

def emit_sql():
    lines = ['-- BẢN THIẾT KẾ ĐỀ XUẤT, KHÔNG PHẢI MIGRATION ĐÃ ÁP DỤNG.', '-- Không chuyển dữ liệu, không xóa bảng hoặc sửa database hiện có.', 'BEGIN;', 'CREATE SCHEMA IF NOT EXISTS qldt_thac_si_de_xuat;', 'SET LOCAL search_path = qldt_thac_si_de_xuat, public;', '']
    for t in tables:
        lines.append('-- ' + t['title'] + ': ' + t['source'])
        fields = []
        for c in t['columns']:
            field = '  ' + c['name'] + ' ' + c['type']
            if c['default'] is not None: field += ' DEFAULT ' + c['default']
            if c['required']: field += ' NOT NULL'
            if c['pk']: field += ' PRIMARY KEY'
            if c['unique']: field += ' UNIQUE'
            fields.append(field)
        fields += ['  ' + constraint for constraint in t['constraints']]
        lines.append('CREATE TABLE ' + t['name'] + ' (\n' + ',\n'.join(fields) + '\n);')
        lines.append('COMMENT ON TABLE ' + t['name'] + ' IS ' + q(t['source']) + ';')
        lines += ['COMMENT ON COLUMN ' + t['name'] + '.' + c['name'] + ' IS ' + q(c['note']) + ';' for c in t['columns']]
        lines.append('')
    for t in tables:
        for c in t['columns']:
            if c['ref']:
                target, key = c['ref']
                lines.append(f'ALTER TABLE {t["name"]} ADD FOREIGN KEY ({c["name"]}) REFERENCES {target} ({key}) ON DELETE RESTRICT;')
                # PostgreSQL does not automatically index referencing columns.
                if not c['unique']:
                    lines.append(f'CREATE INDEX ON {t["name"]} ({c["name"]});')
    lines += EXTRA_INDEXES + ['', '-- Tạo mới cấu trúc; chưa có dữ liệu, trigger cập nhật thời gian, phân quyền/RLS hoặc migration dữ liệu.', 'COMMIT;', '']
    (OUT / 'masters_schema_proposal.sql').write_text('\n'.join(lines), encoding='utf8')

def inventory():
    result = []
    store = json.loads((ROOT / 'UI/db.json').read_text(encoding='utf-8-sig'))
    for name, rows in store.items():
        columns = collections.defaultdict(set)
        for row in rows:
            for key, value in row.items(): columns[key].add(type(value).__name__)
        result.append(dict(name=name, source='UI/db.json', count=len(rows), fields={k: sorted(v) for k, v in columns.items()}))
    # Empty groups are identified from the writer code, not inferred from missing data.
    virtual = {
        'academicTerms': 'schoolYear:string semester:string startDate:date-string endDate:date-string revision:integer',
        'courses': 'code:string name:string majorCode:string majorName:string track:string semesters:integer[] credits:number gpaWeight:number processWeight:number examWeight:number policyId:string revision:integer',
        'studentDocuments': 'id:uuid maHocVien:string hoTen:string kind:string title:string serial:string issuer:string issuedAt:date-string fileName:string mimeType:string size:integer storedName:string checksum:string status:string revision:integer createdAt:timestamp uploadedBy:string reviewReason:string reviewedAt:timestamp reviewedBy:string deletedAt:timestamp',
        'documentHistory': 'documentId:uuid action:string actor:string at:timestamp before:object reason:string',
        'teacherHistory': 'action:string code:string actor:string at:timestamp before:object after:object',
        'assignmentHistory': 'action:string actor:string at:timestamp before:object after:object',
        'scheduleHistory': 'action:string at:timestamp fileName:string ids:uuid[] before:object after:object',
        'thesisWorkflows': 'maHocVien:string revision:integer requests:object[] council:object|null',
        'thesisHistory': 'code:string action:string actor:string at:timestamp before:object after:object',
        'noticeAttachments': 'id:uuid ext:string mime:string name:string createdAt:timestamp',
        'gradeHistory': 'assignmentId:uuid action:string actor:string at:timestamp revision:integer before:object added:string[] reason:string',
        'studentHistory': 'action:string code:string actor:string at:timestamp before:object after:object',
        'academicPolicies': 'legacy:object', 'academicPlans': 'legacy:object', 'academicHistory': 'legacy:object',
        'assignments': 'hocKy:string maMon:string tenMon:string loaiHP:string soTC:number|string maGV:string tenGV:string hocVi:string hocHam:string nganh:string',
        'grades': 'maHocVien:string hoTen:string maMon:string tenMon:string diemQT:number|string diemThi:number|string diemTK:number|string xepLoai:string hocKy:string',
        'schedule': 'id:uuid assignmentId:uuid schoolYear:string semester:string classCode:string courseCode:string teacherId:string teacherName:string courseName:string date:date-string startPeriod:integer endPeriod:integer room:string',
        'teacherGrades': 'assignmentId:uuid maHocVien:string processScore:number|null examScore:number|null totalScore:number|null letterGrade:string|null score:number|null',
    }
    for key, fields in virtual.items():
        entry = next((x for x in result if x['name'] == key), None)
        if entry is None:
            entry = dict(name=key, source='Nhóm được khởi tạo/ghi trong shared/system-store.cjs và service/route tương ứng', count=0, fields={})
            result.append(entry)
        entry['writer_fields'] = fields
    ui_schema = (ROOT/'UI/lib/schemas.ts').read_text(encoding='utf8')
    for match in re.finditer(r'(\w+):\s*\{\s*label:[\s\S]*?fields:\s*\[([\s\S]*?)\]', ui_schema):
        entry = next((x for x in result if x['name']==match[1]), None)
        if entry:
            entry['ui_fields'] = re.findall(r'key:\s*"([^"]+)"', match[2])
    result += [
        dict(name='gradebooks.roster[]', source='teacher-grades.service.ts', fields={'maHocVien':['string'],'hoTen':['string'],'lop':['string']}),
        dict(name='gradebooks.scores[] / publishedScores[]',source='teacher-grades.service.ts',fields={k:['number|null'] for k in ['processScore','examScore','totalScore','legacyScore']} | {'maHocVien':['string'],'letterGrade':['string|null']}),
        dict(name='gradebooks.gradingPolicy / publishedPolicy',source='teacher-grade-policy.ts, shared/course-grading.cjs; ảnh chụp tham chiếu lịch sử',fields={k:['number|string|object[]|null'] for k in ['id','description','processWeight','examWeight','thresholds','passScore','scaleId','courseCode','gpaWeight','credits']}),
        dict(name='thesisWorkflows.requests[]',source='shared/thesis-workflow.cjs',fields={k:['string'] for k in ['id','kind','status','title','deadline','reason','createdAt','createdBy','reviewReason','reviewedAt','reviewedBy']}),
        dict(name='thesisWorkflows.council',source='shared/thesis-workflow.cjs',fields={k:['string'] for k in ['chair','reviewer','chairName','reviewerName','decision','createdAt']}),
    ]
    for filename in ['api/.student-accounts.local.json','api/.teacher-accounts.local.json','api/.training-office-account.local.json']:
        p = ROOT / filename
        if not p.exists(): continue
        data = json.loads(p.read_text(encoding='utf-8-sig'))
        values = data if isinstance(data, list) else [data]
        fields = collections.defaultdict(set)
        for row in values:
            for key,value in row.items():fields[key].add(type(value).__name__)
        result.append(dict(name=p.name,source=filename,fields={k: sorted(v) for k,v in fields.items()}))
    result += [
        dict(name='agu_masters_curriculum.json[]',source='UI/data; tham chiếu',fields={k:[v] for k,v in dict(id='string',majorName='string',majorCode='string',track='string',code='string',name='string',credits='number',semesters='integer[]',validFromAdmissionYear='integer|null',needsReview='boolean',reviewNote='string',source='string',sourcePage='integer|null',programmeSourceUrl='string').items()}),
        dict(name='agu_training_programmes.json',source='UI/data; tham chiếu',fields={'source':['string'],'checkedAt':['date-string'],'majors[]':['id:number name:string institution:string url:string programmes:object[]'],'programmes[]':['code:string name:string mode:string url:string']}),
        dict(name='agu_programme_documents.json',source='UI/data; chỉ mục tài liệu',fields={'<programme-id>':['available:boolean path:string format:html|pdf']}),
        dict(name='Admin/session',source='Biến môi trường và cookie; không phải bảng hiện tại',fields={'admin':['ADMIN_USERNAME, ADMIN_PASSWORD (không trích giá trị)'],'session':['sub/exp/v hoặc user/exp/nonce ký HMAC'],'secret':['Không đưa khóa bí mật vào từ điển dữ liệu hoặc bảng nghiệp vụ']}),
        dict(name='Bản nháp phân công / cache trình duyệt',source='TrainingOfficeAssignmentContent.tsx và UI/lib/db.ts; không phải server database',fields={'drafts':['id, teacherId, teacherName, department, classCode, courseCode, courseName, schoolYear, semester, trainingTrack, admissionYear, programSemester, majorCode, majorName'],'qldt_*':['Bản sao dữ liệu API để hiển thị, không phải nguồn chuẩn'],'currentUser':['Snapshot hiển thị phiên; không được dùng thay xác thực server']}),
        dict(name='CertificateRecord (component cũ chưa được trang hiện tại sử dụng)',source='UI/components/students/certificates/model.ts; React state, không có kho dữ liệu server cho mô hình này',fields={'record':['id:string kind:language|informatics|other status:draft|reviewing|supplement|recognized|rejected form:object attachments:object[] updatedAt:string'],'form':['title, level, issuer, issuedAt, serial, fullName, birthDate, birthPlace, phone, studentCode, className, major, faculty, course, identityNumber, identityIssuedAt, note (string)'],'attachments[]':['id:string file:File purpose:certificate|application']}),
    ]
    return result

def emit_html(current, old_sql):
    e = html.escape
    blocks = []
    for i,t in enumerate(tables,1):
        body = ''
        for c in t['columns']:
            keys = ('PK ' if c['pk'] else '') + ('UNIQUE ' if c['unique'] else '')
            if c['ref']: keys += 'FK → ' + '.'.join(c['ref'])
            default = '' if c['default'] is None else ' · DEFAULT ' + c['default']
            body += '<tr><td><code>'+e(c['name'])+'</code></td><td><code>'+e(c['type'])+'</code></td><td>'+('NOT NULL' if c['required'] else 'NULL')+e(default)+'</td><td>'+e(keys)+'</td><td>'+e(c['note'])+'</td></tr>'
        constraints = '<pre>'+e('\n'.join(t['constraints']))+'</pre>' if t['constraints'] else ''
        blocks.append(f'<section id="{t["name"]}" class="record"><h2>{i}. {e(t["name"])} — {e(t["title"])}</h2><p>{e(t["source"])}</p><div class="scroll"><table><thead><tr><th>Cột</th><th>Kiểu PostgreSQL</th><th>NULL / mặc định</th><th>Khóa</th><th>Ý nghĩa / ánh xạ</th></tr></thead><tbody>{body}</tbody></table></div>{constraints}</section>')
    raw = ''
    for item in current:
        fields='\n'.join(k+': '+', '.join(v) for k,v in item['fields'].items()) or '(Nhóm rỗng trong file; xem trường do code ghi bên dưới.)'
        if item.get('writer_fields'):fields+='\n\nTrường nhận diện từ code ghi dữ liệu:\n'+item['writer_fields']
        if item.get('ui_fields'):fields+='\n\nCác trường biểu mẫu UI/lib/schemas.ts (có thể chưa xuất hiện trong bản ghi JSON):\n'+', '.join(item['ui_fields'])
        raw += '<details class="record"><summary>'+e(item['name'])+'</summary><p>'+e(item['source'])+'</p><pre>'+e(fields)+'</pre></details>'
    blocks.append('<section class="record"><h2>Các chỉ mục bổ sung</h2><pre>'+e('\n'.join(EXTRA_INDEXES))+'</pre></section>')
    toc = ''.join('<a href="#'+t['name']+'">'+e(t['name'])+'</a>' for t in tables)
    notes = ''.join('<li>'+e(note)+'</li>' for note in NOTES)
    css='body{font:15px/1.6 Arial,sans-serif;max-width:1500px;margin:30px auto;padding:0 24px;color:#173e57;background:#f5f8fa}h1{font-size:28px}h2{font-size:20px}header,section,details{background:white;border:1px solid #d6e2e6;padding:20px;margin:20px 0;border-radius:8px}.scroll{overflow:auto}table{border-collapse:collapse;width:100%}th,td{padding:10px;border:1px solid #d7e2df;text-align:left;vertical-align:top}th{background:#e7f1ed}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#f3f6f8;padding:14px}code{font-size:13px}nav{display:flex;gap:8px;flex-wrap:wrap}nav a{padding:5px 10px;background:#e6f0f4;color:#174f69;border-radius:4px}input{width:min(600px,90%);padding:12px;margin:12px 0;border:1px solid #acc3ce}summary{cursor:pointer;font-weight:700}.muted{color:#557080}@media print{input{display:none}section{break-inside:avoid}body{background:white;margin:0;padding:0}}'
    content='<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Từ điển dữ liệu hệ thống quản lý đào tạo thạc sĩ</title><style>'+css+'</style><header><h1>Từ điển dữ liệu và thiết kế lại cơ sở dữ liệu</h1><p>Đối chiếu code ngày 27/11/2026 · '+str(len(tables))+' bảng đề xuất · '+str(sum(len(t['columns']) for t in tables))+' cột · PostgreSQL/Supabase</p><p>Không chứa giá trị tài khoản, mật khẩu, thông tin cá nhân hoặc dữ liệu học viên. Chỉ ghi tên trường và kiểu dữ liệu.</p><ul>'+notes+'</ul><input id="search" placeholder="Tìm bảng hoặc cột, ví dụ: diem, hoc_vien, ngay_sinh" aria-label="Tìm trong từ điển dữ liệu"><nav>'+toc+'</nav></header><h1>Thiết kế đề xuất</h1>'+''.join(blocks)+'<h1>Cấu trúc hiện tại — JSON, tài khoản và dữ liệu tham chiếu</h1>'+raw+'<section class="record"><h2>Năm bảng trong SQL MySQL cũ — nguyên định nghĩa</h2><p>Đây là cấu trúc trong tệp SQL của repository, không phải kết luận tất cả bảng đang được sử dụng hoặc đã được triển khai trên máy chủ.</p><pre>'+e(old_sql)+'</pre></section><script>document.getElementById("search").addEventListener("input",function(){const q=this.value.toLowerCase();document.querySelectorAll(".record").forEach(e=>e.hidden=!e.textContent.toLowerCase().includes(q));});</script></html>'
    (OUT/'data_dictionary.html').write_text(content,encoding='utf8')

if __name__ == '__main__':
    names = {t['name']: t for t in tables}
    assert len(names) == len(tables)
    for t in tables:
        assert len({c['name'] for c in t['columns']}) == len(t['columns'])
        assert sum(c['pk'] for c in t['columns']) == 1
        for c in t['columns']:
            if c['ref']:
                target, key = c['ref']
                assert target in names and any(x['name']==key and (x['pk'] or x['unique']) for x in names[target]['columns'])
    current = inventory()
    old = (ROOT/'database/mysql/DB_QuanLyDaoTaoSauDaiHoc_v1.sql').read_text(encoding='utf-8-sig')
    old_sql = '\n\n'.join(m.group(0) for m in re.finditer(r'CREATE TABLE[\s\S]*?;',old))
    emit_sql()
    emit_html(current,old_sql)
    (OUT/'schema_metadata.json').write_text(json.dumps(dict(notes=NOTES,tables=tables,current=current),ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    print(f'Generated {len(tables)} tables, {sum(len(t["columns"]) for t in tables)} columns; all FK targets verified. No database connection made.')
