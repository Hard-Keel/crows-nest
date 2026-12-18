// Copyright 2026 Hard Keel (https://hardkeel.com)
// SPDX-License-Identifier: LicenseRef-PolyForm-Shield-1.0.0
//
// Crow's Nest lookout: gathers what each check found about the page in a tab, grades
// it and decides whether to speak up. Pure logic, so it can be tested without a browser.

(function (root) {
  "use strict";

  const Grade = root.CrowsNestGrade;
  const Mimicry = root.CrowsNestMimicry;

  // Home routers, printers and test servers are reached without encryption all the
  // time; an unencrypted sign-in there is normal, not a warning.
  function privateHost(host) {
    if (!host) return true;
    if (!host.includes(".") || /\.(local|lan|home|internal|localhost|test)$/.test(host) || host === "localhost") return true;
    if (host.includes(":")) return /^(\[?::1\]?|\[?f[cd][0-9a-f]{2}:|\[?fe80:)/i.test(host);
    const m = host.match(/^(\d+)\.(\d+)\.\d+\.\d+$/);
    if (!m) return false;
    const [a, b] = [+m[1], +m[2]];
    return a === 10 || a === 127 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127);
  }

  // Everything that fired for this tab, as detector signals.
  // tab: { host, conn, lookalike, pw, form, claim, secret, familiar, signedInHere }
  function signals(tab) {
    const out = [];
    const l = tab.lookalike;
    if (l) out.push({ id: l.level === "alarm" ? "lookalike.alarm" : "lookalike.caution", strength: l.level === "alarm" ? 0.9 : 0.45, reason: l.reason, imitates: l.imitates });
    if (tab.form) out.push(tab.form);
    if (tab.claim) out.push({ id: "brand.claim", strength: 0.35, brand: tab.claim.brand, domain: tab.claim.domain });
    if (tab.secret) out.push(tab.secret);
    if (tab.pw && tab.conn?.level === "none" && !privateHost(tab.host)) out.push({ id: "conn.none", strength: 0.6 });
    if (tab.pw && !tab.familiar) out.push({ id: "first.contact", strength: 0.1 });
    return out;
  }

  // What the page did that tracks you: fingerprint readings past their minimum, and
  // mouse and keystroke recorders it loaded (blocked or let through).
  function privacy(tab) {
    const Ink = root.CrowsNestInk;
    const reads = Ink?.peekKinds ? Ink.peekKinds(tab.peek) : [];
    const recorders = (Array.isArray(tab.mouse) ? tab.mouse : []).filter((r) => r && r.name).map((r) => ({ name: String(r.name), allowed: !!r.allowed }));
    return { reads, recorders };
  }

  function title(action, sig) {
    if (action === "block") return "Crow's Nest stopped this page";
    const top = sig[0]?.id || "";
    if (top === "secret.stranger") return "This password belongs to another site";
    if (top.startsWith("mimicry") || top === "brand.claim" || top.startsWith("lookalike")) return "This may be an imitation";
    return "Check this site before you sign in";
  }

  // The tab's grade and, at the moment of risk, what to do about it.
  // ctx: { weights, herd, allowed, asked, mayAsk, risky }
  function judge(tab, { weights, herd = null, allowed = false, asked = false, mayAsk = true, risky = false } = {}) {
    const sig = signals(tab);
    const g = Grade.grade({ signals: sig, weights, conn: tab.conn || null, herd: herd === "watch" ? null : herd, familiar: !!tab.familiar, privacy: privacy(tab) });
    const action = risky || herd === "block" ? Grade.decide(g, { herd, allowed, asked, mayAsk }) : "none";
    const ranked = [...sig].sort((a, b) => (weights?.[b.id] ?? 1) * b.strength - (weights?.[a.id] ?? 1) * a.strength);
    return { ...g, action, title: title(action, ranked), fired: sig.map((s) => s.id) };
  }

  // Mimicry and brand claims for a sign-in form, from its fingerprint and page words.
  function formSignals({ fp, words, host, homes, brands, Lookalike }) {
    const out = {};
    out.form = Mimicry.check(fp, { homes, brands });
    out.claim = Lookalike.claim(host, words);
    return out;
  }

  root.CrowsNestLookout = { privateHost, signals, privacy, judge, formSignals, title };
})(typeof globalThis !== "undefined" ? globalThis : this);
