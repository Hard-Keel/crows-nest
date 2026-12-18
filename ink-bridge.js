// Copyright 2026 Hard Keel (https://hardkeel.com)
// SPDX-License-Identifier: LicenseRef-PolyForm-Shield-1.0.0
//
// Hands ink-page.js a private message port as the page starts, and carries its questions
// to the Crow's Nest background. Runs in the add-on's own copy of the page, so the page's
// scripts can't see or change it. The background works out which site is asking from the
// browser's own record of the frame, never from anything the page says.

(() => {
  "use strict";
  const TYPES = new Set(["policy", "locate", "peek", "used", "diag"]);
  // The two scripts start in no fixed order, so the port is offered a few times. The page
  // side keeps the first one it gets and quietly drops the rest.
  const offer = () => {
    const ch = new MessageChannel();
    ch.port1.onmessage = async (e) => {
      const q = e.data;
      if (!q || typeof q !== "object" || !TYPES.has(q.type) || !Number.isInteger(q.id)) return;
      let r = null;
      try {
        r = await browser.runtime.sendMessage({ type: `ink:${q.type}`, data: q.data ?? null });
      } catch {
        r = null;
      }
      ch.port1.postMessage({ id: q.id, r: r ?? null });
    };
    window.postMessage({ "crowsnest-ink-port": 1 }, "*", [ch.port2]);
  };
  offer();
  for (const ms of [16, 50, 120, 400]) setTimeout(offer, ms);
})();
