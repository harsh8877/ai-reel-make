import { spawn } from "node:child_process";

const isWin = process.platform === "win32";
const npmCmd = isWin ? "npm.cmd" : "npm";

function startService(name, args) {
  const child = spawn(npmCmd, args, {
    stdio: ["ignore", "pipe", "pipe"],
    shell: isWin,
  });

  const prefix = `[${name}] `;
  const pipeWithPrefix = (stream, target) => {
    let buffer = "";
    stream.setEncoding("utf8");
    stream.on("data", (chunk) => {
      buffer += chunk;
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (line.length > 0) target.write(`${prefix}${line}\n`);
      }
    });
    stream.on("end", () => {
      if (buffer.length > 0) target.write(`${prefix}${buffer}\n`);
    });
  };

  pipeWithPrefix(child.stdout, process.stdout);
  pipeWithPrefix(child.stderr, process.stderr);

  child.on("exit", (code) => {
    if (!shuttingDown && code !== 0 && code !== null) {
      console.error(`${prefix}exited with code ${code}`);
    }
  });

  return child;
}

let shuttingDown = false;
const children = [
  startService("api", ["--prefix", "server", "run", "dev"]),
  startService("worker", ["--prefix", "server", "run", "worker"]),
];

function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log("\nStopping ReelCraft API and Worker...");
  for (const child of children) {
    if (!child.pid) continue;
    if (isWin) {
      spawn("taskkill", ["/pid", String(child.pid), "/t", "/f"], { stdio: "ignore" });
    } else {
      child.kill("SIGTERM");
    }
  }
  setTimeout(() => process.exit(0), 500);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

console.log("Starting ReelCraft backend (API on http://localhost:4000 + BullMQ Worker)...");
console.log("Keep this terminal open while using the app. Press Ctrl+C to stop both.\n");
