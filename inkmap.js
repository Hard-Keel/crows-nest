// Copyright 2026 Hard Keel (https://hardkeel.com)
// SPDX-License-Identifier: LicenseRef-PolyForm-Shield-1.0.0
//
// The map behind Ink's location picker, built into Crow's Nest. It draws from map data
// that ships with the add-on (ink/), so picking a spot never asks any server for tiles or
// place names and never tells anyone where you were looking.
//
// This file holds the parts with no screen: reading the outline files, the map projection
// (Web Mercator, the one every street map uses), the place search, and reading typed
// coordinates. ink-ui.js draws.

"use strict";

(() => {
  const MAX_LAT = 85.0511287798;

  // Longitude and latitude to map units: x and y from 0 to 1 across the whole world.
  function project(lon, lat) {
    const la = Math.max(-MAX_LAT, Math.min(MAX_LAT, lat));
    const s = Math.sin((la * Math.PI) / 180);
    return { x: (lon + 180) / 360, y: 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI) };
  }

  function unproject(x, y) {
    const lon = x * 360 - 180;
    const n = Math.PI - 2 * Math.PI * y;
    const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
    return { lon: ((((lon + 180) % 360) + 360) % 360) - 180, lat };
  }

  // ---------- outline files (TopoJSON) ----------

  // Each arc back to plain longitude and latitude pairs.
  function decodeArcs(topo) {
    const t = topo.transform;
    return topo.arcs.map((arc) => {
      const out = new Float64Array(arc.length * 2);
      let x = 0;
      let y = 0;
      for (let k = 0; k < arc.length; k++) {
        if (t) {
          x += arc[k][0];
          y += arc[k][1];
          out[2 * k] = x * t.scale[0] + t.translate[0];
          out[2 * k + 1] = y * t.scale[1] + t.translate[1];
        } else {
          out[2 * k] = arc[k][0];
          out[2 * k + 1] = arc[k][1];
        }
      }
      return out;
    });
  }

  // Rings of an object's polygons, projected to map units, each with its bounding box.
  // A negative arc index (~i) means arc i run backwards.
  function rings(topo, name) {
    const arcs = decodeArcs(topo);
    const out = [];
    const ring = (ids) => {
      const pts = [];
      for (const id of ids) {
        const a = arcs[id < 0 ? ~id : id];
        const n = a.length / 2;
        for (let k = 0; k < n; k++) {
          const i = id < 0 ? n - 1 - k : k;
          if (k === 0 && pts.length) continue; // arcs share their end points
          pts.push(a[2 * i], a[2 * i + 1]);
        }
      }
      const xy = new Float32Array(pts.length);
      let x0 = 1;
      let y0 = 1;
      let x1 = 0;
      let y1 = 0;
      let prevLon = null;
      for (let k = 0; k < pts.length; k += 2) {
        // Rings crossing the date line would draw a stripe across the map: keep them whole.
        let lon = pts[k];
        if (prevLon !== null && Math.abs(lon - prevLon) > 180) lon += lon < prevLon ? 360 : -360;
        prevLon = lon;
        const p = project(lon, pts[k + 1]);
        xy[k] = p.x;
        xy[k + 1] = p.y;
        if (p.x < x0) x0 = p.x;
        if (p.x > x1) x1 = p.x;
        if (p.y < y0) y0 = p.y;
        if (p.y > y1) y1 = p.y;
      }
      if (xy.length >= 6) out.push({ xy, box: [x0, y0, x1, y1] });
    };
    for (const g of topo.objects[name].geometries) {
      if (g.type === "Polygon") g.arcs.forEach(ring);
      else if (g.type === "MultiPolygon") for (const poly of g.arcs) poly.forEach(ring);
    }
    return out;
  }

  // ---------- places ----------

  const fold = (s) =>
    String(s)
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9 ]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();

  // places: parsed ink/places.tsv (CrowsNestInk.parsePlaces), largest first.
  function placeIndex(places) {
    return { ...places, folded: places.name.map(fold) };
  }

  // Up to limit places for what was typed, best first. "springfield, il" narrows by region
  // or country code. Whole-name matches beat starts of names, which beat starts of words;
  // within each, bigger places come first.
  function search(idx, typed, limit = 8) {
    const [what, where] = String(typed).split(",").map((s) => fold(s || ""));
    if (!what) return [];
    const near = where ? where.toUpperCase().replace(/ /g, "") : "";
    const tiers = [[], [], []];
    for (let k = 0; k < idx.folded.length; k++) {
      const f = idx.folded[k];
      let tier = -1;
      if (f === what) tier = 0;
      else if (f.startsWith(what)) tier = 1;
      else if (f.includes(` ${what}`)) tier = 2;
      if (tier < 0) continue;
      if (near && idx.region[k].toUpperCase() !== near && idx.cc[k] !== near && !fold(idx.region[k]).startsWith(where)) continue;
      if (tiers[tier].length < limit) tiers[tier].push(k);
      if (tiers[0].length >= limit) break;
    }
    return tiers.flat().slice(0, limit).map((k) => place(idx, k));
  }

  function place(idx, k) {
    return { name: idx.name[k], cc: idx.cc[k], region: idx.region[k], lat: idx.lat[k], lon: idx.lon[k], pop: idx.pop[k] };
  }

  // The nearest place to a point, if one is within reach meters.
  function nearest(idx, lat, lon, reach = 60000) {
    const cos = Math.cos((lat * Math.PI) / 180);
    let best = -1;
    let bestD = Infinity;
    for (let k = 0; k < idx.lat.length; k++) {
      const dy = (idx.lat[k] - lat) * 111320;
      if (Math.abs(dy) > reach) continue;
      let dl = Math.abs(idx.lon[k] - lon);
      if (dl > 180) dl = 360 - dl;
      const dx = dl * 111320 * cos;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = k;
      }
    }
    return best >= 0 && Math.sqrt(bestD) <= reach ? { ...place(idx, best), meters: Math.round(Math.sqrt(bestD)) } : null;
  }

  // Typed coordinates: "47.6, -122.3", "47.6 -122.3", "47.6N 122.3W", or a map link
  // that carries them (…@47.6,-122.3 or …?q=47.6,-122.3).
  function parseCoords(text) {
    const s = String(text).trim();
    const hem = s.match(/^(\d+(?:\.\d+)?)\s*°?\s*([NS])[\s,]+(\d+(?:\.\d+)?)\s*°?\s*([EW])$/i);
    if (hem) {
      const lat = Number(hem[1]) * (/s/i.test(hem[2]) ? -1 : 1);
      const lon = Number(hem[3]) * (/w/i.test(hem[4]) ? -1 : 1);
      return ok(lat, lon);
    }
    const m = s.match(/(-?\d{1,2}(?:\.\d+)?)\s*[, ]\s*(-?\d{1,3}(?:\.\d+)?)/);
    if (!m) return null;
    if (!/^[-\d.,\s°]+$/.test(s) && !/[@=]/.test(s)) return null;
    return ok(Number(m[1]), Number(m[2]));
  }

  const ok = (lat, lon) => (Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && Number.isFinite(lat + lon) ? { lat, lon } : null);

  // The smallest town shown at a zoom level (zoom 0 shows the whole world in 256 pixels).
  function minPeople(zoom) {
    if (zoom < 3) return 5e6;
    if (zoom < 4) return 2e6;
    if (zoom < 5) return 7e5;
    if (zoom < 6) return 2.5e5;
    if (zoom < 7) return 8e4;
    if (zoom < 8) return 3e4;
    if (zoom < 9) return 1.2e4;
    return 5000;
  }

  globalThis.CrowsNestInkMap = { project, unproject, decodeArcs, rings, fold, placeIndex, search, nearest, parseCoords, minPeople, MAX_LAT };
})();
