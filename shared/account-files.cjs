const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { projectRoot } = require("./system-store.cjs");
const files = {
  admin: ".admin-accounts.local.json",
  student: ".student-accounts.local.json",
  teacher: ".teacher-accounts.local.json",
  training_office: ".training-office-account.local.json",
  exam_office: ".exam-office-account.local.json",
};
const snapshots = new WeakMap();
const officeDefault = {
  role: "training_office",
  username: "phongdaotao@agu.edu.vn",
  displayName: "Phòng Đào tạo",
  passwordHash:
    "scrypt$00112233445566778899aabbccddeeff$8e4eb4f77584df2bc9135e795dba0225cdf71917c43be53d739f71de52f60bf583e44cc831d66e5b89e041ffa7ed5d118ca1827ad05a865da5621560023d83e6",
  active: true,
};
const examDefault = {
  role: "exam_office",
  username: "khaothi@agu.edu.vn",
  displayName: "Phòng Khảo thí và Đảm bảo chất lượng",
  passwordHash:
    "scrypt$ffeeddccbbaa99887766554433221100$4655b06a12934c74310ba2562c947a52dea017788d97556526c4111f8202080a7647fde13a34aa96466c0fa1cede2d34b76cab73e37a845eb3c56600e8409ef2",
  active: true,
};
const defaults = { training_office: officeDefault, exam_office: examDefault };
function file(role) {
  if (!files[role]) throw new Error("Loại tài khoản không hợp lệ.");
  return path.join(projectRoot(), "api", files[role]);
}
function raw(role) {
  const target = file(role);
  return fs.existsSync(target) ? fs.readFileSync(target, "utf8") : null;
}
function readAccounts(role) {
  const source = raw(role);
  let rows =
    source === null
      ? defaults[role] && process.env.NODE_ENV !== "production"
        ? [{ ...defaults[role] }]
        : []
      : JSON.parse(source.replace(/^\uFEFF/, ""));
  if (role === "training_office" && rows && !Array.isArray(rows)) rows = [rows];
  if (
    !Array.isArray(rows) ||
    rows.some((r) => !r || typeof r !== "object" || Array.isArray(r))
  )
    throw new Error("Kho tài khoản không đúng định dạng.");
  snapshots.set(rows, source);
  return rows;
}
let lockDepth = 0;
function locked(operation) {
  if (lockDepth) return operation();
  const folder = path.join(projectRoot(), "api");
  fs.mkdirSync(folder, { recursive: true });
  const lock = path.join(folder, ".accounts-write.lock");
  try {
    fs.mkdirSync(lock);
  } catch {
    const e = new Error("Tài khoản đang được cập nhật. Hãy thử lại.");
    e.code = "ACCOUNT_CONFLICT";
    throw e;
  }
  try {
    lockDepth++;
    return operation();
  } finally {
    lockDepth--;
    fs.rmdirSync(lock);
  }
}
function commit(role, rows) {
  if (!snapshots.has(rows) || snapshots.get(rows) !== raw(role)) {
    const e = new Error("Tài khoản đã thay đổi. Hãy tải lại.");
    e.code = "ACCOUNT_CONFLICT";
    throw e;
  }
  const target = file(role),
    temporary = target + "." + crypto.randomUUID() + ".tmp",
    source = JSON.stringify(rows, null, 2) + "\n";
  try {
    fs.writeFileSync(temporary, source, { mode: 0o600, flag: "wx" });
    fs.renameSync(temporary, target);
    snapshots.set(rows, source);
  } finally {
    if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
  }
}
function writeAccounts(role, rows) {
  return locked(() => commit(role, rows));
}
function mutateAccounts(role, operation) {
  return locked(() => {
    const rows = readAccounts(role),
      result = operation(rows);
    commit(role, rows);
    return result;
  });
}
function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  return `scrypt$${salt.toString("hex")}$${crypto.scryptSync(password, salt, 64).toString("hex")}`;
}
function teacherInitialPassword(name) {
  return String(name ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}
function studentAccountBlocked(profile) {
  const legacy = String(profile.trangThai || profile.trang_thai || "").trim().normalize("NFC").toLowerCase();
  return require("./student-status.cjs").studentStatus(profile) === "graduated" ||
    ["thôi học", "bỏ học", "xóa tên", "xoá tên"].includes(legacy);
}
// Keep account and profile writes together; never automatically reopen an account.
function syncStudentAccountStatus(store, saveProfile = () => {}) {
  if (!fs.existsSync(file("student"))) return saveProfile();
  return locked(() => {
    const rows = readAccounts("student");
    const before = JSON.parse(JSON.stringify(rows));
    const blocked = new Set((store.students || []).filter(studentAccountBlocked).map(p => String(p.maHocVien || p.ma_hoc_vien || p.MA_HOC_VIEN || "").trim().toLowerCase()));
    let changed = false;
    for (const row of rows) {
      if (row.active && blocked.has(String(row.maHocVien).trim().toLowerCase())) {
        row.active = false;
        row.sessionVersion = (row.sessionVersion || 0) + 1;
        row.revision = (row.revision || 0) + 1;
        row.updatedAt = new Date().toISOString();
        row.updatedBy = "student-status";
        row.managementHistory = [...(row.managementHistory || []), {action:"auto-lock-student-status", actor:"system", at:row.updatedAt}];
        changed = true;
      }
    }
    if (changed) commit("student", rows);
    try { return saveProfile(); }
    catch (error) {
      if (changed) { rows.splice(0, rows.length, ...before); commit("student", rows); }
      throw error;
    }
  });
}
// Account writes remain locked until the profile is saved or the account is rolled back.
function provisionProfileAccount(role, profile, store, actor, saveProfile) {
  if (!["student", "teacher"].includes(role))
    throw new Error("Loại tài khoản không hợp lệ.");
  const norm = (v) =>
    String(v ?? "")
      .trim()
      .toLowerCase();
  const email = norm(profile.email),
    code = String(
      (role === "student" ? profile.maHocVien : profile.shcc) ?? "",
    ).trim();
  const name = String(
    role === "student"
      ? profile.hoTen || profile.ho_ten || profile.HO_TEN
      : profile.hoten || profile.hoTen,
  ).trim();
  const password = teacherInitialPassword(name);
  if (
    !/^[a-z0-9][a-z0-9._+@-]{2,199}$/.test(email) ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  )
    throw new Error("Cần email hợp lệ để tự động tạo tài khoản.");
  if (!code || !password || password.length > 200)
    throw new Error("Mã hoặc họ tên không hợp lệ để tạo mật khẩu mặc định.");
  const reserved = [
    process.env.AGU_ADMIN_USERNAME,
    process.env.AGU_DEMO_ADMIN_USERNAME,
    "admin",
    "admin@agu.edu.vn",
    "admin@student.agu.edu.vn",
  ].map(norm);
  if (reserved.includes(email))
    throw new Error("Email trùng tài khoản quản trị.");
  return locked(() => {
    const rows = readAccounts(role);
    for (const group of ["admin", "student", "teacher", "training_office", "exam_office"]) {
      if (
        readAccounts(group).some(
          (a) =>
            norm(a.username) === email ||
            (group === role &&
              norm(role === "student" ? a.maHocVien : a.teacherId) ===
                norm(code)),
        )
      )
        throw new Error(
          "Email hoặc hồ sơ đã có tài khoản. Không tự ghi đè tài khoản cũ.",
        );
    }
    for (const group of ["students", "teachers"]) {
      if (
        (store[group] || []).some((p) => {
          const own =
            (group === "students" ? "student" : "teacher") === role &&
            norm(group === "students" ? p.maHocVien : p.shcc) === norm(code);
          return (
            !own &&
            [
              norm(p.email),
              ...(group === "students"
                ? [
                    norm(p.maHocVien) + "@agu.edu.vn",
                    norm(p.maHocVien) + "@student.agu.edu.vn",
                  ]
                : []),
            ].includes(email)
          );
        })
      )
        throw new Error("Email đã thuộc hồ sơ khác.");
    }
    const now = new Date().toISOString();
    const row = {
      username: email,
      passwordHash: hashPassword(password),
      active: role !== "student" || !studentAccountBlocked(profile),
      sessionVersion: 0,
      revision: 0,
      mustChangePassword: true,
      createdAt: now,
      createdBy: actor,
      updatedAt: now,
      updatedBy: actor,
      managementHistory: [{ action: "auto-create-profile", actor, at: now }],
      ...(role === "student"
        ? { maHocVien: code }
        : { teacherId: code, shcc: code, hoTen: profile.hoten }),
    };
    rows.push(row);
    commit(role, rows);
    try {
      saveProfile();
    } catch (error) {
      rows.pop();
      commit(role, rows);
      throw error;
    }
    return { username: email };
  });
}
module.exports = {
  studentAccountBlocked,
  syncStudentAccountStatus,
  readAccounts,
  writeAccounts,
  mutateAccounts,
  hashPassword,
  teacherInitialPassword,
  provisionProfileAccount,
};
