// Copyright 2026 Hard Keel (https://hardkeel.com)
// SPDX-License-Identifier: LicenseRef-PolyForm-Shield-1.0.0
//
// Builds the offline map data for Ink, Crow's Nest's location picker. Run once when the
// data should be refreshed; the output is checked in under ink/ and ships with the add-on,
// so the picker never asks any server for map tiles or place names.
//
//   node tools/ink-data.mjs <folder with node_modules>
//
// The folder needs world-atlas, us-atlas, all-the-cities, topojson-client and
// topojson-simplify installed (npm install --ignore-scripts ...). None of them ship.
//
// Sources and terms:
//   world-atlas (ISC packaging): Natural Earth 1:10m countries, public domain.
//   us-atlas (ISC packaging): US Census state outlines, public domain.
//   all-the-cities (MIT packaging): GeoNames place names, CC BY 4.0. Credited in NOTICE
//   and on the picker page.

import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const from = process.argv[2];
if (!from) throw new Error("Give the folder that has the map packages in node_modules.");
const req = createRequire(join(from, "package.json"));
const out = join(dirname(fileURLToPath(import.meta.url)), "..", "ink");

const { presimplify, quantile, simplify } = req("topojson-simplify");
const { quantize } = req("topojson-client");

// Countries and land, simplified to about a fifth of their points: plenty for picking a spot,
// and small enough to draw smoothly on a phone.
function slim(topo, keep) {
  const p = presimplify(topo);
  // Back to whole-number, delta-encoded points (about 50 m steps at 1e5 across the world).
  return quantize(simplify(p, quantile(p, keep)), 1e5);
}

const world = slim(req("world-atlas/countries-10m.json"), 0.22);
for (const g of world.objects.countries.geometries) g.properties = {};
delete world.objects.land;
const states = slim(req("us-atlas/states-10m.json"), 0.35);
delete states.objects.nation;
delete states.objects.counties;
for (const g of states.objects.states.geometries) g.properties = {};

// Arcs that simplified down to nothing are kept as single points by topojson-simplify;
// drop the zero-length steps so the file stays small.
function tidy(topo) {
  topo.arcs = topo.arcs.map((arc) => {
    const outArc = [];
    for (const pt of arc) {
      if (outArc.length && pt[0] === 0 && pt[1] === 0) continue;
      outArc.push([pt[0], pt[1]]);
    }
    return outArc.length ? outArc : [[0, 0]];
  });
  delete topo.bbox;
  return topo;
}

writeFileSync(join(out, "world.json"), JSON.stringify(tidy(world)));
writeFileSync(join(out, "states.json"), JSON.stringify(tidy(states)));

// Places of 5,000 people or more: name, country, region code, latitude, longitude, people.
// Three decimals is about a hundred meters, finer than any town needs.
const cities = req("all-the-cities")
  .filter((c) => c.population >= 5000)
  .sort((a, b) => b.population - a.population);
const clean = (s) => String(s || "").replace(/[\t\n\r]/g, " ").trim();
const rows = cities.map((c) => [
  clean(c.name), c.country, clean(c.adminCode),
  c.loc.coordinates[1].toFixed(3), c.loc.coordinates[0].toFixed(3), c.population,
].join("\t"));
writeFileSync(join(out, "places.tsv"), `${rows.join("\n")}\n`);
console.log(`world ${world.arcs.length} arcs, states ${states.arcs.length} arcs, ${rows.length} places`);
