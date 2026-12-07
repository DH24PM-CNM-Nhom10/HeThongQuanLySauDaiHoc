// One key resolver for Next and Nest. Never try multiple keys for a token.
const fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto");
const { parseEnv } = require("node:util");
const { projectRoot } = require("./system-store.cjs");
function valid(value) {
  const secret = String(value ?? "").trim();
  if (secret.length < 32 || secret.startsWith("THAY_BANG_"))
    throw new Error(
      "AGU_SESSION_SECRET phải dài ít nhất 32 ký tự và được cấu hình hợp lệ.",
    );
  return secret;
}
function adminSessionSecret({
  allowCreate = false,
  environment = process.env,
} = {}) {
  const env = environment.AGU_SESSION_SECRET,
    mode = environment.NODE_ENV;
  // A configured deployment key wins in production; never use generated dev keys.
  if (mode === "production" && env) return valid(env);
  if (mode === "test" && env) return valid(env);
  const root = environment.QLDT_DATA_ROOT || projectRoot();
  const configFile = path.join(root, "UI", ".env.local");
  const configured = fs.existsSync(configFile)
    ? parseEnv(fs.readFileSync(configFile, "utf8")).AGU_SESSION_SECRET
    : undefined;
  if (mode === "production") return valid(configured);
  // Next loads .env.local into process.env once. Read the same project file on both
  // services in development so hot edits cannot leave two different signing keys.
  if (mode === "development" && configured !== undefined)
    return valid(configured);
  if (env) return valid(env);
  if (configured !== undefined) return valid(configured);
  const keyFile = path.join(root, "UI", ".agu-session-secret");
  if (allowCreate && !fs.existsSync(keyFile)) {
    fs.mkdirSync(path.dirname(keyFile), { recursive: true });
    try {
      fs.writeFileSync(keyFile, crypto.randomBytes(32).toString("base64url"), {
        flag: "wx",
        mode: 0o600,
      });
    } catch (e) {
      if (e.code !== "EEXIST") throw e;
    }
  }
  return valid(
    fs.existsSync(keyFile) ? fs.readFileSync(keyFile, "utf8") : undefined,
  );
}
module.exports = { adminSessionSecret };
