// Copyright 2026 Hard Keel (https://hardkeel.com)
// SPDX-License-Identifier: LicenseRef-PolyForm-Shield-1.0.0
//
// Crow's Nest secrets with a home. When you sign in somewhere, it keeps a salted,
// slow hash of the password you used and notes the site as that password's home.
// The password itself is never stored, logged or sent. If a password with a home
// starts heading to a site that isn't one of its homes, and that site is new to you,
// Crow's Nest stops you before it's sent, however perfect the page looks.
// Phishing kits change; your password doesn't.
//
// The salt is random per install and never leaves this computer, so the hashes are
// useless anywhere else, and the slow hash makes guessing them from a stolen
// profile expensive.

(function (root) {
  "use strict";

  // PBKDF2 rounds. Odd on purpose.
  const ITERATIONS = 120011;
  // Shorter entries are PINs or typos, not passwords worth tracking.
  const MIN_LENGTH = 6;
  const MAX_SECRETS = 200;
  const MAX_HOMES = 50;

  const b64 = (bytes) => btoa(String.fromCharCode(...bytes));
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

  function newSalt() {
    return b64(crypto.getRandomValues(new Uint8Array(16)));
  }

  // Runs wherever the password already is (the page's content script), so only the
  // hash ever crosses into the rest of the extension.
  async function hashSecret(secret, salt) {
    if (typeof secret !== "string" || secret.length < MIN_LENGTH || !salt) return null;
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: unb64(salt), iterations: ITERATIONS }, key, 128);
    return Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, "0")).join("");
  }

  const okHash = (h) => typeof h === "string" && /^[0-9a-f]{32}$/.test(h);

  // What a typed password means on this site. Returns a detector signal or null.
  //   home:      this password belongs here.
  //   unknown:   a password Crow's Nest hasn't seen; it learns it at sign-in.
  //   reuse:     it has a home elsewhere, but you already sign in here (quiet).
  //   stranger:  it has a home elsewhere, and this site is new to you (the warning).
  function judge(m, h, id, familiar) {
    if (!okHash(h)) return { kind: "unknown", signal: null };
    const entry = m.secrets.list.find((s) => s.h === h);
    if (!entry) return { kind: "unknown", signal: null };
    if (entry.homes.includes(id)) return { kind: "home", signal: null };
    if (familiar) {
      return { kind: "reuse", signal: { id: "secret.reuse", strength: 0.15, homes: entry.homes.length } };
    }
    return { kind: "stranger", signal: { id: "secret.stranger", strength: 0.6, homes: entry.homes.length } };
  }

  // A sign-in went ahead: this site becomes a home for the password.
  function learn(m, h, id, day) {
    if (!okHash(h)) return;
    let entry = m.secrets.list.find((s) => s.h === h);
    if (!entry) {
      entry = { h, homes: [], d: day };
      m.secrets.list.push(entry);
      if (m.secrets.list.length > MAX_SECRETS) {
        m.secrets.list.sort((a, b) => b.d - a.d);
        m.secrets.list.length = MAX_SECRETS;
      }
    }
    entry.d = day;
    if (!entry.homes.includes(id)) entry.homes.push(id);
    if (entry.homes.length > MAX_HOMES) entry.homes.splice(0, entry.homes.length - MAX_HOMES);
  }

  root.CrowsNestSecrets = { ITERATIONS, MIN_LENGTH, MAX_SECRETS, MAX_HOMES, newSalt, hashSecret, judge, learn, okHash };
})(typeof globalThis !== "undefined" ? globalThis : this);
