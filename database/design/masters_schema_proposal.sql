-- BẢN THIẾT KẾ ĐỀ XUẤT, KHÔNG PHẢI MIGRATION ĐÃ ÁP DỤNG.
-- Không chuyển dữ liệu, không xóa bảng hoặc sửa database hiện có.
BEGIN;
CREATE SCHEMA IF NOT EXISTS qldt_thac_si_de_xuat;
SET LOCAL search_path = qldt_thac_si_de_xuat, public;

-- Vai trò: Bốn quyền trong code: admin, student, teacher, training_office.
CREATE TABLE vai_tro (
  ma_vai_tro varchar(30) NOT NULL PRIMARY KEY,
  ten_vai_tro varchar(100) NOT NULL
);
COMMENT ON TABLE vai_tro IS 'Bốn quyền trong code: admin, student, teacher, training_office.';
COMMENT ON COLUMN vai_tro.ma_vai_tro IS 'admin / student / teacher / training_office.';
COMMENT ON COLUMN vai_tro.ten_vai_tro IS 'Tên hiển thị.';

-- Tài khoản đăng nhập: Hợp nhất tài khoản học viên, giảng viên, Phòng đào tạo trong JSON và Admin trong biến môi trường.
CREATE TABLE tai_khoan (
  id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  ten_dang_nhap varchar(255) NOT NULL,
  mat_khau_bam text NOT NULL,
  ma_vai_tro varchar(30) NOT NULL,
  ten_hien_thi varchar(150),
  email varchar(255),
  hoat_dong boolean DEFAULT true NOT NULL,
  phien_ban_phien integer DEFAULT 0 NOT NULL,
  phien_ban integer DEFAULT 0 NOT NULL,
  dang_nhap_cuoi_luc timestamptz,
  tao_luc timestamptz DEFAULT now() NOT NULL,
  cap_nhat_luc timestamptz DEFAULT now() NOT NULL,
  CHECK (phien_ban_phien >= 0),
  CHECK (phien_ban >= 0)
);
COMMENT ON TABLE tai_khoan IS 'Hợp nhất tài khoản học viên, giảng viên, Phòng đào tạo trong JSON và Admin trong biến môi trường.';
COMMENT ON COLUMN tai_khoan.id IS 'Khóa chính nội bộ; không thay mã nghiệp vụ.';
COMMENT ON COLUMN tai_khoan.ten_dang_nhap IS 'Chuẩn hóa không phân biệt hoa thường; mã hoặc email.';
COMMENT ON COLUMN tai_khoan.mat_khau_bam IS 'Chỉ lưu passwordHash, không lưu mật khẩu rõ.';
COMMENT ON COLUMN tai_khoan.ma_vai_tro IS 'Một quyền/tài khoản theo mô hình hiện tại.';
COMMENT ON COLUMN tai_khoan.ten_hien_thi IS 'displayName / hoTen của tài khoản quản lý.';
COMMENT ON COLUMN tai_khoan.email IS 'Email đăng nhập/liên hệ nếu có.';
COMMENT ON COLUMN tai_khoan.hoat_dong IS 'active.';
COMMENT ON COLUMN tai_khoan.phien_ban_phien IS 'sessionVersion: thu hồi phiên khi đổi mật khẩu, khóa/mở khóa hoặc sửa tên đăng nhập.';
COMMENT ON COLUMN tai_khoan.phien_ban IS 'revision: chống ghi đè khi quản lý tài khoản.';
COMMENT ON COLUMN tai_khoan.dang_nhap_cuoi_luc IS 'Đề xuất bổ sung theo dõi đăng nhập.';
COMMENT ON COLUMN tai_khoan.tao_luc IS 'Thời điểm tạo.';
COMMENT ON COLUMN tai_khoan.cap_nhat_luc IS 'Thời điểm cập nhật; ứng dụng/trigger phải cập nhật.';

-- Đơn vị/bộ môn giảng viên: Chuẩn hóa teachers.t_dvi; tên đơn vị trong SQL cũ.
CREATE TABLE don_vi (
  id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  ma_don_vi varchar(50) UNIQUE,
  ten_don_vi varchar(255) NOT NULL,
  tao_luc timestamptz DEFAULT now() NOT NULL,
  cap_nhat_luc timestamptz DEFAULT now() NOT NULL
);
COMMENT ON TABLE don_vi IS 'Chuẩn hóa teachers.t_dvi; tên đơn vị trong SQL cũ.';
COMMENT ON COLUMN don_vi.id IS 'Khóa chính nội bộ; không thay mã nghiệp vụ.';
COMMENT ON COLUMN don_vi.ma_don_vi IS 'Mã nội bộ nếu có.';
COMMENT ON COLUMN don_vi.ten_don_vi IS 'Tên đơn vị.';
COMMENT ON COLUMN don_vi.tao_luc IS 'Thời điểm tạo.';
COMMENT ON COLUMN don_vi.cap_nhat_luc IS 'Thời điểm cập nhật; ứng dụng/trigger phải cập nhật.';

-- Trường đào tạo: agu_training_programmes.json: institution. Phân biệt cùng ngành tại các trường khác nhau.
CREATE TABLE truong_dao_tao (
  id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  ma_truong varchar(50) UNIQUE,
  ten_truong varchar(255) NOT NULL,
  tao_luc timestamptz DEFAULT now() NOT NULL,
  cap_nhat_luc timestamptz DEFAULT now() NOT NULL
);
COMMENT ON TABLE truong_dao_tao IS 'agu_training_programmes.json: institution. Phân biệt cùng ngành tại các trường khác nhau.';
COMMENT ON COLUMN truong_dao_tao.id IS 'Khóa chính nội bộ; không thay mã nghiệp vụ.';
COMMENT ON COLUMN truong_dao_tao.ma_truong IS 'Mã trường nội bộ.';
COMMENT ON COLUMN truong_dao_tao.ten_truong IS 'Tên trường.';
COMMENT ON COLUMN truong_dao_tao.tao_luc IS 'Thời điểm tạo.';
COMMENT ON COLUMN truong_dao_tao.cap_nhat_luc IS 'Thời điểm cập nhật; ứng dụng/trigger phải cập nhật.';

-- Ngành đào tạo: catalogs.kind=major, students.maNganh/tenNganh và danh mục trường.
CREATE TABLE nganh_dao_tao (
  id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  truong_id uuid NOT NULL,
  ma_nganh varchar(20) NOT NULL,
  ten_nganh varchar(255) NOT NULL,
  ma_nguon varchar(100),
  url_nguon text,
  tao_luc timestamptz DEFAULT now() NOT NULL,
  cap_nhat_luc timestamptz DEFAULT now() NOT NULL,
  UNIQUE (truong_id, ma_nganh)
);
COMMENT ON TABLE nganh_dao_tao IS 'catalogs.kind=major, students.maNganh/tenNganh và danh mục trường.';
COMMENT ON COLUMN nganh_dao_tao.id IS 'Khóa chính nội bộ; không thay mã nghiệp vụ.';
COMMENT ON COLUMN nganh_dao_tao.truong_id IS 'Trường quản lý ngành.';
COMMENT ON COLUMN nganh_dao_tao.ma_nganh IS 'Giữ dạng chuỗi, không ép số.';
COMMENT ON COLUMN nganh_dao_tao.ten_nganh IS 'Tên ngành chuẩn hóa.';
COMMENT ON COLUMN nganh_dao_tao.ma_nguon IS 'ID ngành ở nguồn tham chiếu.';
COMMENT ON COLUMN nganh_dao_tao.url_nguon IS 'Lưu để đối chiếu; không bắt buộc hiển thị liên kết ra ngoài.';
COMMENT ON COLUMN nganh_dao_tao.tao_luc IS 'Thời điểm tạo.';
COMMENT ON COLUMN nganh_dao_tao.cap_nhat_luc IS 'Thời điểm cập nhật; ứng dụng/trigger phải cập nhật.';

-- Khóa đào tạo: catalogs.kind=cohort, students.khoaHoc; không đồng nhất khóa với một lớp.
CREATE TABLE khoa_dao_tao (
  id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  ma_khoa varchar(50) NOT NULL UNIQUE,
  ten_khoa varchar(100) NOT NULL,
  nam_tuyen_sinh smallint,
  tao_luc timestamptz DEFAULT now() NOT NULL,
  cap_nhat_luc timestamptz DEFAULT now() NOT NULL
);
COMMENT ON TABLE khoa_dao_tao IS 'catalogs.kind=cohort, students.khoaHoc; không đồng nhất khóa với một lớp.';
COMMENT ON COLUMN khoa_dao_tao.id IS 'Khóa chính nội bộ; không thay mã nghiệp vụ.';
COMMENT ON COLUMN khoa_dao_tao.ma_khoa IS 'Mã khóa.';
COMMENT ON COLUMN khoa_dao_tao.ten_khoa IS 'Tên khóa.';
COMMENT ON COLUMN khoa_dao_tao.nam_tuyen_sinh IS 'Năm tuyển sinh; NULL nếu chưa xác định.';
COMMENT ON COLUMN khoa_dao_tao.tao_luc IS 'Thời điểm tạo.';
COMMENT ON COLUMN khoa_dao_tao.cap_nhat_luc IS 'Thời điểm cập nhật; ứng dụng/trigger phải cập nhật.';

-- Loại chương trình/định hướng: catalogs.kind=program; trainingTrack.
CREATE TABLE loai_chuong_trinh (
  ma_loai varchar(30) NOT NULL PRIMARY KEY,
  ten_loai varchar(100) NOT NULL
);
COMMENT ON TABLE loai_chuong_trinh IS 'catalogs.kind=program; trainingTrack.';
COMMENT ON COLUMN loai_chuong_trinh.ma_loai IS 'Ví dụ nghien_cuu, ung_dung.';
COMMENT ON COLUMN loai_chuong_trinh.ten_loai IS 'Tên loại chương trình.';

-- Hình thức đào tạo: catalogs.kind=study_mode; mode trong danh mục chương trình.
CREATE TABLE hinh_thuc_dao_tao (
  ma_hinh_thuc varchar(30) NOT NULL PRIMARY KEY,
  ten_hinh_thuc varchar(100) NOT NULL
);
COMMENT ON TABLE hinh_thuc_dao_tao IS 'catalogs.kind=study_mode; mode trong danh mục chương trình.';
COMMENT ON COLUMN hinh_thuc_dao_tao.ma_hinh_thuc IS 'Mã hình thức.';
COMMENT ON COLUMN hinh_thuc_dao_tao.ten_hinh_thuc IS 'Chính quy toàn thời gian / Vừa làm vừa học.';

-- Phiên bản chương trình để tra cứu: agu_training_programmes.json: programmes[]. Chỉ là bản tham chiếu, không cấu hình GPA.
CREATE TABLE chuong_trinh_tham_chieu (
  id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  nganh_id uuid NOT NULL,
  ma_nguon varchar(100) UNIQUE,
  ma_chuong_trinh varchar(50),
  ten_chuong_trinh varchar(500) NOT NULL,
  ma_hinh_thuc varchar(30),
  lo_trinh varchar(30) DEFAULT 'thong_thuong' NOT NULL,
  nam_bat_dau smallint,
  nam_ket_thuc smallint,
  url_nguon text,
  ngay_doi_chieu date,
  tao_luc timestamptz DEFAULT now() NOT NULL,
  cap_nhat_luc timestamptz DEFAULT now() NOT NULL,
  CHECK (lo_trinh IN ('thong_thuong','lien_thong_bs_ms')),
  CHECK (nam_ket_thuc IS NULL OR nam_bat_dau IS NULL OR nam_ket_thuc >= nam_bat_dau)
);
COMMENT ON TABLE chuong_trinh_tham_chieu IS 'agu_training_programmes.json: programmes[]. Chỉ là bản tham chiếu, không cấu hình GPA.';
COMMENT ON COLUMN chuong_trinh_tham_chieu.id IS 'Khóa chính nội bộ; không thay mã nghiệp vụ.';
COMMENT ON COLUMN chuong_trinh_tham_chieu.nganh_id IS 'Ngành + trường đào tạo.';
COMMENT ON COLUMN chuong_trinh_tham_chieu.ma_nguon IS 'ID phiên bản tại nguồn.';
COMMENT ON COLUMN chuong_trinh_tham_chieu.ma_chuong_trinh IS 'Mã nguồn, có thể chứa (BS-MS).';
COMMENT ON COLUMN chuong_trinh_tham_chieu.ten_chuong_trinh IS 'Tên đầy đủ, gồm khóa/năm nếu nguồn công bố.';
COMMENT ON COLUMN chuong_trinh_tham_chieu.ma_hinh_thuc IS 'Hình thức công bố.';
COMMENT ON COLUMN chuong_trinh_tham_chieu.lo_trinh IS 'thong_thuong / lien_thong_bs_ms.';
COMMENT ON COLUMN chuong_trinh_tham_chieu.nam_bat_dau IS 'NULL nếu nguồn không ghi năm; không tự suy đoán.';
COMMENT ON COLUMN chuong_trinh_tham_chieu.nam_ket_thuc IS 'NULL nếu chưa rõ.';
COMMENT ON COLUMN chuong_trinh_tham_chieu.url_nguon IS 'URL nguồn dùng đối chiếu.';
COMMENT ON COLUMN chuong_trinh_tham_chieu.ngay_doi_chieu IS 'checkedAt.';
COMMENT ON COLUMN chuong_trinh_tham_chieu.tao_luc IS 'Thời điểm tạo.';
COMMENT ON COLUMN chuong_trinh_tham_chieu.cap_nhat_luc IS 'Thời điểm cập nhật; ứng dụng/trigger phải cập nhật.';

-- Kho metadata tệp dùng chung: studentDocuments, noticeAttachments và tài liệu chương trình cục bộ. File thực đặt trong Storage/ổ đĩa.
CREATE TABLE tep_tin (
  id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  ten_goc varchar(255) NOT NULL,
  bucket varchar(100) NOT NULL,
  duong_dan_luu varchar(1024) NOT NULL,
  duoi_tep varchar(10) NOT NULL,
  mime_type varchar(150) NOT NULL,
  kich_thuoc_byte bigint NOT NULL,
  sha256 char(64),
  che_do_truy_cap varchar(20) DEFAULT 'rieng_tu' NOT NULL,
  tai_len_boi uuid,
  xoa_luc timestamptz,
  tao_luc timestamptz DEFAULT now() NOT NULL,
  cap_nhat_luc timestamptz DEFAULT now() NOT NULL,
  CHECK (kich_thuoc_byte >= 0),
  CHECK (che_do_truy_cap IN ('rieng_tu','cong_khai')),
  UNIQUE (bucket, duong_dan_luu)
);
COMMENT ON TABLE tep_tin IS 'studentDocuments, noticeAttachments và tài liệu chương trình cục bộ. File thực đặt trong Storage/ổ đĩa.';
COMMENT ON COLUMN tep_tin.id IS 'Khóa chính nội bộ; không thay mã nghiệp vụ.';
COMMENT ON COLUMN tep_tin.ten_goc IS 'Tên file người dùng nhìn thấy.';
COMMENT ON COLUMN tep_tin.bucket IS 'Tên bucket hoặc nhóm thư mục.';
COMMENT ON COLUMN tep_tin.duong_dan_luu IS 'Object key/đường dẫn ổn định, không lưu signed URL hết hạn.';
COMMENT ON COLUMN tep_tin.duoi_tep IS 'pdf, html, jpg, png, docx, xlsx...';
COMMENT ON COLUMN tep_tin.mime_type IS 'Loại nội dung.';
COMMENT ON COLUMN tep_tin.kich_thuoc_byte IS 'Kích thước file.';
COMMENT ON COLUMN tep_tin.sha256 IS 'Checksum chống trùng; có thể NULL cho file cũ.';
COMMENT ON COLUMN tep_tin.che_do_truy_cap IS 'rieng_tu / cong_khai; hồ sơ học viên luôn riêng tư.';
COMMENT ON COLUMN tep_tin.tai_len_boi IS 'Tài khoản tải lên; NULL nếu đồng bộ tham chiếu.';
COMMENT ON COLUMN tep_tin.xoa_luc IS 'Thu hồi mềm.';
COMMENT ON COLUMN tep_tin.tao_luc IS 'Thời điểm tạo.';
COMMENT ON COLUMN tep_tin.cap_nhat_luc IS 'Thời điểm cập nhật; ứng dụng/trigger phải cập nhật.';

-- Tài liệu chi tiết của phiên bản chương trình: agu_programme_documents.json và public/training-programmes.
CREATE TABLE tai_lieu_chuong_trinh (
  id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  chuong_trinh_id uuid NOT NULL,
  tep_id uuid,
  dinh_dang varchar(10),
  co_noi_dung boolean DEFAULT false NOT NULL,
  ngay_doi_chieu date,
  tao_luc timestamptz DEFAULT now() NOT NULL,
  cap_nhat_luc timestamptz DEFAULT now() NOT NULL,
  CHECK (NOT co_noi_dung OR tep_id IS NOT NULL)
);
COMMENT ON TABLE tai_lieu_chuong_trinh IS 'agu_programme_documents.json và public/training-programmes.';
COMMENT ON COLUMN tai_lieu_chuong_trinh.id IS 'Khóa chính nội bộ; không thay mã nghiệp vụ.';
COMMENT ON COLUMN tai_lieu_chuong_trinh.chuong_trinh_id IS 'Phiên bản chương trình.';
COMMENT ON COLUMN tai_lieu_chuong_trinh.tep_id IS 'Tệp HTML/PDF; cho NULL khi chưa có tài liệu.';
COMMENT ON COLUMN tai_lieu_chuong_trinh.dinh_dang IS 'html / pdf.';
COMMENT ON COLUMN tai_lieu_chuong_trinh.co_noi_dung IS 'available; không mở trang trắng khi false.';
COMMENT ON COLUMN tai_lieu_chuong_trinh.ngay_doi_chieu IS 'Ngày lưu/kiểm tra nguồn.';
COMMENT ON COLUMN tai_lieu_chuong_trinh.tao_luc IS 'Thời điểm tạo.';
COMMENT ON COLUMN tai_lieu_chuong_trinh.cap_nhat_luc IS 'Thời điểm cập nhật; ứng dụng/trigger phải cập nhật.';

-- Danh mục môn học tham chiếu: agu_masters_curriculum.json và courses cũ; không có màn hình cấu hình môn/GPA.
CREATE TABLE mon_hoc_tham_chieu (
  id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  nganh_id uuid NOT NULL,
  ma_mon varchar(50) NOT NULL,
  ten_mon varchar(500) NOT NULL,
  can_doi_chieu boolean DEFAULT false NOT NULL,
  ghi_chu_doi_chieu text,
  tao_luc timestamptz DEFAULT now() NOT NULL,
  cap_nhat_luc timestamptz DEFAULT now() NOT NULL,
  UNIQUE (nganh_id, ma_mon)
);
COMMENT ON TABLE mon_hoc_tham_chieu IS 'agu_masters_curriculum.json và courses cũ; không có màn hình cấu hình môn/GPA.';
COMMENT ON COLUMN mon_hoc_tham_chieu.id IS 'Khóa chính nội bộ; không thay mã nghiệp vụ.';
COMMENT ON COLUMN mon_hoc_tham_chieu.nganh_id IS 'Phạm vi ngành cho mã môn.';
COMMENT ON COLUMN mon_hoc_tham_chieu.ma_mon IS 'code.';
COMMENT ON COLUMN mon_hoc_tham_chieu.ten_mon IS 'name.';
COMMENT ON COLUMN mon_hoc_tham_chieu.can_doi_chieu IS 'needsReview, không tự coi scan là dữ liệu đã xác minh.';
COMMENT ON COLUMN mon_hoc_tham_chieu.ghi_chu_doi_chieu IS 'reviewNote.';
COMMENT ON COLUMN mon_hoc_tham_chieu.tao_luc IS 'Thời điểm tạo.';
COMMENT ON COLUMN mon_hoc_tham_chieu.cap_nhat_luc IS 'Thời điểm cập nhật; ứng dụng/trigger phải cập nhật.';

-- Liên kết môn với phiên bản/định hướng/học kỳ tham chiếu: Dàn phẳng semesters[] trong agu_masters_curriculum.json; không tự gán phiên bản khi chưa có bằng chứng.
CREATE TABLE mon_hoc_chuong_trinh (
  id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  mon_hoc_id uuid NOT NULL,
  chuong_trinh_id uuid,
  ma_loai varchar(30) NOT NULL,
  hoc_ky_chuong_trinh smallint NOT NULL,
  so_tin_chi numeric(5,2),
  tu_nam_tuyen_sinh smallint,
  ten_tai_lieu_nguon varchar(255),
  trang_nguon smallint,
  ma_ban_ghi_nguon varchar(100),
  tao_luc timestamptz DEFAULT now() NOT NULL,
  cap_nhat_luc timestamptz DEFAULT now() NOT NULL,
  CHECK (hoc_ky_chuong_trinh > 0),
  CHECK (so_tin_chi IS NULL OR so_tin_chi >= 0),
  UNIQUE (chuong_trinh_id, mon_hoc_id, ma_loai, hoc_ky_chuong_trinh)
);
COMMENT ON TABLE mon_hoc_chuong_trinh IS 'Dàn phẳng semesters[] trong agu_masters_curriculum.json; không tự gán phiên bản khi chưa có bằng chứng.';
COMMENT ON COLUMN mon_hoc_chuong_trinh.id IS 'Khóa chính nội bộ; không thay mã nghiệp vụ.';
COMMENT ON COLUMN mon_hoc_chuong_trinh.mon_hoc_id IS 'Môn học.';
COMMENT ON COLUMN mon_hoc_chuong_trinh.chuong_trinh_id IS 'Cho NULL khi dữ liệu cũ chưa chỉ rõ phiên bản.';
COMMENT ON COLUMN mon_hoc_chuong_trinh.ma_loai IS 'track.';
COMMENT ON COLUMN mon_hoc_chuong_trinh.hoc_ky_chuong_trinh IS 'Một dòng cho một phần tử semesters[].';
COMMENT ON COLUMN mon_hoc_chuong_trinh.so_tin_chi IS 'credits tham chiếu, không phải trọng số GPA.';
COMMENT ON COLUMN mon_hoc_chuong_trinh.tu_nam_tuyen_sinh IS 'validFromAdmissionYear.';
COMMENT ON COLUMN mon_hoc_chuong_trinh.ten_tai_lieu_nguon IS 'source.';
COMMENT ON COLUMN mon_hoc_chuong_trinh.trang_nguon IS 'sourcePage.';
COMMENT ON COLUMN mon_hoc_chuong_trinh.ma_ban_ghi_nguon IS 'id của học phần tham chiếu.';
COMMENT ON COLUMN mon_hoc_chuong_trinh.tao_luc IS 'Thời điểm tạo.';
COMMENT ON COLUMN mon_hoc_chuong_trinh.cap_nhat_luc IS 'Thời điểm cập nhật; ứng dụng/trigger phải cập nhật.';

-- Lớp quản lý học viên: catalogs.kind=class và classes suy ra từ học viên; các thông tin chương trình chỉ tham chiếu.
CREATE TABLE lop_hoc (
  id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  ma_lop varchar(50) NOT NULL UNIQUE,
  nganh_id uuid NOT NULL,
  khoa_id uuid,
  chuong_trinh_id uuid,
  ma_loai varchar(30),
  ma_hinh_thuc varchar(30),
  nam_nhap_hoc smallint,
  hoc_ky_bat_dau smallint,
  so_hoc_ky_tham_chieu smallint,
  tao_luc timestamptz DEFAULT now() NOT NULL,
  cap_nhat_luc timestamptz DEFAULT now() NOT NULL,
  CHECK (hoc_ky_bat_dau IS NULL OR hoc_ky_bat_dau IN (1,2)),
  CHECK (so_hoc_ky_tham_chieu IS NULL OR so_hoc_ky_tham_chieu > 0)
);
COMMENT ON TABLE lop_hoc IS 'catalogs.kind=class và classes suy ra từ học viên; các thông tin chương trình chỉ tham chiếu.';
COMMENT ON COLUMN lop_hoc.id IS 'Khóa chính nội bộ; không thay mã nghiệp vụ.';
COMMENT ON COLUMN lop_hoc.ma_lop IS 'Mã lớp.';
COMMENT ON COLUMN lop_hoc.nganh_id IS 'Ngành đào tạo.';
COMMENT ON COLUMN lop_hoc.khoa_id IS 'Khóa đào tạo.';
COMMENT ON COLUMN lop_hoc.chuong_trinh_id IS 'Phiên bản đã đối chiếu, nếu có.';
COMMENT ON COLUMN lop_hoc.ma_loai IS 'Định hướng.';
COMMENT ON COLUMN lop_hoc.ma_hinh_thuc IS 'Hình thức.';
COMMENT ON COLUMN lop_hoc.nam_nhap_hoc IS 'admissionYear.';
COMMENT ON COLUMN lop_hoc.hoc_ky_bat_dau IS 'startSemester từ dữ liệu tham chiếu nếu có.';
COMMENT ON COLUMN lop_hoc.so_hoc_ky_tham_chieu IS 'durationSemesters đã lưu; không phải màn hình cấu hình CTĐT.';
COMMENT ON COLUMN lop_hoc.tao_luc IS 'Thời điểm tạo.';
COMMENT ON COLUMN lop_hoc.cap_nhat_luc IS 'Thời điểm cập nhật; ứng dụng/trigger phải cập nhật.';

-- Hồ sơ cá nhân học viên: students: tách thông tin học tập và luận văn ra bảng riêng.
CREATE TABLE hoc_vien (
  id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  tai_khoan_id uuid UNIQUE,
  ma_hoc_vien varchar(30) NOT NULL UNIQUE,
  cccd varchar(20),
  ho_ten varchar(150) NOT NULL,
  ngay_sinh date,
  gioi_tinh varchar(3),
  email varchar(255),
  so_dien_thoai varchar(25),
  dia_chi varchar(1000),
  noi_sinh varchar(255),
  dan_toc varchar(50),
  don_vi_cong_tac varchar(255),
  du_lieu_cu jsonb,
  phien_ban integer DEFAULT 0 NOT NULL,
  tao_luc timestamptz DEFAULT now() NOT NULL,
  cap_nhat_luc timestamptz DEFAULT now() NOT NULL,
  CHECK (gioi_tinh IS NULL OR gioi_tinh IN ('Nam','Nữ')),
  CHECK (phien_ban >= 0)
);
COMMENT ON TABLE hoc_vien IS 'students: tách thông tin học tập và luận văn ra bảng riêng.';
COMMENT ON COLUMN hoc_vien.id IS 'Khóa chính nội bộ; không thay mã nghiệp vụ.';
COMMENT ON COLUMN hoc_vien.tai_khoan_id IS 'Tài khoản học viên; hồ sơ có thể tồn tại trước tài khoản.';
COMMENT ON COLUMN hoc_vien.ma_hoc_vien IS 'maHocVien, không đổi khi sửa.';
COMMENT ON COLUMN hoc_vien.cccd IS 'CCCD/CMND, giữ số 0 đầu; cần rà soát dữ liệu cũ trước UNIQUE.';
COMMENT ON COLUMN hoc_vien.ho_ten IS 'hoTen.';
COMMENT ON COLUMN hoc_vien.ngay_sinh IS 'Ngày sinh thật, không lưu chuỗi/Excel serial.';
COMMENT ON COLUMN hoc_vien.gioi_tinh IS 'Nam / Nữ; NULL nếu dữ liệu cũ thiếu.';
COMMENT ON COLUMN hoc_vien.email IS 'Email liên hệ.';
COMMENT ON COLUMN hoc_vien.so_dien_thoai IS 'Giữ số 0/+.';
COMMENT ON COLUMN hoc_vien.dia_chi IS 'Địa chỉ.';
COMMENT ON COLUMN hoc_vien.noi_sinh IS 'Nơi sinh.';
COMMENT ON COLUMN hoc_vien.dan_toc IS 'Có trong SQL cũ, chưa có trong biểu mẫu chính.';
COMMENT ON COLUMN hoc_vien.don_vi_cong_tac IS 'Đơn vị công tác.';
COMMENT ON COLUMN hoc_vien.du_lieu_cu IS 'Giữ alias/id/ho_lot/ten và trường ngoài luồng hiện tại khi di chuyển, không thay cột nghiệp vụ.';
COMMENT ON COLUMN hoc_vien.phien_ban IS 'Chống ghi đè hồ sơ.';
COMMENT ON COLUMN hoc_vien.tao_luc IS 'Thời điểm tạo.';
COMMENT ON COLUMN hoc_vien.cap_nhat_luc IS 'Thời điểm cập nhật; ứng dụng/trigger phải cập nhật.';

-- Thông tin đào tạo của học viên: Phần học tập trong students; trình độ hệ thống giới hạn thạc sĩ.
CREATE TABLE ho_so_hoc_tap (
  id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  hoc_vien_id uuid NOT NULL UNIQUE,
  lop_id uuid,
  ngay_nhap_hoc date,
  trang_thai varchar(30) DEFAULT 'other' NOT NULL,
  ngay_chuyen_trang_thai date,
  thoi_gian_dao_tao_thang smallint,
  ngay_du_kien_hoan_thanh date,
  han_dao_tao date,
  ngay_tot_nghiep date,
  so_quyet_dinh_tot_nghiep varchar(100),
  ngay_quyet_dinh_tot_nghiep date,
  loai_tot_nghiep varchar(50),
  du_lieu_cu jsonb,
  tao_luc timestamptz DEFAULT now() NOT NULL,
  cap_nhat_luc timestamptz DEFAULT now() NOT NULL,
  CHECK (trang_thai IN ('studying','overdue','graduated','completed','reserved','paused','left','withdrawn','other')),
  CHECK (thoi_gian_dao_tao_thang IS NULL OR thoi_gian_dao_tao_thang BETWEEN 1 AND 600)
);
COMMENT ON TABLE ho_so_hoc_tap IS 'Phần học tập trong students; trình độ hệ thống giới hạn thạc sĩ.';
COMMENT ON COLUMN ho_so_hoc_tap.id IS 'Khóa chính nội bộ; không thay mã nghiệp vụ.';
COMMENT ON COLUMN ho_so_hoc_tap.hoc_vien_id IS 'Một hồ sơ học tập hiện tại cho mỗi học viên.';
COMMENT ON COLUMN ho_so_hoc_tap.lop_id IS 'Lớp đang quản lý.';
COMMENT ON COLUMN ho_so_hoc_tap.ngay_nhap_hoc IS 'ngayNhapHoc.';
COMMENT ON COLUMN ho_so_hoc_tap.trang_thai IS 'studying, overdue, graduated, completed, reserved, paused, left, withdrawn, other.';
COMMENT ON COLUMN ho_so_hoc_tap.ngay_chuyen_trang_thai IS 'Có trong SQL cũ.';
COMMENT ON COLUMN ho_so_hoc_tap.thoi_gian_dao_tao_thang IS 'thoiGianDaoTao.';
COMMENT ON COLUMN ho_so_hoc_tap.ngay_du_kien_hoan_thanh IS 'ngayDuKienTotNghiep.';
COMMENT ON COLUMN ho_so_hoc_tap.han_dao_tao IS 'ngayHetHan, cập nhật theo gia hạn được duyệt.';
COMMENT ON COLUMN ho_so_hoc_tap.ngay_tot_nghiep IS 'Ngày tốt nghiệp thực tế.';
COMMENT ON COLUMN ho_so_hoc_tap.so_quyet_dinh_tot_nghiep IS 'so_qdtn từ dữ liệu cũ.';
COMMENT ON COLUMN ho_so_hoc_tap.ngay_quyet_dinh_tot_nghiep IS 'ngay_qdtn từ dữ liệu cũ.';
COMMENT ON COLUMN ho_so_hoc_tap.loai_tot_nghiep IS 'Dữ liệu lịch sử, không tự tính GPA/xếp loại.';
COMMENT ON COLUMN ho_so_hoc_tap.du_lieu_cu IS 'Lưu chuẩn đầu ra TA/ngày công nhận, điểm TB cũ, ngày gia hạn... nếu chưa có màn hình nghiệp vụ.';
COMMENT ON COLUMN ho_so_hoc_tap.tao_luc IS 'Thời điểm tạo.';
COMMENT ON COLUMN ho_so_hoc_tap.cap_nhat_luc IS 'Thời điểm cập nhật; ứng dụng/trigger phải cập nhật.';

-- Hồ sơ giảng viên: teachers; các trường bổ sung đối chiếu bảng giang_vien SQL cũ.
CREATE TABLE giang_vien (
  id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  tai_khoan_id uuid UNIQUE,
  ma_giang_vien varchar(50) NOT NULL UNIQUE,
  ho_ten varchar(150) NOT NULL,
  gioi_tinh varchar(3),
  ngay_sinh date,
  don_vi_id uuid,
  hoc_vi varchar(100),
  hoc_ham varchar(100),
  chuyen_mon varchar(255),
  email varchar(255),
  so_dien_thoai varchar(25),
  dang_giang_day boolean DEFAULT true NOT NULL,
  du_lieu_cu jsonb,
  phien_ban integer DEFAULT 0 NOT NULL,
  tao_luc timestamptz DEFAULT now() NOT NULL,
  cap_nhat_luc timestamptz DEFAULT now() NOT NULL,
  CHECK (gioi_tinh IS NULL OR gioi_tinh IN ('Nam','Nữ')),
  CHECK (phien_ban >= 0)
);
COMMENT ON TABLE giang_vien IS 'teachers; các trường bổ sung đối chiếu bảng giang_vien SQL cũ.';
COMMENT ON COLUMN giang_vien.id IS 'Khóa chính nội bộ; không thay mã nghiệp vụ.';
COMMENT ON COLUMN giang_vien.tai_khoan_id IS 'Tài khoản giảng viên.';
COMMENT ON COLUMN giang_vien.ma_giang_vien IS 'shcc.';
COMMENT ON COLUMN giang_vien.ho_ten IS 'hoten.';
COMMENT ON COLUMN giang_vien.gioi_tinh IS 'Nam / Nữ; NULL nếu chưa có.';
COMMENT ON COLUMN giang_vien.ngay_sinh IS 'Chỉ có trong SQL cũ.';
COMMENT ON COLUMN giang_vien.don_vi_id IS 't_dvi.';
COMMENT ON COLUMN giang_vien.hoc_vi IS 't_tdcmon; vẫn cho giảng viên trình độ tiến sĩ.';
COMMENT ON COLUMN giang_vien.hoc_ham IS 't_hham.';
COMMENT ON COLUMN giang_vien.chuyen_mon IS 't_cmdtao.';
COMMENT ON COLUMN giang_vien.email IS 'Email liên hệ.';
COMMENT ON COLUMN giang_vien.so_dien_thoai IS 'sdt.';
COMMENT ON COLUMN giang_vien.dang_giang_day IS 'Đề xuất quản lý giảng viên đang giảng dạy.';
COMMENT ON COLUMN giang_vien.du_lieu_cu IS 'Bảo toàn dvi_ten, ma_ngach, ten_ngach, ten_qg, linh_vuc, nhom_nganh, nganh... của SQL cũ.';
COMMENT ON COLUMN giang_vien.phien_ban IS 'Chống ghi đè.';
COMMENT ON COLUMN giang_vien.tao_luc IS 'Thời điểm tạo.';
COMMENT ON COLUMN giang_vien.cap_nhat_luc IS 'Thời điểm cập nhật; ứng dụng/trigger phải cập nhật.';

-- Hồ sơ nhập học, văn bằng, chứng chỉ, minh chứng: studentDocuments; metadata file chuyển sang tep_tin.
CREATE TABLE ho_so_minh_chung (
  id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  hoc_vien_id uuid NOT NULL,
  tep_id uuid NOT NULL,
  loai_ho_so varchar(30) NOT NULL,
  tieu_de varchar(255) NOT NULL,
  so_hieu varchar(255),
  don_vi_cap varchar(255),
  ngay_cap date,
  trang_thai varchar(20) DEFAULT 'submitted' NOT NULL,
  y_kien_xet_duyet text,
  xet_duyet_boi uuid,
  xet_duyet_luc timestamptz,
  phien_ban integer DEFAULT 0 NOT NULL,
  thu_hoi_luc timestamptz,
  tao_luc timestamptz DEFAULT now() NOT NULL,
  cap_nhat_luc timestamptz DEFAULT now() NOT NULL,
  CHECK (loai_ho_so IN ('admission','bachelor','language','informatics','evidence')),
  CHECK (trang_thai IN ('submitted','approved','rejected')),
  CHECK (phien_ban >= 0)
);
COMMENT ON TABLE ho_so_minh_chung IS 'studentDocuments; metadata file chuyển sang tep_tin.';
COMMENT ON COLUMN ho_so_minh_chung.id IS 'Khóa chính nội bộ; không thay mã nghiệp vụ.';
COMMENT ON COLUMN ho_so_minh_chung.hoc_vien_id IS 'Chủ hồ sơ.';
COMMENT ON COLUMN ho_so_minh_chung.tep_id IS 'Tệp riêng tư.';
COMMENT ON COLUMN ho_so_minh_chung.loai_ho_so IS 'admission / bachelor / language / informatics / evidence.';
COMMENT ON COLUMN ho_so_minh_chung.tieu_de IS 'title.';
COMMENT ON COLUMN ho_so_minh_chung.so_hieu IS 'serial.';
COMMENT ON COLUMN ho_so_minh_chung.don_vi_cap IS 'issuer.';
COMMENT ON COLUMN ho_so_minh_chung.ngay_cap IS 'issuedAt.';
COMMENT ON COLUMN ho_so_minh_chung.trang_thai IS 'submitted / approved / rejected.';
COMMENT ON COLUMN ho_so_minh_chung.y_kien_xet_duyet IS 'reviewReason.';
COMMENT ON COLUMN ho_so_minh_chung.xet_duyet_boi IS 'reviewedBy.';
COMMENT ON COLUMN ho_so_minh_chung.xet_duyet_luc IS 'reviewedAt.';
COMMENT ON COLUMN ho_so_minh_chung.phien_ban IS 'revision.';
COMMENT ON COLUMN ho_so_minh_chung.thu_hoi_luc IS 'deletedAt: giữ lịch sử.';
COMMENT ON COLUMN ho_so_minh_chung.tao_luc IS 'Thời điểm tạo.';
COMMENT ON COLUMN ho_so_minh_chung.cap_nhat_luc IS 'Thời điểm cập nhật; ứng dụng/trigger phải cập nhật.';

-- Lịch học kỳ: academicTerms.
CREATE TABLE hoc_ky (
  id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  nam_bat_dau smallint NOT NULL,
  nam_ket_thuc smallint NOT NULL,
  so_hoc_ky smallint NOT NULL,
  ngay_bat_dau date NOT NULL,
  ngay_ket_thuc date NOT NULL,
  phien_ban integer DEFAULT 0 NOT NULL,
  tao_luc timestamptz DEFAULT now() NOT NULL,
  cap_nhat_luc timestamptz DEFAULT now() NOT NULL,
  UNIQUE (nam_bat_dau, so_hoc_ky),
  CHECK (nam_ket_thuc = nam_bat_dau + 1),
  CHECK (so_hoc_ky IN (1,2)),
  CHECK (ngay_ket_thuc >= ngay_bat_dau),
  CHECK (phien_ban >= 0)
);
COMMENT ON TABLE hoc_ky IS 'academicTerms.';
COMMENT ON COLUMN hoc_ky.id IS 'Khóa chính nội bộ; không thay mã nghiệp vụ.';
COMMENT ON COLUMN hoc_ky.nam_bat_dau IS 'Tách schoolYear thành hai năm.';
COMMENT ON COLUMN hoc_ky.nam_ket_thuc IS 'Năm bắt đầu + 1.';
COMMENT ON COLUMN hoc_ky.so_hoc_ky IS 'semester: 1 hoặc 2.';
COMMENT ON COLUMN hoc_ky.ngay_bat_dau IS 'startDate.';
COMMENT ON COLUMN hoc_ky.ngay_ket_thuc IS 'endDate.';
COMMENT ON COLUMN hoc_ky.phien_ban IS 'revision.';
COMMENT ON COLUMN hoc_ky.tao_luc IS 'Thời điểm tạo.';
COMMENT ON COLUMN hoc_ky.cap_nhat_luc IS 'Thời điểm cập nhật; ứng dụng/trigger phải cập nhật.';

-- Phân công giảng dạy/lớp học phần: teachingAssignments. Một lớp + một môn + một học kỳ có một phân công hiện tại.
CREATE TABLE phan_cong_giang_day (
  id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  lop_id uuid NOT NULL,
  mon_hoc_id uuid NOT NULL,
  hoc_ky_id uuid NOT NULL,
  giang_vien_id uuid NOT NULL,
  hoc_ky_chuong_trinh smallint,
  xac_nhan_mo_lop_luc timestamptz,
  tao_boi uuid,
  phien_ban integer DEFAULT 0 NOT NULL,
  anh_chup_tham_chieu jsonb,
  tao_luc timestamptz DEFAULT now() NOT NULL,
  cap_nhat_luc timestamptz DEFAULT now() NOT NULL,
  UNIQUE (lop_id, mon_hoc_id, hoc_ky_id),
  CHECK (phien_ban >= 0)
);
COMMENT ON TABLE phan_cong_giang_day IS 'teachingAssignments. Một lớp + một môn + một học kỳ có một phân công hiện tại.';
COMMENT ON COLUMN phan_cong_giang_day.id IS 'Khóa chính nội bộ; không thay mã nghiệp vụ.';
COMMENT ON COLUMN phan_cong_giang_day.lop_id IS 'classCode.';
COMMENT ON COLUMN phan_cong_giang_day.mon_hoc_id IS 'courseCode.';
COMMENT ON COLUMN phan_cong_giang_day.hoc_ky_id IS 'schoolYear + semester.';
COMMENT ON COLUMN phan_cong_giang_day.giang_vien_id IS 'teacherId.';
COMMENT ON COLUMN phan_cong_giang_day.hoc_ky_chuong_trinh IS 'programSemester tại lúc phân công.';
COMMENT ON COLUMN phan_cong_giang_day.xac_nhan_mo_lop_luc IS 'openingConfirmedAt.';
COMMENT ON COLUMN phan_cong_giang_day.tao_boi IS 'createdBy.';
COMMENT ON COLUMN phan_cong_giang_day.phien_ban IS 'Đề xuất chống ghi đè; thay so sánh previousTeacherId.';
COMMENT ON COLUMN phan_cong_giang_day.anh_chup_tham_chieu IS 'Bảo toàn teacherName, department, courseName, majorName, track, admissionYear tại lúc phân công.';
COMMENT ON COLUMN phan_cong_giang_day.tao_luc IS 'Thời điểm tạo.';
COMMENT ON COLUMN phan_cong_giang_day.cap_nhat_luc IS 'Thời điểm cập nhật; ứng dụng/trigger phải cập nhật.';

-- Bảng điểm và phiên bản: gradebooks. Bỏ quy trình duyệt/công bố; lưu điểm trực tiếp.
CREATE TABLE bang_diem (
  id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  phan_cong_id uuid NOT NULL UNIQUE,
  phien_ban integer DEFAULT 0 NOT NULL,
  quy_che_tham_chieu_da_luu jsonb,
  du_lieu_diem_cong_bo_cu jsonb,
  cap_nhat_boi uuid,
  tao_luc timestamptz DEFAULT now() NOT NULL,
  cap_nhat_luc timestamptz DEFAULT now() NOT NULL,
  CHECK (phien_ban >= 0)
);
COMMENT ON TABLE bang_diem IS 'gradebooks. Bỏ quy trình duyệt/công bố; lưu điểm trực tiếp.';
COMMENT ON COLUMN bang_diem.id IS 'Khóa chính nội bộ; không thay mã nghiệp vụ.';
COMMENT ON COLUMN bang_diem.phan_cong_id IS 'assignmentId.';
COMMENT ON COLUMN bang_diem.phien_ban IS 'revision chống ghi đè.';
COMMENT ON COLUMN bang_diem.quy_che_tham_chieu_da_luu IS 'Ảnh chụp gradingPolicy/publishedPolicy có sẵn; NULL nếu chưa có. Không phải cấu hình quy chế/GPA mới.';
COMMENT ON COLUMN bang_diem.du_lieu_diem_cong_bo_cu IS 'Chỉ lưu ảnh chụp publishedScores/status cũ phục vụ đối chiếu, không dùng làm quy trình mới.';
COMMENT ON COLUMN bang_diem.cap_nhat_boi IS 'Giảng viên lưu điểm.';
COMMENT ON COLUMN bang_diem.tao_luc IS 'Thời điểm tạo.';
COMMENT ON COLUMN bang_diem.cap_nhat_luc IS 'Thời điểm cập nhật; ứng dụng/trigger phải cập nhật.';

-- Danh sách học viên của bảng điểm: gradebooks.roster[]. Đây là roster, không bổ sung chức năng tự đăng ký môn.
CREATE TABLE danh_sach_hoc_phan (
  id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  bang_diem_id uuid NOT NULL,
  hoc_vien_id uuid NOT NULL,
  ho_ten_luc_ghi_nhan varchar(150),
  ma_lop_luc_ghi_nhan varchar(50),
  tao_luc timestamptz DEFAULT now() NOT NULL,
  cap_nhat_luc timestamptz DEFAULT now() NOT NULL,
  UNIQUE (bang_diem_id, hoc_vien_id)
);
COMMENT ON TABLE danh_sach_hoc_phan IS 'gradebooks.roster[]. Đây là roster, không bổ sung chức năng tự đăng ký môn.';
COMMENT ON COLUMN danh_sach_hoc_phan.id IS 'Khóa chính nội bộ; không thay mã nghiệp vụ.';
COMMENT ON COLUMN danh_sach_hoc_phan.bang_diem_id IS 'Bảng điểm.';
COMMENT ON COLUMN danh_sach_hoc_phan.hoc_vien_id IS 'Học viên.';
COMMENT ON COLUMN danh_sach_hoc_phan.ho_ten_luc_ghi_nhan IS 'Snapshot roster.hoTen.';
COMMENT ON COLUMN danh_sach_hoc_phan.ma_lop_luc_ghi_nhan IS 'Snapshot roster.lop, giữ khi chuyển lớp.';
COMMENT ON COLUMN danh_sach_hoc_phan.tao_luc IS 'Thời điểm tạo.';
COMMENT ON COLUMN danh_sach_hoc_phan.cap_nhat_luc IS 'Thời điểm cập nhật; ứng dụng/trigger phải cập nhật.';

-- Điểm từng học viên trong lớp học phần: gradebooks.scores[]; teacherGrades/grades cũ di chuyển sau đối chiếu.
CREATE TABLE ket_qua_hoc_tap (
  id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  danh_sach_id uuid NOT NULL UNIQUE,
  diem_qua_trinh numeric(4,2),
  diem_thi numeric(4,2),
  diem_tong_ket numeric(4,2),
  diem_chu varchar(10),
  diem_lich_su numeric(4,2),
  cap_nhat_boi uuid,
  tao_luc timestamptz DEFAULT now() NOT NULL,
  cap_nhat_luc timestamptz DEFAULT now() NOT NULL,
  CHECK (diem_qua_trinh IS NULL OR diem_qua_trinh BETWEEN 0 AND 10),
  CHECK (diem_thi IS NULL OR diem_thi BETWEEN 0 AND 10),
  CHECK (diem_tong_ket IS NULL OR diem_tong_ket BETWEEN 0 AND 10),
  CHECK (diem_lich_su IS NULL OR diem_lich_su BETWEEN 0 AND 10)
);
COMMENT ON TABLE ket_qua_hoc_tap IS 'gradebooks.scores[]; teacherGrades/grades cũ di chuyển sau đối chiếu.';
COMMENT ON COLUMN ket_qua_hoc_tap.id IS 'Khóa chính nội bộ; không thay mã nghiệp vụ.';
COMMENT ON COLUMN ket_qua_hoc_tap.danh_sach_id IS 'Một bộ điểm hiện tại cho mỗi học viên của bảng điểm.';
COMMENT ON COLUMN ket_qua_hoc_tap.diem_qua_trinh IS 'processScore: NULL là chưa nhập, 0 là điểm thật.';
COMMENT ON COLUMN ket_qua_hoc_tap.diem_thi IS 'examScore.';
COMMENT ON COLUMN ket_qua_hoc_tap.diem_tong_ket IS 'totalScore, chỉ có khi có quy chế tham chiếu phù hợp hoặc điểm lịch sử.';
COMMENT ON COLUMN ket_qua_hoc_tap.diem_chu IS 'letterGrade; NULL nếu chưa quy đổi.';
COMMENT ON COLUMN ket_qua_hoc_tap.diem_lich_su IS 'legacyScore không đủ thành phần.';
COMMENT ON COLUMN ket_qua_hoc_tap.cap_nhat_boi IS 'Người lưu.';
COMMENT ON COLUMN ket_qua_hoc_tap.tao_luc IS 'Thời điểm tạo.';
COMMENT ON COLUMN ket_qua_hoc_tap.cap_nhat_luc IS 'Thời điểm cập nhật; ứng dụng/trigger phải cập nhật.';

-- Lần nhập Excel: Đề xuất chuẩn hóa scheduleHistory và lần nhập điểm; không phải ánh xạ dữ liệu chung.
CREATE TABLE dot_nhap_excel (
  id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  loai_nhap varchar(20) NOT NULL,
  tep_id uuid,
  ten_tep_nguon varchar(255) NOT NULL,
  thuc_hien_boi uuid,
  so_dong_them integer DEFAULT 0 NOT NULL,
  so_dong_trung integer DEFAULT 0 NOT NULL,
  so_dong_loi integer DEFAULT 0 NOT NULL,
  trang_thai varchar(20) NOT NULL,
  chi_tiet jsonb,
  tao_luc timestamptz DEFAULT now() NOT NULL,
  cap_nhat_luc timestamptz DEFAULT now() NOT NULL,
  CHECK (loai_nhap IN ('thoi_khoa_bieu','diem')),
  CHECK (trang_thai IN ('da_luu','tu_choi')),
  CHECK (so_dong_them >= 0 AND so_dong_trung >= 0 AND so_dong_loi >= 0)
);
COMMENT ON TABLE dot_nhap_excel IS 'Đề xuất chuẩn hóa scheduleHistory và lần nhập điểm; không phải ánh xạ dữ liệu chung.';
COMMENT ON COLUMN dot_nhap_excel.id IS 'Khóa chính nội bộ; không thay mã nghiệp vụ.';
COMMENT ON COLUMN dot_nhap_excel.loai_nhap IS 'thoi_khoa_bieu / diem.';
COMMENT ON COLUMN dot_nhap_excel.tep_id IS 'Chỉ liên kết nếu có lưu file nguồn.';
COMMENT ON COLUMN dot_nhap_excel.ten_tep_nguon IS 'fileName.';
COMMENT ON COLUMN dot_nhap_excel.thuc_hien_boi IS 'Người nhập.';
COMMENT ON COLUMN dot_nhap_excel.so_dong_them IS 'Số dòng thêm.';
COMMENT ON COLUMN dot_nhap_excel.so_dong_trung IS 'Số dòng bỏ trùng.';
COMMENT ON COLUMN dot_nhap_excel.so_dong_loi IS 'Số dòng lỗi.';
COMMENT ON COLUMN dot_nhap_excel.trang_thai IS 'da_luu / tu_choi.';
COMMENT ON COLUMN dot_nhap_excel.chi_tiet IS 'Danh sách lỗi/ID dòng đã nhập phục vụ đối chiếu.';
COMMENT ON COLUMN dot_nhap_excel.tao_luc IS 'Thời điểm tạo.';
COMMENT ON COLUMN dot_nhap_excel.cap_nhat_luc IS 'Thời điểm cập nhật; ứng dụng/trigger phải cập nhật.';

-- Buổi học nhập từ Excel: schedule sau prepareSchedule; không bổ sung chức năng xếp lịch trực tiếp.
CREATE TABLE thoi_khoa_bieu (
  id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  phan_cong_id uuid NOT NULL,
  ngay_hoc date NOT NULL,
  tiet_bat_dau smallint NOT NULL,
  tiet_ket_thuc smallint NOT NULL,
  phong varchar(150) NOT NULL,
  dot_nhap_id uuid,
  tao_luc timestamptz DEFAULT now() NOT NULL,
  cap_nhat_luc timestamptz DEFAULT now() NOT NULL,
  UNIQUE (phan_cong_id, ngay_hoc, tiet_bat_dau, tiet_ket_thuc, phong),
  CHECK (tiet_bat_dau BETWEEN 1 AND 20 AND tiet_ket_thuc BETWEEN tiet_bat_dau AND 20)
);
COMMENT ON TABLE thoi_khoa_bieu IS 'schedule sau prepareSchedule; không bổ sung chức năng xếp lịch trực tiếp.';
COMMENT ON COLUMN thoi_khoa_bieu.id IS 'Khóa chính nội bộ; không thay mã nghiệp vụ.';
COMMENT ON COLUMN thoi_khoa_bieu.phan_cong_id IS 'assignmentId, suy ra lớp/môn/học kỳ/giảng viên.';
COMMENT ON COLUMN thoi_khoa_bieu.ngay_hoc IS 'date.';
COMMENT ON COLUMN thoi_khoa_bieu.tiet_bat_dau IS 'startPeriod, từ 1 đến 20.';
COMMENT ON COLUMN thoi_khoa_bieu.tiet_ket_thuc IS 'endPeriod, từ 1 đến 20.';
COMMENT ON COLUMN thoi_khoa_bieu.phong IS 'room; có thể là phòng/online.';
COMMENT ON COLUMN thoi_khoa_bieu.dot_nhap_id IS 'Lần nhập tương ứng.';
COMMENT ON COLUMN thoi_khoa_bieu.tao_luc IS 'Thời điểm tạo.';
COMMENT ON COLUMN thoi_khoa_bieu.cap_nhat_luc IS 'Thời điểm cập nhật; ứng dụng/trigger phải cập nhật.';

-- Tiến độ luận văn/đề án hiện tại: Trường tenLuanVan, gvHuongDan*, ngayQD, trangThaiLv, ngayBaoVe trong students + revision của thesisWorkflows.
CREATE TABLE luan_van (
  id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  hoc_vien_id uuid NOT NULL UNIQUE,
  loai_de_tai varchar(20) DEFAULT 'luan_van' NOT NULL,
  ten_de_tai text,
  huong_dan_1_id uuid,
  huong_dan_2_id uuid,
  so_quyet_dinh_giao_de_tai varchar(100),
  ngay_quyet_dinh_giao_de_tai date,
  trang_thai varchar(50) DEFAULT 'chua_dang_ky' NOT NULL,
  ngay_bao_ve date,
  ngay_bao_ve_cap_truong date,
  so_quyet_dinh_cham varchar(100),
  ngay_quyet_dinh_cham date,
  phien_ban integer DEFAULT 0 NOT NULL,
  tao_luc timestamptz DEFAULT now() NOT NULL,
  cap_nhat_luc timestamptz DEFAULT now() NOT NULL,
  CHECK (huong_dan_1_id IS NULL OR huong_dan_2_id IS NULL OR huong_dan_1_id <> huong_dan_2_id),
  CHECK (loai_de_tai IN ('luan_van','de_an')),
  CHECK (phien_ban >= 0)
);
COMMENT ON TABLE luan_van IS 'Trường tenLuanVan, gvHuongDan*, ngayQD, trangThaiLv, ngayBaoVe trong students + revision của thesisWorkflows.';
COMMENT ON COLUMN luan_van.id IS 'Khóa chính nội bộ; không thay mã nghiệp vụ.';
COMMENT ON COLUMN luan_van.hoc_vien_id IS 'Một hồ sơ luận văn hiện tại cho học viên.';
COMMENT ON COLUMN luan_van.loai_de_tai IS 'luan_van / de_an.';
COMMENT ON COLUMN luan_van.ten_de_tai IS 'Tên đề tài; cho NULL khi chưa đăng ký.';
COMMENT ON COLUMN luan_van.huong_dan_1_id IS 'Không dùng tên GV làm khóa liên kết.';
COMMENT ON COLUMN luan_van.huong_dan_2_id IS 'GV hướng dẫn thứ hai nếu có.';
COMMENT ON COLUMN luan_van.so_quyet_dinh_giao_de_tai IS 'Có trong SQL cũ.';
COMMENT ON COLUMN luan_van.ngay_quyet_dinh_giao_de_tai IS 'ngayQD.';
COMMENT ON COLUMN luan_van.trang_thai IS 'Trạng thái được cán bộ xác nhận; không suy ra hoàn thành từ ngày dự kiến.';
COMMENT ON COLUMN luan_van.ngay_bao_ve IS 'ngayBaoVe.';
COMMENT ON COLUMN luan_van.ngay_bao_ve_cap_truong IS 'Dữ liệu cũ nếu có.';
COMMENT ON COLUMN luan_van.so_quyet_dinh_cham IS 'so_qd_cham_lv cũ.';
COMMENT ON COLUMN luan_van.ngay_quyet_dinh_cham IS 'ngay_qd_cham_lv cũ.';
COMMENT ON COLUMN luan_van.phien_ban IS 'revision quy trình và chỉnh sửa tiến độ.';
COMMENT ON COLUMN luan_van.tao_luc IS 'Thời điểm tạo.';
COMMENT ON COLUMN luan_van.cap_nhat_luc IS 'Thời điểm cập nhật; ứng dụng/trigger phải cập nhật.';

-- Đăng ký đề tài, gia hạn, đề nghị bảo vệ: thesisWorkflows.requests[]. Duyệt luận văn vẫn có; duyệt điểm đã bỏ.
CREATE TABLE yeu_cau_luan_van (
  id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  luan_van_id uuid NOT NULL,
  loai_yeu_cau varchar(20) NOT NULL,
  trang_thai varchar(20) DEFAULT 'pending' NOT NULL,
  ten_de_tai_de_nghi text,
  han_de_nghi date,
  noi_dung_de_nghi text NOT NULL,
  gui_boi uuid,
  xet_duyet_boi uuid,
  xet_duyet_luc timestamptz,
  y_kien_xet_duyet text,
  ngay_quyet_dinh date,
  da_doi_chieu_dieu_kien boolean DEFAULT false NOT NULL,
  tao_luc timestamptz DEFAULT now() NOT NULL,
  cap_nhat_luc timestamptz DEFAULT now() NOT NULL,
  CHECK (loai_yeu_cau IN ('topic','extension','defense')),
  CHECK (trang_thai IN ('pending','approved','rejected'))
);
COMMENT ON TABLE yeu_cau_luan_van IS 'thesisWorkflows.requests[]. Duyệt luận văn vẫn có; duyệt điểm đã bỏ.';
COMMENT ON COLUMN yeu_cau_luan_van.id IS 'Khóa chính nội bộ; không thay mã nghiệp vụ.';
COMMENT ON COLUMN yeu_cau_luan_van.luan_van_id IS 'Hồ sơ luận văn.';
COMMENT ON COLUMN yeu_cau_luan_van.loai_yeu_cau IS 'topic / extension / defense.';
COMMENT ON COLUMN yeu_cau_luan_van.trang_thai IS 'pending / approved / rejected.';
COMMENT ON COLUMN yeu_cau_luan_van.ten_de_tai_de_nghi IS 'title khi đăng ký đề tài.';
COMMENT ON COLUMN yeu_cau_luan_van.han_de_nghi IS 'deadline khi gia hạn.';
COMMENT ON COLUMN yeu_cau_luan_van.noi_dung_de_nghi IS 'reason khi gửi.';
COMMENT ON COLUMN yeu_cau_luan_van.gui_boi IS 'createdBy.';
COMMENT ON COLUMN yeu_cau_luan_van.xet_duyet_boi IS 'reviewedBy.';
COMMENT ON COLUMN yeu_cau_luan_van.xet_duyet_luc IS 'reviewedAt.';
COMMENT ON COLUMN yeu_cau_luan_van.y_kien_xet_duyet IS 'reviewReason.';
COMMENT ON COLUMN yeu_cau_luan_van.ngay_quyet_dinh IS 'Ngày quyết định khi duyệt đề tài.';
COMMENT ON COLUMN yeu_cau_luan_van.da_doi_chieu_dieu_kien IS 'Đề xuất lưu xác nhận eligibilityConfirmed khi duyệt bảo vệ; không tự xét GPA.';
COMMENT ON COLUMN yeu_cau_luan_van.tao_luc IS 'Thời điểm tạo.';
COMMENT ON COLUMN yeu_cau_luan_van.cap_nhat_luc IS 'Thời điểm cập nhật; ứng dụng/trigger phải cập nhật.';

-- Hội đồng luận văn: thesisWorkflows.council. Hiện chỉ có chủ tịch và phản biện.
CREATE TABLE hoi_dong_luan_van (
  id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  luan_van_id uuid NOT NULL UNIQUE,
  so_quyet_dinh varchar(100) NOT NULL,
  ngay_quyet_dinh date,
  lap_boi uuid,
  tao_luc timestamptz DEFAULT now() NOT NULL,
  cap_nhat_luc timestamptz DEFAULT now() NOT NULL
);
COMMENT ON TABLE hoi_dong_luan_van IS 'thesisWorkflows.council. Hiện chỉ có chủ tịch và phản biện.';
COMMENT ON COLUMN hoi_dong_luan_van.id IS 'Khóa chính nội bộ; không thay mã nghiệp vụ.';
COMMENT ON COLUMN hoi_dong_luan_van.luan_van_id IS 'Hội đồng hiện tại của luận văn.';
COMMENT ON COLUMN hoi_dong_luan_van.so_quyet_dinh IS 'decision.';
COMMENT ON COLUMN hoi_dong_luan_van.ngay_quyet_dinh IS 'Đề xuất bổ sung ngày quyết định.';
COMMENT ON COLUMN hoi_dong_luan_van.lap_boi IS 'Người lập hội đồng.';
COMMENT ON COLUMN hoi_dong_luan_van.tao_luc IS 'Thời điểm tạo.';
COMMENT ON COLUMN hoi_dong_luan_van.cap_nhat_luc IS 'Thời điểm cập nhật; ứng dụng/trigger phải cập nhật.';

-- Thành viên hội đồng: Tách council.chair/reviewer thành quan hệ có khóa ngoại.
CREATE TABLE thanh_vien_hoi_dong (
  id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  hoi_dong_id uuid NOT NULL,
  giang_vien_id uuid NOT NULL,
  vai_tro varchar(20) NOT NULL,
  tao_luc timestamptz DEFAULT now() NOT NULL,
  cap_nhat_luc timestamptz DEFAULT now() NOT NULL,
  UNIQUE (hoi_dong_id, vai_tro),
  UNIQUE (hoi_dong_id, giang_vien_id),
  CHECK (vai_tro IN ('chu_tich','phan_bien'))
);
COMMENT ON TABLE thanh_vien_hoi_dong IS 'Tách council.chair/reviewer thành quan hệ có khóa ngoại.';
COMMENT ON COLUMN thanh_vien_hoi_dong.id IS 'Khóa chính nội bộ; không thay mã nghiệp vụ.';
COMMENT ON COLUMN thanh_vien_hoi_dong.hoi_dong_id IS 'Hội đồng.';
COMMENT ON COLUMN thanh_vien_hoi_dong.giang_vien_id IS 'Giảng viên.';
COMMENT ON COLUMN thanh_vien_hoi_dong.vai_tro IS 'chu_tich / phan_bien.';
COMMENT ON COLUMN thanh_vien_hoi_dong.tao_luc IS 'Thời điểm tạo.';
COMMENT ON COLUMN thanh_vien_hoi_dong.cap_nhat_luc IS 'Thời điểm cập nhật; ứng dụng/trigger phải cập nhật.';

-- Kho luận văn lịch sử: thesis trong JSON và luan_van_thu_vien SQL; không đồng nhất với tiến độ học viên hiện tại.
CREATE TABLE luan_van_thu_vien (
  id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  hoc_vien_id uuid,
  nhan_de text NOT NULL,
  tac_gia varchar(255) NOT NULL,
  ten_nguoi_huong_dan varchar(255),
  ten_chuyen_nganh varchar(255),
  phan_loai varchar(100),
  nam_xuat_ban varchar(20),
  so_dang_ky_ca_biet varchar(50),
  dien_tu boolean DEFAULT false NOT NULL,
  tep_id uuid,
  ma_nguon_cu varchar(100),
  tao_luc timestamptz DEFAULT now() NOT NULL,
  cap_nhat_luc timestamptz DEFAULT now() NOT NULL
);
COMMENT ON TABLE luan_van_thu_vien IS 'thesis trong JSON và luan_van_thu_vien SQL; không đồng nhất với tiến độ học viên hiện tại.';
COMMENT ON COLUMN luan_van_thu_vien.id IS 'Khóa chính nội bộ; không thay mã nghiệp vụ.';
COMMENT ON COLUMN luan_van_thu_vien.hoc_vien_id IS 'Chỉ gắn khi đối chiếu chắc chắn, không dò tên rồi tự gắn.';
COMMENT ON COLUMN luan_van_thu_vien.nhan_de IS 'tenLuanVan / nhan_de.';
COMMENT ON COLUMN luan_van_thu_vien.tac_gia IS 'hoTen / tac_gia.';
COMMENT ON COLUMN luan_van_thu_vien.ten_nguoi_huong_dan IS 'Tên GV trong tư liệu lịch sử, không bắt buộc có hồ sơ GV.';
COMMENT ON COLUMN luan_van_thu_vien.ten_chuyen_nganh IS 'tenNganh / chuyen_nganh.';
COMMENT ON COLUMN luan_van_thu_vien.phan_loai IS 'Phân loại thư viện cũ.';
COMMENT ON COLUMN luan_van_thu_vien.nam_xuat_ban IS 'Giữ dạng chuỗi cho dữ liệu thư viện chưa chuẩn.';
COMMENT ON COLUMN luan_van_thu_vien.so_dang_ky_ca_biet IS 'Số đăng ký thư viện.';
COMMENT ON COLUMN luan_van_thu_vien.dien_tu IS 'Có bản điện tử.';
COMMENT ON COLUMN luan_van_thu_vien.tep_id IS 'Bản điện tử nếu có.';
COMMENT ON COLUMN luan_van_thu_vien.ma_nguon_cu IS 'id bản ghi JSON/SQL cũ.';
COMMENT ON COLUMN luan_van_thu_vien.tao_luc IS 'Thời điểm tạo.';
COMMENT ON COLUMN luan_van_thu_vien.cap_nhat_luc IS 'Thời điểm cập nhật; ứng dụng/trigger phải cập nhật.';

-- Thông báo công khai: Bảng MySQL thong_bao; hợp nhất hai service đang dùng cùng một bảng.
CREATE TABLE thong_bao (
  id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
  ma_thong_bao_cu bigint UNIQUE,
  tieu_de varchar(255) NOT NULL,
  noi_dung text NOT NULL,
  trang_thai varchar(20) DEFAULT 'nhap' NOT NULL,
  ngay_dang timestamptz DEFAULT now() NOT NULL,
  tep_id uuid,
  ten_tep_cu varchar(255),
  duong_dan_tep_cu varchar(1024),
  tao_boi uuid,
  cap_nhat_boi uuid,
  phien_ban integer DEFAULT 0 NOT NULL,
  tao_luc timestamptz DEFAULT now() NOT NULL,
  cap_nhat_luc timestamptz DEFAULT now() NOT NULL,
  CHECK (trang_thai IN ('nhap','da_dang')),
  CHECK (phien_ban >= 0)
);
COMMENT ON TABLE thong_bao IS 'Bảng MySQL thong_bao; hợp nhất hai service đang dùng cùng một bảng.';
COMMENT ON COLUMN thong_bao.id IS 'Khóa chính nội bộ; không thay mã nghiệp vụ.';
COMMENT ON COLUMN thong_bao.ma_thong_bao_cu IS 'ma_thong_bao MySQL, để giữ liên kết cũ.';
COMMENT ON COLUMN thong_bao.tieu_de IS 'tieu_de.';
COMMENT ON COLUMN thong_bao.noi_dung IS 'noi_dung.';
COMMENT ON COLUMN thong_bao.trang_thai IS 'nhap / da_dang.';
COMMENT ON COLUMN thong_bao.ngay_dang IS 'ngay_dang.';
COMMENT ON COLUMN thong_bao.tep_id IS 'Một tệp đính kèm theo giao diện hiện tại.';
COMMENT ON COLUMN thong_bao.ten_tep_cu IS 'ten_file cũ nếu chưa chuyển sang tep_tin.';
COMMENT ON COLUMN thong_bao.duong_dan_tep_cu IS 'duong_dan_file cũ nếu chưa đối chiếu được tệp.';
COMMENT ON COLUMN thong_bao.tao_boi IS 'Người tạo.';
COMMENT ON COLUMN thong_bao.cap_nhat_boi IS 'Người cập nhật.';
COMMENT ON COLUMN thong_bao.phien_ban IS 'Đề xuất chống ghi đè.';
COMMENT ON COLUMN thong_bao.tao_luc IS 'Thời điểm tạo.';
COMMENT ON COLUMN thong_bao.cap_nhat_luc IS 'Thời điểm cập nhật; ứng dụng/trigger phải cập nhật.';

-- Lịch sử thay đổi dùng chung: Hợp nhất studentHistory, teacherHistory, gradeHistory, assignmentHistory, scheduleHistory, documentHistory, thesisHistory; academicHistory cũ chỉ lưu trữ.
CREATE TABLE nhat_ky_thay_doi (
  id bigint generated always as identity NOT NULL PRIMARY KEY,
  ten_bang varchar(100) NOT NULL,
  khoa_ban_ghi varchar(100) NOT NULL,
  hanh_dong varchar(50) NOT NULL,
  thuc_hien_boi uuid,
  ten_tac_nhan_cu varchar(255),
  du_lieu_truoc jsonb,
  du_lieu_sau jsonb,
  ly_do text,
  phien_ban_ban_ghi integer,
  thuc_hien_luc timestamptz DEFAULT now() NOT NULL
);
COMMENT ON TABLE nhat_ky_thay_doi IS 'Hợp nhất studentHistory, teacherHistory, gradeHistory, assignmentHistory, scheduleHistory, documentHistory, thesisHistory; academicHistory cũ chỉ lưu trữ.';
COMMENT ON COLUMN nhat_ky_thay_doi.id IS 'Khóa chính nhật ký.';
COMMENT ON COLUMN nhat_ky_thay_doi.ten_bang IS 'Tên bảng/nhóm dữ liệu bị thay đổi.';
COMMENT ON COLUMN nhat_ky_thay_doi.khoa_ban_ghi IS 'UUID/mã cũ; không phải FK đa hình giả.';
COMMENT ON COLUMN nhat_ky_thay_doi.hanh_dong IS 'create/update/delete/save/sync_roster/import/reassign/approve/reject...';
COMMENT ON COLUMN nhat_ky_thay_doi.thuc_hien_boi IS 'Tài khoản thực hiện; NULL nếu lịch sử cũ không có tài khoản.';
COMMENT ON COLUMN nhat_ky_thay_doi.ten_tac_nhan_cu IS 'Giữ nguyên actor cũ để đối chiếu.';
COMMENT ON COLUMN nhat_ky_thay_doi.du_lieu_truoc IS 'before gồm cả snapshot lồng nhau.';
COMMENT ON COLUMN nhat_ky_thay_doi.du_lieu_sau IS 'after.';
COMMENT ON COLUMN nhat_ky_thay_doi.ly_do IS 'reason nếu có.';
COMMENT ON COLUMN nhat_ky_thay_doi.phien_ban_ban_ghi IS 'revision tại thời điểm thay đổi.';
COMMENT ON COLUMN nhat_ky_thay_doi.thuc_hien_luc IS 'at.';

ALTER TABLE tai_khoan ADD FOREIGN KEY (ma_vai_tro) REFERENCES vai_tro (ma_vai_tro) ON DELETE RESTRICT;
CREATE INDEX ON tai_khoan (ma_vai_tro);
ALTER TABLE nganh_dao_tao ADD FOREIGN KEY (truong_id) REFERENCES truong_dao_tao (id) ON DELETE RESTRICT;
CREATE INDEX ON nganh_dao_tao (truong_id);
ALTER TABLE chuong_trinh_tham_chieu ADD FOREIGN KEY (nganh_id) REFERENCES nganh_dao_tao (id) ON DELETE RESTRICT;
CREATE INDEX ON chuong_trinh_tham_chieu (nganh_id);
ALTER TABLE chuong_trinh_tham_chieu ADD FOREIGN KEY (ma_hinh_thuc) REFERENCES hinh_thuc_dao_tao (ma_hinh_thuc) ON DELETE RESTRICT;
CREATE INDEX ON chuong_trinh_tham_chieu (ma_hinh_thuc);
ALTER TABLE tep_tin ADD FOREIGN KEY (tai_len_boi) REFERENCES tai_khoan (id) ON DELETE RESTRICT;
CREATE INDEX ON tep_tin (tai_len_boi);
ALTER TABLE tai_lieu_chuong_trinh ADD FOREIGN KEY (chuong_trinh_id) REFERENCES chuong_trinh_tham_chieu (id) ON DELETE RESTRICT;
CREATE INDEX ON tai_lieu_chuong_trinh (chuong_trinh_id);
ALTER TABLE tai_lieu_chuong_trinh ADD FOREIGN KEY (tep_id) REFERENCES tep_tin (id) ON DELETE RESTRICT;
CREATE INDEX ON tai_lieu_chuong_trinh (tep_id);
ALTER TABLE mon_hoc_tham_chieu ADD FOREIGN KEY (nganh_id) REFERENCES nganh_dao_tao (id) ON DELETE RESTRICT;
CREATE INDEX ON mon_hoc_tham_chieu (nganh_id);
ALTER TABLE mon_hoc_chuong_trinh ADD FOREIGN KEY (mon_hoc_id) REFERENCES mon_hoc_tham_chieu (id) ON DELETE RESTRICT;
CREATE INDEX ON mon_hoc_chuong_trinh (mon_hoc_id);
ALTER TABLE mon_hoc_chuong_trinh ADD FOREIGN KEY (chuong_trinh_id) REFERENCES chuong_trinh_tham_chieu (id) ON DELETE RESTRICT;
CREATE INDEX ON mon_hoc_chuong_trinh (chuong_trinh_id);
ALTER TABLE mon_hoc_chuong_trinh ADD FOREIGN KEY (ma_loai) REFERENCES loai_chuong_trinh (ma_loai) ON DELETE RESTRICT;
CREATE INDEX ON mon_hoc_chuong_trinh (ma_loai);
ALTER TABLE lop_hoc ADD FOREIGN KEY (nganh_id) REFERENCES nganh_dao_tao (id) ON DELETE RESTRICT;
CREATE INDEX ON lop_hoc (nganh_id);
ALTER TABLE lop_hoc ADD FOREIGN KEY (khoa_id) REFERENCES khoa_dao_tao (id) ON DELETE RESTRICT;
CREATE INDEX ON lop_hoc (khoa_id);
ALTER TABLE lop_hoc ADD FOREIGN KEY (chuong_trinh_id) REFERENCES chuong_trinh_tham_chieu (id) ON DELETE RESTRICT;
CREATE INDEX ON lop_hoc (chuong_trinh_id);
ALTER TABLE lop_hoc ADD FOREIGN KEY (ma_loai) REFERENCES loai_chuong_trinh (ma_loai) ON DELETE RESTRICT;
CREATE INDEX ON lop_hoc (ma_loai);
ALTER TABLE lop_hoc ADD FOREIGN KEY (ma_hinh_thuc) REFERENCES hinh_thuc_dao_tao (ma_hinh_thuc) ON DELETE RESTRICT;
CREATE INDEX ON lop_hoc (ma_hinh_thuc);
ALTER TABLE hoc_vien ADD FOREIGN KEY (tai_khoan_id) REFERENCES tai_khoan (id) ON DELETE RESTRICT;
ALTER TABLE ho_so_hoc_tap ADD FOREIGN KEY (hoc_vien_id) REFERENCES hoc_vien (id) ON DELETE RESTRICT;
ALTER TABLE ho_so_hoc_tap ADD FOREIGN KEY (lop_id) REFERENCES lop_hoc (id) ON DELETE RESTRICT;
CREATE INDEX ON ho_so_hoc_tap (lop_id);
ALTER TABLE giang_vien ADD FOREIGN KEY (tai_khoan_id) REFERENCES tai_khoan (id) ON DELETE RESTRICT;
ALTER TABLE giang_vien ADD FOREIGN KEY (don_vi_id) REFERENCES don_vi (id) ON DELETE RESTRICT;
CREATE INDEX ON giang_vien (don_vi_id);
ALTER TABLE ho_so_minh_chung ADD FOREIGN KEY (hoc_vien_id) REFERENCES hoc_vien (id) ON DELETE RESTRICT;
CREATE INDEX ON ho_so_minh_chung (hoc_vien_id);
ALTER TABLE ho_so_minh_chung ADD FOREIGN KEY (tep_id) REFERENCES tep_tin (id) ON DELETE RESTRICT;
CREATE INDEX ON ho_so_minh_chung (tep_id);
ALTER TABLE ho_so_minh_chung ADD FOREIGN KEY (xet_duyet_boi) REFERENCES tai_khoan (id) ON DELETE RESTRICT;
CREATE INDEX ON ho_so_minh_chung (xet_duyet_boi);
ALTER TABLE phan_cong_giang_day ADD FOREIGN KEY (lop_id) REFERENCES lop_hoc (id) ON DELETE RESTRICT;
CREATE INDEX ON phan_cong_giang_day (lop_id);
ALTER TABLE phan_cong_giang_day ADD FOREIGN KEY (mon_hoc_id) REFERENCES mon_hoc_tham_chieu (id) ON DELETE RESTRICT;
CREATE INDEX ON phan_cong_giang_day (mon_hoc_id);
ALTER TABLE phan_cong_giang_day ADD FOREIGN KEY (hoc_ky_id) REFERENCES hoc_ky (id) ON DELETE RESTRICT;
CREATE INDEX ON phan_cong_giang_day (hoc_ky_id);
ALTER TABLE phan_cong_giang_day ADD FOREIGN KEY (giang_vien_id) REFERENCES giang_vien (id) ON DELETE RESTRICT;
CREATE INDEX ON phan_cong_giang_day (giang_vien_id);
ALTER TABLE phan_cong_giang_day ADD FOREIGN KEY (tao_boi) REFERENCES tai_khoan (id) ON DELETE RESTRICT;
CREATE INDEX ON phan_cong_giang_day (tao_boi);
ALTER TABLE bang_diem ADD FOREIGN KEY (phan_cong_id) REFERENCES phan_cong_giang_day (id) ON DELETE RESTRICT;
ALTER TABLE bang_diem ADD FOREIGN KEY (cap_nhat_boi) REFERENCES tai_khoan (id) ON DELETE RESTRICT;
CREATE INDEX ON bang_diem (cap_nhat_boi);
ALTER TABLE danh_sach_hoc_phan ADD FOREIGN KEY (bang_diem_id) REFERENCES bang_diem (id) ON DELETE RESTRICT;
CREATE INDEX ON danh_sach_hoc_phan (bang_diem_id);
ALTER TABLE danh_sach_hoc_phan ADD FOREIGN KEY (hoc_vien_id) REFERENCES hoc_vien (id) ON DELETE RESTRICT;
CREATE INDEX ON danh_sach_hoc_phan (hoc_vien_id);
ALTER TABLE ket_qua_hoc_tap ADD FOREIGN KEY (danh_sach_id) REFERENCES danh_sach_hoc_phan (id) ON DELETE RESTRICT;
ALTER TABLE ket_qua_hoc_tap ADD FOREIGN KEY (cap_nhat_boi) REFERENCES tai_khoan (id) ON DELETE RESTRICT;
CREATE INDEX ON ket_qua_hoc_tap (cap_nhat_boi);
ALTER TABLE dot_nhap_excel ADD FOREIGN KEY (tep_id) REFERENCES tep_tin (id) ON DELETE RESTRICT;
CREATE INDEX ON dot_nhap_excel (tep_id);
ALTER TABLE dot_nhap_excel ADD FOREIGN KEY (thuc_hien_boi) REFERENCES tai_khoan (id) ON DELETE RESTRICT;
CREATE INDEX ON dot_nhap_excel (thuc_hien_boi);
ALTER TABLE thoi_khoa_bieu ADD FOREIGN KEY (phan_cong_id) REFERENCES phan_cong_giang_day (id) ON DELETE RESTRICT;
CREATE INDEX ON thoi_khoa_bieu (phan_cong_id);
ALTER TABLE thoi_khoa_bieu ADD FOREIGN KEY (dot_nhap_id) REFERENCES dot_nhap_excel (id) ON DELETE RESTRICT;
CREATE INDEX ON thoi_khoa_bieu (dot_nhap_id);
ALTER TABLE luan_van ADD FOREIGN KEY (hoc_vien_id) REFERENCES hoc_vien (id) ON DELETE RESTRICT;
ALTER TABLE luan_van ADD FOREIGN KEY (huong_dan_1_id) REFERENCES giang_vien (id) ON DELETE RESTRICT;
CREATE INDEX ON luan_van (huong_dan_1_id);
ALTER TABLE luan_van ADD FOREIGN KEY (huong_dan_2_id) REFERENCES giang_vien (id) ON DELETE RESTRICT;
CREATE INDEX ON luan_van (huong_dan_2_id);
ALTER TABLE yeu_cau_luan_van ADD FOREIGN KEY (luan_van_id) REFERENCES luan_van (id) ON DELETE RESTRICT;
CREATE INDEX ON yeu_cau_luan_van (luan_van_id);
ALTER TABLE yeu_cau_luan_van ADD FOREIGN KEY (gui_boi) REFERENCES tai_khoan (id) ON DELETE RESTRICT;
CREATE INDEX ON yeu_cau_luan_van (gui_boi);
ALTER TABLE yeu_cau_luan_van ADD FOREIGN KEY (xet_duyet_boi) REFERENCES tai_khoan (id) ON DELETE RESTRICT;
CREATE INDEX ON yeu_cau_luan_van (xet_duyet_boi);
ALTER TABLE hoi_dong_luan_van ADD FOREIGN KEY (luan_van_id) REFERENCES luan_van (id) ON DELETE RESTRICT;
ALTER TABLE hoi_dong_luan_van ADD FOREIGN KEY (lap_boi) REFERENCES tai_khoan (id) ON DELETE RESTRICT;
CREATE INDEX ON hoi_dong_luan_van (lap_boi);
ALTER TABLE thanh_vien_hoi_dong ADD FOREIGN KEY (hoi_dong_id) REFERENCES hoi_dong_luan_van (id) ON DELETE RESTRICT;
CREATE INDEX ON thanh_vien_hoi_dong (hoi_dong_id);
ALTER TABLE thanh_vien_hoi_dong ADD FOREIGN KEY (giang_vien_id) REFERENCES giang_vien (id) ON DELETE RESTRICT;
CREATE INDEX ON thanh_vien_hoi_dong (giang_vien_id);
ALTER TABLE luan_van_thu_vien ADD FOREIGN KEY (hoc_vien_id) REFERENCES hoc_vien (id) ON DELETE RESTRICT;
CREATE INDEX ON luan_van_thu_vien (hoc_vien_id);
ALTER TABLE luan_van_thu_vien ADD FOREIGN KEY (tep_id) REFERENCES tep_tin (id) ON DELETE RESTRICT;
CREATE INDEX ON luan_van_thu_vien (tep_id);
ALTER TABLE thong_bao ADD FOREIGN KEY (tep_id) REFERENCES tep_tin (id) ON DELETE RESTRICT;
CREATE INDEX ON thong_bao (tep_id);
ALTER TABLE thong_bao ADD FOREIGN KEY (tao_boi) REFERENCES tai_khoan (id) ON DELETE RESTRICT;
CREATE INDEX ON thong_bao (tao_boi);
ALTER TABLE thong_bao ADD FOREIGN KEY (cap_nhat_boi) REFERENCES tai_khoan (id) ON DELETE RESTRICT;
CREATE INDEX ON thong_bao (cap_nhat_boi);
ALTER TABLE nhat_ky_thay_doi ADD FOREIGN KEY (thuc_hien_boi) REFERENCES tai_khoan (id) ON DELETE RESTRICT;
CREATE INDEX ON nhat_ky_thay_doi (thuc_hien_boi);
CREATE UNIQUE INDEX uq_tai_khoan_ten ON tai_khoan (lower(ten_dang_nhap));
CREATE UNIQUE INDEX uq_yeu_cau_dang_cho ON yeu_cau_luan_van (luan_van_id, loai_yeu_cau) WHERE trang_thai = 'pending';
CREATE INDEX ix_hoc_tap_lop_trang_thai ON ho_so_hoc_tap (lop_id, trang_thai);
CREATE INDEX ix_tkb_ngay_tiet ON thoi_khoa_bieu (ngay_hoc, tiet_bat_dau, tiet_ket_thuc);
CREATE INDEX ix_thong_bao_trang_thai_ngay ON thong_bao (trang_thai, ngay_dang DESC);
CREATE INDEX ix_nhat_ky_ban_ghi ON nhat_ky_thay_doi (ten_bang, khoa_ban_ghi, thuc_hien_luc DESC);

-- Tạo mới cấu trúc; chưa có dữ liệu, trigger cập nhật thời gian, phân quyền/RLS hoặc migration dữ liệu.
COMMIT;
