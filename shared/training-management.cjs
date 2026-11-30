const { normalizeTeacher } = require("./teacher-profile.cjs");
const { dateISO } = require("./thesis-progress.cjs");
const text = (v) => String(v ?? "").trim();
function fail(message, status = 400) {
  const e = new Error(message);
  e.status = status;
  throw e;
}
function classify(store, input, remove = false) {
  const code = text(input.code),
    old = store.classifications.find((r) => r.code === code);
  if (!/^\d{2}(?:\d{2}){0,2}$/.test(code))
    fail("Mã phân loại gồm 2, 4 hoặc 6 chữ số.");
  if (old && input.revision !== old.revision)
    fail("Danh mục đã thay đổi. Hãy tải lại.", 409);
  if (!old && input.revision != null) fail("Không tìm thấy danh mục.", 404);
  if (remove) {
    if (!old) fail("Không tìm thấy danh mục.", 404);
    if (
      store.classifications.some((r) => r.parentCode === code) ||
      (store.teachers || []).some((t) => t.maPhanLoaiTT74 === code)
    )
      fail("Danh mục đang có mục con hoặc hồ sơ liên kết.", 409);
    store.classifications = store.classifications.filter((r) => r !== old);
    return old;
  }
  const name = text(input.name),
    parentCode = text(input.parentCode),
    kind = { 2: "field", 4: "group", 6: "major" }[code.length];
  if (!name || name.length > 255) fail("Nhập tên phân loại, tối đa 255 ký tự.");
  if (
    code.length === 2
      ? !!parentCode
      : parentCode !== code.slice(0, -2) ||
        !store.classifications.some((r) => r.code === parentCode)
  )
    fail("Chọn đúng phân loại cha của mã này.");
  const row = {
    code,
    name,
    parentCode,
    kind,
    revision: (old?.revision ?? -1) + 1,
  };
  if (old) store.classifications[store.classifications.indexOf(old)] = row;
  else store.classifications.push(row);
  return row;
}
const admissionFields = [
  "annualTarget",
  "target1",
  "admitted1",
  "enrolled1",
  "target2",
  "admitted2",
  "enrolled2",
  "existingLearners",
];
function admissionSummary(r) {
  const admitted = r.admitted1 + r.admitted2,
    enrolled = r.enrolled1 + r.enrolled2,
    scale = r.existingLearners + enrolled;
  return {
    ...r,
    admitted,
    enrolled,
    rate1: r.target1 ? r.enrolled1 / r.target1 : null,
    rate2: r.target2 ? r.enrolled2 / r.target2 : null,
    rate: r.annualTarget ? enrolled / r.annualTarget : null,
    scale,
    remaining: r.capacity == null ? null : r.capacity - scale,
  };
}
function saveAdmission(store, input) {
  const year = text(input.year),
    majorCode = text(input.majorCode);
  if (!/^(19|20)\d{2}$/.test(year)) fail("Năm tuyển sinh không hợp lệ.");
  const major = store.catalogs.find(
    (r) =>
      r.kind === "major" && r.code === majorCode && !/^9\d{6}$/.test(r.code),
  );
  if (!major) fail("Chọn ngành thạc sĩ có trong danh mục.");
  const id = year + ":" + majorCode,
    old = store.admissionPlans.find((r) => r.id === id);
  if (old && input.revision !== old.revision)
    fail("Kế hoạch đã tồn tại hoặc đã thay đổi. Hãy tải lại.", 409);
  if (!old && input.revision != null) fail("Không tìm thấy kế hoạch.", 404);
  const row = {
    id,
    year,
    majorCode,
    majorName: major.name,
    revision: (old?.revision ?? -1) + 1,
  };
  for (const k of [...admissionFields, "capacity"]) {
    const v = input[k];
    if (k === "capacity" && (v == null || v === "")) {
      row[k] = null;
      continue;
    }
    if (
      !["number", "string"].includes(typeof v) ||
      !/^\d+$/.test(String(v)) ||
      !Number.isSafeInteger(Number(v)) ||
      Number(v) > 10000000
    )
      fail("Số lượng phải là số nguyên không âm, tối đa 10.000.000.");
    row[k] = Number(v);
  }
  for (const round of [1, 2])
    if (row["enrolled" + round] > row["admitted" + round])
      fail("Số nhập học không được vượt số trúng tuyển cùng đợt.");
  row.note = text(input.note);
  if (row.note.length > 2000) fail("Ghi chú tối đa 2.000 ký tự.");
  if (old) store.admissionPlans[store.admissionPlans.indexOf(old)] = row;
  else store.admissionPlans.push(row);
  return row;
}
function workforce(teachers, unit = "") {
  const rows = teachers
    .map((t) => normalizeTeacher(t))
    .filter((t) => !unit || t.t_dvi === unit);
  const categories = [
    ["Học hàm", "t_hham"],
    ["Học vị", "t_tdcmon"],
    ["Đơn vị", "t_dvi"],
    ["Phân loại TT74", "maPhanLoaiTT74"],
    ["Ngành tham gia giảng dạy", "nganhThamGiaGiangDay"],
  ];
  const groups = [];
  for (const [category, key] of categories) {
    const counts = new Map();
    for (const row of rows) {
      const values =
        key === "nganhThamGiaGiangDay"
          ? [...new Set(row[key].split(";").filter(Boolean))]
          : [row[key]];
      for (const value of values.length ? values : [""])
        counts.set(
          value || "Chưa cập nhật",
          (counts.get(value || "Chưa cập nhật") || 0) + 1,
        );
    }
    for (const [label, count] of counts)
      groups.push({
        category,
        label,
        count,
        rate: rows.length ? count / rows.length : 0,
      });
  }
  return {
    total: rows.length,
    units: [
      ...new Set(
        teachers.map((t) => normalizeTeacher(t).t_dvi).filter(Boolean),
      ),
    ].sort(),
    groups,
  };
}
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
module.exports = {
  classify,
  saveAdmission,
  admissionSummary,
  workforce,
  validateThesisMetadata,
};
