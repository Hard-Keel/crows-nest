// Copyright 2026 Hard Keel (https://hardkeel.com)
// SPDX-License-Identifier: LicenseRef-PolyForm-Shield-1.0.0
//
// Ink: what a site gets when it asks for your location.
//
// Like a squid's ink cloud, Ink lets a site see roughly where you are without seeing
// where you are. The browser still asks you first; Ink only changes the answer.
//
//   off      the guard is off: sites get the browser's own answer, untouched.
//   spot     the guard is on and you set a spot: every site and tab gets that spot, or one
//            random spot about 1 km from it if you chose that. Every site gets the same
//            answer, so a site sees one steady place, as it would from a real device.
//   blur     the guard is on and no spot is set yet: your real spot, snapped to a cell and
//            moved by planar Laplace noise (geo-indistinguishability: Andres, Bordenabe,
//            Chatzikokolakis and Palamidessi, CCS 2013), about 1 km away. The noise is drawn
//            from a keyed hash of the cell, so asking a hundred times gives the same answer
//            a hundred times and averaging finds nothing.
//
// Your real location is never stored or sent anywhere. It passes through here once per
// question and is dropped.

"use strict";

(() => {
  const EARTH = 6371008.8; // mean Earth radius, meters
  const M_PER_DEG = 111320;

  // Average distance between the real spot and the answer, in meters.
  const LEVELS = { street: 250, neighborhood: 1200, city: 6000, region: 30000 };
  const DEFAULT_LEVEL = "neighborhood";
  // "About 1 km away" from a set spot: somewhere between these, in meters.
  const NEAR_MIN = 800;
  const NEAR_MAX = 1200;
  const MAX_FAVORITES = 5;
  const MAX_NAME = 40;
  // How many people a blur should hide you among, per level, before elastic widening stops.
  const CROWD = { street: 1500, neighborhood: 15000, city: 100000, region: 600000 };
  const MAX_STRETCH = 4;
  // Context for the keyed noise. Changing it moves every answer.
  const LABEL = "crowsnest-ink|cuttlefish|";

  const enc = new TextEncoder();
  const subtle = () => globalThis.crypto.subtle;

  const clampLat = (x) => Math.max(-85, Math.min(85, x));
  const wrapLon = (x) => ((((x + 180) % 360) + 360) % 360) - 180;
  const okLat = (x) => typeof x === "number" && Number.isFinite(x) && x >= -90 && x <= 90;
  const okLon = (x) => typeof x === "number" && Number.isFinite(x) && x >= -180 && x <= 180;

  // ---------- keyed randomness ----------

  async function importKey(secret) {
    return subtle().importKey("raw", secret, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  }

  // Four uniform numbers strictly between 0 and 1, fixed by the key and the message.
  async function uniforms(secret, msg) {
    const key = await importKey(secret);
    const mac = new Uint8Array(await subtle().sign("HMAC", key, enc.encode(LABEL + msg)));
    const dv = new DataView(mac.buffer);
    return [0, 4, 8, 12].map((o) => (dv.getUint32(o) + 0.5) / 4294967296);
  }

  function newSecret() {
    return globalThis.crypto.getRandomValues(new Uint8Array(32));
  }

  // ---------- planar Laplace ----------

  // The lower branch of Lambert's W, for -1/e <= x < 0 (Halley's method).
  function lambertWm1(x) {
    if (!(x >= -1 / Math.E && x < 0)) return NaN;
    let w;
    if (x < -0.3) {
      const p = -Math.sqrt(2 * (1 + Math.E * x));
      w = -1 + p - (p * p) / 3 + (11 / 72) * p * p * p;
    } else {
      const l1 = Math.log(-x);
      const l2 = Math.log(-l1);
      w = l1 - l2 + l2 / l1;
    }
    for (let i = 0; i < 40; i++) {
      const ew = Math.exp(w);
      const f = w * ew - x;
      const step = f / (ew * (w + 1) - ((w + 2) * f) / (2 * w + 2));
      w -= step;
      if (Math.abs(step) < 1e-12 * (1 + Math.abs(w))) break;
    }
    return w;
  }

  // Distance for a planar Laplace with parameter eps, at cumulative probability p.
  // The radius follows Gamma(2, 1/eps): its average is 2/eps.
  function laplaceRadius(eps, p) {
    return -(1 / eps) * (lambertWm1((p - 1) / Math.E) + 1);
  }

  // The point dist meters from (lat, lon) along bearing (radians, clockwise from north).
  function destination(lat, lon, dist, bearing) {
    const d = dist / EARTH;
    const p1 = (lat * Math.PI) / 180;
    const l1 = (lon * Math.PI) / 180;
    const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(bearing));
    const l2 = l1 + Math.atan2(Math.sin(bearing) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2));
    return { lat: (p2 * 180) / Math.PI, lon: wrapLon((l2 * 180) / Math.PI) };
  }

  function distance(a, b) {
    const p1 = (a.lat * Math.PI) / 180;
    const p2 = (b.lat * Math.PI) / 180;
    const dp = p2 - p1;
    const dl = ((b.lon - a.lon) * Math.PI) / 180;
    const h = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
    return 2 * EARTH * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  // The grid cell (about size meters across) that holds a point, and its center.
  function cellOf(lat, lon, size) {
    const latStep = size / M_PER_DEG;
    const i = Math.floor(clampLat(lat) / latStep);
    const cLat = (i + 0.5) * latStep;
    const lonStep = Math.min(360, size / (M_PER_DEG * Math.max(0.05, Math.cos((cLat * Math.PI) / 180))));
    const j = Math.floor((wrapLon(lon) + 180) / lonStep);
    const cLon = wrapLon(-180 + (j + 0.5) * lonStep);
    return { key: `${Math.round(size)}:${i}:${j}`, lat: cLat, lon: cLon };
  }

  // ---------- how many people live nearby ----------

  // places: { lat: Float32Array, lon: Float32Array, pop: Float32Array } from ink/places.tsv.
  // The index buckets them by whole degree for quick lookups.
  function indexPlaces(places) {
    const cells = new Map();
    for (let k = 0; k < places.lat.length; k++) {
      const key = `${Math.floor(places.lat[k])}:${Math.floor(places.lon[k])}`;
      let list = cells.get(key);
      if (!list) cells.set(key, (list = []));
      list.push(k);
    }
    return { ...places, cells };
  }

  // People per square meter around a point, from the towns within reach meters.
  function density(idx, at, reach) {
    if (!idx) return null;
    const dLat = Math.ceil(reach / M_PER_DEG) + 1;
    const dLon = Math.ceil(reach / (M_PER_DEG * Math.max(0.05, Math.cos((at.lat * Math.PI) / 180)))) + 1;
    let people = 0;
    const la = Math.floor(at.lat);
    const lo = Math.floor(at.lon);
    for (let a = la - dLat; a <= la + dLat; a++) {
      for (let o = lo - dLon; o <= lo + dLon; o++) {
        const list = idx.cells.get(`${a}:${((((o + 180) % 360) + 360) % 360) - 180}`);
        if (!list) continue;
        for (const k of list) if (distance(at, { lat: idx.lat[k], lon: idx.lon[k] }) <= reach) people += idx.pop[k];
      }
    }
    return people / (Math.PI * reach * reach);
  }

  // How much to widen the blur around a (blurred) point so it covers a crowd.
  function stretch(idx, at, level) {
    const r = LEVELS[level];
    const d = density(idx, at, Math.max(3 * r, 15000));
    if (d === null) return 1;
    const crowd = d * Math.PI * r * r;
    return Math.max(1, Math.min(MAX_STRETCH, Math.sqrt(CROWD[level] / Math.max(crowd, 1))));
  }

  // ---------- answers ----------

  async function noisy(real, size, secret, msg) {
    const cell = cellOf(real.lat, real.lon, size);
    const [u1, u2, u3] = await uniforms(secret, `${msg}|${cell.key}`);
    const eps = 2 / size;
    const p = destination(cell.lat, cell.lon, laplaceRadius(eps, u1), 2 * Math.PI * u2);
    return { ...p, cell, u3 };
  }

  // A blurred answer for one site. places: an index from indexPlaces, or null for no
  // elastic widening. Returns latitude, longitude and the accuracy to report (meters).
  async function blur(real, { secret, site, level = DEFAULT_LEVEL, places = null }) {
    if (!okLat(real?.lat) || !okLon(real?.lon)) throw new Error("bad location");
    const lv = LEVELS[level] ? level : DEFAULT_LEVEL;
    let size = LEVELS[lv];
    if (places) {
      // Paper's order: blur at the plain level first, pick the widening from that blurred
      // spot, then blur the real spot at the wider size.
      const first = await noisy(real, size, secret, `${site}|${lv}|probe`);
      size *= stretch(places, first, lv);
      size = LEVELS[lv] * Math.pow(2, Math.round(Math.log2(size / LEVELS[lv]) * 2) / 2);
    }
    const out = await noisy(real, size, secret, `${site}|${lv}`);
    const accuracy = Math.round(Math.max(real.accuracy || 0, size * (0.8 + 0.4 * out.u3)));
    return { lat: round6(out.lat), lon: round6(out.lon), accuracy, size: Math.round(size) };
  }

  // Your set spot, as every site gets it: exactly there, or (near) one random spot about
  // 1 km from it, the same for every site until you set another spot. The accuracy figure
  // is 23 to 63 m.
  async function spot(place, { secret, near = false }) {
    if (!okLat(place?.lat) || !okLon(place?.lon)) throw new Error("bad spot");
    const [u1, u2, u3] = await uniforms(secret, `spot|${place.lat.toFixed(5)},${place.lon.toFixed(5)}`);
    const accuracy = 23 + (Math.floor(u3 * 4294967296) % 41);
    if (!near) return { lat: round6(place.lat), lon: round6(place.lon), accuracy };
    const p = destination(place.lat, place.lon, NEAR_MIN + u1 * (NEAR_MAX - NEAR_MIN), 2 * Math.PI * u2);
    return { lat: round6(p.lat), lon: round6(p.lon), accuracy };
  }

  const round6 = (x) => Math.round(x * 1e6) / 1e6;

  // ---------- settings ----------

  function cleanName(s) {
    return String(s ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, MAX_NAME);
  }

  function cleanPlace(p) {
    if (!p || typeof p !== "object") return null;
    const lat = Number(p.lat);
    const lon = Number(p.lon);
    if (!okLat(lat) || !okLon(lon)) return null;
    return { name: cleanName(p.name) || `${lat.toFixed(3)}, ${lon.toFixed(3)}`, lat: round6(lat), lon: round6(lon) };
  }

  // The spot an older version kept, so it carries over: the chosen spot, a spot set as the
  // default or for any one site, or else the first favorite.
  function oldSpot(src) {
    const sites = src.sites && typeof src.sites === "object" ? Object.values(src.sites) : [];
    const favs = Array.isArray(src.favorites) ? src.favorites : [];
    for (const p of [src.spot, src.rule?.spot, ...sites.map((r) => r?.spot), favs[0]]) {
      const c = cleanPlace(p);
      if (c) return c;
    }
    return null;
  }

  // Settings as stored, made safe: anything unknown or broken falls back to the defaults.
  // One location setting for the whole browser: the guard on or off, the spot, and whether
  // sites get the spot exactly (the default) or a random spot about 1 km from it.
  function settings(s) {
    const src = s && typeof s === "object" ? s : {};
    const v2 = src.v === 2;
    const spot = v2 ? cleanPlace(src.spot) : oldSpot(src);
    const out = {
      v: 2,
      // Older versions: a picked spot turns the guard on; only a plain "precise" with no
      // spot anywhere was the guard off.
      guard: v2 ? src.guard !== false : !!spot || src.rule?.mode !== "precise",
      spot,
      near: v2 ? src.near === true : false,
      elastic: src.elastic !== false,
      favorites: (Array.isArray(src.favorites) ? src.favorites : []).map(cleanPlace).filter(Boolean).slice(0, MAX_FAVORITES),
      sensors: src.sensors !== false,
      peek: src.peek !== false,
      paused: {},
    };
    if (src.paused && typeof src.paused === "object") {
      for (const id of Object.keys(src.paused)) if (/^[0-9a-f]{8,64}$/.test(id)) out.paused[id] = true;
    }
    return out;
  }

  // What every site gets: "off", "spot" or "blur" (guard on with no spot yet).
  function modeOf(s) {
    if (!s.guard) return "off";
    return s.spot ? "spot" : "blur";
  }

  function addFavorite(s, place) {
    const p = cleanPlace(place);
    if (!p) return { ok: false, why: "That isn't a place on the map." };
    const same = s.favorites.findIndex((f) => Math.abs(f.lat - p.lat) < 1e-5 && Math.abs(f.lon - p.lon) < 1e-5);
    if (same >= 0) {
      s.favorites[same].name = p.name;
      return { ok: true };
    }
    if (s.favorites.length >= MAX_FAVORITES) return { ok: false, why: `You can keep ${MAX_FAVORITES} favorites. Remove one first.` };
    s.favorites.push(p);
    return { ok: true };
  }

  function removeFavorite(s, i) {
    if (!Number.isInteger(i) || i < 0 || i >= s.favorites.length) return false;
    s.favorites.splice(i, 1);
    return true;
  }

  // One plain sentence for the menu about what every site gets.
  function describe(s) {
    const m = modeOf(s);
    if (m === "off") return "Off: sites get your real location if you allow it.";
    if (m === "blur") return "Every site gets a spot about 1 km from you. Choose a spot on the map to send that instead.";
    return s.near ? `Every site gets a spot about 1 km from ${s.spot.name}.` : `Every site gets ${s.spot.name}, exactly.`;
  }

  // ---------- the peek log ----------

  // What a page tried to read, in plain words, from the counts ink-page.js sends. Fonts are
  // measured on ordinary pages too, so only a burst counts.
  const PEEKS = [
    ["canvas", 1, "hidden drawings (canvas)"],
    ["graphics", 1, "your graphics card"],
    ["audio", 1, "your audio hardware"],
    ["fonts", 40, "which fonts you have"],
    ["network", 1, "your network addresses"],
    ["sensors", 1, "battery or network speed"],
    ["hardware", 1, "your processor and memory"],
  ];
  const PEEK_KINDS = PEEKS.map((p) => p[0]);

  function addPeeks(into, counts) {
    const out = { ...(into || {}) };
    if (!counts || typeof counts !== "object") return out;
    for (const k of PEEK_KINDS) {
      const n = Number(counts[k]);
      if (Number.isFinite(n) && n > 0) out[k] = Math.min(1e6, (out[k] || 0) + Math.floor(n));
    }
    return out;
  }

  // The kinds of reading that cleared their minimum, for the grade.
  function peekKinds(counts) {
    return PEEKS.filter(([k, min]) => (counts?.[k] || 0) >= min).map((p) => p[0]);
  }

  function peekNames(counts) {
    return PEEKS.filter(([k, min]) => (counts?.[k] || 0) >= min).map((p) => p[2]);
  }

  // ---------- places file ----------

  // ink/places.tsv: name, country, region, latitude, longitude, people; largest first.
  function parsePlaces(text) {
    const lines = String(text).split("\n").filter(Boolean);
    const n = lines.length;
    const out = { name: new Array(n), cc: new Array(n), region: new Array(n), lat: new Float32Array(n), lon: new Float32Array(n), pop: new Float32Array(n) };
    for (let k = 0; k < n; k++) {
      const f = lines[k].split("\t");
      out.name[k] = f[0];
      out.cc[k] = f[1];
      out.region[k] = f[2];
      out.lat[k] = Number(f[3]);
      out.lon[k] = Number(f[4]);
      out.pop[k] = Number(f[5]);
    }
    return out;
  }

  globalThis.CrowsNestInk = {
    LEVELS, DEFAULT_LEVEL, MAX_FAVORITES, LABEL, NEAR_MIN, NEAR_MAX,
    lambertWm1, laplaceRadius, destination, distance, cellOf, uniforms, newSecret,
    indexPlaces, density, stretch, blur, spot,
    settings, modeOf, addFavorite, removeFavorite, cleanPlace, cleanName, describe, parsePlaces,
    addPeeks, peekNames, peekKinds, PEEK_KINDS,
  };
})();
