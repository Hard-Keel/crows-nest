// Copyright 2026 Hard Keel (https://hardkeel.com)
// SPDX-License-Identifier: LicenseRef-PolyForm-Shield-1.0.0
//
// The location page: a map you can move and zoom, a pin you drop where you want every site
// to see you, five favorites, and the location switch. The street map loads its pictures
// from OpenFreeMap (streetmap.js); the town list and the offline map ship with the add-on.

"use strict";

(() => {
  const Ink = globalThis.CrowsNestInk;
  const Map = globalThis.CrowsNestInkMap;
  const $ = (id) => document.getElementById(id);
  const send = (msg) => browser.runtime.sendMessage(msg);

  // ---------- the map ----------

  let s = null; // the settings view from the background
  let pin = null;
  const map = globalThis.CrowsNestStreetMap.create({
    canvas: $("map"),
    zin: $("zin"),
    zout: $("zout"),
    onTap: (lat, lon) => setPin(lat, lon),
  });
  const goTo = (lat, lon, z) => map.goTo(lat, lon, z);
  const nameFor = (lat, lon) => map.nameFor(lat, lon);
  const where = (p) => map.where(p);

  // ---------- the pin ----------

  function setPin(lat, lon, name) {
    pin = { lat, lon, name: Ink.cleanName(name || nameFor(lat, lon)) || `${lat.toFixed(3)}, ${lon.toFixed(3)}` };
    $("pinned").hidden = false;
    $("hint").hidden = true;
    $("pin-name").value = pin.name;
    $("pin-where").textContent = `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
    say("");
    map.setPin(pin);
  }

  function say(text, warn) {
    $("said").textContent = text;
    $("said").classList.toggle("warn", !!warn);
  }

  $("pin-name").addEventListener("input", () => {
    if (pin) pin.name = $("pin-name").value;
    map.setPin(pin);
  });

  $("use").addEventListener("click", async () => {
    if (!pin) return;
    const spot = Ink.cleanPlace(pin);
    await send({ type: "ink:set", change: { spot } });
    say(`Every site now gets ${spot.name}.`);
    await refresh();
  });

  $("fav").addEventListener("click", async () => {
    if (!pin) return;
    const r = await send({ type: "ink:set", change: { favorite: Ink.cleanPlace(pin) } });
    if (r?.ok) say(`Saved ${Ink.cleanName(pin.name)} to your favorites.`);
    else say(r?.why || "That spot couldn't be saved.", true);
    await refresh();
  });

  // ---------- search ----------

  let timer = 0;
  $("q").addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(find, 120);
  });
  $("find").addEventListener("submit", (e) => {
    e.preventDefault();
    find();
    $("hits").querySelector("button")?.click();
  });

  function find() {
    const typed = $("q").value.trim();
    const list = $("hits");
    list.replaceChildren();
    const hits = [];
    const xy = Map.parseCoords(typed);
    if (xy) hits.push({ label: `${xy.lat.toFixed(4)}, ${xy.lon.toFixed(4)}`, note: "Coordinates", lat: xy.lat, lon: xy.lon, z: 11 });
    const places = map.places;
    if (places && typed.length >= 2 && !xy) {
      for (const p of Map.search(places, typed, 7)) {
        hits.push({ label: where(p), note: p.pop >= 1e6 ? `${(p.pop / 1e6).toFixed(1)}M people` : `${Math.round(p.pop / 1000)}K people`, lat: p.lat, lon: p.lon, name: where(p), z: p.pop > 1e6 ? 9 : 10 });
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
          goTo(h.lat, h.lon, h.z);
          setPin(h.lat, h.lon, h.name);
          list.hidden = true;
        });
      }
      li.append(b);
      list.append(li);
    }
    list.hidden = !hits.length;
  }

  // ---------- settings ----------

  // One switch for the whole browser, and one choice: the spot exactly, or about 1 km off.
  for (const [v, label] of [["exact", "Exactly there"], ["near", "About 1 km away"]]) $("near").append(new Option(label, v));
  $("guard").addEventListener("click", async () => {
    await send({ type: "ink:set", change: { guard: $("guard").getAttribute("aria-checked") !== "true" } });
    await refresh();
  });
  $("near").addEventListener("change", async () => {
    await send({ type: "ink:set", change: { near: $("near").value === "near" } });
    await refresh();
  });
  for (const k of ["elastic", "sensors", "peek"]) {
    $(k).addEventListener("change", async () => {
      await send({ type: "ink:set", change: { [k]: $(k).checked } });
      await refresh();
    });
  }
  $("webrtc").addEventListener("change", async () => {
    const on = $("webrtc").checked;
    // The permission has to be asked for in the click itself.
    if (on) {
      const ok = await browser.permissions.request({ permissions: ["privacy"] }).catch(() => false);
      if (!ok) {
        $("webrtc").checked = false;
        return;
      }
    }
    await send({ type: "ink:webrtc", on });
    await refresh();
  });

  function showFavorites() {
    const list = $("favs");
    list.replaceChildren();
    const favs = s.favorites || [];
    $("fav-count").textContent = `${favs.length} of ${s.max}`;
    $("fav-empty").hidden = favs.length > 0;
    favs.forEach((f, i) => {
      const li = document.createElement("li");
      const chosen = s.spot && Math.abs(s.spot.lat - f.lat) < 1e-5 && Math.abs(s.spot.lon - f.lon) < 1e-5;
      if (chosen) li.className = "now";
      const go = document.createElement("button");
      go.type = "button";
      go.className = "go";
      const b = document.createElement("b");
      b.textContent = f.name;
      const sm = document.createElement("small");
      sm.textContent = chosen ? "Sites see this spot now" : `${f.lat.toFixed(3)}, ${f.lon.toFixed(3)}`;
      go.append(b, sm);
      go.addEventListener("click", () => {
        goTo(f.lat, f.lon, Math.max(map.view.z, 8));
        setPin(f.lat, f.lon, f.name);
      });
      const tools = document.createElement("div");
      tools.className = "tools";
      const rm = document.createElement("button");
      rm.type = "button";
      rm.className = "btn quiet";
      rm.textContent = "Remove";
      rm.setAttribute("aria-label", `Remove ${f.name}`);
      rm.addEventListener("click", async () => {
        await send({ type: "ink:set", change: { unfavorite: i } });
        await refresh();
      });
      tools.append(rm);
      li.append(go, tools);
      list.append(li);
    });
  }

  async function refresh() {
    s = await send({ type: "ink:get" });
    if (!s) return;
    $("guard").setAttribute("aria-checked", String(s.guard));
    $("guard-state").textContent = s.guard ? "On for every site" : "Off";
    $("near").value = s.near ? "near" : "exact";
    $("near").disabled = !s.guard;
    $("now").textContent = s.says;
    $("elastic").checked = s.elastic;
    $("elastic").disabled = !(s.guard && !s.spot);
    $("sensors").checked = s.sensors;
    $("peek").checked = s.peek;
    $("webrtc").checked = !!s.webrtc?.on;
    $("webrtc").disabled = s.webrtc?.available === false || !!s.webrtc?.blocked;
    showFavorites();
    map.setFavorites(s.favorites);
  }

  // ---------- start ----------

  (async () => {
    await refresh().catch(() => {});
    const start = s?.spot || null;
    if (start) {
      goTo(start.lat, start.lon, 7);
      setPin(start.lat, start.lon, start.name);
    }
    map.resize();
    try {
      await map.load();
      $("loading").hidden = true;
      if (pin && !$("pin-name").value) $("pin-name").value = nameFor(pin.lat, pin.lon);
    } catch {
      $("loading").textContent = "The map couldn't load. Reinstalling Crow's Nest fixes this.";
    }
  })();
})();
