/* Run from api/: node scripts/seed-teacher-accounts.cjs [--demo] */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const apiRoot = path.resolve(__dirname, '..');
const { nextTeacherUsername } = require(path.resolve(apiRoot, '../shared/teacher-account-username.cjs'));
const {
  teacherInitialPassword,
  readAccounts,
} = require(path.resolve(apiRoot, '../shared/account-files.cjs'));
const accountsPath = path.join(apiRoot, '.teacher-accounts.local.json');
const uiDbPath = path.resolve(apiRoot, '../UI/db.json');
const apiDbPath = path.join(apiRoot, 'db.json');
const isDemo = process.argv.includes('--demo');
if (isDemo && process.env.NODE_ENV === 'production') {
  console.error('Không được tạo mật khẩu demo trong môi trường production');
  process.exit(1);
}
const readJson = (file) => fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
const uiStore = readJson(uiDbPath);
const apiStore = readJson(apiDbPath);
const teachers = uiStore.teachers?.length ? uiStore.teachers : apiStore.teachers;
if (!Array.isArray(teachers) || teachers.length === 0) {
  console.error('Không tìm thấy giảng viên. Hãy kiểm tra UI/db.json hoặc api/db.json');
  process.exit(1);
}
const old = fs.existsSync(accountsPath) ? readJson(accountsPath) : [];
if (!Array.isArray(old)) throw new Error('File tài khoản giảng viên không đúng định dạng');
const accounts = [...old];
const used = new Set(accounts.map((a) => String(a.username).toLowerCase()));
for (const role of ['admin', 'student', 'training_office'])
  for (const account of readAccounts(role))
    if (account.username) used.add(String(account.username).toLowerCase());
const knownIds = new Set(accounts.map((a) => String(a.teacherId)));
let created = 0;
let skippedWithoutCode = 0;
for (const teacher of teachers) {
  if (!teacher || !teacher.hoten) continue;
  const teacherId = String(teacher.shcc || teacher.id || '').trim();
  if (!teacherId) {
    skippedWithoutCode++;
    continue;
  }
  if (knownIds.has(teacherId)) continue;
  const username = String(teacher.email || '').trim().toLowerCase() ||
    nextTeacherUsername(teacher.hoten, used);
  if (!username) continue;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(username) || used.has(username)) continue;
  const password = teacherInitialPassword(teacher.hoten);
  if (!password) continue;
  const salt = crypto.randomBytes(16);
  const passwordHash = `scrypt$${salt.toString('hex')}$${crypto.scryptSync(password, salt, 64).toString('hex')}`;
  accounts.push({
    teacherId,
    hoTen: teacher.hoten,
    shcc: String(teacher.shcc || ''),
    username,
    passwordHash,
    mustChangePassword: true,
    sessionVersion: 0,
    active: true,
  });
  used.add(username);
  knownIds.add(teacherId);
  created++;
}
if (created) {
  fs.writeFileSync(accountsPath, JSON.stringify(accounts, null, 2), { mode: 0o600 });
}
console.log(`Giảng viên nguồn: ${teachers.length}; tài khoản đã có: ${old.length}; tạo mới: ${created}; tổng: ${accounts.length}`);
if (created) console.log('Tài khoản mới dùng họ tên bỏ dấu làm mật khẩu khởi tạo và phải đổi ở lần đăng nhập đầu.');
if (skippedWithoutCode) console.log(`Bỏ qua ${skippedWithoutCode} giảng viên không có mã giảng viên.`);
if (!created) console.log('Không tạo lại mật khẩu của tài khoản đã tồn tại.');
if (isDemo) console.warn('CẢNH BÁO: chế độ --demo dùng mật khẩu dễ đoán, chỉ chạy cục bộ với dữ liệu giả lập.');
console.log('Không được commit file .teacher-accounts.local.json.');
