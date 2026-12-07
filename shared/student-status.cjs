const STUDENT_STATUSES = Object.freeze([
  Object.freeze({ key: "studying", label: "Đang học" }),
  Object.freeze({ key: "graduated", label: "Đã tốt nghiệp" }),
  Object.freeze({ key: "overdue", label: "Quá hạn" }),
]);
const normalize = value => String(value ?? "").trim().normalize("NFC");
function studentStatus(row) {
  const value = normalize(row.trangThai || row.trang_thai || row.TRANG_THAI || row.status).toLowerCase();
  const states = { "đang học": "studying", "đã tốt nghiệp": "graduated", "tốt nghiệp": "graduated", "quá hạn": "overdue", "quá thời hạn": "overdue" };
  if (Object.hasOwn(states, value)) return states[value];
  if (!value && String(row.category || "").toUpperCase() === "GRADUATED") return "graduated";
  // Unknown historical input is not a fourth selectable enrollment status.
  return "other";
}
function validateStudentStatus(value) {
  return STUDENT_STATUSES.some(status => status.label === value) ? null : "Trạng thái học viên chỉ gồm Đang học, Đã tốt nghiệp và Quá hạn.";
}
module.exports = { STUDENT_STATUSES, studentStatus, validateStudentStatus };
