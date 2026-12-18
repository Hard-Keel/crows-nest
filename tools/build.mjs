// Copyright 2026 Hard Keel (https://hardkeel.com)
// SPDX-License-Identifier: LicenseRef-PolyForm-Shield-1.0.0
//
// Builds Crow's Nest for each browser from the one source folder.
//
//   node tools/build.mjs            folders in dist/firefox and dist/chromium
//   node tools/build.mjs --zip      the same, plus zips in dist/ ready for each store
//
// manifest.json is the Firefox manifest and the source of truth. One Firefox package
// serves Firefox on the desktop and on Android. The Chromium manifest is made from it:
// Chrome and Edge run the background as a service worker, don't take SVG icons or
// Firefox's settings, and don't allow blocking web requests. Chrome and Edge get the
// same package.

import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");

// What never ships: tests, build tools, notes and earlier builds.
const SKIP = new Set(["test", "tools", "dist", "node_modules", "README.md", ".git", ".gitignore"]);
// Only Chrome and Edge need the compatibility file.
const CHROMIUM_ONLY = new Set(["compat.js"]);

// Chrome Web Store and Edge Add-ons show at most 132 characters of description.
export const CHROMIUM_DESCRIPTION = "Blurs your location for sites that ask, grades each site A+ to F, and keeps your passwords to the sites they belong to.";
// Chrome 121 is the first with every API Crow's Nest uses here, promise-based.
export const MIN_CHROME = "121";

export function chromiumManifest(m) {
  const c = structuredClone(m);
  delete c.browser_specific_settings;
  c.description = CHROMIUM_DESCRIPTION;
  c.minimum_chrome_version = MIN_CHROME;
  c.background = { service_worker: "background-sw.js" };
  c.permissions = c.permissions.filter((p) => p !== "webRequestBlocking");
  c.icons = { 16: "icons/icon-16.png", 32: "icons/icon-32.png", 48: "icons/icon-48.png", 128: "icons/icon-128.png" };
  // Scripts in the page's own world can't use add-on APIs, so they don't get compat.js.
  // Chrome and Edge reach frames with no address of their own (about:blank, srcdoc) by
  // the frame's origin.
  c.content_scripts = c.content_scripts.map((cs) => {
    const out = cs.world === "MAIN" ? { ...cs } : { ...cs, js: ["compat.js", ...cs.js] };
    if (out.match_about_blank) {
      delete out.match_about_blank;
      out.match_origin_as_fallback = true;
    }
    return out;
  });
  return c;
}

// The service worker loads the same scripts, in the same order, as Firefox's background.
export function serviceWorker(m) {
  const list = ["compat.js", ...m.background.scripts].map((f) => JSON.stringify(f)).join(",\n  ");
  return `// Copyright 2026 Hard Keel (https://hardkeel.com)
// SPDX-License-Identifier: LicenseRef-PolyForm-Shield-1.0.0
// Crow's Nest background on Chrome and Edge, made by tools/build.mjs from manifest.json.
importScripts(
  ${list},
);
`;
}

function copyShipped(to, { chromium }) {
  mkdirSync(to, { recursive: true });
  for (const name of readdirSync(root).sort()) {
    if (SKIP.has(name) || name.startsWith(".") || name.endsWith(".zip") || name.endsWith(".tgz")) continue;
    if (!chromium && CHROMIUM_ONLY.has(name)) continue;
    if (name === "manifest.json") continue;
    cpSync(join(root, name), join(to, name), { recursive: true });
  }
  // Chrome and Edge pages need compat.js before their own scripts, the same as everything else.
  if (chromium) {
    for (const name of readdirSync(to).filter((n) => n.endsWith(".html"))) {
      const file = join(to, name);
      const html = readFileSync(file, "utf8");
      const first = html.indexOf("<script ");
      if (first >= 0) writeFileSync(file, `${html.slice(0, first)}<script src="compat.js"></script>\n${html.slice(first)}`);
    }
  }
}

function zipFolder(folder, file) {
  rmSync(file, { force: true });
  // Sorted, no extra file attributes, so the same source gives the same zip.
  const files = [];
  const walk = (d, rel) => {
    for (const n of readdirSync(d).sort()) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) walk(p, rel ? `${rel}/${n}` : n);
      else files.push(rel ? `${rel}/${n}` : n);
    }
  };
  walk(folder, "");
  execFileSync("zip", ["-X", "-q", "-D", file, ...files], { cwd: folder });
}

export function build({ zip = false } = {}) {
  const m = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));
  rmSync(dist, { recursive: true, force: true });

  const ff = join(dist, "firefox");
  copyShipped(ff, { chromium: false });
  writeFileSync(join(ff, "manifest.json"), `${JSON.stringify(m, null, 2)}\n`);

  const cr = join(dist, "chromium");
  copyShipped(cr, { chromium: true });
  writeFileSync(join(cr, "manifest.json"), `${JSON.stringify(chromiumManifest(m), null, 2)}\n`);
  writeFileSync(join(cr, "background-sw.js"), serviceWorker(m));

  const out = { firefox: ff, chromium: cr, version: m.version };
  if (zip) {
    out.firefoxZip = join(dist, `crowsnest-${m.version}-firefox.zip`);
    out.chromeZip = join(dist, `crowsnest-${m.version}-chrome.zip`);
    out.edgeZip = join(dist, `crowsnest-${m.version}-edge.zip`);
    zipFolder(ff, out.firefoxZip);
    zipFolder(cr, out.chromeZip);
    zipFolder(cr, out.edgeZip);
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = build({ zip: process.argv.includes("--zip") });
  console.log(`Crow's Nest ${out.version}: ${out.firefox}, ${out.chromium}`);
  for (const k of ["firefoxZip", "chromeZip", "edgeZip"]) if (out[k]) console.log(out[k]);
}
