import { validateStudentStatus } from "../../shared/student-status.cjs";
import { trainingDeadlines } from "../../shared/training-deadlines.cjs";
import { validateThesisMetadata } from "../../shared/training-management.cjs";
import type { CatalogEntry } from "../../shared/system-store.cjs";
import { validateContact } from "../../shared/student-profile.cjs";

export function validateStudentRecord(
  record: Record<string, any>,
  catalogs: CatalogEntry[],
  teachers: Record<string, any>[],
  previous: Record<string, any> = {},
) {
  const statusError = validateStudentStatus(record.trangThai);
  if (statusError) return statusError;
  const admissionChanged =
    String(record.ngayNhapHoc || "") !== String(previous.ngayNhapHoc || "");
  const deadlines = trainingDeadlines(record.ngayNhapHoc);
  if (admissionChanged && !deadlines)
    return "Ngày nhập học phải là ngày đầy đủ và hợp lệ để tính thời hạn đào tạo.";
  if (deadlines) {
    for (const key of ["ngayDuKienTotNghiep", "ngayHetHan"] as const) {
      if (record[key] && record[key] !== deadlines[key])
        return "Thời hạn đào tạo được tính tự động từ ngày nhập học, không chỉnh sửa thủ công.";
    }
  }
  const thesisError = validateThesisMetadata(record, previous);
  if (thesisError) return thesisError;
  const addedFields = [
    "danToc",
    "namTuyenSinh",
    "ngayChuyenTrangThai",
    "soQDTN",
    "ngayQDTN",
    "loaiTotNghiep",
    "trangThaiCDRTA",
    "chuanDauRaTA",
    "ngayCongNhanCDRTA",
    "soQDCongNhanCDRTA",
    "ghiChuCDRTA",
  ];
  for (const key of addedFields) {
    if (
      record[key] != null &&
      (typeof record[key] !== "string" ||
        record[key].length > (key === "ghiChuCDRTA" ? 2000 : 255))
    )
      return "Thông tin hồ sơ bổ sung không hợp lệ hoặc quá dài.";
  }
  const text = (key: string) => String(record[key] ?? "").trim();
  const changed = (keys: string[]) =>
    keys.some((key) => text(key) !== String(previous[key] ?? "").trim());
  if (
    text("namTuyenSinh") &&
    (!/^\d{4}$/.test(text("namTuyenSinh")) || +text("namTuyenSinh") < 1900)
  )
    return "Năm tuyển sinh phải gồm 4 chữ số, từ 1900 trở đi.";
  if (
    previous.trangThai &&
    changed(["trangThai"]) &&
    !text("ngayChuyenTrangThai")
  )
    return "Chọn ngày hiệu lực khi thay đổi trạng thái học.";
  if (
    changed(["soQDTN", "ngayQDTN"]) &&
    (text("soQDTN") || text("ngayQDTN")) &&
    (!text("soQDTN") || !text("ngayQDTN"))
  )
    return "Nhập đầy đủ số và ngày quyết định tốt nghiệp.";
  if (
    text("trangThaiCDRTA") &&
    !["Chưa công nhận", "Đã công nhận"].includes(text("trangThaiCDRTA"))
  )
    return "Trạng thái công nhận ngoại ngữ không hợp lệ.";
  if (
    text("trangThaiCDRTA") === "Đã công nhận" &&
    (!text("chuanDauRaTA") || !text("ngayCongNhanCDRTA"))
  )
    return "Khi công nhận chuẩn ngoại ngữ, cần nhập chuẩn được công nhận và ngày công nhận.";
  if (text("ngayCongNhanCDRTA") && text("trangThaiCDRTA") !== "Đã công nhận")
    return "Chỉ ghi ngày công nhận khi trạng thái là Đã công nhận.";
  const contactError = validateContact(record, previous);
  if (contactError) return contactError;
  if (
    record.thoiGianDaoTao &&
    (!/^\d+$/.test(String(record.thoiGianDaoTao)) ||
      Number(record.thoiGianDaoTao) < 1 ||
      Number(record.thoiGianDaoTao) > 600)
  )
    return "Thời gian đào tạo phải là số tháng từ 1 đến 600.";
  if (
    !catalogs.some(
      (row) =>
        row.kind === "class" &&
        row.code === record.lop &&
        row.majorCode === record.maNganh,
    )
  ) {
    return "Lớp và mã ngành không khớp danh mục.";
  }
  const major = catalogs.find(
    (row) => row.kind === "major" && row.code === record.maNganh,
  );
  if (!major || major.name !== record.tenNganh)
    return "Tên ngành không khớp mã ngành.";
  for (const [field, kind] of [
    ["loaiChuongTrinh", "program"],
    ["trinhDo", "level"],
    ["khoaHoc", "cohort"],
    ["hinhThucDaoTao", "study_mode"],
  ]) {
    if (
      record[field] &&
      !catalogs.some((row) => row.kind === kind && row.code === record[field])
    )
      return "Loại chương trình hoặc trình độ không có trong danh mục.";
  }
  if (record.gioiTinh && !["Nam", "Nữ"].includes(record.gioiTinh))
    return "Giới tính phải là Nam hoặc Nữ.";
  const advisorNames = new Set(
    teachers.map((row) => String(row.hoten || row.hoTen || row.ho_ten || "")),
  );
  for (const field of ["gvHuongDan1", "gvHuongDan2"]) {
    if (record[field] && !advisorNames.has(record[field]))
      return "Giảng viên hướng dẫn không có trong danh mục.";
  }
  if (record.gvHuongDan1 && record.gvHuongDan1 === record.gvHuongDan2)
    return "Hai giảng viên hướng dẫn phải khác nhau.";
  for (const field of [
    "ngayNhapHoc",
    "ngaySinh",
    "ngayQD",
    "ngayBaoVe",
    "ngayTotNghiep",
    "ngayDuKienTotNghiep",
    "ngayHetHan",
    "ngayChuyenTrangThai",
    "ngayQDTN",
    "ngayCongNhanCDRTA",
  ]) {
    const value = String(record[field] ?? "").trim();
    if (!value || value === String(previous[field] ?? "").trim()) continue;
    const date = new Date(value + "T00:00:00Z");
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      !Number.isFinite(date.getTime()) ||
      date.toISOString().slice(0, 10) !== value
    )
      return "Hãy chọn ngày hợp lệ từ lịch.";
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(record.ngayNhapHoc || "")) {
    for (const field of [
      "ngayDuKienTotNghiep",
      "ngayHetHan",
      "ngayChuyenTrangThai",
      "ngayTotNghiep",
      "ngayQDTN",
    ])
      if (
        /^\d{4}-\d{2}-\d{2}$/.test(record[field] || "") &&
        record[field] < record.ngayNhapHoc
      )
        return "Thời hạn đào tạo không được trước ngày nhập học.";
    if (
      record.ngaySinh &&
      /^\d{4}-\d{2}-\d{2}$/.test(record.ngaySinh) &&
      record.ngaySinh >= record.ngayNhapHoc
    )
      return "Ngày sinh phải trước ngày nhập học.";
  }
  return null;
}
