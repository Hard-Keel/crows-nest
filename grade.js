// Copyright 2026 Hard Keel (https://hardkeel.com)
// SPDX-License-Identifier: LicenseRef-PolyForm-Shield-1.0.0
//
// Crow's Nest trust grade. Every check is a detector that reports how strongly it
// fired; Red Queen weights scale them; the result becomes one letter from A+ to F in
// the same colors as our other tools (A and B teal, C amber, D and F red). People see
// the letter and a plain sentence on what pulled it down. Never a number, a
// percentage or a formula.

(function (root) {
  "use strict";

  const LETTERS = ["F", "D", "C", "B", "A", "A+"];
  const rank = (l) => LETTERS.indexOf(l);
  const lower = (a, b) => (rank(a) <= rank(b) ? a : b);
  const TONE = { "A+": "good", A: "good", B: "good", C: "warn", D: "bad", F: "bad" };
  const COLOR = { good: "#5aa99d", warn: "#c9b458", bad: "#e06464" };

  // Risk at or above each step drops the letter to it.
  const STEPS = [[0.75, "F"], [0.55, "D"], [0.35, "C"], [0.15, "B"]];
  // Risk at which this install's own detection calls a site suspicious (for the herd).
  const SUSPICIOUS = 0.35;

  // Combines fired detectors: each weighted strength is a chance the site is fake, and
  // the chances add up the way independent warnings do.
  function risk(signals, weights) {
    let clean = 1;
    for (const s of signals) {
      const w = weights?.[s.id] ?? 1;
      clean *= 1 - Math.min(0.95, Math.max(0, w * s.strength));
    }
    return 1 - clean;
  }

  function reasonFor(s) {
    switch (s.id) {
      case "lookalike.alarm":
      case "lookalike.caution":
        return s.reason;
      case "mimicry.brand":
        return `This sign-in form copies ${s.brand}'s, but this isn't ${s.domain}.`;
      case "mimicry.home":
        return "This sign-in form is built like one on a site you sign into, but this is a different site.";
      case "brand.claim":
        return `This page calls itself ${s.brand}, but it isn't on ${s.domain}.`;
      case "secret.stranger":
        return "You use this password on another site, and this site is new to you.";
      case "secret.reuse":
        return "You use this password on another site too.";
      case "conn.none":
        return "This page isn't encrypted, so anyone on the network can read what you type.";
      case "first.contact":
        return "You haven't signed in here before.";
      default:
        return "Something on this page looks off.";
    }
  }

  const HERD_TEXT = {
    caution: "Other Crow's Nest users who reached this site have flagged it.",
    ask: "Many Crow's Nest users who reached this site flagged it as fake.",
    block: "Crow's Nest users who reached this site confirmed it as fake.",
  };
  const ASK_AT = STEPS.find(([, l]) => l === "D")[0];
  const HERD_CAP = { caution: "C", ask: "D", block: "F" };

  // Fingerprint readings. The strong ones exist mostly to tell browsers apart; the weak
  // ones (processor count, battery) have everyday uses too, so they count half.
  const STRONG_READS = { canvas: "hidden drawings", graphics: "your graphics card", audio: "your audio hardware", fonts: "your fonts", network: "your network addresses" };
  const WEAK_READS = { sensors: "battery and network speed", hardware: "your processor and memory" };
  const list = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

  // What the page did to follow you, as letter caps with a sentence each.
  // privacy: { reads: kinds read past their minimum, recorders: [{ name, allowed }] }
  function tracking(privacy) {
    const out = [];
    const reads = privacy?.reads || [];
    const strong = reads.filter((k) => k in STRONG_READS);
    const weak = reads.filter((k) => k in WEAK_READS);
    const score = strong.length + weak.length / 2;
    if (score >= 1) {
      const cap = score >= 3 ? "C" : score >= 2 ? "B" : "A";
      const what = list([...strong.map((k) => STRONG_READS[k]), ...weak.map((k) => WEAK_READS[k])]);
      out.push([cap, score >= 2 ? `This page read ${what}, a common way to fingerprint and follow you.` : `This page read ${what}, which can be used to fingerprint you.`]);
    }
    const recs = privacy?.recorders || [];
    if (recs.length) {
      const names = list([...new Set(recs.map((r) => r.name))]);
      const ran = recs.some((r) => r.allowed);
      const cap = recs.length >= 2 ? "C" : "B";
      out.push([cap, ran
        ? `This site records mouse and keystrokes with ${names}, and you've let it run here.`
        : `This site tried to record your mouse and keystrokes with ${names}. Crow's Nest blocked it.`]);
    }
    return out;
  }

  // The connection: post-quantum is the best; classic TLS 1.3 is good; TLS 1.2 is older
  // and gets a B; anything before that a C.
  function connection(conn) {
    if (!conn) return ["A", null];
    if (conn.level === "pq") return [null, null];
    if (conn.level === "classic") {
      const v = String(conn.protocol || "");
      if (/TLSv1(\.[01])?$|SSL/i.test(v)) return ["C", "This site uses an outdated secure connection that is no longer considered safe."];
      if (/TLSv1\.2/.test(v)) return ["B", "This site uses an older kind of secure connection, with no post-quantum protection."];
      return ["A", "The connection uses classic encryption, not post-quantum."];
    }
    // Never shown, never counted as post-quantum. Details says why, in plain words.
    if (conn.level === "unread") return ["A", null];
    // Chrome and Edge don't tell add-ons which key exchange a page used, so A+ (which
    // needs a post-quantum connection) can't be confirmed there.
    if (conn.level === "encrypted") return ["A", "This browser doesn't let add-ons see whether the connection is post-quantum."];
    return [null, null];
  }

  // signals: fired detectors; conn: the connection check ({ level }) or null if unknown;
  // herd: "watch" | "caution" | "ask" | "block" | null; familiar: you sign in, trusted or allowed here;
  // privacy: what the page did to follow you (see tracking). Tracking and the connection
  // lower the letter only; whether to stop you still rests on the warning signs alone.
  function grade({ signals = [], weights, conn = null, herd = null, familiar = false, privacy = null } = {}) {
    const r = risk(signals, weights);
    const reasons = []; // [letter cap, sentence]
    let letter = "A+";
    for (const [min, l] of STEPS) {
      if (r >= min) {
        letter = l;
        break;
      }
    }
    const ranked = signals
      .map((s) => ({ s, c: (weights?.[s.id] ?? 1) * s.strength }))
      .filter((x) => x.c > 0)
      .sort((a, b) => b.c - a.c);
    for (const { s } of ranked) reasons.push([letter, reasonFor(s)]);

    if (conn?.level !== "none") {
      const [cap, why] = connection(conn);
      if (cap) letter = lower(letter, cap);
      if (why) reasons.push([cap, why]);
    }
    for (const [cap, why] of tracking(privacy)) {
      letter = lower(letter, cap);
      reasons.push([cap, why]);
    }
    if (conn?.level === "none") {
      letter = lower(letter, "D");
      if (!signals.some((s) => s.id === "conn.none")) {
        reasons.push(["D",conn.label === "Not encrypted" ? "This page isn't encrypted." : "The secure connection has a problem."]);
      }
    }
    if (!familiar && letter === "A+") {
      letter = "A";
      reasons.push(["A", "A+ comes once you've signed in here, or told Crow's Nest you know this site."]);
    }
    if (herd && HERD_CAP[herd]) {
      letter = lower(letter, HERD_CAP[herd]);
      reasons.unshift([HERD_CAP[herd], HERD_TEXT[herd]]);
    }
    // The sentence beside the letter names what pulled it down most.
    reasons.sort((a, b) => rank(a[0]) - rank(b[0]));
    const tone = TONE[letter];
    const why = reasons.length ? reasons[0][1] : "Post-quantum connection, a site you know, no tracking seen, and nothing looks off.";
    return { letter, tone, color: COLOR[tone], why, reasons: [...new Set(reasons.map((x) => x[1]))], suspicious: r >= SUSPICIOUS, risk: r };
  }

  // What to do at the moment of risk (starting to type a password, or sending a form).
  // Returns "none" | "ask" | "block".
  function decide(g, { herd = null, allowed = false, asked = false, mayAsk = true } = {}) {
    if (allowed) return "none"; // the herd never overrides a person's own allow
    // Block needs this install's own detection to agree; otherwise it only asks.
    if (herd === "block") return g.suspicious ? "block" : asked || !mayAsk ? "none" : "ask";
    // Ask when the warning signs themselves reach a D. A letter capped only by the
    // connection (a home router's sign-in page, say) shows, but doesn't interrupt.
    const wantsAsk = herd === "ask" || g.risk >= ASK_AT;
    if (!wantsAsk || asked || !mayAsk) return "none";
    return "ask";
  }

  root.CrowsNestGrade = { LETTERS, TONE, COLOR, STEPS, SUSPICIOUS, rank, risk, grade, decide, reasonFor, tracking, connection };
})(typeof globalThis !== "undefined" ? globalThis : this);
