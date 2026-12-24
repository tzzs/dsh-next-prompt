// npm run test:install -- /absolute/path/to/dsh [web|desktop] [github:owner/repo#tag]
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { once } from "node:events";

const [, , binary, target = "web", source] = process.argv;
assert.ok(target === "web" || target === "desktop", "Use web or desktop");
const dsh = binary ? resolve(binary) : "dsh";
const root = mkdtempSync(join(tmpdir(), "next-prompt-"));
// Preserve the network route and CA settings needed to fetch public Git
// packages. Keep user profiles, model credentials and npm config isolated.
const network = /^(?:(?:https?|all|no)_proxy|node_extra_ca_certs|ssl_cert_file|git_ssl_cainfo)$/i;
const env = {
  ...Object.fromEntries(Object.entries(process.env).filter(([key]) => network.test(key))),
  PATH: process.env.PATH,
  HOME: root, USERPROFILE: root, APPDATA: root, LOCALAPPDATA: root,
  DSH_HOME: join(root, ".dsh"),
  CI: "true", NO_COLOR: "1", npm_config_update_notifier: "false",
};
const profile = join(env.DSH_HOME, "profiles", target);
const run = (...args) => execFileSync(dsh, args, {
  cwd: root, env, encoding: "utf8", timeout: 180000, maxBuffer: 16 * 1024 * 1024,
});
const plugin = (...args) => run("plugin", "--profile", target, ...args);
const json = path => JSON.parse(readFileSync(path, "utf8"));
const manifest = () => json(join(profile, "package.json"));
const { name, version } = json("package.json");
const builtins = ["@deepseek-ai/dsh-base", "@deepseek-ai/dsh-web-app", "@deepseek-ai/dsh-desktop-host"];

function desktopFixture() {
  // The Desktop CLI requires an existing profile. Reproduce first launch in
  // this test's temp directory only. Users initialize it through the app.
  mkdirSync(profile, { recursive: true });
  writeFileSync(join(profile, "package.json"), JSON.stringify({
    name: "dsh-profile-desktop", private: true, dependencies: {}, dsh: { profile: { bundles: builtins } },
  }));
  writeFileSync(join(profile, "cordis.patch.yml"), "[]\n");
  writeFileSync(join(profile, "pnpm-workspace.yaml"), "packages:\n  - .\nnodeLinker: hoisted\nautoInstallPeers: false\n");
}

function localArchive() {
  const pkg = execFileSync("npm", ["pack", "--silent", "--pack-destination", root], {
    encoding: "utf8", timeout: 90000,
  }).trim().split("\n").at(-1);
  assert.equal(pkg, name + "-" + version + ".tgz");
  return join(root, pkg);
}

async function checkWebHost() {
  assert.match(run("web", "--dump-config"), /^- id: dsh-next-prompt$/m);
  const child = spawn(dsh, ["web", "--no-open", "--host", "127.0.0.1", "--port", "0"], {
    cwd: root, env, stdio: ["ignore", "pipe", "pipe"],
  });
  try {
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
  } finally {
    if (child.pid && child.exitCode === null && child.signalCode === null) {
      const stopped = once(child, "exit");
      child.kill("SIGTERM");
      await stopped;
    }
  }
}

try {
  const runtime = run("--version").trim();
  if (target === "desktop") desktopFixture();
  plugin("add", source ?? localArchive());
  const layers = manifest().dsh.profile.bundles;
  assert.equal(layers.filter(id => id === name).length, 1);
  if (target === "desktop") assert.deepEqual(layers, [...builtins, name]);
  const installed = join(profile, "node_modules", name);
  assert.equal(json(join(installed, "package.json")).version, version);
  for (const file of ["cordis.patch.yml", "lib/client.js", "lib/index.js", "lib/typert.host.js"]) {
    assert.deepEqual(readFileSync(join(installed, file)), readFileSync(file), file);
  }
  assert.ok(plugin("list", "--depth", "0").includes(name));
  // Only the app can start the Desktop host. The CLI manages its packages.
  if (target === "web") await checkWebHost();
  plugin("remove", name);
  assert.ok(!manifest().dsh.profile.bundles.includes(name));
  assert.ok(!manifest().dependencies?.[name]);
  if (target === "desktop") assert.deepEqual(manifest().dsh.profile.bundles, builtins);
  else assert.doesNotMatch(run("web", "--dump-config"), /^- id: dsh-next-prompt$/m);
  console.log(`DSH ${runtime} (${target}) installed and removed ${name}@${version} from ${source ?? "a local archive"}.`);
} finally {
  rmSync(root, { recursive: true, force: true });
}
