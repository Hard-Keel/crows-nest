// Copyright 2026 Hard Keel (https://hardkeel.com)
// SPDX-License-Identifier: LicenseRef-PolyForm-Shield-1.0.0
"use strict";

const $ = (id) => document.getElementById(id);

// Firefox for Android opens the pop-up as a full-width sheet: let it fill the screen,
// with larger type and buttons.
if (/Android/i.test(navigator.userAgent)) document.documentElement.classList.add("mobile");

// The footer names this build's version, read from the manifest so every build shows its own.
try {
  const v = (globalThis.browser || globalThis.chrome).runtime.getManifest().version;
  if (v) $("cn-version").textContent = " " + v;
} catch { /* the footer still reads well without it */ }

const GROUPS = {
  mlkem768x25519: "X25519 with ML-KEM-768",
  x25519mlkem768: "X25519 with ML-KEM-768",
  x25519: "X25519",
  secp256r1: "P-256",
  secp384r1: "P-384",
};

(async () => {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  const state = tab ? await browser.runtime.sendMessage({ type: "state", tabId: tab.id }) : null;
  if (!state) return;
  $("host").textContent = state.host || "";

  // One short block for the site: its grade, its name and its connection. What pulled the grade
  // down goes under it in plain words, only when something did. No scores or numbers.
  const v = state.view;
  if (v) {
    $("grade-letter").hidden = false;
    $("grade-letter").textContent = v.letter;
    $("grade-letter").style.color = v.color;
    $("grade-letter").title = `Grade ${v.letter}`;
    if (v.why) {
      $("grade-why").hidden = false;
      $("grade-why").textContent = v.why;
    }
  }

  // The connection in a few words here; the protocol and key exchange go in Details.
  const c = state.conn;
  if (!c) $("conn-detail").textContent = "Reload the page to check its connection.";
  if (c) {
    $("conn-dot").className = `dot ${c.level}`;
    const SHORT_CONN = {
      pq: "Encrypted, post-quantum",
      classic: "Encrypted, not post-quantum",
      encrypted: "Encrypted",
      unread: "Encrypted",
    };
    $("conn-label").textContent = SHORT_CONN[c.level] || c.label;
    if (c.level === "pq") {
      $("conn-detail").textContent = `Connection: ${c.protocol}, ${GROUPS[c.group] || c.group}.`;
    } else if (c.level === "encrypted") {
      $("conn-detail").textContent = "Chrome and Edge don't show add-ons the key exchange. Firefox does.";
    } else if (c.level === "unread") {
      $("conn-detail").textContent = "Loaded without a fresh connection, so the key exchange wasn't shown. Reload to check.";
    } else if (c.level === "classic") {
      $("conn-detail").textContent = `Connection: ${c.protocol}, ${GROUPS[c.group] || c.group || "classic key exchange"}.`;
    } else {
      $("conn-detail").textContent = c.label === "Not encrypted"
        ? "Anyone on the network can read and change this page. Don't sign in or pay here."
        : c.detail || "The secure connection failed.";
      if (c.label === "Not encrypted") {
        $("grade-why").hidden = false;
        $("grade-why").textContent = "Anyone on the network can read and change this page. Don't sign in or pay here.";
      }
    }
  }

  const l = state.lookalike;
  if (l) {
    const box = $("alarm");
    box.hidden = false;
    if (l.level === "caution") box.classList.add("caution");
    $("alarm-title").textContent = l.level === "alarm" ? "This may be an imitation" : "Check this site's name";
    $("alarm-reason").textContent = `${l.reason}${l.imitates ? ` If you meant ${l.imitates}, type it yourself.` : ""}`;
    $("trust").addEventListener("click", async () => {
      await browser.runtime.sendMessage({ type: "trust", site: state.site });
      box.hidden = true;
    });
  }
  $("first").hidden = !state.firstVisit;
})();

// Supporting Crow's Nest. Shown only once it is on sale; the checks above never depend on it.
(async () => {
  const s = await browser.runtime.sendMessage({ type: "supporter:status" });
  if (!s?.live) return;
  if (s.active) {
    document.body.classList.add("supporter");
    $("thanks").hidden = false;
    return;
  }
  const msg = (text) => {
    $("theme-msg").textContent = text;
    $("theme-msg").hidden = !text;
  };
  $("theme-link").hidden = false;
  $("theme-link").addEventListener("click", (e) => {
    e.preventDefault();
    $("theme").hidden = !$("theme").hidden;
  });
  if (s.waiting) msg("Waiting on the checkout. The theme switches on once it's paid.");
  const buy = async () => {
    const r = await browser.runtime.sendMessage({ type: "supporter:buy" });
    $("theme").hidden = false;
    msg(r?.ok ? "The checkout opened in a new tab." : r?.why || "Something went wrong.");
  };
  $("unlock").addEventListener("click", buy);
  // The pledge drive: a note here, in the menu only, during the first week of January, April,
  // July and October. "Not now" puts it away until the next drive. Never a pop-up or a new tab.
  if (s.ask) {
    const renew = s.ask === "renew";
    $("ask-title").textContent = renew ? "Your supporter year has ended" : "Crow's Nest runs on support from the people who use it";
    $("ask-text").textContent = renew
      ? "Thank you for a year of support. You can renew for another year at any amount, and the supporter theme comes back."
      : "It is free, with no ads, and every check stays free. If it is useful to you, you can give what you want once a year.";
    $("ask-yes").textContent = renew ? "Renew my support" : "Support Crow's Nest";
    $("ask").hidden = false;
    $("ask-yes").addEventListener("click", async () => {
      $("ask").hidden = true;
      await buy();
    });
    $("ask-later").addEventListener("click", async () => {
      $("ask").hidden = true;
      await browser.runtime.sendMessage({ type: "supporter:later" });
    });
  }
  $("keyform").addEventListener("submit", async (e) => {
    e.preventDefault();
    const r = await browser.runtime.sendMessage({ type: "supporter:key", key: $("key").value });
    if (r?.ok) {
      document.body.classList.add("supporter");
      $("thanks").hidden = false;
      $("theme").hidden = true;
      $("theme-link").hidden = true;
    } else msg(r?.why || "That key didn't work.");
  });
})();

// Location: one setting for the whole browser. The guard on or off, and the spot you set
// sent exactly or about 1 km away. Every site and tab gets the same. The spot is picked on a
// small map right here in the menu.
(async () => {
  const Ink = globalThis.CrowsNestInk;
  const MapData = globalThis.CrowsNestInkMap;
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (!tab) return;
  let v = await browser.runtime.sendMessage({ type: "ink:get", tabId: tab.id });
  if (!v?.site) return;
  const site = v.site.name;
  $("ink").hidden = false;

  // One short line on what was sent: to this page if it asked, else what every site gets.
  function line() {
    const a = v.asked;
    const name = v.spot?.name || "";
    const SENT = {
      spot: name ? `Sent your chosen geolocation: ${name}.` : "Sent your chosen geolocation.",
      near: name ? `Sent a geolocation within 1 km of ${name}.` : "Sent a geolocation within 1 km of your chosen one.",
      blur: "Sent a geolocation within 1 km of you.",
      off: "Sent your real geolocation.",
    };
    const NOW = v.mode === "off" ? "off" : v.mode === "spot" ? (v.near ? "near" : "spot") : "blur";
    if (a && SENT[a.mode]) return a.mode === NOW ? SENT[a.mode] : `${SENT[a.mode]} Reload to apply the new setting.`;
    const WILL = {
      spot: name ? `Sites receive your chosen geolocation: ${name}.` : "Sites receive your chosen geolocation.",
      near: name ? `Sites receive a geolocation within 1 km of ${name}.` : "Sites receive a geolocation within 1 km of your chosen one.",
      blur: "Sites receive a geolocation within 1 km of you.",
      off: "Off: sites you allow receive your real geolocation.",
    };
    return WILL[NOW];
  }

  const onBtn = $("ink-on");
  const nearBtn = $("ink-near");
  function show(note = "") {
    const on = !!v.guard;
    onBtn.setAttribute("aria-checked", String(on));
    onBtn.title = on ? "Turn the location guard off" : "Turn the location guard on";
    onBtn.parentElement.classList.toggle("off", !on);
    $("ink-on-label").textContent = on ? "On" : "Off";
    // Randomization: within 1 km of the chosen geolocation, or exactly there. With no
    // geolocation chosen, sites always get one within 1 km of you, so the switch shows on
    // and can't be turned off until one is chosen on the map.
    const blurOnly = on && v.mode !== "spot";
    const near = blurOnly || !!v.near;
    nearBtn.setAttribute("aria-checked", String(near));
    nearBtn.disabled = !on || blurOnly;
    nearBtn.title = blurOnly ? "Always on until you choose a geolocation on the map"
      : near ? "Send your chosen geolocation exactly" : "Send one within 1 km of it";
    nearBtn.parentElement.classList.toggle("off", !on || !near);
    $("ink-near-label").textContent = "1 km Location Randomization";
    $("ink-says").textContent = `${line()}${note ? ` ${note}` : ""}`;
  }
  show();

  const reload = async () => {
    const now = await browser.runtime.sendMessage({ type: "ink:get", tabId: tab.id });
    if (now?.site) v = now;
  };
  const set = (change) => browser.runtime.sendMessage({ type: "ink:set", change });

  onBtn.addEventListener("click", async () => {
    await set({ guard: onBtn.getAttribute("aria-checked") !== "true" });
    await reload();
    show();
  });
  nearBtn.addEventListener("click", async () => {
    if (nearBtn.disabled) return;
    await set({ near: nearBtn.getAttribute("aria-checked") !== "true" });
    await reload();
    show();
  });

  // What the page tried to read, and which recorders were stopped, in one short line.
  const SHORT = {
    "hidden drawings (canvas)": "canvas",
    "your graphics card": "graphics card",
    "your audio hardware": "audio",
    "which fonts you have": "fonts",
    "your network addresses": "network addresses",
    "battery or network speed": "battery and network speed",
    "your processor and memory": "processor and memory",
  };
  const recorder = (text) => {
    const m = /^(.+?) (?:records|reports)\b.*: (blocked|let through)$/.exec(text);
    return m ? `${m[1]} ${m[2]}` : text;
  };
  const reads = (v.peeks || []).map((x) => SHORT[x] || x);
  const recs = (v.mouse || []).map(recorder);
  const all = [...recs, ...reads];
  if (all.length) {
    // In the site block, the first two and a count; the whole list is in Details.
    $("peeks").hidden = false;
    $("peek-sum").textContent = all.length <= 2 ? all.join(", ") : `${all.slice(0, 2).join(", ")} and ${all.length - 2} more`;
    $("peeks-all").hidden = false;
    $("peek-list").textContent = all.join(", ");
  }

  // The page's location requests, oldest first: what it asked and what it got. In Details,
  // for when a site that wants a location isn't getting one.
  if (v.log?.length) {
    $("ink-log").hidden = false;
    $("ink-log-sum").textContent = `Location requests on this page (${v.log.length})`;
    for (const e of v.log) {
      const li = document.createElement("li");
      li.textContent = `${(e.ms / 1000).toFixed(1)} s${e.frame ? ", in a frame" : ""}: ${e.what}${e.detail ? `. ${e.detail}` : ""}`;
      $("ink-log-list").append(li);
    }
  }

  // The site switch, like a blocker's power button: the mark in full color with ON when the
  // guards run on this site, gray with OFF when they are paused here. It changes this site only.
  $("site-switch").hidden = false;
  const guard = $("ink-guard");
  const showGuard = (on) => {
    guard.setAttribute("aria-pressed", String(on));
    guard.setAttribute("aria-label", on ? `Crow's Nest on for ${site}. Press to turn it off here.` : `Crow's Nest off for ${site}. Press to turn it back on.`);
    guard.title = on ? "Turn off for this site" : "Turn back on for this site";
    guard.parentElement.classList.toggle("off", !on);
    $("guard-state").textContent = on ? "On for this site" : "Off for this site";
    $("guard-hint").textContent = on ? "Press to turn off here" : "Press to turn back on";
  };
  showGuard(!v.site.paused);
  guard.addEventListener("click", async () => {
    const on = guard.getAttribute("aria-pressed") !== "true";
    showGuard(on);
    try {
      await browser.runtime.sendMessage({ type: "ink:set", change: { site, pause: !on } });
      await reload();
      $("guard-hint").textContent = "Reload the page to apply it";
    } catch {
      showGuard(!on);
    }
  });

  // ---------- the spot picker, inside the menu ----------

  let map = null;
  let pin = null;
  const say = (text, warn) => {
    $("pick-said").textContent = text;
    $("pick-said").classList.toggle("warn", !!warn);
  };

  function dropPin(lat, lon, name) {
    pin = Ink.cleanPlace({ lat, lon, name: name || map.nameFor(lat, lon) });
    map.setPin(pin);
    $("pick-where").textContent = `${pin.name} (${lat.toFixed(4)}, ${lon.toFixed(4)})`;
    $("pick-use").disabled = false;
    $("pick-fav").disabled = false;
    say("");
  }

  async function openPicker() {
    $("main-view").hidden = true;
    $("pick").hidden = false;
    const start = v.spot || null;
    if (!map) {
      map = globalThis.CrowsNestStreetMap.create({
        canvas: $("pick-map"),
        zin: $("pick-zin"),
        zout: $("pick-zout"),
        onTap: (lat, lon) => dropPin(lat, lon),
        start: start ? { lat: start.lat, lon: start.lon, z: 10 } : null,
      });
      try {
        await map.load();
        $("pick-loading").hidden = true;
      } catch {
        $("pick-loading").textContent = "The map couldn't load. Reinstalling Crow's Nest fixes this.";
      }
    }
    map.resize();
    map.setFavorites(v.favorites);
    if (start && !pin) dropPin(start.lat, start.lon, start.name);
    $("pick-q").focus();
  }

  function closePicker() {
    $("pick").hidden = true;
    $("main-view").hidden = false;
  }

  $("ink-map").addEventListener("click", openPicker);
  $("pick-back").addEventListener("click", closePicker);
  $("pick-all").addEventListener("click", async (e) => {
    e.preventDefault();
    await browser.tabs.create({ url: browser.runtime.getURL("ink.html") });
    window.close();
  });

  $("pick-use").addEventListener("click", async () => {
    if (!pin) return;
    // Setting a spot turns the guard on: every site and tab gets it from now on.
    await set({ spot: pin });
    await reload();
    show();
    closePicker();
  });

  $("pick-fav").addEventListener("click", async () => {
    if (!pin) return;
    const r = await browser.runtime.sendMessage({ type: "ink:set", change: { favorite: pin } });
    if (r?.ok) say(`Saved ${pin.name} to your favorites.`);
    else say(r?.why || "That location couldn't be saved.", true);
    await reload();
    map.setFavorites(v.favorites);
  });

  // Search the towns that ship with Crow's Nest, or read typed coordinates.
  let timer = 0;
  $("pick-q").addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(find, 120);
  });
  $("pick-find").addEventListener("submit", (e) => {
    e.preventDefault();
    find();
    $("pick-hits").querySelector("button:not(:disabled)")?.click();
  });

  function find() {
    const typed = $("pick-q").value.trim();
    const list = $("pick-hits");
    list.replaceChildren();
    const hits = [];
    const xy = MapData.parseCoords(typed);
    const places = map?.places;
    if (xy) hits.push({ label: `${xy.lat.toFixed(4)}, ${xy.lon.toFixed(4)}`, note: "Coordinates", lat: xy.lat, lon: xy.lon, z: 11 });
    if (places && typed.length >= 2 && !xy) {
      for (const p of MapData.search(places, typed, 5)) {
        hits.push({ label: map.where(p), note: p.pop >= 1e6 ? `${(p.pop / 1e6).toFixed(1)}M people` : `${Math.round(p.pop / 1000)}K people`, lat: p.lat, lon: p.lon, name: map.where(p), z: p.pop > 1e6 ? 9 : 10 });
      }
    }
    if (typed && !hits.length && places) hits.push({ label: "No town by that name", note: "", none: true });
    for (const h of hits) {
      const li = document.createElement("li");
      const b = document.createElement("button");
      b.type = "button";
      b.disabled = !!h.none;
      b.append(document.createTextNode(h.label));
      const n = document.createElement("span");
      n.textContent = h.note;
      b.append(n);
      if (!h.none) {
        b.addEventListener("click", () => {
          map.goTo(h.lat, h.lon, h.z);
          dropPin(h.lat, h.lon, h.name);
          list.hidden = true;
        });
      }
      li.append(b);
      list.append(li);
    }
    list.hidden = !hits.length;
  }

})();

// "Block known herd threats". Shown only once the herd list is on in this build.
(async () => {
  {
    const h = await browser.runtime.sendMessage({ type: "herd:get" }).catch(() => null);
    const btn = $("herd-block");
    const paint = (on) => {
      btn.setAttribute("aria-checked", String(on));
      btn.title = on ? "Turn blocking off" : "Turn blocking on";
      btn.parentElement.classList.toggle("off", !on);
    };
    if (h && h.live) {
      $("herd").hidden = false;
      paint(h.block);
      btn.addEventListener("click", async () => {
        const now = await browser.runtime.sendMessage({ type: "herd:set", block: btn.getAttribute("aria-checked") !== "true" });
        if (now) paint(now.block);
      });
    }
  }
})();
