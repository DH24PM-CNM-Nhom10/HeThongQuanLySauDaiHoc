// Cross-platform functional test runner. Every suite uses its own fixtures.
const fs = require("node:fs"),
  path = require("node:path"),
  { spawn } = require("node:child_process");
const root = path.resolve(__dirname, "..");
const flags = new Set(process.argv.slice(2));
for (const flag of flags)
  if (!["--unit", "--functional", "--ui-build"].includes(flag)) {
    console.error("Unknown option: " + flag);
    process.exit(2);
  }
if (flags.has("--unit") && flags.has("--functional")) {
  console.error("Choose --unit or --functional.");
  process.exit(2);
}
const stamp = new Date().toISOString().replace(/[:.]/g, "-"),
  reportDir = path.join(root, ".test-results", stamp + "-" + process.pid);
fs.mkdirSync(reportDir, { recursive: true });
const summary = {
  startedAt: new Date().toISOString(),
  node: process.version,
  steps: [],
  status: "running",
};
const ui = path.join(root, "UI"),
  api = path.join(root, "api");
function modules(folder, relative) {
  const file = path.join(folder, "node_modules", relative);
  if (!fs.existsSync(file))
    throw new Error("Missing dependencies: run npm run install:apps first.");
  return file;
}
let interrupted = false,
  active;
process.on("SIGINT", () => {
  interrupted = true;
  active?.kill("SIGTERM");
});
function save() {
  fs.writeFileSync(
    path.join(reportDir, "summary.json"),
    JSON.stringify(summary, null, 2) + "\n",
  );
}
async function run(name, args, cwd = root, dependency) {
  const dependencyFailed =
    dependency &&
    summary.steps.find((s) => s.name === dependency)?.status !== "passed";
  if (interrupted || dependencyFailed) {
    summary.steps.push({
      name,
      status: "skipped",
      reason: interrupted ? "Interrupted" : "Required build failed",
    });
    save();
    return;
  }
  console.log("\n>>> " + name);
  const start = Date.now(),
    output = fs.createWriteStream(path.join(reportDir, name + ".log"));
  const result = {
    name,
    status: "running",
    startedAt: new Date().toISOString(),
  };
  summary.steps.push(result);
  save();
  await new Promise((resolve) => {
    let done = false,
      timedOut = false;
    const child = spawn(process.execPath, args, {
      cwd,
      env: { ...process.env, ...(name === "build-ui" ? { QLDT_RELEASE_CHECK: "1" } : {}), FORCE_COLOR: "0" },
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
    active = child;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGTERM");
    }, 180000);
    const finish = (code, error) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      active = null;
      result.exitCode = code;
      result.durationMs = Date.now() - start;
      result.status = !error && !timedOut && code === 0 ? "passed" : "failed";
      if (error) result.error = error.message;
      if (timedOut) result.error = "Timeout after 180 seconds";
      output.end();
      save();
      resolve();
    };
    child.stdout.on("data", (b) => {
      process.stdout.write(b);
      output.write(b);
    });
    child.stderr.on("data", (b) => {
      process.stderr.write(b);
      output.write(b);
    });
    child.once("error", (e) => finish(null, e));
    child.once("close", (code) => finish(code));
  });
}
(async () => {
  if (!flags.has("--functional")) {
    const files = fs
      .readdirSync(path.join(ui, "tests"))
      .filter((f) => f.endsWith(".test.cjs"))
      .sort()
      .map((f) => path.join(ui, "tests", f));
    await run("ui-functional", ["--test", ...files], ui);
    await run(
      "api-unit",
      [
        "--experimental-vm-modules",
        modules(api, "jest/bin/jest.js"),
        "--runInBand",
        "--json",
        "--outputFile=" + path.join(reportDir, "api-unit.json"),
      ],
      api,
    );
  }
  if (!flags.has("--unit")) {
    await run(
      "build-api",
      [modules(api, "@nestjs/cli/bin/nest.js"), "build"],
      api,
    );
    await run(
      "functional-integration",
      ["--test", path.join(api, "test/functional.integration.cjs")],
      root,
      "build-api",
    );
    await run(
      "accounts-http",
      [path.join(api, "test/accounts.http.cjs")],
      api,
      "build-api",
    );
    await run(
      "management-http",
      [path.join(api, "test/management.http.cjs")],
      api,
      "build-api",
    );
  }
  if (flags.has("--ui-build"))
    await run(
      "build-ui",
      [modules(ui, "next/dist/bin/next"), "build", "--webpack"],
      ui,
    );
  summary.finishedAt = new Date().toISOString();
  summary.status =
    interrupted || summary.steps.some((s) => s.status !== "passed")
      ? "failed"
      : "passed";
  save();
  console.log(
    "\n" +
      summary.status.toUpperCase() +
      ": " +
      summary.steps.map((s) => s.name + "=" + s.status).join(", "),
  );
  console.log(
    "Report: " + path.relative(root, path.join(reportDir, "summary.json")),
  );
  process.exitCode = summary.status === "passed" ? 0 : 1;
})().catch((error) => {
  summary.status = "failed";
  summary.error = error.message;
  save();
  console.error(error.message);
  process.exitCode = 1;
});
