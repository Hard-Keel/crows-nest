// Copyright 2026 Hard Keel (https://hardkeel.com)
// SPDX-License-Identifier: LicenseRef-PolyForm-Shield-1.0.0
//
// Runs just before ink-page.js on sites you've turned Crow's Nest off for. It leaves a mark
// that ink-page.js reads and removes at once, so only the location guard runs there.
Object.defineProperty(window, "__crowsnestSiteOff", { value: 1, configurable: true, enumerable: false, writable: false });
