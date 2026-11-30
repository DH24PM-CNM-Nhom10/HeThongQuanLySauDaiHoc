const aliases = {
  shcc: ["ma_giang_vien", "magiangvien", "maGV", "id"],
  hoten: ["hoTen", "ho_ten", "name", "ten_giang_vien"],
  gioitinh: ["gioiTinh", "gioi_tinh"],
  t_dvi: ["donVi", "don_vi", "khoa", "bomon"],
  t_tdcmon: ["hocVi", "hoc_vi", "trinhDo"],
  t_hham: ["hocHam", "hoc_ham"],
  t_cmdtao: ["chuyenMon", "chuyen_mon", "chuyenNganh"],
  email: ["thu_dientu"],
  ngaySinh: ["NgayThangNamSinh", "ngay_sinh"],
  donViCapTren: ["dvi.ten"],
  maNgach: ["ma_ngach"],
  tenNgach: ["ten_ngach"],
  quocGiaDaoTao: ["ten_qg"],
  maPhanLoaiTT74: [],
  linhVuc: ["Lĩnh vực"],
  nhomNganh: ["Nhóm ngành"],
  nganh: ["Ngành"],
  nganhThamGiaGiangDay: ["Ngành tham gia giảng dạy"],
  sdt: ["soDienThoai", "so_dien_thoai", "dienThoai"],
};
function normalizeTeacher(record, keys = Object.keys(aliases)) {
  return Object.fromEntries(
    keys.map((key) => {
      const v = [key, ...(aliases[key] || [])]
        .map((k) => record[k])
        .find((v) => v !== null && v !== undefined && String(v).trim() !== "");
      let value = String(v ?? "").trim();
      if (key === "ngaySinh" && /^\d{5}(?:\.\d+)?$/.test(value))
        value = new Date((Math.floor(Number(value)) - 25569) * 86400000)
          .toISOString()
          .slice(0, 10);
      return [key, value];
    }),
  );
}
module.exports = { normalizeTeacher };
