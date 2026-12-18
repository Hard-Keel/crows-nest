// Copyright 2026 Hard Keel (https://hardkeel.com)
// SPDX-License-Identifier: LicenseRef-PolyForm-Shield-1.0.0
//
// Crow's Nest mimicry check. Modern phishing kits relay the real sign-in page live,
// so it looks identical. That is what gives it away: a sign-in form nearly identical
// to one you use, or to a known brand's, sitting on the wrong site.
//
// The form's distinctive markings (field names, hidden field names, class names,
// button and label words, the page title) become a set of short tokens, and a MinHash
// signature of that set is compared with signatures of forms you sign into and of
// known brands' forms from the signed rule pack. The result is a similarity, not a
// list lookup. Only the signature leaves the page script; field values never do.

(function (root) {
  "use strict";

  const PERMS = 64;
  // Fewer distinctive tokens than this and a form is too plain to compare fairly.
  const MIN_TOKENS = 8;
  // Similarity at or above which two forms count as copies.
  const STRONG = 0.8;
  const LIKELY = 0.62;

  // Words every sign-in form has. They say nothing about whose form it is.
  const GENERIC = new Set(`
    the and for you your with from this that are not can has have will was
    email mail user username userid name login log logon signin sign password pass passwd pwd
    submit button btn form input field fields text hidden type value label next continue back
    remember forgot reset account accounts help keep stay signed create new here click
    container wrapper wrap row col column group item inner outer main content section page body
    control controls primary secondary default large small block full width left right center
    active disabled required error errors message messages show hide icon link links header footer
    auth authentication credential credentials enter please required optional
  `.split(/\s+/).filter(Boolean));

  function words(s) {
    return String(s || "")
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 3 && w.length <= 24 && (w.match(/\d/g) || []).length <= 3 && !GENERIC.has(w));
  }

  // Builds the token set from a plain description of the form (see describe()).
  function tokens(desc) {
    const out = new Set();
    const add = (prefix, list) => { for (const w of list) out.add(`${prefix}:${w}`); };
    for (const f of desc.fields || []) {
      add("n", words(f.name));
      add("n", words(f.id));
      add("a", words(f.autocomplete));
      add("l", words(f.placeholder));
      add("l", words(f.aria));
    }
    // Hidden field names are kept whole: kits keep them exactly, and they are rarely generic.
    for (const h of desc.hidden || []) if (h && h.length <= 40 && !GENERIC.has(h.toLowerCase())) out.add(`h:${h}`);
    add("c", (desc.classes || []).flatMap(words));
    add("b", (desc.buttons || []).flatMap(words));
    add("l", (desc.labels || []).flatMap(words));
    add("t", words(desc.title));
    if (desc.hidden?.length) out.add(`k:hidden${Math.min(desc.hidden.length, 9)}`);
    return out;
  }

  function fnv1a(s) {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  }

  function mix(h) {
    h ^= h >>> 16;
    h = Math.imul(h, 0x85ebca6b);
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35);
    h ^= h >>> 16;
    return h >>> 0;
  }

  const SEEDS = Array.from({ length: PERMS }, (_, i) => mix(fnv1a(`crowsnest-form|${i}`)));

  // MinHash signature: PERMS numbers. Equal positions estimate how much two sets overlap.
  function signature(set) {
    const sig = new Array(PERMS).fill(0xffffffff);
    for (const t of set) {
      const base = fnv1a(t);
      for (let i = 0; i < PERMS; i++) {
        const v = mix(base ^ SEEDS[i]);
        if (v < sig[i]) sig[i] = v;
      }
    }
    return sig;
  }

  function similarity(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== PERMS || b.length !== PERMS) return 0;
    let same = 0;
    for (let i = 0; i < PERMS; i++) if (a[i] === b[i] && a[i] !== 0xffffffff) same++;
    return same / PERMS;
  }

  // Fingerprint of a form: its signature and how many distinctive tokens it had.
  function fingerprint(desc) {
    const set = tokens(desc);
    return { sig: signature(set), size: set.size };
  }

  // Compares a form on this site with the forms of your sign-in sites and with known
  // brands' forms. `homes` is [{ id, sig }] for other sites; `brands` is [{ name, domain, sig }].
  // Returns a detector signal or null.
  function check(fp, { homes = [], brands = [] } = {}) {
    if (!fp || fp.size < MIN_TOKENS) return null;
    let best = null;
    for (const b of brands) {
      const s = similarity(fp.sig, b.sig);
      if (s >= LIKELY && (!best || s > best.s)) best = { s, brand: b };
    }
    if (best) {
      return { id: "mimicry.brand", strength: best.s >= STRONG ? 0.85 : 0.55, brand: best.brand.name, domain: best.brand.domain };
    }
    for (const h of homes) {
      const s = similarity(fp.sig, h.sig);
      if (s >= LIKELY && (!best || s > best.s)) best = { s, home: h.id };
    }
    if (best) return { id: "mimicry.home", strength: best.s >= STRONG ? 0.7 : 0.4 };
    return null;
  }

  // Reads a sign-in form from the page into a plain description. Takes the password
  // field; works with anything shaped like a DOM element. Never reads field values.
  function describe(pw, doc) {
    let box = pw.form || null;
    if (!box) {
      box = pw;
      for (let i = 0; i < 5 && box.parentElement; i++) {
        box = box.parentElement;
        if (box.querySelectorAll("button, input[type=submit]").length) break;
      }
    }
    const attr = (el, a) => (el.getAttribute && el.getAttribute(a)) || "";
    const fields = [], hidden = [], buttons = [], labels = [], classes = [];
    for (const el of box.querySelectorAll("input, select, textarea, button")) {
      const type = (attr(el, "type") || "").toLowerCase();
      if (type === "hidden") { hidden.push(attr(el, "name")); continue; }
      if (el.tagName === "BUTTON" || type === "submit" || type === "button") {
        buttons.push(el.tagName === "BUTTON" ? (el.textContent || "").slice(0, 60) : attr(el, "value").slice(0, 60));
        continue;
      }
      fields.push({ name: attr(el, "name"), id: attr(el, "id"), autocomplete: attr(el, "autocomplete"), placeholder: attr(el, "placeholder"), aria: attr(el, "aria-label") });
    }
    for (const el of box.querySelectorAll("label, h1, h2, legend")) labels.push((el.textContent || "").slice(0, 80));
    for (let el = box, i = 0; el && i < 4; el = el.parentElement, i++) classes.push(attr(el, "class"), attr(el, "id"));
    for (const el of box.querySelectorAll("[class]")) {
      if (classes.length > 80) break;
      classes.push(attr(el, "class"));
    }
    return { title: (doc && doc.title) || "", fields: fields.slice(0, 20), hidden: hidden.slice(0, 20), buttons: buttons.slice(0, 6), labels: labels.slice(0, 12), classes };
  }

  // Brand names the page claims, from its title and headings: plain words only.
  function claimedWords(desc) {
    return [...new Set(String(`${desc.title} ${(desc.labels || []).join(" ")}`).toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3))].slice(0, 40);
  }

  root.CrowsNestMimicry = { PERMS, MIN_TOKENS, STRONG, LIKELY, tokens, signature, similarity, fingerprint, check, describe, claimedWords, words };
})(typeof globalThis !== "undefined" ? globalThis : this);
