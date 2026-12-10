import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { watch } from "node:fs";
if (process.env.NODE_ENV === "production")
  throw Error("Local development only.");
const vite = fileURLToPath(
  new URL("../node_modules/vite/bin/vite.js", import.meta.url),
);
function launch(args) {
  return spawn(process.execPath, args, { stdio: "inherit", windowsHide: true });
}
const build = launch([vite, "build", "--configLoader", "native"]);
const status = await new Promise((ok) => build.once("exit", ok));
if (status !== 0) process.exit(1);
const watcher = launch([vite, "build", "--watch", "--configLoader", "native"]);
let server = launch(["--env-file-if-exists=.env", "--watch", "src/dev.ts"]);
let timer,
  stopping = false,
  restarting = false;
const files = watch("dist", (_event, file) => {
  if (file !== "index.html" || stopping) return;
  clearTimeout(timer);
  timer = setTimeout(async () => {
    if (restarting || stopping) return;
    restarting = true;
    const closed = new Promise((ok) => server.once("exit", ok));
    server.kill("SIGTERM");
    await closed;
    if (!stopping)
      server = launch(["--env-file-if-exists=.env", "--watch", "src/dev.ts"]);
    restarting = false;
  }, 400);
});
function stop() {
  stopping = true;
  clearTimeout(timer);
  files.close();
  watcher.kill("SIGTERM");
  server.kill("SIGTERM");
}
process.once("SIGTERM", stop);
process.once("SIGINT", stop);
