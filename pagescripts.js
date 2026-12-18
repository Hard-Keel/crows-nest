// Copyright 2026 Hard Keel (https://hardkeel.com)
// SPDX-License-Identifier: LicenseRef-PolyForm-Shield-1.0.0
//
// The page script (ink-page.js) is registered here rather than in the manifest, so a site you
// turn Crow's Nest off for really gets only the location guard: there, ink-off.js runs first
// and the rest of the page guards never load. Everywhere else, the page script runs as usual.
// The list of sites turned off stays on this computer.

"use strict";

(function (root) {
  const ON = "cn-page";
  const OFF = "cn-page-off";
  const KEY = "pausedSites";
  const ALL = ["http://*/*", "https://*/*"];
  const okSite = (s) => typeof s === "string" && /^[a-z0-9.-]+$/.test(s) && s.includes(".") && !s.startsWith(".") && s.length <= 253;
  const patterns = (sites) => sites.flatMap((s) => [`*://${s}/*`, `*://*.${s}/*`]);

  // What to register for a list of sites turned off.
  function plan(sites, { chromium = false } = {}) {
    const list = [...new Set((sites || []).filter(okSite))].sort();
    const base = { runAt: "document_start", allFrames: true, world: "MAIN", persistAcrossSessions: true };
    if (chromium) base.matchOriginAsFallback = true;
    const out = [{ ...base, id: ON, js: ["ink-page.js"], matches: ALL }];
    if (list.length) {
      out[0].excludeMatches = patterns(list);
      out.push({ ...base, id: OFF, js: ["ink-off.js", "ink-page.js"], matches: patterns(list) });
    }
    return out;
  }

  let sites = null;
  let chain = Promise.resolve();
  const api = () => root.browser?.scripting;

  async function apply() {
    const sc = api();
    if (!sc?.registerContentScripts) return false;
    // Chrome and Edge reach frames with no address of their own (about:blank, srcdoc) by the
    // frame's origin; Firefox's own frame patching covers those.
    const want = plan(sites, { chromium: typeof root.browser.runtime.getBrowserInfo !== "function" });
    const have = await sc.getRegisteredContentScripts().catch(() => []);
    const ids = have.map((r) => r.id).filter((id) => id === ON || id === OFF);
    if (ids.length) await sc.unregisterContentScripts({ ids }).catch(() => {});
    try {
      await sc.registerContentScripts(want);
      return true;
    } catch {
      // Without the per-site split, the page script still runs everywhere.
      const { excludeMatches, ...all } = want[0];
      await sc.registerContentScripts([all]).catch(() => {});
      return false;
    }
  }

  const queue = (fn) => (chain = chain.then(fn, fn));

  // fallback: sites already off from an older version (read from the mouse blocker's list).
  async function init(fallback) {
    return queue(async () => {
      const got = await root.browser.storage.local.get(KEY).catch(() => ({}));
      if (Array.isArray(got[KEY])) sites = got[KEY].filter(okSite);
      else {
        sites = ((await fallback?.().catch(() => [])) || []).filter(okSite);
        await root.browser.storage.local.set({ [KEY]: sites }).catch(() => {});
      }
      return apply();
    });
  }

  async function setOff(site, off) {
    if (!okSite(site)) return false;
    return queue(async () => {
      if (!sites) {
        const got = await root.browser.storage.local.get(KEY).catch(() => ({}));
        sites = Array.isArray(got[KEY]) ? got[KEY].filter(okSite) : [];
      }
      const had = sites.includes(site);
      if (off && !had) sites = [...sites, site];
      else if (!off && had) sites = sites.filter((s) => s !== site);
      else return true;
      await root.browser.storage.local.set({ [KEY]: sites }).catch(() => {});
      return apply();
    });
  }

  root.CrowsNestPageScripts = { ON, OFF, plan, init, setOff, okSite };
})(typeof globalThis !== "undefined" ? globalThis : this);
