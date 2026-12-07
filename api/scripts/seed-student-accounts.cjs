// Dry run by default. --apply creates missing accounts without resetting old ones.
const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto');
const {
  readStore,
  projectRoot,
  studentCode,
} = require('../../shared/system-store.cjs');
const { isMasterStudent } = require('../../shared/masters-scope.cjs');
const {
  readAccounts,
  mutateAccounts,
  hashPassword,
  teacherInitialPassword,
} = require('../../shared/account-files.cjs');
const norm = (v) =>
  String(v ?? '')
    .trim()
    .toLowerCase();
function plan(students, accounts, otherAccounts = []) {
  const seenCodes = new Set(),
    seenNames = new Map(),
    existing = new Map();
  for (const row of accounts) {
    const code = String(row.maHocVien || '')
      .trim()
      .toUpperCase();
    if (!code || existing.has(code))
      throw new Error(
        'Mã tài khoản học viên cũ thiếu hoặc trùng. Chưa thay đổi dữ liệu.',
      );
    existing.set(code, row);
    if (row.username) seenNames.set(norm(row.username), code);
  }
  for (const row of otherAccounts)
    if (row.username) seenNames.set(norm(row.username), 'OTHER_ROLE');
  const additions = [];
  let skipped = 0,
    kept = 0;
  for (const row of students) {
    if (!isMasterStudent(row)) {
      skipped++;
      continue;
    }
    const code = studentCode(row);
    if (
      !code ||
      !String(row.hoTen || row.ho_ten || row.HO_TEN || '').trim() ||
      seenCodes.has(code)
    )
      throw new Error(
        'Hồ sơ học viên thiếu mã/họ tên hoặc mã bị trùng. Chưa thay đổi dữ liệu.',
      );
    seenCodes.add(code);
    const username = norm(
      row.email || row.Email || code + '@student.agu.edu.vn',
    );
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(username) || username.length > 200)
      throw new Error('Email học viên không hợp lệ. Chưa thay đổi dữ liệu.');
    if (seenNames.has(username) && seenNames.get(username) !== code)
      throw new Error('Email trùng tài khoản khác. Chưa thay đổi dữ liệu.');
    seenNames.set(username, code);
    if (existing.has(code)) {
      kept++;
      continue;
    }
    additions.push({ maHocVien: code, username });
  }
  return { additions, total: seenCodes.size, kept, skipped };
}
function run(apply = false) {
  const root = projectRoot(),
    dataFile = path.join(root, 'UI/db.json');
  const fingerprint = () =>
    crypto.createHash('sha256').update(fs.readFileSync(dataFile)).digest('hex');
  const original = fingerprint(),
    students = readStore().students;
  const others = [
    ...readAccounts('admin'),
    ...readAccounts('teacher'),
    ...readAccounts('training_office'),
  ];
  const result = plan(students, readAccounts('student'), others);
  const summary = {
    mode: apply ? 'apply' : 'preview',
    eligibleStudents: result.total,
    existingAccountsPreserved: result.kept,
    newAccounts: result.additions.length,
    historicalOutsideScope: result.skipped,
  };
  if (!apply || !result.additions.length) return summary;
  let backup;
  mutateAccounts('student', (rows) => {
    if (fingerprint() !== original)
      throw new Error('Hồ sơ học viên đã thay đổi. Hãy chạy lại.');
    const fresh = plan(students, rows, [
      ...readAccounts('admin'),
      ...readAccounts('teacher'),
      ...readAccounts('training_office'),
    ]);
    const directory = path.join(root, 'api/.student-auth-backups');
    fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
    backup = path.join(
      directory,
      'accounts-before-bulk-' +
        new Date().toISOString().replace(/[:.]/g, '-') +
        '-' +
        crypto.randomUUID() +
        '.json',
    );
    fs.writeFileSync(backup, JSON.stringify(rows, null, 2) + '\n', {
      flag: 'wx',
      mode: 0o600,
    });
    const now = new Date().toISOString();
    for (const row of fresh.additions) {
      const profile = students.find(
        (student) => studentCode(student) === row.maHocVien,
      );
      const name = String(
        profile?.hoTen || profile?.ho_ten || profile?.HO_TEN || '',
      ).trim();
      if (!name)
        throw new Error('Không tìm thấy họ tên để tạo mật khẩu ban đầu.');
      rows.push({
        maHocVien: row.maHocVien,
        username: row.username,
        passwordHash: hashPassword(teacherInitialPassword(name)),
        active: true,
        mustChangePassword: true,
        revision: 0,
        sessionVersion: 0,
        createdAt: now,
        updatedAt: now,
        createdBy: 'bulk-student-provisioning',
        updatedBy: 'bulk-student-provisioning',
        managementHistory: [
          { action: 'create', actor: 'bulk-student-provisioning', at: now },
        ],
      });
    }
    if (fingerprint() !== original)
      throw new Error(
        'Hồ sơ thay đổi trong lúc cấp tài khoản. Chưa lưu tài khoản mới.',
      );
    summary.newAccounts = fresh.additions.length;
    summary.existingAccountsPreserved = fresh.kept;
  });
  const final = readAccounts('student');
  if (
    result.additions.some(
      (row) =>
        !final.some(
          (a) =>
            a.maHocVien === row.maHocVien &&
            a.username === row.username &&
            a.active,
        ),
    )
  )
    throw new Error(
      'Cần kiểm tra lại kết quả cấp tài khoản. Bản sao lưu được giữ trong api/.student-auth-backups.',
    );
  summary.totalStudentAccounts = final.length;
  summary.backup = path.relative(root, backup);
  return summary;
}
module.exports = { plan, run };
if (require.main === module) {
  try {
    if (process.argv.slice(2).some((a) => a !== '--apply'))
      throw new Error('Chỉ hỗ trợ --apply. Không truyền tham số để xem trước.');
    console.log(JSON.stringify(run(process.argv.includes('--apply')), null, 2));
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
