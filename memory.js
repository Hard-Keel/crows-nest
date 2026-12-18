// Copyright 2026 Hard Keel (https://hardkeel.com)
// SPDX-License-Identifier: LicenseRef-PolyForm-Shield-1.0.0
//
// Crow's Nest memory: what it remembers about the sites you use, all of it on this
// computer. Sites are kept as truncated hashes, never as names or addresses, and
// never with how you got there (no referrers, no links followed, no navigation path).
//
// Planned forgetting: any site you haven't visited in six months is erased, along
// with everything tied to it (sign-ins, allows, the shape of its sign-in form, and
// its place as a home for a saved secret hash).
//
// Plain script so Firefox can load it in the background; tests load it via globalThis.

(function (root) {
  "use strict";

  const DAY_MS = 86400000;
  // Six months, rounded up to the next odd day on purpose.
  const FORGET_DAYS = 183;
  // Most sites remembered at once; the oldest visits go first.
  const MAX_SITES = 20000;

  const today = (now = Date.now()) => Math.floor(now / DAY_MS);
  const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

  async function sha256(text) {
    return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  }

  // The local id for a site, unchanged since 0.1 so existing memory carries over.
  async function siteId(site) {
    return hex((await sha256(`crowsnest:${site}`)).slice(0, 12));
  }

  // The key the signed herd feed uses for a site. Only ever compared on this computer.
  async function feedKey(site) {
    return hex((await sha256(`hk-herd-v1|site|${site}`)).slice(0, 16));
  }

  // Opens the encrypted site name a confirmed-fake feed entry carries, so an antibody
  // warning can say which site it was without the extension keeping names.
  async function nameKey(site) {
    return hex(await sha256(`hk-herd-v1|name|${site}`));
  }

  // A fresh, empty memory.
  function empty() {
    return { v: 2, sites: {}, secrets: { salt: null, list: [] }, asks: { day: 0, count: 0 }, notified: [] };
  }

  // Carries 0.1/0.2 memory (two arrays of hashes) into the 0.3 layout.
  function migrate(stored, now = Date.now()) {
    const m = stored && stored.v === 2 ? stored : empty();
    const d = today(now);
    for (const id of stored?.legacySeen || []) if (!m.sites[id]) m.sites[id] = { s: d };
    for (const id of stored?.legacyTrusted || []) m.sites[id] = { ...(m.sites[id] || { s: d }), t: 1 };
    return m;
  }

  function site(m, id) {
    return m.sites[id] || null;
  }

  // Records a visit. Returns true the first time this site is seen.
  function visit(m, id, now = Date.now()) {
    const d = today(now);
    const rec = m.sites[id];
    if (rec) {
      rec.s = d;
      return false;
    }
    m.sites[id] = { s: d };
    trim(m);
    return true;
  }

  function trust(m, id, now = Date.now()) {
    m.sites[id] = { ...(m.sites[id] || {}), s: today(now), t: 1 };
  }

  // A sign-in happened here today. fk and nk are this site's feed and name keys,
  // kept only for sites you sign into, so antibody memory can check them later.
  function signedIn(m, id, { fk, nk } = {}, now = Date.now()) {
    const d = today(now);
    const rec = (m.sites[id] = { ...(m.sites[id] || {}), s: d, i: d });
    if (!rec.i0) rec.i0 = d;
    if (fk) rec.fk = fk;
    if (nk) rec.nk = nk;
  }

  // The person chose "Allow" or "Let me through" here. It stays allowed for them.
  function allow(m, id, now = Date.now()) {
    m.sites[id] = { ...(m.sites[id] || {}), s: today(now), a: 1 };
  }

  // The shape of this site's sign-in form, so a copy of it elsewhere can be noticed.
  function keepForm(m, id, signature, now = Date.now()) {
    m.sites[id] = { ...(m.sites[id] || {}), s: today(now), f: signature, fd: today(now) };
  }

  // Familiar ground: you trusted it, allowed it, or signed in here before.
  function familiar(m, id) {
    const r = m.sites[id];
    return !!(r && (r.t || r.a || r.i));
  }

  function trim(m) {
    const ids = Object.keys(m.sites);
    if (ids.length <= MAX_SITES) return;
    ids.sort((a, b) => m.sites[a].s - m.sites[b].s);
    for (const id of ids.slice(0, ids.length - MAX_SITES)) forgetSite(m, id);
  }

  function forgetSite(m, id) {
    delete m.sites[id];
    for (const s of m.secrets.list) s.homes = s.homes.filter((h) => h !== id);
    m.secrets.list = m.secrets.list.filter((s) => s.homes.length);
    m.notified = m.notified.filter((n) => n !== id);
  }

  // Planned forgetting. Returns how many sites were erased.
  function forget(m, now = Date.now()) {
    const cutoff = today(now) - FORGET_DAYS;
    let n = 0;
    for (const id of Object.keys(m.sites)) {
      if (m.sites[id].s < cutoff) {
        forgetSite(m, id);
        n++;
      }
    }
    return n;
  }

  // At most three Ask pop-ups a day. Blocks are not counted.
  const ASKS_PER_DAY = 3;
  function mayAsk(m, now = Date.now()) {
    const d = today(now);
    return m.asks.day !== d || m.asks.count < ASKS_PER_DAY;
  }
  function countAsk(m, now = Date.now()) {
    const d = today(now);
    if (m.asks.day !== d) m.asks = { day: d, count: 0 };
    m.asks.count++;
  }

  // One pop-up per thing, ever.
  function asked(m, id) {
    return !!m.sites[id]?.q;
  }
  function markAsked(m, id, now = Date.now()) {
    m.sites[id] = { ...(m.sites[id] || { s: today(now) }), q: 1 };
  }

  root.CrowsNestMemory = {
    DAY_MS, FORGET_DAYS, MAX_SITES, ASKS_PER_DAY,
    today, hex, sha256, siteId, feedKey, nameKey,
    empty, migrate, site, visit, trust, signedIn, allow, keepForm, familiar,
    forget, forgetSite, mayAsk, countAsk, asked, markAsked,
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
