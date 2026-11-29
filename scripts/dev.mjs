import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const option = (name, fallback) => args.includes(name) ? args[args.indexOf(name) + 1] : fallback;
const port = option("--port", process.env.PORT || "3000");
const host = option("--host", "0.0.0.0");
const python = process.platform === "win32" ? "Scripts/python.exe" : "bin/python";
const backend = spawn(path.join(root, "backend/.venv", python),
  ["-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000"],
  { cwd: path.join(root, "backend"), env: { ...process.env, SIM_SEED: process.env.SIM_SEED || "42" }, stdio: "inherit" });
const frontend = spawn(process.execPath,
  [path.join(root, "frontend/node_modules/next/dist/bin/next"), "dev", "--hostname", host, "--port", port],
  { cwd: path.join(root, "frontend"), env: process.env, stdio: "inherit" });
let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  backend.kill("SIGTERM"); frontend.kill("SIGTERM");
  process.exitCode = code;
}
for (const event of ["SIGINT", "SIGTERM"]) process.on(event, () => stop());
backend.on("exit", code => stop(code || 0));
frontend.on("exit", code => stop(code || 0));
for (const child of [backend, frontend]) child.on("error", err => { console.error(err.message); stop(1); });
