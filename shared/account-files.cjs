const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { projectRoot } = require("./system-store.cjs");
const files = {
  student: ".student-accounts.local.json",
  teacher: ".teacher-accounts.local.json",
  training_office: ".training-office-account.local.json",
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
      ? role === "training_office" && process.env.NODE_ENV !== "production"
        ? [{ ...officeDefault }]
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
function locked(operation) {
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
    return operation();
  } finally {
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
  const password =
    role === "student" ? code : teacherInitialPassword(profile.hoten);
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
    for (const group of ["student", "teacher", "training_office"]) {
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
      active: true,
      sessionVersion: 0,
      revision: 0,
      mustChangePassword: false,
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
  readAccounts,
  writeAccounts,
  mutateAccounts,
  hashPassword,
  teacherInitialPassword,
  provisionProfileAccount,
};
