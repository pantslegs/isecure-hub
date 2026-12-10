import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const environment = { ...process.env, PW_EXTERNAL_SERVER: "1" };
const server = spawn(process.execPath, ["tests/browser-server.mjs"], {
  cwd: process.cwd(),
  env: environment,
  stdio: "inherit",
  windowsHide: true,
});

async function ready() {
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null)
      throw new Error("The browser test server stopped during startup.");
    try {
      const response = await fetch("http://127.0.0.1:3180/health/ready");
      if (response.ok) return;
    } catch {}
    await delay(250);
  }
  throw new Error("The browser test server did not become ready.");
}

async function stop() {
  if (server.exitCode !== null) return;
  const exited = new Promise((resolveExit) => server.once("exit", resolveExit));
  server.kill("SIGTERM");
  if (await Promise.race([exited.then(() => true), delay(2500, false)])) return;
  if (process.platform === "win32") {
    await new Promise((resolveExit) => {
      spawn("taskkill", ["/pid", String(server.pid), "/t", "/f"], {
        windowsHide: true,
        stdio: "ignore",
      }).once("exit", resolveExit);
    });
  } else {
    server.kill("SIGKILL");
  }
}

let status = 1;
try {
  await ready();
  status = await new Promise((resolveExit) => {
    spawn(
      process.execPath,
      [
        resolve("node_modules/@playwright/test/cli.js"),
        "test",
        ...process.argv.slice(2),
      ],
      {
        cwd: process.cwd(),
        env: environment,
        stdio: "inherit",
        windowsHide: true,
      },
    ).once("exit", (code) => resolveExit(code ?? 1));
  });
} finally {
  await stop();
}
process.exit(status);
