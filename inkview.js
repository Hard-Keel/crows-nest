// Copyright 2026 Hard Keel (https://hardkeel.com)
// SPDX-License-Identifier: LicenseRef-PolyForm-Shield-1.0.0
//
// The map itself, shared by the location page and the menu's spot picker: drawing, moving,
// zooming on the point under the cursor, and telling the page where a tap landed. Everything
// it draws ships with the add-on (ink/), so nothing here reaches the network.

"use strict";

(() => {
  const Map = globalThis.CrowsNestInkMap;

  // Map data, read once per page from the files that ship with the add-on.
  let data = null;
  async function loadData() {
    if (!data) {
      const get = async (path) => {
        const r = await fetch(path);
        if (!r.ok) throw new Error(path);
        return path.endsWith(".json") ? r.json() : r.text();
      };
      data = Promise.all([get("ink/world.json"), get("ink/states.json"), get("ink/places.tsv")]).then(([w, st, pl]) => ({
        world: Map.rings(w, Object.keys(w.objects)[0]),
        states: Map.rings(st, Object.keys(st.objects)[0]),
        places: Map.placeIndex(globalThis.CrowsNestInk.parsePlaces(pl)),
      }));
      data.catch(() => (data = null));
    }
    return data;
  }

  // canvas: where to draw. zin, zout: the plus and minus buttons. onTap(lat, lon): a single
  // tap, or Enter, landed there. start: { lat, lon, z } to open on.
  function create({ canvas, zin, zout, onTap = () => {}, start = null }) {
    const ctx = canvas.getContext("2d");
    const TILE = 256;
    const MIN_Z = 1;
    const MAX_Z = 11;
    const C = {
      sea: "#0b1218", land: "#151f28", border: "rgba(255,255,255,.13)", state: "rgba(255,255,255,.07)",
      town: "#8f9da9", city: "#c9d2d9", dot: "#5f6b75", teal: "#5aa99d", bg: "#0a0e12",
    };
    let W = 0;
    let H = 0;
    let dpr = 1;
    let view = { x: 0.5, y: 0.4, z: 1.6 };
    let world = null;
    let states = null;
    let places = null;
    let pin = null;
    let favorites = [];
    let frame = 0;

    const scale = () => TILE * 2 ** view.z;
    const toScreen = (x, y, k = 0) => [(x + k - view.x) * scale() + W / 2, (y - view.y) * scale() + H / 2];
    const toMap = (px, py) => ({ x: (px - W / 2) / scale() + view.x, y: (py - H / 2) / scale() + view.y });

    // Never so far out that the world repeats across the map.
    const minZ = () => Math.max(MIN_Z, Math.log2(Math.max(W, 1) / TILE));

    function clampView() {
      view.z = Math.max(minZ(), Math.min(MAX_Z, view.z));
      view.x = ((view.x % 1) + 1) % 1;
      view.y = Math.max(0.02, Math.min(0.98, view.y));
    }

    function redraw() {
      if (!frame) frame = requestAnimationFrame(draw);
    }

    function resize() {
      const r = canvas.getBoundingClientRect();
      dpr = window.devicePixelRatio || 1;
      W = r.width;
      H = r.height;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      clampView();
      redraw();
    }

    // The copies of the world that can show, side by side, at this zoom.
    function copies() {
      const half = W / 2 / scale();
      const out = [];
      for (let k = Math.floor(view.x - half); k <= Math.floor(view.x + half); k++) out.push(k);
      return out;
    }

    function traceRings(rings) {
      const sc = scale();
      const left = view.x - W / 2 / sc;
      const right = view.x + W / 2 / sc;
      const top = view.y - H / 2 / sc;
      const bottom = view.y + H / 2 / sc;
      for (const k of copies()) {
        for (const r of rings) {
          const b = r.box;
          if (b[2] + k < left || b[0] + k > right || b[3] < top || b[1] > bottom) continue;
          const xy = r.xy;
          let [px, py] = toScreen(xy[0], xy[1], k);
          ctx.moveTo(px, py);
          for (let i = 2; i < xy.length; i += 2) {
            const [qx, qy] = toScreen(xy[i], xy[i + 1], k);
            if (Math.abs(qx - px) + Math.abs(qy - py) < 0.7 && i < xy.length - 2) continue;
            ctx.lineTo(qx, qy);
            px = qx;
            py = qy;
          }
          ctx.closePath();
        }
      }
    }

    function draw() {
      frame = 0;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = C.sea;
      ctx.fillRect(0, 0, W, H);
      if (!world) return;
      ctx.beginPath();
      traceRings(world);
      ctx.fillStyle = C.land;
      ctx.fill("evenodd");
      ctx.lineWidth = view.z < 3 ? 0.6 : 0.9;
      ctx.strokeStyle = C.border;
      ctx.stroke();
      if (states && view.z >= 3.5) {
        ctx.beginPath();
        traceRings(states);
        ctx.lineWidth = 0.7;
        ctx.strokeStyle = C.state;
        ctx.stroke();
      }
      drawTowns();
      for (const f of favorites) drawMark(f, false);
      if (pin) drawMark(pin, true);
    }

    // Town names, biggest first, never on top of each other.
    function drawTowns() {
      if (!places) return;
      const least = Map.minPeople(view.z);
      // Your pin and favorites keep their space; towns give way to them.
      const taken = [];
      ctx.font = "500 12px Inter, system-ui, sans-serif";
      for (const m of [...favorites, ...(pin ? [pin] : [])]) {
        const p = Map.project(m.lon, m.lat);
        for (const c of copies()) {
          const [x, y] = toScreen(p.x, p.y, c);
          taken.push([x - 12, y - 26, x + 12 + ctx.measureText(m.name).width, y + 12]);
        }
      }
      let shown = 0;
      ctx.textBaseline = "middle";
      for (let k = 0; k < places.lat.length && shown < 140; k++) {
        if (places.pop[k] < least) break;
        const p = Map.project(places.lon[k], places.lat[k]);
        for (const c of copies()) {
          const [x, y] = toScreen(p.x, p.y, c);
          if (x < -40 || x > W + 40 || y < -20 || y > H + 20) continue;
          const big = places.pop[k] >= 1e6;
          ctx.font = `${big ? 500 : 400} ${big ? 12.5 : 12}px Inter, system-ui, sans-serif`;
          const w = ctx.measureText(places.name[k]).width;
          const box = [x - 4, y - 8, x + w + 10, y + 8];
          if (taken.some((t) => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1])) continue;
          taken.push(box);
          ctx.fillStyle = C.dot;
          ctx.beginPath();
          ctx.arc(x, y, 2.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = big ? C.city : C.town;
          ctx.fillText(places.name[k], x + 6, y);
          shown++;
        }
      }
    }

    function drawMark(m, main) {
      const p = Map.project(m.lon, m.lat);
      for (const c of copies()) {
        const [x, y] = toScreen(p.x, p.y, c);
        if (x < -20 || x > W + 20 || y < -30 || y > H + 20) continue;
        ctx.save();
        if (main) {
          ctx.fillStyle = "rgba(90,169,157,.18)";
          ctx.beginPath();
          ctx.arc(x, y, 16, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = C.teal;
          ctx.beginPath();
          ctx.arc(x, y - 14, 8, Math.PI * 0.15, Math.PI * 0.85, true);
          ctx.lineTo(x, y);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = C.bg;
          ctx.beginPath();
          ctx.arc(x, y - 14, 3, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.strokeStyle = C.teal;
          ctx.lineWidth = 2;
          ctx.fillStyle = C.bg;
          ctx.beginPath();
          ctx.arc(x, y, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.font = "500 12px Inter, system-ui, sans-serif";
          ctx.fillStyle = C.teal;
          ctx.textBaseline = "middle";
          ctx.fillText(m.name, x + 9, y);
        }
        ctx.restore();
      }
    }

    // Zoom so that the map point under (px, py) on screen stays under it.
    function zoomAt(px, py, dz) {
      glide = null;
      zoomStep(px, py, dz);
    }

    function zoomStep(px, py, dz) {
      const before = toMap(px, py);
      view.z = Math.max(minZ(), Math.min(MAX_Z, view.z + dz));
      const after = toMap(px, py);
      view.x += before.x - after.x;
      view.y += before.y - after.y;
      clampView();
      redraw();
    }

    // The same zoom, eased over a fifth of a second, for the buttons, keys and double-clicks.
    let glide = null;
    function glideAt(px, py, dz) {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return zoomAt(px, py, dz);
      const target = Math.max(minZ(), Math.min(MAX_Z, (glide ? glide.target : view.z) + dz));
      glide = { px, py, target, from: view.z, t0: performance.now() };
      const g = glide;
      const tick = (now) => {
        if (glide !== g) return;
        const k = Math.min(1, (now - g.t0) / 200);
        const e = 1 - (1 - k) ** 3;
        zoomStep(g.px, g.py, g.from + (g.target - g.from) * e - view.z);
        if (k < 1) requestAnimationFrame(tick);
        else glide = null;
      };
      requestAnimationFrame(tick);
    }

    // Where the buttons and keys zoom: the point the mouse is over, or was last over, on the
    // map; failing that, the pin when it shows; failing that, the middle.
    let hover = null;
    function anchor() {
      if (hover && hover.x >= 0 && hover.y >= 0 && hover.x <= W && hover.y <= H) return [hover.x, hover.y];
      if (pin) {
        const p = Map.project(pin.lon, pin.lat);
        let best = null;
        for (const k of [-1, 0, 1]) {
          const [x, y] = toScreen(p.x, p.y, k);
          if (x >= 0 && x <= W && y >= 0 && y <= H) best = [x, y];
        }
        if (best) return best;
      }
      return [W / 2, H / 2];
    }

    function goTo(lat, lon, z) {
      const p = Map.project(lon, lat);
      view = { x: p.x, y: p.y, z: z ?? view.z };
      clampView();
      redraw();
    }

    // Dragging moves the map, a pinch zooms, a double-click or double-tap zooms in on that
    // point, and a single tap that doesn't move drops the pin.
    const pointers = new globalThis.Map();
    let tap = null;
    let pinch = null;
    let pending = null; // a tap waiting to see whether a second one follows
    const DOUBLE_MS = 283;
    canvas.addEventListener("pointerdown", (e) => {
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
      tap = pointers.size === 1 ? { x: e.offsetX, y: e.offsetY, t: performance.now() } : null;
      pinch = null;
      canvas.classList.add("dragging");
    });
    canvas.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "touch") hover = { x: e.offsetX, y: e.offsetY };
      const was = pointers.get(e.pointerId);
      if (!was) return;
      const now = { x: e.offsetX, y: e.offsetY };
      pointers.set(e.pointerId, now);
      if (pointers.size === 1) {
        view.x -= (now.x - was.x) / scale();
        view.y -= (now.y - was.y) / scale();
        clampView();
        redraw();
        if (tap && Math.hypot(now.x - tap.x, now.y - tap.y) > 6) tap = null;
      } else if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch) zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, Math.log2(d / pinch));
        pinch = d;
      }
    });
    const lift = (e) => {
      pointers.delete(e.pointerId);
      if (!pointers.size) canvas.classList.remove("dragging");
      if (e.type === "pointerup" && tap && performance.now() - tap.t < 700 && !pointers.size) {
        const x = e.offsetX;
        const y = e.offsetY;
        if (pending && Math.hypot(x - pending.x, y - pending.y) < 23) {
          clearTimeout(pending.timer);
          pending = null;
          glideAt(x, y, 1);
        } else {
          if (pending) {
            clearTimeout(pending.timer);
            pending.drop();
          }
          const m = toMap(x, y);
          const drop = () => {
            const ll = Map.unproject(m.x, m.y);
            onTap(ll.lat, ll.lon);
          };
          pending = { x, y, drop, timer: setTimeout(() => {
            pending = null;
            drop();
          }, DOUBLE_MS) };
        }
      }
      tap = null;
      pinch = null;
    };
    canvas.addEventListener("dblclick", (e) => e.preventDefault());
    canvas.addEventListener("pointerup", lift);
    canvas.addEventListener("pointercancel", lift);
    canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      hover = { x: e.offsetX, y: e.offsetY };
      const step = e.deltaMode === 1 ? e.deltaY * 0.05 : e.deltaY * 0.0022;
      zoomAt(e.offsetX, e.offsetY, -Math.max(-1, Math.min(1, step)));
    }, { passive: false });
    canvas.addEventListener("keydown", (e) => {
      const move = 80 / scale();
      const keys = {
        ArrowLeft: () => (view.x -= move), ArrowRight: () => (view.x += move),
        ArrowUp: () => (view.y -= move), ArrowDown: () => (view.y += move),
        "+": () => glideAt(...anchor(), 1), "=": () => glideAt(...anchor(), 1),
        "-": () => glideAt(...anchor(), -1), _: () => glideAt(...anchor(), -1),
        Enter: () => {
          const ll = Map.unproject(view.x, view.y);
          onTap(ll.lat, ll.lon);
        },
      };
      if (!keys[e.key]) return;
      e.preventDefault();
      keys[e.key]();
      clampView();
      redraw();
    });
    zin?.addEventListener("click", () => glideAt(...anchor(), 1));
    zout?.addEventListener("click", () => glideAt(...anchor(), -1));
    new ResizeObserver(resize).observe(canvas);

    const countries = (() => {
      try {
        return new Intl.DisplayNames(["en"], { type: "region" });
      } catch {
        return null;
      }
    })();
    const country = (cc) => {
      try {
        return countries?.of(cc) || cc;
      } catch {
        return cc;
      }
    };
    const where = (p) => (p.cc === "US" && p.region ? `${p.name}, ${p.region}` : `${p.name}, ${country(p.cc)}`);

    function nameFor(lat, lon) {
      if (!places) return "";
      const n = Map.nearest(places, lat, lon);
      if (!n) return "";
      return n.meters < 4000 ? where(n) : `Near ${where(n)}`;
    }

    function setPin(p) {
      pin = p ? { lat: p.lat, lon: p.lon, name: p.name || "" } : null;
      redraw();
    }

    function setFavorites(list) {
      favorites = Array.isArray(list) ? list : [];
      redraw();
    }

    async function load() {
      const d = await loadData();
      world = d.world;
      states = d.states;
      places = d.places;
      redraw();
      return places;
    }

    if (start) view = { ...view, ...Map.project(start.lon, start.lat), z: start.z ?? view.z };
    resize();

    return {
      goTo, zoomAt, glideAt, redraw, resize, setPin, setFavorites, load, nameFor, where, toMap,
      get view() { return view; },
      get pin() { return pin; },
      get places() { return places; },
    };
  }

  globalThis.CrowsNestInkView = { create, loadData };
})();
