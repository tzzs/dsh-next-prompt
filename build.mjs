import { build } from "esbuild";

const common = { bundle: true, legalComments: "none", charset: "utf8", logLevel: "warning" };
await build({
  ...common, platform: "node", target: "node22", format: "esm", packages: "external",
  entryPoints: { "index": "src/host.ts", "typert.host": "src/remote.ts" },
  outdir: "lib",
});
await build({
  ...common, platform: "browser", format: "cjs", target: "es2022",
  jsx: "automatic", external: ["react", "react/jsx-runtime", "zod"],
  entryPoints: ["src/client.tsx"], outfile: "lib/client.js",
  banner: { js: 'window.__ModuleLoader__.load({id:"dsh-next-prompt",factory:require=>{var module={exports:{}},exports=module.exports;' },
  footer: { js: 'return module.exports},meta:()=>({stylesheets:{}})});' },
});
