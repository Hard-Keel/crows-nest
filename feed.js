// Copyright 2026 Hard Keel (https://hardkeel.com)
// SPDX-License-Identifier: LicenseRef-PolyForm-Shield-1.0.0
//
// Crow's Nest signed feed: herd warnings and rule packs.
//
// Both arrive as static files signed twice, with Ed25519 and ML-DSA-65. Anything not
// signed by both of our keys is thrown away, so a compromised server or CDN can't push
// a bad warning to every install. Sequence numbers only go up (no replaying an old
// file) and every file and entry expires, so an offline laptop never keeps stale
// warnings. Entries are truncated hashes: Crow's Nest hashes the site you're on and
// compares on this computer, so it never asks anyone about a site.
//
// Rule packs carry data only (brand form fingerprints, extra trusted names, detector
// weights). They never carry code.

(function (root) {
  "use strict";

  const FORMAT = "hk-feed-1";
  const BASE = "https://feed.hardkeel.com/crowsnest/v1/";
  const URLS = { herd: `${BASE}herd.json`, rules: `${BASE}rules.json` };
  // Our public keys, base64. Empty until the signing keys are made on Hard Keel's own
  // machine; while empty, nothing is fetched and the herd is simply off.
  const KEYS = { ed25519: "", mldsa65: "" };
  const LEVELS = new Set(["watch", "caution", "ask", "block"]);
  const MAX_BYTES = 4 * 1024 * 1024;

  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const live = (keys = KEYS) => !!(keys.ed25519 && keys.mldsa65);

  // The exact bytes both signatures cover: the format line, then the body as sent.
  function signedBytes(bodyB64) {
    const head = new TextEncoder().encode(`${FORMAT}\n`);
    const body = unb64(bodyB64);
    const out = new Uint8Array(head.length + body.length);
    out.set(head);
    out.set(body, head.length);
    return { out, body };
  }

  // Checks both signatures and the basics. Returns { ok, body } or { ok: false, why }.
  function open(envelope, { keys = KEYS, noble = root.CrowsNestNoble, kind, now = Date.now() } = {}) {
    try {
      if (!live(keys)) return { ok: false, why: "no keys" };
      if (!envelope || envelope.format !== FORMAT || typeof envelope.body !== "string") return { ok: false, why: "format" };
      if (envelope.body.length > MAX_BYTES) return { ok: false, why: "too big" };
      const { out, body } = signedBytes(envelope.body);
      const sig = envelope.sig || {};
      if (!sig.ed25519 || !sig.mldsa65) return { ok: false, why: "unsigned" };
      if (!noble.ed25519Verify(unb64(sig.ed25519), out, unb64(keys.ed25519))) return { ok: false, why: "ed25519" };
      if (!noble.mldsa65Verify(unb64(sig.mldsa65), out, unb64(keys.mldsa65))) return { ok: false, why: "ml-dsa" };
      const parsed = JSON.parse(new TextDecoder().decode(body));
      if (parsed.product !== "crowsnest" || (kind && parsed.kind !== kind)) return { ok: false, why: "wrong file" };
      if (!Number.isSafeInteger(parsed.seq) || parsed.seq < 1) return { ok: false, why: "sequence" };
      if (!(Date.parse(parsed.expires) > now)) return { ok: false, why: "expired" };
      return { ok: true, body: parsed };
    } catch {
      return { ok: false, why: "unreadable" };
    }
  }

  // Takes a newly opened body over the one we hold, only if it's newer.
  function newer(held, body) {
    return !held || body.seq > held.seq;
  }

  const okKey = (k) => typeof k === "string" && /^[0-9a-f]{32}$/.test(k);

  // Keeps the herd entries that are well formed and not yet expired.
  function herdIndex(body, day) {
    const index = new Map();
    if (!body || body.paused) return { paused: !!body?.paused, index, watch: new Set() };
    for (const e of body.entries || []) {
      if (!okKey(e.k) || e.lane !== "site" || !LEVELS.has(e.level)) continue;
      if (!(Number.isInteger(e.exp) && e.exp >= day)) continue;
      index.set(e.k, e);
    }
    const watch = new Set((body.watch || []).filter((w) => okKey(w.k) && w.lane === "site" && Number.isInteger(w.exp) && w.exp >= day).map((w) => w.k));
    return { paused: false, index, watch };
  }

  function level(herd, fk) {
    if (!herd || herd.paused) return null;
    return herd.index.get(fk)?.level || (herd.watch.has(fk) ? "watch" : null);
  }

  // The person's "Block known herd threats" setting (on unless they turned it off). Off,
  // a herd Block is shown as a question instead: the warning stays, the stop never fires.
  function effective(lvl, blockOn) {
    return lvl === "block" && blockOn === false ? "ask" : lvl;
  }

  // Antibody memory: sign-ins on this computer to sites the herd has since confirmed
  // as fake. Checks only what's already here; asks nobody anything.
  function antibodies(herd, m) {
    const hits = [];
    if (!herd || herd.paused) return hits;
    for (const [id, rec] of Object.entries(m.sites)) {
      if (!rec.i || !rec.fk || m.notified.includes(id)) continue;
      const e = herd.index.get(rec.fk);
      if (e && (e.level === "block" || e.confirmed === true)) hits.push({ id, entry: e, day: rec.i });
    }
    return hits;
  }

  // A confirmed entry may carry the site's name, sealed so only installs that know the
  // site can read it. Returns the name, or null.
  async function openName(entry, nk) {
    try {
      if (!entry?.n?.iv || !entry?.n?.ct || !/^[0-9a-f]{64}$/.test(nk || "")) return null;
      const raw = Uint8Array.from(nk.match(/../g), (h) => parseInt(h, 16));
      const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]);
      const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(entry.n.iv) }, key, unb64(entry.n.ct));
      const name = new TextDecoder().decode(plain);
      return /^[a-z0-9.-]{1,253}$/.test(name) ? name : null;
    } catch {
      return null;
    }
  }

  const okDomain = (d) => typeof d === "string" && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d) && d.length <= 253;
  const okSig = (s, perms) => Array.isArray(s) && s.length === perms && s.every((n) => Number.isInteger(n) && n >= 0 && n <= 0xffffffff);

  // Pulls the usable data out of a rule pack. Anything malformed is dropped.
  function rules(body, perms = 64) {
    if (!body) return null;
    return {
      seq: body.seq,
      brands: (body.brands || []).filter((b) => typeof b.name === "string" && b.name.length <= 40 && okDomain(b.domain) && okSig(b.sig, perms)).slice(0, 500),
      trusted: (body.trusted || []).filter(okDomain).slice(0, 5000),
      owned: (body.owned || []).filter(okDomain).slice(0, 5000),
      weights: body.weights && typeof body.weights === "object" ? body.weights : {},
    };
  }

  root.CrowsNestFeed = { FORMAT, URLS, KEYS, LEVELS, live, signedBytes, open, newer, herdIndex, level, effective, antibodies, openName, rules };
})(typeof globalThis !== "undefined" ? globalThis : this);
