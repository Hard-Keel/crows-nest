// Copyright 2026 Hard Keel (https://hardkeel.com)
// SPDX-License-Identifier: LicenseRef-PolyForm-Shield-1.0.0
//
// Mouse tracking blocker. Session-recording services replay everything you do on a page:
// where your mouse goes, what you click, what you type. The site loads them from the
// service's own servers, so Crow's Nest blocks those servers whenever another site loads
// them, on every page, whoever the site is. A site's own use of your mouse (maps, drag and
// drop, games, sign-in checks) is never touched: only these outside recorders are, and the
// robot checks that sign-ins rely on are not on the list.
//
// The Meta and TikTok pixels are blocked the same way. They report your clicks on a page to
// the ad network.
//
// You can let a site through: the Crow's Nest switch in the menu turns this off for that
// site until you turn it back on, and right-clicking the toolbar button pauses it for that
// site for five minutes. The browser does the blocking (declarativeNetRequest), so pages
// load no slower and nothing about the page passes through Crow's Nest.

"use strict";

(function (root) {
  // Who records. Each entry blocks every address under its domains, only when loaded by
  // another site. A few block only the one path that does the reporting.
  const RECORDERS = [
    { name: "Hotjar", domains: ["hotjar.com", "hotjar.io"] },
    { name: "Microsoft Clarity", domains: ["clarity.ms"] },
    { name: "FullStory", domains: ["fullstory.com"] },
    { name: "LogRocket", domains: ["logrocket.io", "logrocket.com", "lr-ingest.io", "lr-ingest.com", "lr-in.com", "lr-in-prod.com"] },
    { name: "Mouseflow", domains: ["mouseflow.com"] },
    { name: "Smartlook", domains: ["smartlook.com", "smartlook.cloud"] },
    { name: "Lucky Orange", domains: ["luckyorange.com", "luckyorange.net"] },
    { name: "Inspectlet", domains: ["inspectlet.com"] },
    { name: "Crazy Egg", domains: ["crazyegg.com"] },
    { name: "Contentsquare", domains: ["contentsquare.net", "contentsquare.com"] },
    { name: "Quantum Metric", domains: ["quantummetric.com"] },
    { name: "Glassbox", domains: ["glassboxdigital.io"] },
    { name: "SessionCam", domains: ["sessioncam.com"] },
    { name: "Medallia", domains: ["decibelinsight.net"] },
    { name: "Yandex Metrica", domains: ["mc.yandex.ru", "mc.yandex.com"] },
    { name: "TikTok", domains: ["analytics.tiktok.com"], says: "reports to TikTok" },
    // Only the pixel: Facebook's sign-in buttons and embeds load from the same servers.
    { name: "Meta", paths: ["||facebook.com/tr", "||connect.facebook.net/*/fbevents.js", "||connect.facebook.net/signals/"], says: "reports to Meta" },
  ];

  const BLOCK_FIRST = 1; // rule ids 1..19: the block rules
  const ALLOW_FIRST = 1000; // rule ids from here: sites you let through
  const PAUSE_MS = 5 * 60000;

  // The block rules, ready for the browser.
  function blockRules() {
    const out = [];
    let id = BLOCK_FIRST;
    const domains = RECORDERS.flatMap((r) => r.domains || []);
    out.push({ id: id++, priority: 1, action: { type: "block" }, condition: { requestDomains: domains, domainType: "thirdParty" } });
    for (const r of RECORDERS) for (const p of r.paths || []) out.push({ id: id++, priority: 1, action: { type: "block" }, condition: { urlFilter: p, domainType: "thirdParty" } });
    return out;
  }

  // One allow rule: everything a site loads goes through as if Crow's Nest weren't there.
  const allowRule = (id, site) => ({ id, priority: 2, action: { type: "allow" }, condition: { initiatorDomains: [site] } });

  // Which recorder an address belongs to, or null.
  function recorderOf(url) {
    let u;
    try {
      u = new URL(url);
    } catch {
      return null;
    }
    const h = u.hostname.toLowerCase();
    const under = (d) => h === d || h.endsWith(`.${d}`);
    for (const r of RECORDERS) {
      if ((r.domains || []).some(under)) return r;
      if (r.name === "Meta" && (under("facebook.com") && u.pathname === "/tr" || under("connect.facebook.net") && (/\/fbevents\.js$/.test(u.pathname) || u.pathname.startsWith("/signals/")))) return r;
    }
    return null;
  }

  // What the menu says for each recorder a page loaded.
  function describe(list) {
    return (list || []).map((x) => {
      const r = RECORDERS.find((y) => y.name === x.name);
      const what = r?.says || "records your mouse and keystrokes";
      return `${x.name} ${what}: ${x.allowed ? "let through" : "blocked"}`;
    });
  }

  // ---------- in the browser ----------

  let deps = null; // { recall, keep, registrable }
  const allowed = new Map(); // site -> { id, until (ms) or 0 for until you turn it back on }

  const dnr = () => root.browser?.declarativeNetRequest;
  const menus = () => root.browser?.menus || root.browser?.contextMenus;

  async function syncAllowed() {
    const d = dnr();
    if (!d) return;
    allowed.clear();
    const now = Date.now();
    const { mousePauses = {} } = (await root.browser.storage.session?.get("mousePauses").catch(() => ({}))) || {};
    for (const r of await d.getDynamicRules().catch(() => [])) if (r.id >= ALLOW_FIRST) allowed.set(r.condition.initiatorDomains[0], { id: r.id, until: 0, dynamic: true });
    for (const r of (await d.getSessionRules?.().catch(() => [])) || []) {
      if (r.id < ALLOW_FIRST) continue;
      const site = r.condition.initiatorDomains[0];
      const until = mousePauses[site] || 0;
      if (until && until <= now) await d.updateSessionRules({ removeRuleIds: [r.id] }).catch(() => {});
      else if (!allowed.has(site)) allowed.set(site, { id: r.id, until });
    }
  }

  const freeId = () => {
    const used = new Set([...allowed.values()].map((a) => a.id));
    let id = ALLOW_FIRST;
    while (used.has(id)) id++;
    return id;
  };

  // The switch in the menu: off for a site until you turn it back on.
  async function setOff(site, off) {
    const d = dnr();
    if (!d || !site) return;
    await syncAllowed();
    const had = allowed.get(site);
    if (had?.dynamic) await d.updateDynamicRules({ removeRuleIds: [had.id] }).catch(() => {});
    if (had?.dynamic) allowed.delete(site);
    if (off) {
      const id = freeId();
      await d.updateDynamicRules({ addRules: [allowRule(id, site)] }).catch(() => {});
      allowed.set(site, { id, until: 0, dynamic: true });
    }
  }

  // The toolbar's right-click menu: five minutes for one site, then blocked again.
  async function pause(site, ms = PAUSE_MS) {
    const d = dnr();
    if (!d || !site) return null;
    await syncAllowed();
    if (allowed.get(site)?.dynamic) return { until: 0 };
    const had = allowed.get(site);
    const id = had ? had.id : freeId();
    const until = Date.now() + ms;
    await d.updateSessionRules({ removeRuleIds: [id], addRules: [allowRule(id, site)] }).catch(() => {});
    allowed.set(site, { id, until });
    const got = (await root.browser.storage.session?.get("mousePauses").catch(() => ({}))) || {};
    await root.browser.storage.session?.set({ mousePauses: { ...(got.mousePauses || {}), [site]: until } }).catch(() => {});
    root.browser.alarms?.create(`cn-mouse:${site}`, { when: until });
    return { until };
  }

  async function unpause(site) {
    const d = dnr();
    const had = allowed.get(site);
    if (!d || !had || had.dynamic) return;
    await d.updateSessionRules({ removeRuleIds: [had.id] }).catch(() => {});
    allowed.delete(site);
  }

  // Note each recorder a page loads, for the menu and the badge on the toolbar button.
  async function seen(details) {
    if (!deps || details.tabId < 0) return;
    const r = recorderOf(details.url);
    if (!r) return;
    const from = details.initiator || details.documentUrl || details.originUrl;
    let site = null;
    try {
      site = deps.registrable(new URL(from).hostname);
    } catch {
      return;
    }
    let req = null;
    try {
      req = deps.registrable(new URL(details.url).hostname);
    } catch {
      return;
    }
    if (!site || site === req) return; // the service's own pages are its business
    const t = (await deps.recall(details.tabId)) || { tabId: details.tabId };
    const list = Array.isArray(t.mouse) ? t.mouse : [];
    const a = allowed.get(site);
    const open = !!a && (!a.until || a.until > Date.now());
    const had = list.find((x) => x.name === r.name);
    if (had) had.allowed = open;
    else list.push({ name: r.name, allowed: open });
    t.mouse = list;
    deps.keep(t);
    badge(details.tabId, list);
  }

  function badge(tabId, list) {
    const a = root.browser?.action;
    if (!a?.setBadgeText) return;
    const n = (list || []).filter((x) => !x.allowed).length;
    a.setBadgeText({ tabId, text: n ? String(n) : "" }).catch?.(() => {});
    a.setBadgeBackgroundColor?.({ tabId, color: "#5aa99d" })?.catch?.(() => {});
  }

  function urlPatterns() {
    const out = [];
    for (const r of RECORDERS) for (const d of r.domains || []) out.push(`*://${d}/*`, `*://*.${d}/*`);
    out.push("*://*.facebook.com/tr*", "*://facebook.com/tr*", "*://connect.facebook.net/*");
    return out;
  }

  // Listeners first, in the first moment of the background's start: Chrome and Edge only
  // wake a stopped background for events that already have one.
  function init(d) {
    deps = d;
    const b = root.browser;
    b?.webRequest?.onBeforeRequest?.addListener((details) => void seen(details), { urls: urlPatterns() });
    // A new page in the tab starts a fresh list.
    b?.tabs?.onUpdated?.addListener(async (tabId, change) => {
      if (change.status !== "loading" || !change.url) return;
      const t = await deps.recall(tabId);
      if (t?.mouse) {
        t.mouse = [];
        deps.keep(t);
      }
      badge(tabId, []);
    });
    b?.alarms?.onAlarm?.addListener(async (a) => {
      if (!a.name.startsWith("cn-mouse:")) return;
      await syncAllowed();
      await unpause(a.name.slice(9));
    });
    const m = menus();
    m?.onClicked?.addListener(async (info, tab) => {
      if (info.menuItemId !== "cn-mouse-pause" || !tab?.url) return;
      let site = null;
      try {
        const u = new URL(tab.url);
        if (/^https?:$/.test(u.protocol)) site = deps.registrable(u.hostname);
      } catch {
        return;
      }
      if (site) await pause(site);
    });
    return setUp();
  }

  async function setUp() {
    const m = menus();
    if (m?.create) {
      // Made again at every start; Crow's Nest has no other menu items.
      await Promise.resolve(m.removeAll?.()).catch(() => {});
      try {
        m.create({ id: "cn-mouse-pause", title: "Pause mouse blocking on this site for 5 minutes", contexts: ["action"] }, () => void root.browser?.runtime?.lastError);
      } catch {
        // already there
      }
    }
    const n = dnr();
    if (n) {
      const ids = (await n.getDynamicRules().catch(() => [])).filter((r) => r.id < ALLOW_FIRST).map((r) => r.id);
      await n.updateDynamicRules({ removeRuleIds: ids, addRules: blockRules() }).catch(() => {});
      await syncAllowed();
    }
  }

  root.CrowsNestMouse = { RECORDERS, PAUSE_MS, ALLOW_FIRST, blockRules, allowRule, recorderOf, describe, init, setOff, pause, unpause, syncAllowed, urlPatterns, _allowed: allowed };
})(typeof globalThis !== "undefined" ? globalThis : this);
