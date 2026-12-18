// Copyright 2026 Hard Keel (https://hardkeel.com)
// SPDX-License-Identifier: LicenseRef-PolyForm-Shield-1.0.0
//
// Entry for vendor/noble.js: only the two signature checks the signed feed needs.
// Both libraries are MIT licensed (see vendor/LICENSE-noble.txt), bundled unmodified.
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import { ed25519 } from "@noble/curves/ed25519.js";

globalThis.CrowsNestNoble = Object.freeze({
  ed25519Verify: (sig, msg, pub) => {
    try { return ed25519.verify(sig, msg, pub); } catch { return false; }
  },
  mldsa65Verify: (sig, msg, pub) => {
    try { return ml_dsa65.verify(sig, msg, pub); } catch { return false; }
  },
});
