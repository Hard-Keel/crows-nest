// Copyright 2026 Hard Keel (https://hardkeel.com)
// SPDX-License-Identifier: LicenseRef-PolyForm-Shield-1.0.0
//
// Builds ink/labels.json (GeoJSON): one name and one label spot for each US state, taken from the
// state outlines already in ink/states.json (US Census, public domain). The street map
// draws these itself, so state names show even where the map pictures leave them out.
//
//   node tools/ink-labels.mjs

import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ink = join(dirname(fileURLToPath(import.meta.url)), "..", "ink");
const topo = JSON.parse(readFileSync(join(ink, "states.json"), "utf8"));

const NAMES = {
  "01": "Alabama", "02": "Alaska", "04": "Arizona", "05": "Arkansas", "06": "California", "08": "Colorado",
  "09": "Connecticut", "10": "Delaware", "11": "District of Columbia", "12": "Florida", "13": "Georgia",
  "15": "Hawaii", "16": "Idaho", "17": "Illinois", "18": "Indiana", "19": "Iowa", "20": "Kansas",
  "21": "Kentucky", "22": "Louisiana", "23": "Maine", "24": "Maryland", "25": "Massachusetts",
  "26": "Michigan", "27": "Minnesota", "28": "Mississippi", "29": "Missouri", "30": "Montana",
  "31": "Nebraska", "32": "Nevada", "33": "New Hampshire", "34": "New Jersey", "35": "New Mexico",
  "36": "New York", "37": "North Carolina", "38": "North Dakota", "39": "Ohio", "40": "Oklahoma",
  "41": "Oregon", "42": "Pennsylvania", "44": "Rhode Island", "45": "South Carolina",
  "46": "South Dakota", "47": "Tennessee", "48": "Texas", "49": "Utah", "50": "Vermont",
  "51": "Virginia", "53": "Washington", "54": "West Virginia", "55": "Wisconsin", "56": "Wyoming",
  "60": "American Samoa", "66": "Guam", "69": "Northern Mariana Islands", "72": "Puerto Rico",
  "78": "U.S. Virgin Islands",
};

// Arcs are whole-number steps from the previous point; turn them back into degrees.
const { scale: [sx, sy], translate: [tx, ty] } = topo.transform;
const arcs = topo.arcs.map((arc) => {
  let x = 0, y = 0;
  return arc.map(([dx, dy]) => [(x += dx) * sx + tx, (y += dy) * sy + ty]);
});
function ring(ids) {
  const pts = [];
  for (const id of ids) {
    const a = id < 0 ? arcs[~id].slice().reverse() : arcs[id];
    pts.push(...(pts.length ? a.slice(1) : a));
  }
  return pts;
}
function area(r) {
  let s = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]);
  return Math.abs(s / 2);
}
function inside([x, y], r) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function edge([x, y], r, k) {
  let best = Infinity;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [ax, ay] = r[j], [bx, by] = r[i];
    const dx = (bx - ax) * k, dy = by - ay;
    const t = Math.max(0, Math.min(1, (((x - ax) * k) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    const px = (x - ax) * k - t * dx, py = y - ay - t * dy;
    best = Math.min(best, px * px + py * py);
  }
  return best;
}
// The spot deepest inside the largest piece, so a name never sits in a lake or a bay.
function spot(r) {
  const xs = r.map((p) => p[0]), ys = r.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const k = Math.cos((((y0 + y1) / 2) * Math.PI) / 180);
  let best = null, score = -1;
  for (let i = 1; i < 60; i++) for (let j = 1; j < 60; j++) {
    const p = [x0 + ((x1 - x0) * i) / 60, y0 + ((y1 - y0) * j) / 60];
    if (!inside(p, r)) continue;
    const d = edge(p, r, k);
    if (d > score) { score = d; best = p; }
  }
  return best ?? [(x0 + x1) / 2, (y0 + y1) / 2];
}

const states = [];
for (const g of topo.objects.states.geometries) {
  const name = NAMES[g.id];
  if (!name) throw new Error(`No name for state ${g.id}`);
  const polys = g.type === "Polygon" ? [g.arcs] : g.arcs;
  const outer = polys.map((p) => ring(p[0])).sort((a, b) => area(b) - area(a))[0];
  const [lon, lat] = spot(outer);
  states.push([name, +lon.toFixed(3), +lat.toFixed(3)]);
}
// GeoJSON, so the street map can read it as it is.
const geo = {
  type: "FeatureCollection",
  features: states.map(([name, lon, lat]) => ({ type: "Feature", properties: { name }, geometry: { type: "Point", coordinates: [lon, lat] } })),
};
writeFileSync(join(ink, "labels.json"), JSON.stringify(geo) + "\n");
console.log(`ink/labels.json: ${states.length} states`);
