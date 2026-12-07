export type StudentPageMode = "students" | "graduation" | "language";
type Field = { key: string; label: string };
const graduation = ["ngayTotNghiep", "soQDTN", "ngayQDTN", "loaiTotNghiep"];
const language = [
  "trangThaiCDRTA",
  "chuanDauRaTA",
  "ngayCongNhanCDRTA",
  "soQDCongNhanCDRTA",
  "ghiChuCDRTA",
];
const thesis = [
  "loaiDeTai",
  "soQDGiaoDeTai",
  "soQDChamLV",
  "ngayQDChamLV",
  "ngayGiaHan",
  "mienBaoVe",
  "canCuMienBaoVe",
  "tenLuanVan",
  "gvHuongDan1",
  "gvHuongDan2",
  "ngayQD",
  "trangThaiLv",
  "ngayBaoVe",
];
const identity = ["maHocVien", "hoTen", "lop", "tenNganh", "khoaHoc"];

export function studentPageScope(mode: StudentPageMode, fields: Field[]) {
  const editFields = fields.filter(({ key }) =>
    mode === "students"
      ? ![...graduation, ...language, ...thesis].includes(key)
      : mode === "graduation"
        ? [...graduation, "trangThai", "ngayChuyenTrangThai"].includes(key)
        : language.includes(key),
  );
  const detailFields =
    mode === "students"
      ? editFields
      : fields.filter(
          (field) =>
            identity.includes(field.key) ||
            editFields.some((item) => item.key === field.key),
        );
  return {
    editFields,
    detailFields,
    editLabel:
      mode === "graduation"
        ? "Cập nhật tốt nghiệp"
        : mode === "language"
          ? "Cập nhật ngoại ngữ"
          : "Sửa hồ sơ",
    detailLabel:
      mode === "graduation"
        ? "Thông tin tốt nghiệp"
        : mode === "language"
          ? "Kết quả ngoại ngữ"
          : "Hồ sơ học viên",
    filename:
      mode === "graduation"
        ? "danh_sach_tot_nghiep.xlsx"
        : mode === "language"
          ? "chuan_dau_ra_ngoai_ngu.xlsx"
          : "ho_so_hoc_vien.xlsx",
  };
}

export function studentPageValues(
  mode: StudentPageMode,
  fields: Field[],
  values: Record<string, string>,
) {
  const allowed = new Set(
    studentPageScope(mode, fields).editFields.map((field) => field.key),
  );
  return Object.fromEntries(
    Object.entries(values).filter(([key]) => allowed.has(key)),
  );
}
