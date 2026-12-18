// Copyright 2026 Hard Keel (https://hardkeel.com)
// SPDX-License-Identifier: LicenseRef-PolyForm-Shield-1.0.0
//
// Crow's Nest on the page. Does nothing at all until you put the cursor in a password
// field, so it weighs nothing on the pages you read. Then:
//   - on a site you don't sign into yet, it reads the sign-in form's shape (never what's
//     typed in it) so a copy of a form you use, or of a known brand's, can be noticed;
//   - as you type, it turns the password into a salted, slow hash right here, so only
//     the hash reaches the rest of Crow's Nest, and checks whether that password
//     belongs somewhere else;
//   - if something is wrong, it stops you before the password is sent and shows the
//     site's grade and the reason, with "Go back" and "Allow".
// On familiar ground it only notes the sign-in, so antibody memory has something to check.

(() => {
  "use strict";
  if (window.top !== window || globalThis.__crowsnestSentinel) return;
  globalThis.__crowsnestSentinel = true;

  const Secrets = globalThis.CrowsNestSecrets;
  const Mimicry = globalThis.CrowsNestMimicry;
  const send = (msg) => browser.runtime.sendMessage(msg).catch(() => null);

  let hello = null; // { salt, familiar, wantForm }
  let formSent = false;
  let verdict = null; // last answer: { action, letter, color, why, reasons, title }
  let answered = false;
  let overlay = null;
  let held = null; // a submit stopped while we ask
  const hashes = new WeakMap(); // field -> { value, h }
  let typing = null;

  const isPw = (el) => el && el.tagName === "INPUT" && (el.type || "").toLowerCase() === "password";

  async function hashOf(field) {
    const value = field.value;
    const got = hashes.get(field);
    if (got && got.value === value) return got.h;
    if (!hello?.salt || value.length < Secrets.MIN_LENGTH) return null;
    let h = null;
    try {
      h = await Secrets.hashSecret(value, hello.salt);
    } catch {
      // No Web Crypto on this page (plain http): hash inside the extension instead.
      h = (await send({ type: "pw:hashme", secret: value }))?.h || null;
    }
    hashes.set(field, { value, h });
    return h;
  }

  function act(v) {
    if (!v) return;
    verdict = v;
    if ((v.action === "ask" || v.action === "block") && !answered) show(v);
  }

  async function onFocus(field) {
    if (!hello) hello = await send({ type: "pw:hello" });
    if (!hello) return;
    if (!formSent && (!hello.familiar || hello.wantForm)) {
      formSent = true;
      const desc = Mimicry.describe(field, document);
      act(await send({ type: "pw:form", fp: Mimicry.fingerprint(desc), words: Mimicry.claimedWords(desc) }));
    }
  }

  async function onType(field) {
    if (!hello || hello.familiar) return; // familiar ground: hash once, at sign-in
    clearTimeout(typing);
    typing = setTimeout(async () => {
      const h = await hashOf(field);
      if (h) act(await send({ type: "pw:secret", h }));
    }, 450);
  }

  // The moment of risk: the form is about to go. Returns true if we stopped it.
  function gate(field, resume) {
    if (!hello) return false;
    if (overlay) {
      held = resume;
      return true;
    }
    if (verdict && (verdict.action === "ask" || verdict.action === "block") && !answered) {
      held = resume;
      show(verdict);
      return true;
    }
    if (!hello.familiar && field.value && hashes.get(field)?.value !== field.value) {
      // Typed too fast to have been checked: check now, then carry on if all is well.
      held = resume;
      hashOf(field).then(async (h) => {
        const v = h ? await send({ type: "pw:secret", h }) : null;
        if (v && (v.action === "ask" || v.action === "block")) act(v);
        else release(field);
      });
      return true;
    }
    hashOf(field).then((h) => send({ type: "pw:signin", h }));
    return false;
  }

  function release(field) {
    const go = held;
    held = null;
    if (field) hashOf(field).then((h) => send({ type: "pw:signin", h }));
    if (go) go();
  }

  const passwordIn = (root) => (root && root.querySelector ? root.querySelector("input[type=password]") : null);
  const fieldFor = (el) => (isPw(el) ? el : passwordIn(el?.form || el?.closest?.("form")));

  document.addEventListener("focusin", (e) => { if (isPw(e.target)) onFocus(e.target); }, true);
  document.addEventListener("input", (e) => { if (isPw(e.target)) onType(e.target); }, true);

  document.addEventListener("submit", (e) => {
    const field = passwordIn(e.target);
    if (!field) return;
    const form = e.target;
    if (gate(field, () => form.requestSubmit())) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, true);

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || !isPw(e.target)) return;
    const field = e.target;
    const form = field.form;
    if (gate(field, () => (form ? form.requestSubmit() : null))) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, true);

  document.addEventListener("click", (e) => {
    const btn = e.target?.closest?.("button, input[type=submit], [role=button]");
    if (!btn) return;
    const field = fieldFor(btn);
    if (!field || !field.value) return;
    if (gate(field, () => btn.click())) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, true);

  // The pop-up: the site's grade, the reason in plain words, Go back or Allow.
  function show(v) {
    if (overlay) return;
    const host = document.createElement("div");
    host.style.cssText = "all:initial;position:fixed;inset:0;z-index:2147483647";
    const root = host.attachShadow({ mode: "closed" });
    const block = v.action === "block";
    const el = (tag, cls, text) => {
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      if (text) n.textContent = text;
      return n;
    };
    const style = el("style", "", `
      .back{position:fixed;inset:0;background:rgba(5,8,11,.72);display:flex;align-items:center;justify-content:center;font:15px/1.5 Inter,system-ui,-apple-system,"Segoe UI",sans-serif}
      .box{background:#10161c;color:#eef2f5;border:1px solid rgba(255,255,255,.1);border-radius:14px;padding:22px 24px;max-width:430px;margin:16px;max-height:calc(100% - 32px);overflow:auto;box-sizing:border-box;box-shadow:0 20px 60px rgba(0,0,0,.5)}
      .top{display:flex;align-items:center;gap:16px}
      .g{font-size:40px;font-weight:700;line-height:1;min-width:56px;text-align:center}
      h1{font-size:17px;margin:0}
      .who{color:#8f9da9;font-size:12px;margin-top:2px}
      ul{margin:14px 0 0;padding-left:18px}
      li{margin:4px 0}
      .row{display:flex;flex-wrap:wrap;gap:10px;justify-content:flex-end;margin-top:18px}
      @media (pointer:coarse){button{min-height:44px;padding:10px 16px}}
      button{font:inherit;border-radius:8px;padding:8px 14px;cursor:pointer;border:1px solid rgba(255,255,255,.14);background:none;color:#eef2f5}
      button.main{background:#5aa99d;border-color:#5aa99d;color:#06100e;font-weight:600}
      .quiet{font-size:13px;color:#8f9da9}`);
    const back = el("div", "back");
    back.setAttribute("role", "dialog");
    back.setAttribute("aria-modal", "true");
    back.setAttribute("aria-labelledby", "t");
    const box = el("div", "box");
    const top = el("div", "top");
    const g = el("div", "g", v.letter);
    g.style.color = v.color;
    const head = el("div");
    const h1 = el("h1", "", v.title);
    h1.id = "t";
    head.append(h1, el("div", "who", "Crow\u2019s Nest"));
    top.append(g, head);
    const ul = el("ul");
    for (const r of v.reasons.slice(0, 3)) ul.append(el("li", "", r));
    const row = el("div", "row");
    row.append(el("button", block ? "allow quiet" : "allow"), el("button", "main", "Go back"));
    for (const b of row.children) b.type = "button";
    box.append(top, ul, row);
    back.append(box);
    // A phone shows a page built for desktops zoomed out; scale the pop-up back up so it reads.
    const scale = window.visualViewport?.scale || 1;
    if (scale < 0.9) box.style.zoom = String(Math.min(3, 1 / scale));
    root.append(style, back);
    const allow = root.querySelector(".allow");
    allow.textContent = block ? "Let me through" : "Allow";
    const close = () => {
      host.remove();
      overlay = null;
    };
    root.querySelector(".main").addEventListener("click", async () => {
      answered = true;
      close();
      held = null;
      for (const f of document.querySelectorAll("input[type=password]")) f.value = "";
      await send({ type: "pw:answer", choice: "back" });
      if (history.length > 1) history.back();
    });
    allow.addEventListener("click", async () => {
      answered = true;
      close();
      await send({ type: "pw:answer", choice: "allow" });
      const field = document.querySelector("input[type=password]");
      if (held) release(field);
    });
    overlay = host;
    document.documentElement.append(host);
    root.querySelector(".main").focus();
  }

  // The herd can stop a page outright (only when this install's own checks agree).
  browser.runtime.onMessage.addListener((msg) => {
    if (msg?.type === "cn:stop" && msg.verdict) {
      act(msg.verdict);
      return Promise.resolve(true);
    }
    return undefined;
  });
})();
