// Copyright 2026 Hard Keel (https://hardkeel.com)
// SPDX-License-Identifier: LicenseRef-PolyForm-Shield-1.0.0
//
// Crow's Nest guards that have to live inside the page itself (the page's own "world"),
// because that's where sites ask for these things. Runs before any of the page's scripts.
//
//   Ink           the browser still asks you before a site gets your location. Once you
//                 allow it, the answer the site receives is the one Ink chose: the spot you
//                 set (the same for every site and tab), a blurred spot, or the real one when
//                 the guard is off.
//   Quiet sensors your battery level and network speed read as ordinary fixed values, so
//                 they can't help tell you apart from other people.
//   Peek log      counts the ways a page tries to fingerprint the browser (canvas and
//                 graphics readouts, audio, fonts, connection probes, sensors), so the
//                 pop-up can show who's peeking. It counts; it changes nothing.
//
// Everything here wraps the browser's own functions in place, keeps their names and how they
// print, and passes calls straight through, so pages and robot checks see an ordinary browser.
// Inside known robot-check frames nothing is touched.
//
// It talks to Crow's Nest only through a private message port handed over by ink-bridge.js;
// the page can't listen in. With a spot set, your real location isn't sent anywhere; with no
// spot, it goes through that port to be blurred, never through anything the page can see.

(() => {
  "use strict";
  const W = window;
  const MARK = "crowsnest-ink-port";
  const ROBOT_CHECKS = /(^|\.)(challenges\.cloudflare\.com|hcaptcha\.com|recaptcha\.net|arkoselabs\.com|funcaptcha\.com|captcha-delivery\.com|datadome\.co|perimeterx\.net|px-cloud\.net|geo\.captcha-delivery\.com)$/;
  const host = (() => {
    try {
      return W.location.hostname;
    } catch {
      return "";
    }
  })();
  // Off for this site: Crow's Nest puts ink-off.js in front of this script, which leaves a
  // one-time mark. It's read and removed here, before any of the page's own scripts run.
  let siteOff = false;
  try {
    siteOff = W.__crowsnestSiteOff === 1;
    delete W.__crowsnestSiteOff;
  } catch {
    siteOff = false;
  }
  const robotCheck = ROBOT_CHECKS.test(host) || (/(^|\.)google\.com$/.test(host) && W.location.pathname.startsWith("/recaptcha"));

  const Reflect_ = Reflect;
  const defineProperty = Object.defineProperty;
  const getDescriptor = Object.getOwnPropertyDescriptor;
  const setTimeout_ = W.setTimeout.bind(W);
  const now_ = Date.now;
  const random_ = Math.random;
  const addListener_ = W.EventTarget && W.EventTarget.prototype.addEventListener;

  // ---------- the private port ----------

  let port = null;
  let seq = 0;
  const pending = new Map();
  const queued = [];
  W.addEventListener(
    "message",
    (e) => {
      const d = e.data;
      if (!d || typeof d !== "object" || d[MARK] !== 1) return;
      // Ours or a copy: either way no page listener sees it.
      e.stopImmediatePropagation();
      if (port || e.source !== W || !e.isTrusted || !e.ports || !e.ports[0]) return;
      port = e.ports[0];
      port.onmessage = (m) => {
        const r = m.data;
        const p = r && pending.get(r.id);
        if (!p) return;
        pending.delete(r.id);
        p(r.r);
      };
      for (const q of queued.splice(0)) port.postMessage(q);
    },
    true,
  );

  // Ask Crow's Nest something. Resolves to null if it doesn't answer in time.
  function ask(type, data, waitMs = 4000) {
    return new Promise((resolve) => {
      const id = ++seq;
      pending.set(id, resolve);
      const msg = { id, type, data };
      if (port) port.postMessage(msg);
      else queued.push(msg);
      setTimeout_(() => {
        if (pending.delete(id)) resolve(null);
      }, waitMs);
    });
  }

  // ---------- the location log ----------
  // A short record of what this page asked about location and what it got, for the menu's
  // "Location requests on this page" list. Only the kind of call, its options and the
  // outcome, never a position. It lets you see why a site that asks for a location isn't
  // getting one.
  const t0 = now_();
  const topFrame = (() => {
    try {
      return W.top === W;
    } catch {
      return false;
    }
  })();
  const logged = [];
  let logTimer = 0;
  function note(what, detail = "") {
    if (logged.length > 40) return;
    logged.push({ ms: Math.max(0, Math.round(now_() - t0)), what: String(what).slice(0, 60), detail: String(detail).slice(0, 120), frame: !topFrame });
    if (!logTimer) {
      logTimer = setTimeout_(() => {
        logTimer = 0;
        const out = logged.splice(0);
        if (out.length) ask("diag", out, 2000);
      }, 400);
    }
  }
  const optsText = (o) => {
    if (!o || typeof o !== "object") return "no options";
    const parts = [];
    try {
      if ("enableHighAccuracy" in o) parts.push(o.enableHighAccuracy ? "high accuracy" : "low accuracy");
      if ("timeout" in o) parts.push(`timeout ${o.timeout === Infinity ? "none" : `${Number(o.timeout)} ms`}`);
      if ("maximumAge" in o) parts.push(`max age ${o.maximumAge === Infinity ? "any" : `${Number(o.maximumAge)} ms`}`);
    } catch {
      // an odd options object; the call still goes through
    }
    return parts.join(", ") || "no options";
  };

  // Replace obj[name] with a wrapper that keeps the original's name, length and printout.
  // A wrapped function must print exactly as the browser's own does. Engines print any
  // wrapper as "function () { [native code] }", without its name, so the realm's own
  // Function.prototype.toString is taught to print each wrapper as its original, itself
  // included. That has to happen in every realm a page can reach, before anything else.
  const originals = new WeakMap(); // wrapper -> the browser's own function
  const guarded = new WeakSet();

  function guardToString(win) {
    let FP;
    try {
      FP = win.Function.prototype;
    } catch {
      return false;
    }
    if (guarded.has(FP)) return true;
    const d = getDescriptor(FP, "toString");
    if (!d || typeof d.value !== "function") return false;
    const w = new Proxy(d.value, {
      apply(target, self, args) {
        return Reflect_.apply(target, originals.get(self) || self, args);
      },
    });
    originals.set(w, d.value);
    defineProperty(FP, "toString", { ...d, value: w });
    guarded.add(FP);
    return true;
  }
  if (!robotCheck) guardToString(W);

  // Self-check: after wrapping, the function must print, name and count its arguments exactly
  // as the original. If anything differs in this browser, the original goes straight back,
  // so a guard never leaves the browser looking unusual.
  const same = (a, b) => {
    try {
      const print = W.Function.prototype.toString;
      return Reflect_.apply(print, a, []) === Reflect_.apply(print, b, []) && a.name === b.name && a.length === b.length;
    } catch {
      return false;
    }
  };
  const failed = [];

  function wrapMethod(obj, name, handler) {
    const d = obj && getDescriptor(obj, name);
    if (!d || typeof d.value !== "function") return;
    const w = new Proxy(d.value, { apply: handler });
    originals.set(w, d.value);
    if (!same(w, d.value)) return void failed.push(name);
    defineProperty(obj, name, { ...d, value: w });
  }

  function wrapGetter(obj, name, handler) {
    const d = obj && getDescriptor(obj, name);
    if (!d || typeof d.get !== "function") return;
    const w = new Proxy(d.get, { apply: handler });
    originals.set(w, d.get);
    if (!same(w, d.get)) return void failed.push(name);
    defineProperty(obj, name, { ...d, get: w });
  }

  // ---------- Ink ----------

  let policy = null;
  const policyReady = (robotCheck ? Promise.resolve(null) : ask("policy", null, 3000)).then((p) => {
    if (!p && !robotCheck) note("No answer from Crow's Nest", "the page will be told no position is available");
    return (policy = p || { mode: "blur", unreachable: true });
  });
  // Each time the page asks for a location, check the setting again, so a spot you set a
  // moment ago reaches pages that were already open. If Crow's Nest is slow, use the last one.
  const fresh = () =>
    policyReady.then(() =>
      ask("policy", null, 1500).then((p) => {
        if (p && typeof p.mode === "string") policy = p;
        return policy;
      }),
    );

  // What a site reads is the browser's own objects. The location's numbers come through the
  // browser's own getters, which give Ink's answer for objects Ink answered and the real value
  // for everything else. Nothing is added to the objects, so they look exactly as usual.
  const masks = new WeakMap();
  // In the order the browser itself writes them out.
  const COORDS = ["latitude", "longitude", "altitude", "accuracy", "altitudeAccuracy", "heading", "speed"];
  const masked = (name) => (target, self, args) => {
    const m = masks.get(self);
    return m && name in m ? m[name] : Reflect_.apply(target, self, args);
  };

  function maskRealm(win) {
    const C = win.GeolocationCoordinates?.prototype;
    const E = win.GeolocationPositionError?.prototype;
    const P = win.GeolocationPosition?.prototype;
    for (const k of COORDS) wrapGetter(C, k, masked(k));
    for (const k of ["code", "message"]) wrapGetter(E, k, masked(k));
    for (const k of ["coords", "timestamp"]) wrapGetter(P, k, masked(k));
    wrapMethod(C, "toJSON", (target, self, args) => {
      if (!masks.has(self)) return Reflect_.apply(target, self, args);
      const out = {};
      for (const k of COORDS) out[k] = masks.get(self)[k];
      return out;
    });
    wrapMethod(P, "toJSON", (target, self, args) => {
      const m = masks.get(self);
      if (m && m.coords) return { coords: m.coords.toJSON(), timestamp: m.timestamp };
      const out = Reflect_.apply(target, self, args);
      try {
        const c = self.coords;
        if (masks.has(c) && out && typeof out === "object") out.coords = c.toJSON();
      } catch {
        // leave the browser's own answer
      }
      return out;
    });
  }

  function positionError(win, code) {
    const E = win.GeolocationPositionError?.prototype;
    const message = code === 1 ? "User denied Geolocation" : "Position unavailable";
    if (!E || failed.includes("code") || failed.includes("message")) return { code, message };
    const e = Object.create(E);
    masks.set(e, { code, message });
    return e;
  }

  // The browser's real position object, its numbers now Ink's answer.
  function makePosition(win, fake, real) {
    const rc = real.coords;
    masks.set(rc, {
      latitude: fake.lat,
      longitude: fake.lon,
      altitude: null,
      accuracy: fake.accuracy,
      altitudeAccuracy: null,
      heading: null,
      speed: null,
    });
    return real;
  }

  // A position object of the browser's own kind holding the set spot, for when there's no
  // real answer to dress (the browser already allowed this site, or its own lookup failed).
  function madePosition(win, fake) {
    const C = win.GeolocationCoordinates?.prototype;
    const P = win.GeolocationPosition?.prototype;
    if (!C || !P || ["coords", "timestamp", "latitude", "longitude", "accuracy"].some((k) => failed.includes(k))) return null;
    const c = Object.create(C);
    masks.set(c, { latitude: fake.lat, longitude: fake.lon, altitude: null, accuracy: fake.accuracy, altitudeAccuracy: null, heading: null, speed: null });
    const p = Object.create(P);
    masks.set(p, { coords: c, timestamp: now_() });
    return p;
  }

  // The browser's own answer on whether this site may have a location, read with the
  // browser's own function: "granted", "prompt", "denied", or null if it can't be read.
  const realQuery = W.Permissions?.prototype?.query;
  async function permission(win) {
    try {
      const perms = win.navigator.permissions;
      if (!perms || typeof realQuery !== "function") return null;
      return await Reflect_.apply(realQuery, perms, [{ name: "geolocation" }]);
    } catch {
      return null;
    }
  }

  // A short, natural pause before the spot is given, as a real lookup from a cache takes.
  const soon = (fn) => setTimeout_(fn, 10 + Math.floor(random_() * 41));

  // Give the page the set spot. The real location is never waited for:
  // - already allowed: the spot, at once;
  // - not decided yet: the browser asks as always, and the spot goes out the moment the
  //   person says yes (or the browser's own lookup ends, whichever comes first);
  // - blocked for this site: the browser's own no.
  // When the browser asks you first, its own lookup runs with these options rather than the
  // site's: any cached reading, low accuracy, and at most a few seconds once you've said yes
  // (the wait only starts after you answer the browser). The site gets the spot either way,
  // so its own options don't matter, and a site that set no time limit never waits forever
  // on a lookup that doesn't finish. This was why some map sites sat on "finding you".
  const PROMPT_OPTS = { enableHighAccuracy: false, maximumAge: Infinity, timeout: 3000 };

  async function giveSpot(win, target, self, opts, fake, ok, fail, onRealId) {
    const st = await permission(win);
    const state = st && st.state;
    const made = () => madePosition(win, fake);
    if (state === "denied") {
      note("Browser blocks location here", "the site gets the browser's own no; allow it in the address bar to send your spot");
      return later(fail, positionError(win, 1));
    }
    if (state === "granted") {
      const p = made();
      if (p) {
        note("Gave your spot", "location already allowed for this site");
        return soon(() => ok(p));
      }
    }
    note("Browser asks you first", state ? `permission: ${state}` : "permission can't be read");
    let done = false;
    const finish = (p) => {
      if (done) return;
      done = true;
      ok(p);
    };
    if (st && typeof addListener_ === "function") {
      try {
        Reflect_.apply(addListener_, st, [
          "change",
          () => {
            if (st.state !== "granted" || done) return;
            note("Gave your spot", "you allowed location for this site");
            const p = made();
            if (p) soon(() => finish(p));
          },
        ]);
      } catch {
        // the browser's own lookup below still answers
      }
    }
    const realId = Reflect_.apply(target, self, [
      (pos) => {
        if (done) return;
        note("Gave your spot", "after you allowed it");
        later(finish, makePosition(win, fake, pos));
      },
      (err) => {
        if (done) return;
        const p = err && err.code !== 1 ? made() : null;
        if (p) {
          note("Gave your spot", "the browser's own lookup didn't finish, so the spot went out anyway");
          later(finish, p);
        } else {
          note("You or the browser said no", err && err.code === 1 ? "permission denied" : "no position");
          done = true;
          later(fail, err);
        }
      },
      PROMPT_OPTS,
    ]);
    if (onRealId) onRealId(realId);
    return undefined;
  }

  // The set spot, as this page gets it.
  const spotOf = (p) => ({ lat: p.lat, lon: p.lon, accuracy: p.accuracy });

  // Turn the browser's real answer into the one this site gets.
  async function answer(win, real) {
    const c = real.coords;
    // Generous wait: the first answer after the browser starts loads the town list.
    const r = await ask("locate", { lat: c.latitude, lon: c.longitude, accuracy: c.accuracy }, 8000);
    if (!r || typeof r.lat !== "number") return null;
    return makePosition(win, r, real);
  }

  const later = (fn, ...args) => {
    if (typeof fn === "function") setTimeout_(() => fn(...args), 0);
  };

  const patched = new WeakSet();

  function patchRealm(win) {
    let G;
    try {
      G = win.Geolocation && win.Geolocation.prototype;
    } catch {
      return; // another site's frame
    }
    if (!G || patched.has(G)) return;
    if (!guardToString(win)) return;
    patched.add(G);
    maskRealm(win);
    const realClear = G.clearWatch;
    const watches = new Map(); // our id -> browser's id, or "pending"/"cleared"
    let nextWatch = 0;

    wrapMethod(G, "getCurrentPosition", (target, self, args) => {
      const [ok, fail, opts] = args;
      if (typeof ok !== "function") return Reflect_.apply(target, self, args);
      note("Asked for location once", optsText(opts));
      fresh().then(async () => {
        const mode = policy.mode;
        if (mode === "precise") {
          note("Guard off", "the browser answers with your real location");
          return Reflect_.apply(target, self, args);
        }
        if (mode === "deny") return later(fail, positionError(win, 1));
        if (policy.unreachable) return later(fail, positionError(win, 2));
        if (mode === "spot") {
          return giveSpot(win, target, self, opts, spotOf(policy), (p) => {
            ask("used", null, 1000);
            ok(p);
          }, fail);
        }
        Reflect_.apply(target, self, [
          (pos) =>
            answer(win, pos).then((p) => {
              note(p ? "Gave a blurred spot" : "No answer from Crow's Nest", p ? "about where you are, never exactly" : "position unavailable");
              p ? later(ok, p) : later(fail, positionError(win, 2));
            }),
          (err) => later(fail, err),
          opts,
        ]);
      }).catch((e) => {
        // Never leave the page waiting on a mistake of ours.
        note("Crow's Nest error", e && e.message);
        later(fail, positionError(win, 2));
      });
      return undefined;
    });

    wrapMethod(G, "watchPosition", (target, self, args) => {
      const [ok, fail, opts] = args;
      if (typeof ok !== "function") return Reflect_.apply(target, self, args);
      const id = ++nextWatch;
      watches.set(id, "pending");
      note("Asked to follow your location", optsText(opts));
      fresh().then(async () => {
        if (watches.get(id) === "cleared") return;
        const mode = policy.mode;
        if (mode === "precise") note("Guard off", "the browser answers with your real location");
        if (mode === "deny") return later(fail, positionError(win, 1));
        if (policy.unreachable) return later(fail, positionError(win, 2));
        if (mode === "spot") {
          // The spot doesn't move, so one answer is the whole watch.
          watches.set(id, "spot");
          return giveSpot(
            win, target, self, opts, spotOf(policy),
            (p) => {
              if (watches.get(id) === "cleared") return;
              ask("used", null, 1000);
              ok(p);
            },
            (e) => {
              if (watches.get(id) !== "cleared" && typeof fail === "function") fail(e);
            },
            (realId) => {
              if (watches.get(id) === "cleared") Reflect_.apply(realClear, self, [realId]);
              else watches.set(id, realId);
            },
          );
        }
        const realId =
          mode === "precise"
            ? Reflect_.apply(target, self, args)
            : Reflect_.apply(target, self, [
                (pos) =>
                  answer(win, pos).then((p) => {
                    if (watches.get(id) === "cleared") return;
                    // No answer from Crow's Nest: tell the page so, never leave it waiting.
                    if (p) later(ok, p);
                    else later(fail, positionError(win, 2));
                  }),
                (err) => later(fail, err),
                opts,
              ]);
        watches.set(id, realId);
      }).catch((e) => {
        note("Crow's Nest error", e && e.message);
        if (typeof fail === "function") later(fail, positionError(win, 2));
      });
      return id;
    });

    // Log what the site learns when it checks the location permission. The answer is the
    // browser's own, unchanged.
    wrapMethod(win.Permissions?.prototype, "query", (target, self, args) => {
      const got = Reflect_.apply(target, self, args);
      try {
        if (args[0] && args[0].name === "geolocation" && got && typeof got.then === "function") {
          got.then((st) => note("Checked location permission", `browser says ${st && st.state}`), () => {});
        }
      } catch {
        // leave the browser's answer alone
      }
      return got;
    });

    wrapMethod(G, "clearWatch", (target, self, args) => {
      const real = watches.get(args[0]);
      watches.set(args[0], "cleared");
      if (typeof real === "number") return Reflect_.apply(realClear, self, [real]);
      return undefined;
    });
  }

  // Frames from the same site have their own copy of the browser's functions. Patch each
  // one as the page reaches into it.
  function patchFrames(win) {
    const IF = win.HTMLIFrameElement && win.HTMLIFrameElement.prototype;
    const after = (target, self, args) => {
      const got = Reflect_.apply(target, self, args);
      try {
        const w = got && (got.defaultView || (got.navigator ? got : null));
        if (w) {
          patchRealm(w);
          patchFrames(w);
        }
      } catch {
        // another site's frame
      }
      return got;
    };
    if (!IF || patched.has(IF)) return;
    patched.add(IF);
    wrapGetter(IF, "contentWindow", after);
    wrapGetter(IF, "contentDocument", after);
  }

  // Inside a robot check's own frame, nothing at all is touched.
  if (robotCheck) return;

  patchRealm(W);
  patchFrames(W);

  // Off for this site: only the location guard above runs. Nothing below wraps anything.
  if (siteOff) return;

  // ---------- quiet sensors and the peek log ----------

  const counts = {};
  let reportTimer = 0;
  function seen(kind) {
    if (policy && policy.peek === false) return;
    counts[kind] = (counts[kind] || 0) + 1;
    if (!reportTimer) reportTimer = setTimeout_(report, 2500);
  }
  function report() {
    reportTimer = 0;
    const out = {};
    for (const k of Object.keys(counts)) {
      out[k] = counts[k];
      delete counts[k];
    }
    if (Object.keys(out).length) ask("peek", out, 2000);
  }

  const counting = (kind) => (target, self, args) => {
    seen(kind);
    return Reflect_.apply(target, self, args);
  };

  const proto = (name) => {
    try {
      return W[name] && W[name].prototype;
    } catch {
      return null;
    }
  };

  wrapMethod(proto("HTMLCanvasElement"), "toDataURL", counting("canvas"));
  wrapMethod(proto("HTMLCanvasElement"), "toBlob", counting("canvas"));
  wrapMethod(proto("OffscreenCanvas"), "convertToBlob", counting("canvas"));
  wrapMethod(proto("CanvasRenderingContext2D"), "getImageData", counting("canvas"));
  wrapMethod(proto("CanvasRenderingContext2D"), "measureText", counting("fonts"));
  for (const gl of ["WebGLRenderingContext", "WebGL2RenderingContext"]) {
    wrapMethod(proto(gl), "readPixels", counting("graphics"));
    wrapMethod(proto(gl), "getParameter", (target, self, args) => {
      // 0x9245 and 0x9246: the graphics card's maker and model, the classic fingerprint.
      if (args[0] === 0x9245 || args[0] === 0x9246) seen("graphics");
      return Reflect_.apply(target, self, args);
    });
  }
  wrapMethod(proto("AudioBuffer"), "getChannelData", counting("audio"));
  wrapMethod(proto("AnalyserNode"), "getFloatFrequencyData", counting("audio"));
  wrapMethod(proto("FontFaceSet"), "check", counting("fonts"));
  wrapMethod(proto("RTCPeerConnection"), "createOffer", counting("network"));
  wrapMethod(proto("Navigator"), "getBattery", counting("sensors"));
  wrapGetter(proto("Navigator"), "hardwareConcurrency", counting("hardware"));
  wrapGetter(proto("Navigator"), "deviceMemory", counting("hardware"));

  // measureText and font checks run on ordinary pages too; only bursts count as font
  // probing. The background sets the bar for what counts as peeking.

  const quiet = (value, kind) => (target, self, args) => {
    seen(kind);
    if (policy && policy.sensors === false) return Reflect_.apply(target, self, args);
    // Read the real value first so anything the browser does on a read still happens.
    Reflect_.apply(target, self, args);
    return value;
  };

  // Battery (Chrome and Edge; Firefox removed it years ago): a desktop on mains power.
  const B = proto("BatteryManager");
  wrapGetter(B, "level", quiet(1, "sensors"));
  wrapGetter(B, "charging", quiet(true, "sensors"));
  wrapGetter(B, "chargingTime", quiet(0, "sensors"));
  wrapGetter(B, "dischargingTime", quiet(Infinity, "sensors"));

  // Network speed (Chrome, Edge and Firefox for Android): the most common answers.
  const N = proto("NetworkInformation");
  wrapGetter(N, "rtt", quiet(50, "sensors"));
  wrapGetter(N, "downlink", quiet(10, "sensors"));
  wrapGetter(N, "effectiveType", quiet("4g", "sensors"));
  wrapGetter(N, "saveData", quiet(false, "sensors"));

  W.addEventListener("pagehide", () => report(), true);
})();
