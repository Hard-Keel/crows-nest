// Copyright 2026 Hard Keel (https://hardkeel.com)
// SPDX-License-Identifier: LicenseRef-PolyForm-Shield-1.0.0
//
// Crow's Nest on Chrome and Edge. Firefox gives add-ons the promise-based `browser`
// object the rest of Crow's Nest is written for. Chromium gives `chrome`, which also
// returns promises in Manifest V3, except that a message listener can't answer by
// returning a promise in every version still in use. This file names `chrome` as
// `browser` and lets message listeners answer with a promise. It does nothing in
// Firefox, and the Firefox build doesn't include it.

(function (root) {
  "use strict";
  if (typeof root.browser !== "undefined" || typeof root.chrome === "undefined" || !root.chrome.runtime) return;
  const chrome = root.chrome;

  // A listener written for Firefox answers by returning a value or a promise. Chromium
  // wants sendResponse, and `true` returned to keep the channel open while it waits.
  function answering(fn) {
    return (msg, sender, sendResponse) => {
      let got;
      try {
        got = fn(msg, sender);
      } catch {
        return false;
      }
      if (got && typeof got.then === "function") {
        got.then((v) => sendResponse(v), () => sendResponse(undefined));
        return true;
      }
      if (got !== undefined) sendResponse(got);
      return false;
    };
  }

  const wrapped = new WeakMap();
  const onMessage = {
    addListener(fn) {
      if (wrapped.has(fn)) return;
      const w = answering(fn);
      wrapped.set(fn, w);
      chrome.runtime.onMessage.addListener(w);
    },
    removeListener(fn) {
      const w = wrapped.get(fn);
      if (w) chrome.runtime.onMessage.removeListener(w);
      wrapped.delete(fn);
    },
    hasListener: (fn) => wrapped.has(fn),
  };

  const runtime = new Proxy(chrome.runtime, {
    get(t, k) {
      if (k === "onMessage") return onMessage;
      const v = t[k];
      return typeof v === "function" ? v.bind(t) : v;
    },
  });
  root.browser = new Proxy(chrome, {
    get: (t, k) => (k === "runtime" ? runtime : t[k]),
  });
  root.CrowsNestCompat = { answering };
})(typeof globalThis !== "undefined" ? globalThis : this);
