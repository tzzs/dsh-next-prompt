// npm run test:install -- [/absolute/path/to/dsh]
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { once } from "node:events";

const root = mkdtempSync(join(tmpdir(), "next-prompt-"));
const dsh = process.argv[2] ? resolve(process.argv[2]) : "dsh";
const env = {
  PATH: process.env.PATH,
  HOME: root,
  DSH_HOME: join(root, ".dsh"),
  CI: "true",
  NO_COLOR: "1",
  npm_config_update_notifier: "false",
};
const profile = join(env.DSH_HOME, "profiles", "web");
const run = (...args) => execFileSync(dsh, args, {
  cwd: root, env, encoding: "utf8", timeout: 180000, maxBuffer: 16 * 1024 * 1024,
});
const manifest = () => JSON.parse(readFileSync(join(profile, "package.json"), "utf8"));
const name = "dsh-next-prompt";
let child;
try {
  const version = run("--version").trim();
  const pkg = execFileSync("npm", ["pack", "--silent", "--pack-destination", root], {
    encoding: "utf8", timeout: 90000,
  }).trim().split("\n").at(-1);
  assert.match(pkg, /^dsh-next-prompt-[\w.\-]+\.tgz$/);
  run("plugin", "--profile", "web", "add", join(root, pkg));
  assert.ok(manifest().dsh.profile.bundles.includes(name));
  assert.match(run("web", "--dump-config"), /^- id: dsh-next-prompt$/m);
  for (const file of ["client.js", "index.js", "typert.host.js"]) {
    assert.deepEqual(readFileSync(join(profile, "node_modules", name, "lib", file)), readFileSync(join("lib", file)));
  }
  child = spawn(dsh, ["web", "--no-open", "--host", "127.0.0.1", "--port", "0"], {
    cwd: root, env, stdio: ["ignore", "pipe", "pipe"],
  });
  await new Promise((resolve, reject) => {
    let log = "";
    const timer = setTimeout(() => reject(new Error("Web startup timed out")), 75000);
    function observe(data) {
      log += data.toString();
      if (/dsh web: http:\/\/127\.0\.0\.1:\d+\//.test(log)) {
        clearTimeout(timer);
        resolve();
      }
    }
    child.stdout.on("data", observe);
    child.stderr.on("data", observe);
    child.once("error", error => { clearTimeout(timer); reject(error); });
    child.once("exit", code => {
      clearTimeout(timer);
      reject(new Error(`DSH exited before startup (${code}): ${log.replace(/token=\S+/g, "token=[hidden]").slice(-800)}`));
    });
  });
  const stopped = once(child, "exit");
  child.kill("SIGTERM");
  await stopped;
  child = undefined;
  run("plugin", "--profile", "web", "remove", name);
  assert.ok(!manifest().dsh.profile.bundles.includes(name));
  assert.ok(!manifest().dependencies?.[name]);
  assert.doesNotMatch(run("web", "--dump-config"), /^- id: dsh-next-prompt$/m);
  console.log(`DSH ${version} passed package install, profile, Web startup and removal checks.`);
} finally {
  child?.kill("SIGTERM");
  rmSync(root, { recursive: true, force: true });
}
