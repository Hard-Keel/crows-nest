// Copyright 2026 Hard Keel (https://hardkeel.com)
// SPDX-License-Identifier: LicenseRef-PolyForm-Shield-1.0.0
//
// The street map behind the location picker: zooms from the whole world down to single
// streets and shop names, with place names at every zoom. Map pictures come from
// OpenFreeMap (no account, no key, keeps no visitor addresses); the drawing code is
// MapLibre, shipped inside the add-on in vendor/maplibre. When the street map can't run,
// because the browser has no WebGL or the map server can't be reached, the picker falls
// back to the map that ships with the add-on (inkview.js), so it always works offline.
//
// create() returns the same calls as CrowsNestInkView.create, so the pages don't care which
// map they got. Zoom levels passed in and read back use the offline map's scale.

"use strict";

(() => {
  const View = globalThis.CrowsNestInkView;
  const TILES = "https://tiles.openfreemap.org/planet";
  const GLYPHS = "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf";
  const CREDIT = '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">&copy; OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
  // The offline map's zoom 1 shows what the street map shows at zoom 0 (its tiles are half
  // the size), and the street map opens two steps closer on a town, a favorite or a typed
  // spot, so streets show at once.
  const STEP = 1;
  const BUMP = 2;
  const MAX_ZOOM = 18.5;
  // How long the first map pictures get before the picker uses the offline map instead.
  const GIVE_UP_MS = 8317;

  // House colors, the same as hk.css.
  const C = {
    bg: "#0a0e12", land: "#10171e", water: "#0b1d27", park: "#122019", build: "#18222c",
    road: "#26323d", major: "#34434f", motorway: "#4a5a66", rail: "#2b3640",
    border: "#5f6b75", state: "#3a4550",
    fg: "#eef2f5", body: "#c9d2d9", muted: "#8f9da9", faint: "#5f6b75", teal: "#5aa99d", amber: "#d9a35b",
    halo: "#0a0e12",
  };
  const REG = ["Noto Sans Regular"];
  const BOLD = ["Noto Sans Bold"];
  const ITAL = ["Noto Sans Italic"];
  const NAME = ["coalesce", ["get", "name:en"], ["get", "name_en"], ["get", "name:latin"], ["get", "name"]];
  const zoomed = (pairs) => ["interpolate", ["linear"], ["zoom"], ...pairs];

  function style() {
    const label = (id, filter, minzoom, size, color, font = REG, extra = {}) => ({
      id, type: "symbol", source: "omt", "source-layer": "place", minzoom, filter,
      layout: { "text-field": NAME, "text-font": font, "text-size": size, "text-max-width": 8, "text-padding": 2, ...extra },
      paint: { "text-color": color, "text-halo-color": C.halo, "text-halo-width": 1.4 },
    });
    const road = (id, classes, minzoom, color, width) => ({
      id, type: "line", source: "omt", "source-layer": "transportation", minzoom,
      filter: ["all", ["match", ["get", "class"], classes, true, false], ["!=", ["get", "brunnel"], "tunnel"]],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": color, "line-width": width },
    });
    return {
      version: 8,
      name: "Crow's Nest night",
      glyphs: GLYPHS,
      sources: {
        omt: { type: "vector", url: TILES, attribution: CREDIT },
        // US state names from the add-on itself: the map pictures leave most of them out.
        states: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
      },
      layers: [
        { id: "bg", type: "background", paint: { "background-color": C.land } },
        { id: "water", type: "fill", source: "omt", "source-layer": "water", paint: { "fill-color": C.water } },
        { id: "park", type: "fill", source: "omt", "source-layer": "park", minzoom: 8, paint: { "fill-color": C.park, "fill-opacity": 0.8 } },
        { id: "green", type: "fill", source: "omt", "source-layer": "landcover", minzoom: 9,
          filter: ["match", ["get", "class"], ["wood", "grass"], true, false], paint: { "fill-color": C.park, "fill-opacity": 0.5 } },
        { id: "waterway", type: "line", source: "omt", "source-layer": "waterway", minzoom: 8,
          paint: { "line-color": C.water, "line-width": zoomed([8, 0.5, 14, 2, 18, 6]) } },
        { id: "building", type: "fill", source: "omt", "source-layer": "building", minzoom: 14,
          paint: { "fill-color": C.build, "fill-outline-color": C.road } },
        road("path", ["path", "track"], 14, C.road, zoomed([14, 0.5, 18, 2])),
        road("minor", ["minor", "service"], 12, C.road, zoomed([12, 0.5, 14, 2, 16, 6, 18, 14])),
        road("rail", ["rail", "transit"], 11, C.rail, zoomed([11, 0.5, 16, 1.5])),
        road("tertiary", ["tertiary"], 9, C.road, zoomed([9, 0.6, 12, 1.5, 15, 5, 18, 16])),
        road("secondary", ["secondary", "primary"], 7, C.major, zoomed([7, 0.6, 10, 1.4, 14, 4, 18, 20])),
        road("motorway", ["motorway", "trunk"], 4, C.motorway, zoomed([4, 0.5, 8, 1.2, 12, 2.5, 16, 8, 18, 22])),
        { id: "states", type: "line", source: "omt", "source-layer": "boundary", minzoom: 2,
          filter: ["all", ["==", ["get", "admin_level"], 4], ["!=", ["get", "maritime"], 1]],
          paint: { "line-color": C.state, "line-dasharray": [3, 2], "line-width": zoomed([3, 0.6, 10, 1.4]) } },
        { id: "countries", type: "line", source: "omt", "source-layer": "boundary",
          filter: ["all", ["==", ["get", "admin_level"], 2], ["!=", ["get", "maritime"], 1], ["!=", ["get", "disputed"], 1]],
          paint: { "line-color": C.border, "line-width": zoomed([0, 0.6, 6, 1.4, 12, 2.5]) } },
        { id: "water-name", type: "symbol", source: "omt", "source-layer": "water_name", minzoom: 3,
          layout: { "text-field": NAME, "text-font": ITAL, "text-size": zoomed([3, 10, 12, 13]), "text-max-width": 7 },
          paint: { "text-color": "#4f7f8f", "text-halo-color": C.halo, "text-halo-width": 1 } },
        { id: "road-name", type: "symbol", source: "omt", "source-layer": "transportation_name", minzoom: 12,
          layout: { "symbol-placement": "line", "text-field": NAME, "text-font": REG, "text-size": zoomed([12, 10, 16, 12, 18, 14]), "text-padding": 4 },
          paint: { "text-color": C.muted, "text-halo-color": C.halo, "text-halo-width": 1.4 } },
        { id: "shops", type: "symbol", source: "omt", "source-layer": "poi", minzoom: 15,
          filter: ["<=", ["coalesce", ["get", "rank"], 99], ["step", ["zoom"], 6, 16, 14, 17, 30, 18, 99]],
          layout: { "text-field": NAME, "text-font": REG, "text-size": zoomed([15, 10, 18, 12]), "text-max-width": 7, "text-padding": 2 },
          paint: { "text-color": C.amber, "text-halo-color": C.halo, "text-halo-width": 1.4 } },
        label("hamlets", ["match", ["get", "class"], ["hamlet", "neighbourhood", "quarter", "isolated_dwelling"], true, false], 13,
          zoomed([13, 10, 17, 13]), C.muted),
        label("suburbs", ["==", ["get", "class"], "suburb"], 11, zoomed([11, 10, 15, 13]), C.muted, REG, { "text-transform": "uppercase", "text-letter-spacing": 0.08 }),
        label("villages", ["==", ["get", "class"], "village"], 9, zoomed([9, 10, 14, 13]), C.body),
        label("towns", ["==", ["get", "class"], "town"], 6, zoomed([6, 10, 10, 12, 14, 15]), C.body),
        label("cities", ["==", ["get", "class"], "city"], 3, zoomed([3, 10, 6, 12, 10, 15, 14, 19]), C.fg),
        label("states-name", ["==", ["get", "class"], "state"], 3, zoomed([3, 10, 7, 13]), C.muted, REG,
          { "text-transform": "uppercase", "text-letter-spacing": 0.12 }),
        { id: "us-states-name", type: "symbol", source: "states", minzoom: 3, maxzoom: 9,
          layout: { "text-field": ["get", "name"], "text-font": REG, "text-size": zoomed([3, 10, 7, 13]), "text-max-width": 7,
            "text-transform": "uppercase", "text-letter-spacing": 0.12, "text-padding": 2 },
          paint: { "text-color": C.muted, "text-halo-color": C.halo, "text-halo-width": 1.4 } },
        label("countries-name", ["==", ["get", "class"], "country"], 0, zoomed([1, 10, 4, 13, 7, 16]), C.body, BOLD),
      ],
    };
  }

  // A pin on the street map: the house teal for the chosen spot, amber for favorites.
  function dot(color, size, title) {
    const el = document.createElement("div");
    el.className = "cn-dot";
    el.style.cssText = `width:${size}px;height:${size}px;border-radius:50%;background:${color};border:2px solid #0a0e12;box-shadow:0 0 0 2px ${color}55`;
    if (title) el.title = title;
    return el;
  }

  // The script that loads MapLibre, once per page.
  let lib = null;
  function loadLib() {
    if (!lib) {
      lib = import("./vendor/maplibre/maplibre-gl.mjs").then((m) => {
        m.setWorkerUrl(new URL("vendor/maplibre/maplibre-gl-worker.mjs", location.href).href);
        return m;
      });
      lib.catch(() => (lib = null));
    }
    return lib;
  }

  // Can this browser draw the street map at all?
  function hasWebGL() {
    try {
      const c = document.createElement("canvas");
      return !!(c.getContext("webgl2") || c.getContext("webgl"));
    } catch {
      return false;
    }
  }

  // Same arguments as CrowsNestInkView.create. The offline map is always made, because the
  // town search and place names use its list of towns, and it stands in when needed.
  function create({ canvas, zin, zout, onTap = () => {}, start = null, onMode = () => {} }) {
    // The offline map keeps the zoom buttons too; while it's hidden that changes nothing.
    const offline = View.create({ canvas, zin, zout, onTap, start });
    let street = null; // the MapLibre map, once it's drawing
    let failed = false;
    let pin = null;
    let favorites = [];
    let pinMark = null;
    let favMarks = [];
    let lastView = start ? { lat: start.lat, lon: start.lon, z: start.z ?? 7 } : null;

    // With no page to put the street map in (a test page, an old browser), stay offline.
    const box = typeof canvas.after === "function" ? document.createElement("div") : null;
    if (box) {
      box.className = "street";
      box.hidden = true;
      canvas.after(box);
    }

    function useOffline(why) {
      if (failed) return;
      failed = true;
      if (street) {
        const c = street.getCenter();
        lastView = { lat: c.lat, lon: c.lng, z: street.getZoom() + STEP };
        try { street.remove(); } catch {}
        street = null;
      }
      box?.remove();
      canvas.hidden = false;
      offline.resize();
      if (lastView) offline.goTo(lastView.lat, lastView.lon, Math.min(lastView.z, 11));
      offline.setPin(pin);
      offline.setFavorites(favorites);
      onMode("offline", why);
    }

    function drawMarks() {
      if (!street || !lib) return;
      lib.then((m) => {
        if (!street) return;
        pinMark?.remove();
        pinMark = null;
        for (const f of favMarks) f.remove();
        favMarks = [];
        for (const f of favorites) {
          if (pin && Math.abs(f.lat - pin.lat) < 1e-6 && Math.abs(f.lon - pin.lon) < 1e-6) continue;
          favMarks.push(new m.Marker({ element: dot("#d9a35b", 12, f.name) }).setLngLat([f.lon, f.lat]).addTo(street));
        }
        if (pin) pinMark = new m.Marker({ element: dot("#5aa99d", 16, pin.name) }).setLngLat([pin.lon, pin.lat]).addTo(street);
      });
    }

    async function startStreet() {
      if (!box || !hasWebGL()) return useOffline(box ? "no-webgl" : "no-page");
      let m;
      try {
        m = await loadLib();
      } catch {
        return useOffline("no-library");
      }
      if (failed) return;
      box.hidden = false;
      canvas.hidden = true;
      const v = lastView || { lat: 30, lon: -20, z: 2 };
      let map;
      try {
        map = new m.Map({
          container: box,
          style: style(),
          center: [v.lon, v.lat],
          zoom: Math.max(0, v.z - STEP + (lastView ? BUMP : 0)),
          maxZoom: MAX_ZOOM,
          attributionControl: { compact: true },
          dragRotate: false,
          pitchWithRotate: false,
          touchPitch: false,
          renderWorldCopies: true,
          fadeDuration: 150,
        });
      } catch {
        return useOffline("no-webgl");
      }
      street = map;
      map.touchZoomRotate.disableRotation();
      map.keyboard.disableRotation();
      let drew = false;
      const timer = setTimeout(() => drew || useOffline("no-tiles"), GIVE_UP_MS);
      map.on("data", (e) => {
        if (e.dataType === "source" && e.sourceId === "omt" && e.isSourceLoaded && !drew) {
          drew = true;
          clearTimeout(timer);
          onMode("street");
        }
      });
      map.on("error", (e) => {
        // A missing picture now and then is fine once the map has drawn; failing to reach
        // the map server at all is not.
        if (!drew) {
          clearTimeout(timer);
          useOffline("no-tiles");
        }
      });
      // The state names are read here, not by the map's worker, so a slow read can never
      // count as a failed map.
      map.on("load", () => {
        fetch("ink/labels.json").then((r) => r.json()).then((d) => map.getSource("states")?.setData(d)).catch(() => {});
      });
      map.on("webglcontextlost", () => useOffline("no-webgl"));
      map.on("click", (e) => onTap(e.lngLat.lat, ((e.lngLat.lng + 540) % 360) - 180));
      map.on("moveend", () => {
        const c = map.getCenter();
        lastView = { lat: c.lat, lon: c.lng, z: map.getZoom() + STEP };
      });
      drawMarks();
    }

    zin?.addEventListener("click", () => street?.zoomIn());
    zout?.addEventListener("click", () => street?.zoomOut());

    startStreet();

    return {
      goTo(lat, lon, z) {
        lastView = { lat, lon, z: z ?? lastView?.z ?? 7 };
        offline.goTo(lat, lon, z);
        if (street) street.jumpTo({ center: [lon, lat], zoom: Math.min(MAX_ZOOM, Math.max(0, lastView.z - STEP + BUMP)) });
      },
      zoomAt: (...a) => offline.zoomAt(...a),
      glideAt: (...a) => offline.glideAt(...a),
      redraw: () => (street ? street.triggerRepaint() : offline.redraw()),
      resize() {
        if (street) street.resize();
        else offline.resize();
      },
      setPin(p) {
        pin = p ? { lat: p.lat, lon: p.lon, name: p.name || "" } : null;
        offline.setPin(pin);
        drawMarks();
      },
      setFavorites(list) {
        favorites = Array.isArray(list) ? list : [];
        offline.setFavorites(favorites);
        drawMarks();
      },
      load: () => offline.load(),
      nameFor: (lat, lon) => offline.nameFor(lat, lon),
      where: (p) => offline.where(p),
      toMap: (...a) => offline.toMap(...a),
      get view() {
        return street ? { ...offline.view, z: street.getZoom() + STEP } : offline.view;
      },
      get pin() { return pin; },
      get places() { return offline.places; },
      get mode() { return street ? "street" : "offline"; },
    };
  }

  globalThis.CrowsNestStreetMap = { create, style, TILES, GLYPHS, CREDIT, STEP, BUMP };
})();
