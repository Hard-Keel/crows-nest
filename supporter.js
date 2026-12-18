// Copyright 2026 Hard Keel (https://hardkeel.com)
// SPDX-License-Identifier: LicenseRef-PolyForm-Shield-1.0.0
//
// Crow's Nest supporter theme: an alternate look for the popup with a thank-you badge.
// Every check Crow's Nest makes is free and stays free; the theme is the only thing sold.
// A theme key lasts one year. Once a year the popup asks, once, whether the person would like
// to support Crow's Nest (or renew); "Not now" puts the question away for another year.
//
// Buying: the person presses Unlock in the popup. The background asks Hard Keel's license
// service for a Polar checkout (it sends only which item is being bought), opens it in a tab,
// and waits for the key. The key is then checked with Polar directly. A key from the receipt
// email works too. Nothing about browsing is ever sent: no sites, no history, no hashes.

"use strict";

(() => {
  const LICENSE_API = "https://license.hardkeel.com";
  const POLAR_API = "https://api.polar.sh";
  // Polar organization id, public by design (it is in every checkout link).
  const POLAR_ORG = "1073f7bd-9ec5-423b-983b-12d5bd34c35d";
  const ITEM = "crowsnest-supporter";
  // Off until the license service lists the item. Until then the popup shows nothing about it.
  const LIVE = false;
  const POLL_MS = 2700;
  const WAIT_MS = 30 * 60000;
  // A theme that checked out is rechecked this often; a failed check keeps it.
  const RECHECK_DAYS = 30;

  const okKey = (k) => typeof k === "string" && k.length >= 8 && k.length <= 200;

  async function validate(key, { fetchImpl = fetch, now = Date.now() } = {}) {
    if (!okKey(key)) return { ok: false, why: "That doesn't look like a license key." };
    try {
      const res = await fetchImpl(`${POLAR_API}/v1/customer-portal/license-keys/validate`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key, organization_id: POLAR_ORG }),
      });
      const j = res.ok ? await res.json() : null;
      if (!j || j.status !== "granted") return { ok: false, why: "That key isn't active." };
      const expires = j.expires_at ? Date.parse(j.expires_at) : null;
      if (expires && expires < now) return { ok: false, lapsed: true, why: "That key's supporter year is over." };
      return { ok: true, checkedAt: now, expires: Number.isFinite(expires) ? expires : null };
    } catch {
      return { ok: null, why: "Couldn't reach the license check. Try again in a minute." };
    }
  }

  async function startCheckout({ fetchImpl = fetch } = {}) {
    const res = await fetchImpl(`${LICENSE_API}/v1/checkout`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ item: ITEM }),
    });
    if (!res.ok) throw new Error("The store didn't answer. Try again in a minute.");
    const j = await res.json();
    if (typeof j?.url !== "string" || !j.url.startsWith("https://") || !j.checkout || !j.claim) throw new Error("The store sent an odd answer.");
    return j;
  }

  async function waitForKey({ checkout, claim }, { fetchImpl = fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = () => Date.now(), maxMs = WAIT_MS } = {}) {
    const until = now() + maxMs;
    while (now() < until) {
      try {
        const res = await fetchImpl(`${LICENSE_API}/v1/claim?checkout=${encodeURIComponent(checkout)}&claim=${encodeURIComponent(claim)}`);
        if (res.ok) {
          const j = await res.json();
          if (j.state === "paid" && okKey(j.key)) return { ok: true, key: j.key };
          if (j.state === "ended") return { ok: false, why: "The checkout ended without a payment." };
        }
      } catch {
        // Keep waiting; the network may come back.
      }
      await sleep(POLL_MS);
    }
    return { ok: false, why: "Still waiting on the payment. If you paid, enter the key from your receipt email." };
  }

  // Whether a stored supporter record still needs a fresh check.
  const due = (rec, now = Date.now()) => !rec?.checkedAt || now - rec.checkedAt > RECHECK_DAYS * 86400000;

  // Whether a stored theme is on now. Its year ends on the key's own date, online or not.
  const active = (rec, now = Date.now()) => !!rec?.key && !(rec.expires && rec.expires < now);

  const DAY = 86400000;
  // The first ask comes this long after install, so nobody is asked before they've used it.
  const FIRST_ASK_DAYS = 14;
  // A pledge drive, four times a year: the first week of January, April, July and October.
  // The note shows in the popup only, and only during those weeks.
  const DRIVE_MONTHS = [0, 3, 6, 9];
  const DRIVE_DAYS = 7;

  const inDrive = (now) => {
    const d = new Date(now);
    return DRIVE_MONTHS.includes(d.getMonth()) && d.getDate() <= DRIVE_DAYS;
  };

  // Whether the popup shows the pledge-drive note. Never while a theme is on, never outside a
  // drive week, never in the first two weeks, and not again in a drive once put away.
  function shouldAsk({ rec, installedAt, askAfter, now = Date.now() }) {
    if (active(rec, now)) return null;
    if (!inDrive(now)) return null;
    if (askAfter && now < askAfter) return null;
    if (rec?.expires && rec.expires < now) return "renew";
    if (!installedAt || now - installedAt < FIRST_ASK_DAYS * DAY) return null;
    return "support";
  }

  // "Not now" puts the note away until the next drive.
  const nextAsk = (now = Date.now()) => now + (DRIVE_DAYS + 1) * DAY;

  globalThis.CrowsNestSupporter = { LIVE, ITEM, validate, startCheckout, waitForKey, due, okKey, active, shouldAsk, nextAsk };
})();
