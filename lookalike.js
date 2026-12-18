// Copyright 2026 Hard Keel (https://hardkeel.com)
// SPDX-License-Identifier: LicenseRef-PolyForm-Shield-1.0.0
//
// Crow's Nest lookalike check: does this site's name imitate one people trust?
// Runs entirely in the browser. Plain script (no modules) so Firefox can load it
// as a background script; tests load it through globalThis.

(function (root) {
  "use strict";

  // Sites people are tricked into "signing in" to. Lowercase registrable domains.
  const TRUSTED = [
    "paypal.com", "google.com", "gmail.com", "apple.com", "icloud.com", "microsoft.com", "outlook.com",
    "live.com", "office.com", "microsoftonline.com", "amazon.com", "chase.com", "bankofamerica.com",
    "wellsfargo.com", "citi.com", "capitalone.com", "usbank.com", "americanexpress.com", "discover.com",
    "venmo.com", "zellepay.com", "coinbase.com", "binance.com", "kraken.com", "robinhood.com",
    "fidelity.com", "schwab.com", "vanguard.com", "irs.gov", "ssa.gov", "usps.com", "ups.com",
    "fedex.com", "dhl.com", "netflix.com", "spotify.com", "facebook.com", "instagram.com",
    "whatsapp.com", "linkedin.com", "twitter.com", "github.com", "gitlab.com", "dropbox.com",
    "docusign.com", "adobe.com", "yahoo.com", "aol.com", "proton.me", "protonmail.com", "ebay.com",
    "walmart.com", "target.com", "bestbuy.com", "costco.com", "steampowered.com", "steamcommunity.com",
    "roblox.com", "epicgames.com", "discord.com", "slack.com", "zoom.us", "okta.com", "cloudflare.com",
    "godaddy.com", "namecheap.com", "stripe.com", "shopify.com", "squareup.com", "intuit.com",
    "turbotax.com", "quickbooks.com", "hsbc.com", "barclays.co.uk", "lloydsbank.com", "santander.co.uk",
    "rbc.com", "td.com", "scotiabank.com", "bmo.com", "airbnb.com", "booking.com", "expedia.com",
    "delta.com", "united.com", "southwest.com", "quillmere.com", "hardkeel.com",
  ];

  // Domains the trusted sites own and serve from, which share their names on purpose.
  const OWNED = [
    "googleusercontent.com", "gstatic.com", "googleapis.com", "youtube.com", "google.co.uk",
    "amazonaws.com", "amazon.co.uk", "amazon.ca", "amazon.de", "cloudfront.net", "media-amazon.com",
    "microsoft365.com", "windows.net", "azure.com", "office365.com", "sharepoint.com", "msn.com",
    "paypalobjects.com", "paypal.me", "applecloud.com", "apple-cloudkit.com", "fbcdn.net",
    "githubusercontent.com", "githubassets.com", "github.io", "dropboxusercontent.com", "chasecdn.com",
    "netflix.net", "nflxext.com", "spotifycdn.com", "steamstatic.com", "discordapp.com", "zoom.com",
    "ebaystatic.com", "adobelogin.com", "okta-emea.com", "oktacdn.com", "shopifycdn.com",
    "squarecdn.com", "intuitcdn.net", "yahooapis.com", "x.com", "twimg.com", "linkedin.cn",
  ];

  // Two-label public suffixes we see often enough to matter.
  const SUFFIX2 = new Set([
    "co.uk", "org.uk", "ac.uk", "gov.uk", "com.au", "net.au", "org.au", "co.nz", "co.jp", "co.in",
    "com.br", "com.mx", "co.za", "com.ar", "com.tr", "com.cn", "com.hk", "com.sg",
  ]);

  // Characters that pass for others. Applied after punycode is decoded.
  const CONFUSABLE = {
    "0": "o", "1": "l", "3": "e", "5": "s", "7": "t", "!": "l", "|": "l", "i": "l",
    "а": "a", "е": "e", "о": "o", "р": "p", "с": "c", "у": "y",
    "х": "x", "і": "l", "ј": "j", "һ": "h", "ԁ": "d", "ԛ": "q",
    "ο": "o", "α": "a", "ν": "v", "ρ": "p", "τ": "t", "ɡ": "g",
    "à": "a", "á": "a", "â": "a", "ä": "a", "å": "a", "è": "e",
    "é": "e", "ê": "e", "ë": "e", "ì": "l", "í": "l", "î": "l",
    "ï": "l", "ò": "o", "ó": "o", "ô": "o", "ö": "o", "ø": "o",
    "ù": "u", "ú": "u", "û": "u", "ü": "u", "ç": "c", "ñ": "n",
    "ı": "l", "ł": "l",
  };

  // RFC 3492 punycode decode, enough for hostname labels.
  function punyDecode(input) {
    const base = 36, tMin = 1, tMax = 26, skew = 38, damp = 700;
    let n = 128, i = 0, bias = 72;
    const basicEnd = input.lastIndexOf("-");
    const out = basicEnd > 0 ? Array.from(input.slice(0, basicEnd)) : [];
    const adapt = (delta, numPoints, first) => {
      delta = first ? Math.floor(delta / damp) : delta >> 1;
      delta += Math.floor(delta / numPoints);
      let k = 0;
      while (delta > ((base - tMin) * tMax) >> 1) { delta = Math.floor(delta / (base - tMin)); k += base; }
      return k + Math.floor(((base - tMin + 1) * delta) / (delta + skew));
    };
    for (let idx = basicEnd > 0 ? basicEnd + 1 : 0; idx < input.length;) {
      const oldi = i;
      for (let w = 1, k = base; ; k += base) {
        if (idx >= input.length) return null;
        const c = input.charCodeAt(idx++);
        const digit = c - 48 < 10 ? c - 22 : c - 65 < 26 ? c - 65 : c - 97 < 26 ? c - 97 : base;
        if (digit >= base) return null;
        i += digit * w;
        const t = k <= bias ? tMin : k >= bias + tMax ? tMax : k - bias;
        if (digit < t) break;
        w *= base - t;
      }
      bias = adapt(i - oldi, out.length + 1, oldi === 0);
      n += Math.floor(i / (out.length + 1));
      i %= out.length + 1;
      out.splice(i++, 0, String.fromCodePoint(n));
    }
    return out.join("");
  }

  function unicodeHost(host) {
    return host.split(".").map((l) => (l.startsWith("xn--") ? punyDecode(l.slice(4)) || l : l)).join(".");
  }

  function registrable(host) {
    const labels = host.toLowerCase().replace(/\.$/, "").split(".");
    if (labels.length <= 2) return labels.join(".");
    const last2 = labels.slice(-2).join(".");
    return labels.slice(SUFFIX2.has(last2) ? -3 : -2).join(".");
  }

  function mainLabel(domain) {
    const labels = domain.split(".");
    const last2 = labels.slice(-2).join(".");
    return labels[labels.length - (SUFFIX2.has(last2) ? 3 : 2)] || labels[0];
  }

  function skeleton(label) {
    let s = "";
    for (const ch of label.normalize("NFC")) s += CONFUSABLE[ch] || ch;
    return s.replace(/rn/g, "m").replace(/vv/g, "w").replace(/cl/g, "d").replace(/-/g, "");
  }

  // Damerau-Levenshtein (optimal string alignment), capped for speed.
  function distance(a, b, cap = 3) {
    if (Math.abs(a.length - b.length) > cap) return cap + 1;
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
      for (let j = 1; j <= b.length; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
    return d[a.length][b.length];
  }

  function scriptsIn(label) {
    const s = new Set();
    for (const ch of label) {
      const c = ch.codePointAt(0);
      if (c < 0x80) { if (/[a-z]/.test(ch)) s.add("latin"); }
      else if (c >= 0x0400 && c <= 0x052f) s.add("cyrillic");
      else if (c >= 0x0370 && c <= 0x03ff) s.add("greek");
      else if (c >= 0x00c0 && c <= 0x024f) s.add("latin");
      else s.add("other");
    }
    return s;
  }

  // A trusted name inside another name only matters with a hyphen or a sign-in word
  // around it (paypal-login, secure-chase), not in names like appleinsider.
  const BAIT = /-|login|logon|signin|secure|verify|account|support|update|wallet|billing|recover|unlock|confirm/;

  let TRUSTED_SET = new Set(TRUSTED);
  let OWNED_SET = new Set(OWNED);
  let TRUSTED_LABELS = TRUSTED.map((d) => ({ domain: d, label: mainLabel(d), skel: skeleton(mainLabel(d)) }));

  // Adds trusted and owned names from a signed rule pack. The built-in lists always stay.
  function extend({ trusted = [], owned = [] } = {}) {
    const t = [...new Set([...TRUSTED, ...trusted])];
    TRUSTED_SET = new Set(t);
    OWNED_SET = new Set([...OWNED, ...owned]);
    TRUSTED_LABELS = t.map((d) => ({ domain: d, label: mainLabel(d), skel: skeleton(mainLabel(d)) }));
  }

  // Names that are also everyday words, so a page using them proves nothing.
  const CLAIM_SKIP = new Set(["target", "discover", "united", "delta", "booking", "chase", "office", "outlook", "stripe",
    "fidelity", "vanguard", "proton", "square", "costco", "kraken", "robinhood", "southwest", "expedia", "schwab"]);
  const DISPLAY = {
    paypal: "PayPal", github: "GitHub", gitlab: "GitLab", linkedin: "LinkedIn", icloud: "iCloud", docusign: "DocuSign",
    wellsfargo: "Wells Fargo", bankofamerica: "Bank of America", americanexpress: "American Express", whatsapp: "WhatsApp",
    quickbooks: "QuickBooks", turbotax: "TurboTax", godaddy: "GoDaddy", capitalone: "Capital One", usbank: "U.S. Bank",
    bestbuy: "Best Buy", steampowered: "Steam", steamcommunity: "Steam", microsoftonline: "Microsoft", hardkeel: "Hard Keel",
    epicgames: "Epic Games", lloydsbank: "Lloyds Bank", zellepay: "Zelle", coinbase: "Coinbase", hsbc: "HSBC",
  };
  const display = (label) => DISPLAY[label] || label.charAt(0).toUpperCase() + label.slice(1);

  // Does a sign-in page claim to be a trusted brand it isn't? `words` are the page's
  // title and heading words. Returns { brand, domain } or null.
  function claim(hostname, words) {
    if (!hostname || !Array.isArray(words) || !words.length) return null;
    const domain = registrable(hostname);
    if (TRUSTED_SET.has(domain) || OWNED_SET.has(domain)) return null;
    const own = mainLabel(domain);
    const seen = new Set(words);
    for (let i = 0; i < words.length; i++) {
      if (words[i + 1]) seen.add(words[i] + words[i + 1]);
      if (words[i + 2]) seen.add(words[i] + words[i + 1] + words[i + 2]);
    }
    for (const t of TRUSTED_LABELS) {
      if (t.label.length < 5 || CLAIM_SKIP.has(t.label) || own === t.label) continue;
      if (seen.has(t.label)) return { brand: display(t.label), domain: t.domain };
    }
    return null;
  }

  // Returns null when nothing looks off, or { level: "alarm" | "caution", imitates, reason }.
  function check(hostname) {
    if (!hostname || /^[\d.]+$/.test(hostname) || hostname.includes(":")) return null;
    const domain = registrable(hostname);
    if (TRUSTED_SET.has(domain) || OWNED_SET.has(domain)) return null;
    const uDomain = unicodeHost(domain);
    const label = mainLabel(uDomain);
    const scripts = scriptsIn(label);
    const skel = skeleton(label);

    for (const t of TRUSTED_LABELS) {
      if (label === t.label) {
        // Same name on another ending, like paypal.co or chase.net.
        return { level: "caution", imitates: t.domain, reason: `Uses ${t.domain}'s name on a different ending.` };
      }
      if (skel === t.skel) {
        const how = uDomain !== domain ? "look-alike letters from another alphabet" : "characters that pass for others";
        return { level: "alarm", imitates: t.domain, reason: `Spells ${t.domain} with ${how}.` };
      }
    }
    if (scripts.size > 1) {
      return { level: "alarm", imitates: null, reason: "Mixes letters from different alphabets, a common disguise." };
    }
    for (const t of TRUSTED_LABELS) {
      if (t.label.length >= 5) {
        const limit = t.label.length >= 9 ? 2 : 1;
        if (distance(skel, t.skel, limit) <= limit) {
          return { level: "alarm", imitates: t.domain, reason: `One or two letters off from ${t.domain}.` };
        }
        if (skel.includes(t.skel) && skel !== t.skel && BAIT.test(label)) {
          return { level: "caution", imitates: t.domain, reason: `Puts ${t.domain}'s name inside a different site's name.` };
        }
      }
    }
    return null;
  }

  root.CrowsNestLookalike = { check, claim, extend, registrable, mainLabel, skeleton, distance, unicodeHost, punyDecode, TRUSTED, OWNED, isKnown: (d) => TRUSTED_SET.has(d) || OWNED_SET.has(d) };
})(typeof globalThis !== "undefined" ? globalThis : this);
