const {dateISO}=require("./thesis-progress.cjs");
const text=v=>String(v??"").trim();
function validateThesisMetadata(record, previous = {}) {
  const keys = [
    "loaiDeTai",
    "soQDGiaoDeTai",
    "soQDChamLV",
    "ngayQDChamLV",
    "mienBaoVe",
    "canCuMienBaoVe",
    "ngayGiaHan",
  ];
  for (const k of keys)
    if (
      record[k] != null &&
      (typeof record[k] !== "string" || record[k].length > 2000)
    )
      return "Thông tin luận văn/đề án không hợp lệ hoặc quá dài.";
  if (record.loaiDeTai && !["Luận văn", "Đề án"].includes(record.loaiDeTai))
    return "Loại đề tài phải là Luận văn hoặc Đề án.";
  if (record.mienBaoVe && !["Có", "Không"].includes(record.mienBaoVe))
    return "Chọn Có hoặc Không cho miễn bảo vệ.";
  if (record.mienBaoVe === "Có" && !text(record.canCuMienBaoVe))
    return "Cần ghi căn cứ chính thức khi miễn bảo vệ.";
  for (const k of ["ngayQDChamLV", "ngayGiaHan"])
    if (
      record[k] &&
      record[k] !== previous[k] &&
      dateISO(record[k]) !== record[k]
    )
      return "Chọn ngày hợp lệ cho quyết định luận văn.";
  if (
    (record.soQDChamLV !== previous.soQDChamLV ||
      record.ngayQDChamLV !== previous.ngayQDChamLV) &&
    (record.soQDChamLV || record.ngayQDChamLV) &&
    (!text(record.soQDChamLV) || !record.ngayQDChamLV)
  )
    return "Nhập đủ số và ngày quyết định chấm luận văn/đề án.";
  return null;
}
module.exports={validateThesisMetadata};
