// Start the missing application services without stopping existing processes.
const net = require("node:net");
const path = require("node:path");
const { spawn, execFileSync } = require("node:child_process");
const root = path.resolve(__dirname, ".."),
  children = [];
function listening(port) {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host: "127.0.0.1" });
    socket.setTimeout(1500);
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => {
      socket.destroy();
      resolve(false);
    });
    socket.once("timeout", () => {
      socket.destroy();
      resolve(false);
    });
  });
}
let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (child.exitCode !== null || !child.pid) continue;
    try {
      if (process.platform === "win32")
        execFileSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], {
          stdio: "ignore",
          windowsHide: true,
        });
      else process.kill(-child.pid, "SIGTERM");
    } catch {}
  }
  process.exitCode = code;
}
async function main() {
  const services = [
    {
      name: "Backend",
      port: 3001,
      cwd: path.join(root, "api"),
      cli: path.join(root, "api/node_modules/@nestjs/cli/bin/nest.js"),
      args: ["start", "--watch"],
    },
    {
      name: "Frontend",
      port: 3000,
      cwd: path.join(root, "UI"),
      cli: path.join(root, "UI/node_modules/next/dist/bin/next"),
      args: ["dev", "--port", "3000"],
    },
  ];
  const states = await Promise.all(services.map((s) => listening(s.port)));
  services.forEach((service, i) => {
    if (states[i]) {
      console.log(
        `${service.name}: cổng ${service.port} đang được sử dụng; giữ tiến trình hiện tại.`,
      );
      return;
    }
    console.log(`Đang khởi động ${service.name} tại cổng ${service.port}...`);
    const child = spawn(process.execPath, [service.cli, ...service.args], {
      cwd: service.cwd,
      stdio: "inherit",
      windowsHide: true,
      detached: process.platform !== "win32",
      env: {
        ...process.env,
        NODE_ENV: "development",
        PORT: String(service.port),
      },
    });
    children.push(child);
    child.on("error", (error) => {
      console.error(`${service.name}: ${error.message}`);
      stop(1);
    });
    child.on("exit", (code) => {
      if (!stopping) {
        console.error(`${service.name} đã dừng (${code ?? "signal"}).`);
        stop(code || 1);
      }
    });
  });
  if (children.length)
    console.log(
      "Dùng http://localhost:3000. Ctrl+C chỉ dừng dịch vụ do lệnh này khởi động.",
    );
}
process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());
main().catch((error) => {
  console.error(error.message);
  stop(1);
});
