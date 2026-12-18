// Copyright 2026 Hard Keel (https://hardkeel.com)
// SPDX-License-Identifier: LicenseRef-PolyForm-Shield-1.0.0
//
// Ink and the quiet guards, background half: answers ink-page.js (through ink-bridge.js),
// the pop-up and the map page. Settings live in local storage. The key that makes each
// site's blur its own never leaves this script. Your real location is used for one answer
// and dropped; nothing about where you are is kept. With a spot set, it isn't used at all.

"use strict";

(() => {
  const Ink = globalThis.CrowsNestInk;
  let deps = null; // { recall, keep, Lookalike, Memory, onPause, mouse }
  let state = null;
  let secret = null;
  let places = null;
  let placesLoading = null;

  const b64 = (u8) => btoa(String.fromCharCode(...u8));
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

  async function load() {
    if (state && secret) return state;
    const got = await browser.storage.local.get(["ink", "inkSecret"]);
    state = Ink.settings(got.ink);
    // Settings from an older version move to the one browser-wide setting right away.
    if (got.ink && got.ink.v !== state.v) await browser.storage.local.set({ ink: state });
    if (typeof got.inkSecret === "string" && got.inkSecret.length >= 40) secret = unb64(got.inkSecret);
    else {
      secret = Ink.newSecret();
      await browser.storage.local.set({ inkSecret: b64(secret) });
    }
    return state;
  }

  const store = () => browser.storage.local.set({ ink: state });

  function placeIndex() {
    if (!state.elastic) return Promise.resolve(null);
    if (places) return Promise.resolve(places);
    placesLoading ||= fetch(browser.runtime.getURL("ink/places.tsv"))
      .then((r) => r.text())
      .then((t) => (places = Ink.indexPlaces(Ink.parsePlaces(t))))
      .catch(() => null);
    return placesLoading;
  }

  // The site of the frame asking, from the browser's record of it, never from the page.
  function frameSite(sender) {
    for (const href of [sender.url, sender.origin, sender.tab?.url]) {
      try {
        const u = new URL(href);
        if (/^https?:$/.test(u.protocol)) return deps.Lookalike.registrable(u.hostname);
      } catch {
        // try the next
      }
    }
    return null;
  }

  const num = (x) => (typeof x === "number" && Number.isFinite(x) ? x : NaN);

  // Note in the tab's record what the page was given, for the menu's one line.
  async function noteGiven(sender, site, mode) {
    if (!sender.tab) return;
    const t = await deps.recall(sender.tab.id);
    if (t) {
      t.ink = { site, mode };
      deps.keep(t);
    }
  }

  async function fromPage(msg, sender) {
    const s = await load();
    const site = frameSite(sender);
    if (!site) return null;
    const id = await deps.Memory.siteId(site);
    // The site switch covers the mouse blocker, the battery and connection guard and the
    // read log. Location is one setting for the whole browser, so every tab gets the same.
    const paused = !!s.paused[id];
    const mode = Ink.modeOf(s);

    if (msg.type === "ink:policy") {
      const quiet = { sensors: paused ? false : s.sensors, peek: paused ? false : s.peek };
      if (mode === "off") return { mode: "precise", ...quiet };
      if (mode === "spot") {
        // The spot itself goes to the page up front, so the answer needs no round trip and
        // the real location never has to leave the page. It's the made-up spot, not yours.
        const a = await Ink.spot(s.spot, { secret, near: s.near });
        return { mode: "spot", lat: a.lat, lon: a.lon, accuracy: a.accuracy, ...quiet };
      }
      return { mode: "blur", ...quiet };
    }

    if (msg.type === "ink:used") {
      if (mode === "spot") await noteGiven(sender, site, s.near ? "near" : "spot");
      return true;
    }

    if (msg.type === "ink:locate") {
      const d = msg.data || {};
      const real = { lat: num(d.lat), lon: num(d.lon), accuracy: Math.max(0, num(d.accuracy) || 0) };
      if (!(Math.abs(real.lat) <= 90) || !(Math.abs(real.lon) <= 180)) return null;
      let out = null;
      if (mode === "off") out = { lat: real.lat, lon: real.lon, accuracy: real.accuracy, keepMotion: true };
      else if (mode === "spot") out = await Ink.spot(s.spot, { secret, near: s.near });
      // The same blur for every site, so every tab sees one place.
      else out = await Ink.blur(real, { secret, site: "everywhere", level: Ink.DEFAULT_LEVEL, places: await placeIndex() });
      if (out) await noteGiven(sender, site, mode === "spot" ? (s.near ? "near" : "spot") : mode);
      return out && { lat: out.lat, lon: out.lon, accuracy: out.accuracy, keepMotion: !!out.keepMotion };
    }

    // The page's location log: what it asked and what it got, kept with the tab for the
    // menu. Only short plain notes the page script wrote, never a position.
    if (msg.type === "ink:diag" && sender.tab && Array.isArray(msg.data)) {
      const t = await deps.recall(sender.tab.id);
      if (t) {
        const clean = msg.data.slice(0, 40).map((e) => ({
          ms: Math.max(0, Math.round(num(e?.ms) || 0)),
          what: String(e?.what ?? "").slice(0, 60),
          detail: String(e?.detail ?? "").slice(0, 120),
          frame: !!e?.frame,
        }));
        if (t.inkLogSite !== site) t.inkLog = [];
        t.inkLogSite = site;
        t.inkLog = [...(t.inkLog || []), ...clean].slice(-12);
        deps.keep(t);
      }
      return true;
    }

    if (msg.type === "ink:peek" && sender.tab && s.peek && !paused) {
      const t = await deps.recall(sender.tab.id);
      if (t) {
        t.peek = Ink.addPeeks(t.peek, msg.data);
        deps.keep(t);
      }
      return true;
    }
    return null;
  }

  // ---------- WebRTC seal ----------

  const rtc = () => browser.privacy?.network?.webRTCIPHandlingPolicy;

  async function webrtcStatus() {
    const granted = await browser.permissions.contains({ permissions: ["privacy"] }).catch(() => false);
    if (!granted) return { available: true, granted: false, on: false };
    const p = rtc();
    if (!p) return { available: false, granted: true, on: false };
    const got = await p.get({}).catch(() => null);
    return {
      available: true,
      granted: true,
      on: got?.value === "default_public_interface_only",
      blocked: got?.levelOfControl === "controlled_by_other_extensions" || got?.levelOfControl === "not_controllable",
    };
  }

  async function setWebrtc(on) {
    const p = rtc();
    if (!p) return webrtcStatus();
    try {
      if (on) await p.set({ value: "default_public_interface_only" });
      else await p.clear({});
    } catch {
      // Another add-on or a policy holds the setting; the status says so.
    }
    return webrtcStatus();
  }

  // ---------- the pop-up and the map page ----------

  async function view(tabId) {
    const s = await load();
    const out = {
      guard: s.guard,
      spot: s.spot,
      near: s.near,
      mode: Ink.modeOf(s),
      says: Ink.describe(s),
      elastic: s.elastic,
      sensors: s.sensors,
      peek: s.peek,
      favorites: s.favorites,
      max: Ink.MAX_FAVORITES,
      webrtc: await webrtcStatus(),
    };
    if (Number.isInteger(tabId)) {
      const t = await deps.recall(tabId);
      let site = t?.site || null;
      if (!site) {
        const tab = await browser.tabs.get(tabId).catch(() => null);
        try {
          const u = new URL(tab?.url);
          if (/^https?:$/.test(u.protocol)) site = deps.Lookalike.registrable(u.hostname);
        } catch {
          site = null;
        }
      }
      if (site) {
        const id = await deps.Memory.siteId(site);
        out.site = { name: site, paused: !!s.paused[id] };
      }
      out.asked = t?.ink || null;
      out.log = Array.isArray(t?.inkLog) && t.inkLogSite === site ? t.inkLog : [];
      out.peeks = Ink.peekNames(t?.peek);
      out.mouse = deps.mouse ? deps.mouse(t?.mouse) : [];
    }
    return out;
  }

  async function change(c) {
    const s = await load();
    if (!c || typeof c !== "object") return { ok: false };
    let r = { ok: true };
    if (typeof c.site === "string" && c.site && "pause" in c) {
      const id = await deps.Memory.siteId(deps.Lookalike.registrable(c.site));
      if (c.pause) s.paused[id] = true;
      else delete s.paused[id];
      // The switch covers the mouse tracking blocker too.
      await deps.onPause?.(deps.Lookalike.registrable(c.site), !!c.pause);
    }
    for (const k of ["guard", "near", "elastic", "sensors", "peek"]) if (typeof c[k] === "boolean") s[k] = c[k];
    if ("spot" in c) {
      s.spot = c.spot ? Ink.cleanPlace(c.spot) : null;
      // Setting a spot means you want it sent: the guard comes on with it.
      if (s.spot) s.guard = true;
    }
    if (c.favorite) r = Ink.addFavorite(s, c.favorite);
    if (Number.isInteger(c.unfavorite)) Ink.removeFavorite(s, c.unfavorite);
    if (c.rename && Number.isInteger(c.rename.index) && s.favorites[c.rename.index]) {
      const name = Ink.cleanName(c.rename.name);
      if (name) s.favorites[c.rename.index].name = name;
    }
    state = Ink.settings(s);
    await store();
    return r;
  }

  async function handle(msg, sender, { fromExtension }) {
    if (["ink:policy", "ink:locate", "ink:peek", "ink:used", "ink:diag"].includes(msg.type)) return fromExtension ? null : fromPage(msg, sender);
    if (!fromExtension) return null;
    if (msg.type === "ink:get") return view(msg.tabId);
    if (msg.type === "ink:set") return change(msg.change);
    if (msg.type === "ink:webrtc") return typeof msg.on === "boolean" ? setWebrtc(msg.on) : webrtcStatus();
    return null;
  }

  globalThis.CrowsNestInkBackground = { init: (d) => (deps = d), handle, load };
})();
