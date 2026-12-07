const { dateISO } = require("./thesis-progress.cjs");
const { isMasterStudent } = require("./masters-scope.cjs");
const RULE = "fixed-days-730-1460-v1";
function trainingDeadlines(admission) {
  const start = dateISO(admission);
  if (!start) return null;
  const add = (days) =>
    new Date(Date.parse(start + "T00:00:00Z") + days * 86400000)
      .toISOString()
      .slice(0, 10);
  return { ngayDuKienTotNghiep: add(365 * 2), ngayHetHan: add(365 * 4) };
}
function withTrainingDeadlines(record) {
  if (!isMasterStudent(record)) return record;
  const deadlines = trainingDeadlines(
    record.ngayNhapHoc || record.ngay_nhap_hoc || record.NGAY_NHAP_HOC,
  );
  if (!deadlines) return record;
  const old = {};
  if (record.trainingDeadlineRule !== RULE)
    for (const key of ["ngayDuKienTotNghiep", "ngayHetHan", "thoiGianDaoTao"]) {
      if (
        record[key] &&
        String(record[key]) !==
          String(key === "thoiGianDaoTao" ? 24 : deadlines[key])
      )
        old[key] = record[key];
    }
  return {
    ...record,
    ...(Object.keys(old).length && !record.thoiHanTruocTinhTuDong
      ? { thoiHanTruocTinhTuDong: old }
      : {}),
    ...deadlines,
    thoiGianDaoTao: "24",
    trainingDeadlineRule: RULE,
  };
}
module.exports = { trainingDeadlines, withTrainingDeadlines };
