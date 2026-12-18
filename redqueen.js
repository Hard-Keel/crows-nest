// Copyright 2026 Hard Keel (https://hardkeel.com)
// SPDX-License-Identifier: LicenseRef-PolyForm-Shield-1.0.0
//
// Red Queen: how the herd stays honest. Many small detectors run side by side. Each
// is scored against what the herd later settles (confirmed fake, or cleared), and its
// weight follows its record: accurate detectors gain weight, ones that start raising
// false alarms lose it and fade out, and new ones start on probation. No single bad
// rule can spread to every install, because a weight can only move a little per day.
//
// The extension only applies weights (from the signed rule pack, or the defaults
// below). score() is the server's half, kept here so both sides share one definition
// and one set of tests.

(function (root) {
  "use strict";

  // Starting weights. A weight multiplies a detector's strength; 0 turns it off.
  const DEFAULTS = {
    "lookalike.alarm": 1,
    "lookalike.caution": 1,
    "mimicry.brand": 1,
    "mimicry.home": 1,
    "brand.claim": 1,
    "secret.stranger": 1,
    "secret.reuse": 1,
    "conn.none": 1,
    "first.contact": 1,
  };

  const MAX_WEIGHT = 2;
  // A detector with too short a record can't pass this weight. Odd on purpose.
  const PROBATION = 0.37;
  const PROBATION_RECORD = 20;
  // Most a weight can move in one daily update, up or down.
  const STEP = 0.2;
  // Old outcomes count for half after this many days, so the record stays current.
  const HALF_LIFE_DAYS = 21;

  // Weights from a signed rule pack win over the defaults; anything malformed is ignored.
  function weights(pack) {
    const w = { ...DEFAULTS };
    for (const [id, v] of Object.entries(pack?.weights || {})) {
      if (typeof v === "number" && Number.isFinite(v)) w[id] = Math.min(MAX_WEIGHT, Math.max(0, v));
    }
    return w;
  }

  // Lower end of the 95% interval for a proportion (Wilson), the same "sure share" the herd uses.
  function wilsonLower(hits, n, z = 1.96) {
    if (n <= 0) return 0;
    const p = hits / n;
    const den = 1 + (z * z) / n;
    const mid = p + (z * z) / (2 * n);
    const spread = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
    return Math.max(0, (mid - spread) / den);
  }

  // Server side, once a day. `record` is { id: { right, wrong, w } } with decayed counts;
  // `outcomes` is [{ fired: [detector ids], bad: true | false }], one per item the herd
  // settled since the last run (confirmed fake = bad true; cleared by review or by
  // overrides = bad false). Returns the new record; its w values go into the next pack.
  function score(record, outcomes, days = 1) {
    const decay = Math.pow(0.5, days / HALF_LIFE_DAYS);
    const next = {};
    const ids = new Set([...Object.keys(DEFAULTS), ...Object.keys(record || {})]);
    for (const o of outcomes || []) for (const id of o.fired || []) ids.add(id);
    for (const id of ids) {
      const r = record?.[id] || { right: 0, wrong: 0, w: DEFAULTS[id] ?? PROBATION };
      next[id] = { right: r.right * decay, wrong: r.wrong * decay, w: r.w };
    }
    for (const o of outcomes || []) {
      for (const id of new Set(o.fired || [])) {
        if (o.bad) next[id].right += 1;
        else next[id].wrong += 1;
      }
    }
    for (const id of ids) {
      const r = next[id];
      const n = r.right + r.wrong;
      if (n < 1) continue; // nothing to judge it on yet: keep its weight
      // Precision's sure share: 0.5 or worse earns nothing; 0.75 earns 1; perfect earns 2.
      const lb = wilsonLower(r.right, n);
      let target = Math.min(MAX_WEIGHT, Math.max(0, (lb - 0.5) / 0.25));
      if (n < PROBATION_RECORD) target = Math.min(target, PROBATION);
      const moved = Math.max(r.w - STEP, Math.min(r.w + STEP, target));
      r.w = Math.round(moved * 1000) / 1000;
    }
    return next;
  }

  root.CrowsNestRedQueen = { DEFAULTS, MAX_WEIGHT, PROBATION, PROBATION_RECORD, STEP, HALF_LIFE_DAYS, weights, wilsonLower, score };
})(typeof globalThis !== "undefined" ? globalThis : this);
