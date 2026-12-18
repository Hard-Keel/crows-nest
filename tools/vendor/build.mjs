// Copyright 2026 Hard Keel (https://hardkeel.com)
// SPDX-License-Identifier: LicenseRef-PolyForm-Shield-1.0.0
//
// Rebuild with: cd tools/vendor && npm ci && npm run build
// Output is readable (not minified) so it can be compared with the published libraries.
import { build } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";

const out = new URL("../../vendor/noble.js", import.meta.url).pathname;
await build({
  entryPoints: ["entry.mjs"],
  bundle: true,
  format: "iife",
  target: "firefox128",
  minify: false,
  legalComments: "inline",
  outfile: out,
  banner: { js: "// Bundled from @noble/curves and @noble/post-quantum (MIT, Paul Miller). Built by tools/vendor/build.mjs." },
});
const lic = (p) => readFileSync(new URL(`node_modules/${p}/LICENSE`, import.meta.url), "utf8");
writeFileSync(new URL("../../vendor/LICENSE-noble.txt", import.meta.url),
  `@noble/curves\n\n${lic("@noble/curves")}\n\n@noble/post-quantum\n\n${lic("@noble/post-quantum")}\n\n@noble/hashes\n\n${lic("@noble/hashes")}\n`);
console.log("wrote", out);
