const {isMasterStudent}=require("./masters-scope.cjs");
const {studentCode}=require("./system-store.cjs");
const {studentCohort}=require("./student-profile.cjs");
const {filterDocuments}=require("./student-documents.cjs");
function managedDocuments(store, filters = {}) {
  const students = new Map((store.students || []).filter(isMasterStudent).map(student => [studentCode(student),student]));
  return filterDocuments(
    (store.studentDocuments || []).filter((row) => students.has(String(row.maHocVien))).map(row => {
      const student = students.get(String(row.maHocVien)) || {};
      return {...row, lop: row.lop ?? student.lop ?? '', tenNganh: row.tenNganh ?? student.tenNganh ?? '', khoaHoc: row.khoaHoc ?? studentCohort(student)};
    }),
    filters,
  );
}
module.exports={managedDocuments};
