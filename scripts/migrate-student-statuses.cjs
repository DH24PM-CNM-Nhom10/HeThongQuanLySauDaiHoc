const { readStore, saveStore, studentCode } = require('../shared/system-store.cjs');
const { syncStudentAccountStatus } = require('../shared/account-files.cjs');
const { validateStudentStatus } = require('../shared/student-status.cjs');

function plan(store, effectiveDate) {
  const changes = [];
  for (const row of store.students || []) {
    const raw = String(row.trangThai || row.trang_thai || '').trim().normalize('NFC');
    if (['xóa tên', 'xoá tên'].includes(raw.toLowerCase())) {
      changes.push({ row, before: structuredClone(row), after: { ...row, trangThai: 'Quá hạn', ngayChuyenTrangThai: effectiveDate } });
    } else if (validateStudentStatus(raw)) {
      throw new Error('Có trạng thái ngoài quy tắc chuyển đổi; cần rà soát trước khi ghi.');
    }
  }
  return changes;
}

if (require.main === module) {
  const date = process.argv.find(arg => arg.startsWith('--date='))?.slice(7);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) throw new Error('Cần --date=YYYY-MM-DD.');
  const store = readStore();
  const changes = plan(store, date);
  console.log('Hồ sơ Xóa tên chuyển sang Quá hạn:', changes.length);
  if (process.argv.includes('--apply') && changes.length) {
    // Preserve existing access restrictions before changing enrollment labels.
    syncStudentAccountStatus(store);
    for (const change of changes) {
      Object.assign(change.row, change.after);
      store.studentHistory.push({ action: 'normalize-three-student-statuses', code: studentCode(change.row),
        actor: 'user-request', effectiveDate: date, at: new Date().toISOString(),
        before: change.before, after: structuredClone(change.row) });
    }
    saveStore(store);
    console.log('Đã lưu lịch sử chuyển đổi. Không mở lại tài khoản bị khóa.');
  }
  const counts = {};
  for (const row of store.students) counts[row.trangThai] = (counts[row.trangThai] || 0) + 1;
  console.log(JSON.stringify(counts));
}

module.exports = { plan };
