const kinds = {
  admission: "Hồ sơ nhập học",
  bachelor: "Văn bằng đại học",
  language: "Chứng chỉ ngoại ngữ",
  informatics: "Chứng chỉ tin học",
  evidence: "Minh chứng khác",
};
const statuses = {
  submitted: "Chờ xét duyệt",
  approved: "Đã công nhận",
  rejected: "Từ chối / Cần nộp lại",
  supplement_requested: "Yêu cầu bổ sung",
};
function documentFormKey(row) {
  const id = row.formId || row.formSnapshot?.id;
  return id ? 'form:' + id : 'legacy:' + row.kind;
}
function documentFormGroups(rows, forms = []) {
  const catalog = new Map(forms.map(form => ['form:' + form.id, form]));
  const groups = new Map();
  for (const row of rows.filter(row => !row.deletedAt)) {
    const key = documentFormKey(row);
    if (!groups.has(key)) groups.set(key, {key, name: catalog.get(key)?.name || row.formSnapshot?.name || ('Hồ sơ cũ · ' + (kinds[row.kind] || row.kind)),
      active: catalog.get(key)?.active !== false, total: 0, pending: 0, supplement: 0, processed: 0, students: new Set()});
    const group = groups.get(key);group.total++;group.students.add(row.maHocVien);
    if (row.status === 'submitted') group.pending++;
    else if (row.status === 'supplement_requested') group.supplement++;
    else group.processed++;
  }
  return [...groups.values()].map(({students,...group}) => ({...group,studentCount:students.size})).sort((a,b)=>a.name.localeCompare(b.name,'vi'));
}
function validateDocumentDates(filters = {}) {
  for (const value of [filters.from, filters.to]) {
    if (!value) continue;
    const date = new Date(value + "T00:00:00Z");
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      !Number.isFinite(date.getTime()) ||
      date.toISOString().slice(0, 10) !== value
    )
      return "Chọn ngày bắt đầu và kết thúc hợp lệ.";
  }
  if (filters.from && filters.to && filters.from > filters.to)
    return "Ngày bắt đầu không được sau ngày kết thúc.";
  return null;
}
function documentDate(value) {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Date(date.getTime() + 7 * 3600000).toISOString().slice(0, 10)
    : "";
}
function filterDocuments(rows, filters = {}) {
  const invalid = validateDocumentDates(filters);
  if (invalid) throw new Error(invalid);
  const search = String(filters.search || "")
    .trim()
    .toLocaleLowerCase("vi");
  return rows
    .filter((row) => {
      const date = documentDate(row.createdAt);
      return (
        !row.deletedAt &&
        (!filters.student || row.maHocVien === filters.student) &&
        (!filters.kind || row.kind === filters.kind) &&
        (!filters.form || documentFormKey(row) === filters.form) &&
        (!filters.classCode || row.lop === filters.classCode) &&
        (!filters.cohort || row.khoaHoc === filters.cohort) &&
        (!filters.stage || filters.stage === 'all' ||
          (filters.stage === 'pending' && row.status === 'submitted') ||
          (filters.stage === 'supplement' && row.status === 'supplement_requested') ||
          (filters.stage === 'processed' && ['approved','rejected'].includes(row.status))) &&
        (!filters.status || row.status === filters.status) &&
        (!filters.from || (date && date >= filters.from)) &&
        (!filters.to || (date && date <= filters.to)) &&
        (!search ||
          `${row.maHocVien} ${row.hoTen} ${row.title} ${row.serial || ""}`
            .toLocaleLowerCase("vi")
            .includes(search))
      );
    })
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}
module.exports = {
  kinds,
  statuses,
  documentFormKey,
  documentFormGroups,
  documentDate,
  validateDocumentDates,
  filterDocuments,
};
