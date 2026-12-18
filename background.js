// Copyright 2026 Hard Keel (https://hardkeel.com)
// SPDX-License-Identifier: LicenseRef-PolyForm-Shield-1.0.0
//
// Crow's Nest background: reads each page's connection as it loads, checks the site's
// name, keeps the local memory of the sites you use, grades each page A+ to F on the
// toolbar button, and answers the page script at the moment of risk.
//
// Nothing about your browsing leaves the browser. Sites are kept as hashes, passwords
// only as salted slow hashes made on the page, and nothing records how you reached a
// site. The signed herd feed and rule packs are read here and compared locally.

"use strict";

const Lookalike = globalThis.CrowsNestLookalike;
const Supporter = globalThis.CrowsNestSupporter;
const Memory = globalThis.CrowsNestMemory;
const Secrets = globalThis.CrowsNestSecrets;
const Mimicry = globalThis.CrowsNestMimicry;
const RedQueen = globalThis.CrowsNestRedQueen;
const Feed = globalThis.CrowsNestFeed;
const Lookout = globalThis.CrowsNestLookout;

// Firefox tells add-ons which key exchange a page's connection used. Chrome and Edge don't,
// so there the gauge can only say whether the page is encrypted.
const READS_TLS = typeof browser.webRequest?.getSecurityInfo === "function";
// The icon notifications use. PNG, because Chrome and Edge don't draw SVG there.
const NOTE_ICON = "icons/icon-128.png";

const tabs = new Map(); // tabId -> what's known about the page in it
const notified = new Set();

// ---------- tab records ----------

// The browser stops this background script when it has been idle for a while (Chrome and
// Edge after about thirty seconds, Firefox too) and starts it again on the next event, with
// empty memory. What's known about each open tab is kept in session storage as well, which
// lasts until the browser closes, so a password typed minutes after the page loaded is still
// checked against everything Crow's Nest saw when the page loaded.
const tabKey = (tabId) => `keel:${tabId}`;

function keep(t) {
  tabs.set(t.tabId, t);
  browser.storage.session?.set({ [tabKey(t.tabId)]: t })?.catch(() => {});
}

async function recall(tabId) {
  if (tabs.has(tabId)) return tabs.get(tabId);
  const key = tabKey(tabId);
  let got = null;
  try {
    got = (await browser.storage.session?.get(key))?.[key] || null;
  } catch {
    got = null;
  }
  if (got && !tabs.has(tabId)) tabs.set(tabId, got);
  return tabs.get(tabId) || null;
}

function drop(tabId) {
  tabs.delete(tabId);
  seenConn.delete(tabId);
  browser.storage.session?.remove(tabKey(tabId))?.catch(() => {});
}

// ---------- memory ----------

let mem = null;
let saving = null;

async function memory() {
  if (mem) return mem;
  const got = await browser.storage.local.get(["mem", "seen", "trusted"]);
  mem = Memory.migrate(got.mem || { legacySeen: got.seen, legacyTrusted: got.trusted });
  if (!mem.secrets.salt) mem.secrets.salt = Secrets.newSalt();
  if (got.seen || got.trusted) {
    await browser.storage.local.remove(["seen", "trusted"]);
    await save(true);
  }
  return mem;
}

function save(now = false) {
  clearTimeout(saving);
  if (now) return browser.storage.local.set({ mem });
  saving = setTimeout(() => browser.storage.local.set({ mem }), 1500);
  return Promise.resolve();
}

// ---------- signed feed and rule packs ----------

let herd = null; // { paused, index, watch }
// "Block known herd threats": on by default, the person can turn it off in the menu.
let herdBlock = true;
let pack = null; // usable rule pack data
let weights = RedQueen.weights(null);

async function loadFeed() {
  const { herdBody, rulesBody, herdBlock: hb } = await browser.storage.local.get(["herdBody", "rulesBody", "herdBlock"]);
  herdBlock = hb !== false;
  useRules(rulesBody);
  herd = Feed.herdIndex(herdBody, Memory.today());
}

function useRules(body) {
  pack = Feed.rules(body);
  weights = RedQueen.weights(pack);
  if (pack) Lookalike.extend(pack);
}

async function fetchFeed() {
  if (!Feed.live()) return; // no keys pinned yet: the herd is off and nothing is fetched
  for (const kind of ["rules", "herd"]) {
    try {
      const res = await fetch(Feed.URLS[kind], { cache: "no-cache", credentials: "omit", referrerPolicy: "no-referrer" });
      if (!res.ok) continue;
      const opened = Feed.open(await res.json(), { kind });
      if (!opened.ok) continue;
      const key = `${kind}Body`;
      const held = (await browser.storage.local.get(key))[key];
      if (!Feed.newer(held, opened.body)) continue;
      await browser.storage.local.set({ [key]: opened.body });
      if (kind === "rules") useRules(opened.body);
      else herd = Feed.herdIndex(opened.body, Memory.today());
    } catch {
      // Try again next time.
    }
  }
  await checkAntibodies();
}

// Antibody memory: a site you signed into has since been confirmed as fake.
async function checkAntibodies() {
  const m = await memory();
  for (const hit of Feed.antibodies(herd, m)) {
    m.notified.push(hit.id);
    const name = await Feed.openName(hit.entry, m.sites[hit.id].nk);
    const others = m.secrets.list.filter((s) => s.homes.includes(hit.id)).reduce((n, s) => n + s.homes.length - 1, 0);
    const when = new Date(hit.day * Memory.DAY_MS).toLocaleDateString("en-US", { month: "long", day: "numeric" });
    browser.notifications.create(`cn-antibody-${hit.id}`, {
      type: "basic",
      iconUrl: browser.runtime.getURL(NOTE_ICON),
      title: "Crow's Nest: change a password",
      message: `You signed in to ${name || "a site"} on ${when}, and it has since been confirmed as fake. Change that password${others ? `, and on the ${others === 1 ? "other site" : `${others} other sites`} where you use it` : ""}.`,
    });
  }
  await save();
}

// ---------- grading ----------

const context = (m, t) => ({
  weights,
  herd: t.herd || null,
  allowed: !!m.sites[t.id]?.a,
  asked: Memory.asked(m, t.id),
  mayAsk: Memory.mayAsk(m),
});

// The toolbar shows the mark with a light in the corner, like Breakwater's tray: green, yellow or
// red, each with its own shape. The grade letter stays in the pop-up. The tooltip names the light,
// so color is never the only signal.
const LIGHT = { good: "green", warn: "yellow", bad: "red" };
const LIGHT_LABEL = {
  none: "this page isn't graded",
  green: "this site looks fine",
  yellow: "worth a closer look",
  red: "be careful on this site",
};
const toolbarIcon = (light) => ({
  16: `icons/toolbar/${light}-16.png`,
  32: `icons/toolbar/${light}-32.png`,
  48: `icons/toolbar/${light}-48.png`,
});

function paint(tabId) {
  const t = tabs.get(tabId);
  if (!t) return;
  if (mem) {
    t.view = Lookout.judge(t, context(mem, t));
    const light = LIGHT[t.view.tone] || "none";
    browser.action.setIcon({ tabId, path: toolbarIcon(light) }).catch(() => {});
    browser.action.setTitle({ tabId, title: `Crow's Nest: ${LIGHT_LABEL[light]}` }).catch(() => {});
  }
  keep(t);
}

// Judges the page at the moment of risk and counts any pop-up it leads to.
function verdict(m, t) {
  const v = Lookout.judge(t, { ...context(m, t), risky: true });
  t.view = v;
  if (v.action === "ask") {
    Memory.countAsk(m);
    Memory.markAsked(m, t.id);
    save();
  }
  paint(t.tabId);
  return { action: v.action, letter: v.letter, color: v.color, why: v.why, reasons: v.reasons, title: v.title };
}

// An https page whose connection Firefox never showed us (served from the cache or a
// service worker). Never counted as post-quantum.
const UNREAD = { level: "unread", label: "Encrypted" };

// info is what Firefox reports about the connection, null if it couldn't say, and
// undefined in a browser that never tells add-ons (Chrome, Edge).
function classify(info, scheme) {
  if (scheme !== "https:") return { level: "none", label: "Not encrypted" };
  if (info === undefined) return { level: "encrypted", label: "Encrypted" };
  if (!info || info.state === "insecure" || info.state === "broken") {
    return { level: "none", label: "Connection problem", detail: info?.errorMessage || "" };
  }
  const group = info.keaGroupName || "";
  const pq = /mlkem|kyber/i.test(group);
  return {
    level: pq ? "pq" : "classic",
    label: pq ? "Post-quantum" : "Classic encryption",
    protocol: info.protocolVersion || "",
    group,
    cipher: info.cipherSuite || "",
  };
}

browser.webRequest.onHeadersReceived.addListener(
  async (details) => {
    if (details.tabId < 0) return;
    const url = new URL(details.url);
    let info = READS_TLS ? null : undefined;
    if (READS_TLS && url.protocol === "https:") {
      try {
        info = await browser.webRequest.getSecurityInfo(details.requestId, {});
      } catch {
        info = null;
      }
    }
    seenConn.delete(details.tabId);
    // A new page in the tab: start fresh, keeping only the connection just read.
    tabs.set(details.tabId, { tabId: details.tabId, host: url.hostname, conn: classify(info, url.protocol) });
    paint(details.tabId);
  },
  { urls: ["<all_urls>"], types: ["main_frame"] },
  // Firefox waits for the connection to be read; Chrome and Edge allow no waiting here.
  ...(READS_TLS ? [["blocking"]] : []),
);

// A page served from a service worker or the cache shows no connection of its own. The
// requests the page then makes to its own host travel the same kind of connection, so
// Crow's Nest reads the first of those instead. Only requests from the top of the page to
// the page's own host count, so the gauge never reports another site's connection.
const seenConn = new Map(); // tabId -> { host, conn } read from the page's own requests

if (READS_TLS) {
  browser.webRequest.onHeadersReceived.addListener(
    async (details) => {
      if (details.tabId < 0 || details.frameId !== 0) return;
      let url, doc;
      try {
        url = new URL(details.url);
        doc = new URL(details.documentUrl || "");
      } catch {
        return;
      }
      if (url.protocol !== "https:" || doc.hostname !== url.hostname) return;
      const t = tabs.get(details.tabId);
      const known = t && t.host === url.hostname && t.conn && t.conn.level !== "unread";
      if (known || seenConn.get(details.tabId)?.host === url.hostname) return;
      let info = null;
      try {
        info = await browser.webRequest.getSecurityInfo(details.requestId, {});
      } catch {
        info = null;
      }
      if (!info || info.state !== "secure") return;
      const conn = { ...classify(info, "https:"), via: "request" };
      seenConn.set(details.tabId, { host: url.hostname, conn });
      const now = tabs.get(details.tabId);
      if (now && now.host === url.hostname && now.conn?.level === "unread") {
        now.conn = conn;
        paint(details.tabId);
      }
    },
    { urls: ["https://*/*"], types: ["xmlhttprequest", "script", "stylesheet", "image", "font", "media", "other"] },
    ["blocking"],
  );
}

// Looks at the page in a tab: its name, the herd's word on it, and what you've done there.
// notify is false when a record lost to a restart is being rebuilt, so nothing is said twice.
async function look(tabId, href, { notify = true } = {}) {
  let url;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  if (!/^https?:$/.test(url.protocol)) return null;
  await ready;
  const m = await memory();
  const site = Lookalike.registrable(url.hostname);
  const id = await Memory.siteId(site);
  const familiar = Memory.familiar(m, id);
  const trusted = !!m.sites[id]?.t;
  const first = Memory.visit(m, id);
  save();
  // Weightless on familiar ground: sites you trust skip the name check.
  const lookalike = trusted ? null : Lookalike.check(url.hostname);
  const fk = herd && !herd.paused ? await Memory.feedKey(site) : null;
  const level = fk ? Feed.effective(Feed.level(herd, fk), herdBlock) : null;
  const prev = (await recall(tabId)) || { tabId };
  // Where the connection was never read (a record rebuilt after a restart), Chrome and Edge
  // can still say from the address whether the page is encrypted.
  // A connection read on another site (the page came from the back-forward cache or a
  // service worker, so no headers were seen) says nothing about this one.
  const same = prev.conn && prev.host === url.hostname;
  const seen = seenConn.get(tabId);
  const fromRequest = seen && seen.host === url.hostname ? seen.conn : null;
  let conn = same ? prev.conn : READS_TLS ? (url.protocol === "https:" ? UNREAD : classify(null, url.protocol)) : classify(undefined, url.protocol);
  if (conn?.level === "unread" && fromRequest) conn = fromRequest;
  const t = { ...prev, tabId, host: url.hostname, conn, site, id, lookalike, firstVisit: first, trusted, familiar, herd: level };
  tabs.set(tabId, t);
  paint(tabId);
  if (!notify) return t;

  if (lookalike?.level === "alarm" && first && !notified.has(site)) {
    notified.add(site);
    browser.notifications.create(`cn-${site}`, {
      type: "basic",
      iconUrl: browser.runtime.getURL(NOTE_ICON),
      title: "Crow's Nest: this site may be an imitation",
      message: `${site}: ${lookalike.reason} Don't sign in or pay here unless you're sure.`,
    });
  }
  // A page the herd blocks, and this install's own checks agree with, is stopped outright.
  if (level === "block" && t.view?.suspicious && !m.sites[id]?.a) {
    browser.tabs.sendMessage(tabId, { type: "cn:stop", verdict: verdict(m, t) }).catch(() => {});
  }
  return t;
}

browser.tabs.onUpdated.addListener((tabId, change, tab) => {
  if (change.status !== "complete" || !tab.url) return;
  look(tabId, tab.url);
});

browser.tabs.onRemoved.addListener(drop);

// ---------- the page script, at the moment of risk ----------

// Fingerprints of the sign-in forms of your other sign-in sites, for the mimicry check.
function homeForms(m, id) {
  const out = [];
  for (const [sid, rec] of Object.entries(m.sites)) if (sid !== id && rec.f && rec.i) out.push({ id: sid, sig: rec.f });
  return out;
}

const FORM_REFRESH_DAYS = 30;

async function fromPage(msg, sender) {
  const tabId = sender.tab?.id;
  if (tabId === undefined || !sender.url) return null;
  await ready;
  let t = await recall(tabId);
  if (!t?.id) t = await look(tabId, sender.url, { notify: false });
  const m = await memory();
  if (!t?.id || Lookalike.registrable(new URL(sender.url).hostname) !== t.site) return null;
  t.pw = true;

  if (msg.type === "pw:hello") {
    const rec = m.sites[t.id];
    const wantForm = !!rec?.i && (!rec.f || Memory.today() - (rec.fd || 0) > FORM_REFRESH_DAYS);
    paint(tabId);
    return { salt: m.secrets.salt, familiar: t.familiar, wantForm };
  }
  if (msg.type === "pw:form") {
    const fp = msg.fp && Array.isArray(msg.fp.sig) ? { sig: msg.fp.sig.slice(0, Mimicry.PERMS), size: Number(msg.fp.size) || 0 } : null;
    if (t.familiar) {
      // Keep the shape of a form you sign into, so a copy elsewhere can be noticed.
      if (fp && fp.size >= Mimicry.MIN_TOKENS) {
        Memory.keepForm(m, t.id, fp.sig);
        save();
      }
      return null;
    }
    const words = Array.isArray(msg.words) ? msg.words.filter((w) => typeof w === "string").slice(0, 40) : [];
    const found = Lookout.formSignals({ fp, words, host: t.host, homes: homeForms(m, t.id), brands: pack?.brands || [], Lookalike });
    t.form = found.form;
    t.claim = found.claim;
    t.fp = fp;
    return verdict(m, t);
  }
  if (msg.type === "pw:secret") {
    const j = Secrets.judge(m, msg.h, t.id, t.familiar);
    t.secret = j.signal;
    return verdict(m, t);
  }
  if (msg.type === "pw:hashme") {
    return { h: await Secrets.hashSecret(String(msg.secret || ""), m.secrets.salt) };
  }
  if (msg.type === "pw:signin") {
    // The sign-in went ahead: this site becomes familiar, and a home for the password.
    Memory.signedIn(m, t.id, { fk: await Memory.feedKey(t.site), nk: await Memory.nameKey(t.site) });
    if (Secrets.okHash(msg.h)) Secrets.learn(m, msg.h, t.id, Memory.today());
    if (t.fp && t.fp.size >= Mimicry.MIN_TOKENS && !m.sites[t.id].f) Memory.keepForm(m, t.id, t.fp.sig);
    t.familiar = true;
    t.secret = null;
    await save(true);
    paint(tabId);
    return true;
  }
  if (msg.type === "pw:answer") {
    if (msg.choice === "allow") {
      Memory.allow(m, t.id);
      t.familiar = true;
    }
    Memory.markAsked(m, t.id);
    await save(true);
    paint(tabId);
    return true;
  }
  return null;
}

// ---------- planned forgetting and the feed timer ----------

// Set once. The background starts again often, and setting an alarm again would restart its clock.
async function alarm(name, info) {
  if (!(await browser.alarms.get(name))) browser.alarms.create(name, info);
}
alarm("cn-forget", { delayInMinutes: 3, periodInMinutes: 1440 });
alarm("cn-feed", { delayInMinutes: 1 + Math.random() * 10, periodInMinutes: 20 });
browser.alarms.onAlarm.addListener(async (a) => {
  if (a.name === "cn-forget") {
    const m = await memory();
    if (Memory.forget(m)) await save(true);
  }
  if (a.name === "cn-feed") await fetchFeed();
});

const ready = memory().then(loadFeed).catch(() => {});

// Supporter theme. The record holds the key and when it last checked out; nothing else.
async function supporterRecord() {
  return (await browser.storage.local.get("supporter")).supporter || null;
}

async function keepKey(key) {
  const v = await Supporter.validate(key);
  if (v.ok) await browser.storage.local.set({ supporter: { key, checkedAt: v.checkedAt, expires: v.expires }, supporterPending: null, supporterAskAfter: null });
  return v;
}

// One look at a checkout still waiting, so a payment made while the background slept is picked up.
async function checkPending() {
  const { supporterPending: p } = await browser.storage.local.get("supporterPending");
  if (!p) return;
  if (Date.now() - p.at > 24 * 3600000) return browser.storage.local.set({ supporterPending: null });
  const got = await Supporter.waitForKey(p, { maxMs: 1, sleep: async () => {} });
  if (got.ok) await keepKey(got.key);
  else if (/ended/.test(got.why)) await browser.storage.local.set({ supporterPending: null });
}

async function supporterStatus() {
  if (!Supporter.LIVE) return { live: false };
  await checkPending();
  let rec = await supporterRecord();
  if (Supporter.active(rec) && Supporter.due(rec)) {
    const v = await Supporter.validate(rec.key);
    if (v.ok) await browser.storage.local.set({ supporter: (rec = { key: rec.key, checkedAt: v.checkedAt, expires: v.expires }) });
    else if (v.lapsed) await browser.storage.local.set({ supporter: (rec = { ...rec, expires: rec.expires || Date.now() - 1 }) });
    else if (v.ok === false) {
      await browser.storage.local.remove("supporter");
      rec = null;
    }
  }
  const got = await browser.storage.local.get(["supporterPending", "installedAt", "supporterAskAfter"]);
  let installedAt = got.installedAt;
  if (!installedAt) await browser.storage.local.set({ installedAt: (installedAt = Date.now()) });
  const on = Supporter.active(rec);
  const ask = got.supporterPending ? null : Supporter.shouldAsk({ rec, installedAt, askAfter: got.supporterAskAfter });
  return { live: true, active: on, waiting: !!got.supporterPending, ask };
}

browser.runtime.onInstalled.addListener(async ({ reason }) => {
  if (reason !== "install") return;
  const { installedAt } = await browser.storage.local.get("installedAt");
  if (!installedAt) await browser.storage.local.set({ installedAt: Date.now() });
});

// Ink (location) and the quiet guards. Pages reach them through ink-bridge.js; the pop-up
// and the map page are the add-on's own pages.
const InkBackground = globalThis.CrowsNestInkBackground;
const MouseGuard = globalThis.CrowsNestMouse;
const PageScripts = globalThis.CrowsNestPageScripts;
InkBackground.init({
  recall, keep, Lookalike, Memory,
  // Turning Crow's Nest off for a site covers the mouse blocker and the page guards.
  onPause: (site, off) => Promise.all([MouseGuard.setOff(site, off), PageScripts.setOff(site, off)]),
  mouse: (list) => MouseGuard.describe(list),
});
MouseGuard.init({ recall, keep, registrable: (h) => Lookalike.registrable(h) })
  .catch(() => {})
  .then(() => PageScripts.init(async () => [...MouseGuard._allowed].filter(([, v]) => v?.dynamic).map(([k]) => k)))
  .catch(() => {});

browser.runtime.onMessage.addListener(async (msg, sender) => {
  if (typeof msg?.type === "string" && msg.type.startsWith("ink:")) {
    const fromExtension = typeof sender.url === "string" && sender.url.startsWith(browser.runtime.getURL(""));
    return InkBackground.handle(msg, sender, { fromExtension });
  }
  if (typeof msg?.type === "string" && msg.type.startsWith("pw:")) return sender.tab ? fromPage(msg, sender) : null;
  if (sender.tab) return null; // everything below is for the popup only
  if (msg?.type === "state") {
    let t = await recall(msg.tabId);
    if (!t?.id) {
      const tab = await browser.tabs.get(msg.tabId).catch(() => null);
      if (tab?.url) t = (await look(msg.tabId, tab.url, { notify: false })) || t;
    }
    if (!t) return null;
    const { host, site, conn, lookalike, firstVisit, view } = t;
    return { host, site, conn, lookalike, firstVisit, view: view && { letter: view.letter, color: view.color, tone: view.tone, why: view.why, reasons: view.reasons } };
  }
  if (msg?.type === "herd:get") return { live: Feed.live(), block: herdBlock };
  if (msg?.type === "herd:set" && typeof msg.block === "boolean") {
    herdBlock = msg.block;
    await browser.storage.local.set({ herdBlock });
    return { live: Feed.live(), block: herdBlock };
  }
  if (msg?.type === "supporter:status") return supporterStatus();
  if (msg?.type === "supporter:buy" && Supporter.LIVE) {
    try {
      const c = await Supporter.startCheckout();
      await browser.storage.local.set({ supporterPending: { checkout: c.checkout, claim: c.claim, at: Date.now() } });
      await browser.tabs.create({ url: c.url });
      Supporter.waitForKey(c).then((got) => got.ok && keepKey(got.key));
      return { ok: true };
    } catch (e) {
      return { ok: false, why: e.message };
    }
  }
  if (msg?.type === "supporter:later") {
    await browser.storage.local.set({ supporterAskAfter: Supporter.nextAsk() });
    return true;
  }
  if (msg?.type === "supporter:key" && Supporter.LIVE) {
    const v = await keepKey(String(msg.key || "").trim());
    return { ok: v.ok, why: v.why };
  }
  if (msg?.type === "trust" && typeof msg.site === "string") {
    const m = await memory();
    Memory.trust(m, await Memory.siteId(msg.site));
    await save(true);
    for (const [tabId, t] of tabs) {
      if (t.site === msg.site) {
        t.lookalike = null;
        t.trusted = true;
        t.familiar = true;
        paint(tabId);
      }
    }
    return true;
  }
  return null;
});
