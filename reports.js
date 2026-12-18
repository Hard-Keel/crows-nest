// Copyright 2026 Hard Keel (https://hardkeel.com)
// SPDX-License-Identifier: LicenseRef-PolyForm-Shield-1.0.0
//
// Crow's Nest threat reports for the herd. Off until the herd service exists
// (REPORT_URL is empty), so today nothing is ever sent.
//
// When it's on, sharing is opt-out and carries threat data only: the registrable
// domain of a site this install's own checks found suspicious, or of a site already
// on the feed's watch list that this install reached, with which checks fired and a
// coarse band. Never a full address, a path, a page, a form value, how you got to the
// site (no referrer, no link you followed, no navigation path), your IP address, or
// anything that ties one day's reports to another's. Turning it off never removes
// any protection.

(function (root) {
  "use strict";

  const REPORT_URL = "";
  const MAX_QUEUE = 50;
  const FIELDS = ["day_token", "hour_bucket", "product", "version", "browser_family", "kind", "indicator", "met", "verdict", "band", "fired", "age_band"];

  // A token that changes every day and can't be tied to yesterday's: HMAC(install secret, day).
  async function dayToken(secretB64, day) {
    const raw = Uint8Array.from(atob(secretB64), (c) => c.charCodeAt(0));
    const key = await crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`hk-day|${day}`)));
    return Array.from(mac.slice(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
  }

  const band = (r) => (r >= 0.75 ? "high" : r >= 0.35 ? "medium" : "low");
  const ageBand = (installedDay, day) => (day - installedDay < 1 ? "day" : day - installedDay < 7 ? "week" : "older");

  // Builds one report. `site` is the registrable domain only; anything else is refused.
  function build({ token, now = Date.now(), version, site, met, suspicious, risk, fired, installedDay }) {
    if (typeof site !== "string" || !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(site)) return null;
    const day = Math.floor(now / 86400000);
    return {
      day_token: token,
      hour_bucket: Math.floor(now / 3600000),
      product: "crowsnest",
      version: String(version || ""),
      browser_family: "firefox",
      kind: "site",
      indicator: site,
      met: !!met,
      verdict: suspicious ? "suspicious" : "clean",
      band: band(risk || 0),
      fired: [...new Set(fired || [])].filter((f) => /^[a-z]+\.[a-z]+$/.test(f)).slice(0, 12),
      age_band: ageBand(installedDay ?? day, day),
    };
  }

  // Whether a visit to this site should be reported at all: only if this install's own
  // checks found it suspicious, or it's already on the watch list. Nothing else.
  const worthReporting = ({ suspicious, watched }) => !!(suspicious || watched);

  function enqueue(queue, report) {
    if (!report) return queue;
    const q = [...(queue || []), report];
    return q.slice(-MAX_QUEUE);
  }

  const sending = () => !!REPORT_URL;

  // EU and UK users may need to choose sharing at install rather than have it on by
  // default (legality review, Dec 13). This tells the install screen which to show:
  // "ask" puts the choice in front of them, "on" is the opt-out default elsewhere.
  // Decided by the time zone the browser reports, never by an address lookup.
  function defaultSharing(timeZone) {
    const tz = String(timeZone || "");
    if (/^Europe\//.test(tz) || /^Atlantic\/(Canary|Madeira|Azores|Faroe|Reykjavik)$/.test(tz) || /^Asia\/(Nicosia|Famagusta)$/.test(tz)) return "ask";
    return "on";
  }

  root.CrowsNestReports = { REPORT_URL, MAX_QUEUE, FIELDS, dayToken, build, worthReporting, enqueue, sending, band, defaultSharing };
})(typeof globalThis !== "undefined" ? globalThis : this);
