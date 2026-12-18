# Crow's Nest (Firefox, Chrome and Edge, version 0.4.9)

Keeps watch while you browse. Its checks run entirely inside the browser:

- **Connection gauge.** Shows whether the page's connection uses post-quantum key
  exchange (X25519 with ML-KEM-768), classic encryption, or none. It shows in the pop-up.
- **Toolbar light.** The Hard Keel mark with a dot in the corner, the same light as
  Breakwater's tray: green check (looks fine), yellow "!" triangle (worth a closer look),
  red "!" circle (be careful). No dot on pages it doesn't grade. The tooltip names the
  light, and the grade letter is in the pop-up. Icons come from tools/toolbar-icons.py.
- **Lookalike alarm.** Warns when a site's name imitates a trusted one: swapped or
  stand-in letters (paypa1, rnicrosoft), letters from another alphabet, or a trusted
  name with sign-in bait around it (paypal-secure-login). A first visit to an imitation
  raises a notification. "I know this site" silences it.
- **Automatic updates (0.4.9).** Firefox checks crowsnest.hardkeel.com about once a day
  and installs a newer version only when it carries Mozilla's signature and matches the
  published SHA-256. Turn it off in about:addons, Crow's Nest, "Allow automatic updates".
  The Chrome and Edge store builds are updated by their stores.
- **Supporter theme (0.2).** An alternate look for the popup with a "Supporter" badge,
  unlocked by a pay-what-you-want key from Polar. The key lasts one year. Every check
  stays free.
- **Pledge drive (0.4).** During the first week of January, April, July and October the
  popup shows a short note asking for support (or a renewal). It is in the popup only:
  never a pop-up, notification or new tab. "Not now" puts it away until the next drive.
  Nothing shows in the first two weeks after install, or while the theme is on. The
  footer carries a quiet "Support Crow's Nest" link the rest of the time.
  Hidden until `LIVE` in `supporter.js` is switched on, after the license service lists
  `crowsnest-supporter`.

- **Grades, not math (0.3).** Every page gets the same color-coded A+ to F grade as Hard
  Keel's other tools, with one plain sentence on what pulled it down. No percentages or
  scores on screen. A+ needs a post-quantum connection and a site you've signed into.
- **Secrets with a home (0.3).** When you sign in on a site you know, Crow's Nest keeps a
  salted hash of the password (PBKDF2, never the password itself). If that password starts
  heading to a site that's new to you, it stops you before the form is sent.
- **Mimicry detection (0.3).** Fingerprints a sign-in form's structure (MinHash) and
  compares it with known brands' forms and your own sites' forms, so a live-proxied fake
  that looks pixel-perfect still stands out on the wrong domain. A page that calls itself
  a bank or brand it isn't is caught too.
- **Moment of risk only.** A pop-up comes only when you start sending a password or
  form, at most once per thing, at most three a day. Go back is the default; Allow is
  always yours, and nothing overrides it.
- **Weightless on familiar ground.** On sites you've signed into or marked as known it
  does almost nothing.
- **Planned forgetting (0.3).** Any site you haven't visited in six months is erased,
  with every hash that pointed to it.
- **Antibody memory and the herd (0.3, off until launch).** A dual-signed feed (Ed25519
  and ML-DSA-65, both must verify) of hashed herd warnings and rule packs. If you signed
  into a site the herd later confirms as fake, Crow's Nest tells you to change that
  password. Checked on this computer only. Off until our public keys are pinned in
  `feed.js` KEYS; until then nothing is fetched.
- **Red Queen weights (0.3).** Detector weights come from the signed rule pack, scored
  server side against what the herd settles. Accurate detectors gain weight, noisy ones
  fade.
- **Threat reports (off).** Opt-out threat reports, threat data only (domain, verdict,
  which checks fired, a day token that changes daily). `REPORT_URL` in `reports.js` is
  empty, so nothing is sent or queued until the herd service exists, and
  `data_collection_permissions` in the manifest changes in the same release.

- **Ink: location blur (0.4).** When a site asks for your location and you allow it in
  the browser, the site gets Ink's answer instead of yours: a blurred spot (street,
  neighborhood, town or region), a spot you picked, your precise location, or a no. You
  choose a default and can set any site on its own from the popup. Blurs use planar
  Laplace noise (geo-indistinguishability), keyed per site and snapped to a grid, so a
  site gets the same answer every time and can't average its way back to you, and two
  sites can't match you up. Blurs widen where few people live, using the bundled towns.
  0.4.3: location is one switch for the whole browser. On: every site and tab gets the
  spot you set, exactly, or a spot about 1 km from it (800 to 1,200 m, the same in every
  tab) if you choose that. With no spot set, every site gets the same spot about 1 km from
  you. Off: sites get the browser's normal behavior. There are no per-site location
  choices; a spot saved by an earlier version (a site's own spot, the chosen spot or the
  first favorite) becomes the spot, with the switch on. With a spot set, the real location
  is never waited for or passed on: if the browser already allows the site, the spot goes
  out in 10 to 50 ms with no real lookup; if the browser hasn't asked yet, it asks as
  usual and the spot goes out the moment you say yes; a site the browser blocks gets the
  browser's own no. If Crow's Nest can't be reached, the page gets an error, never the
  real location. The port to the page is offered a few times, since the two page scripts
  start in no fixed order.
- **Mouse tracking blocker (0.4.2).** Session-recording services (Hotjar, Microsoft
  Clarity, FullStory, LogRocket, Mouseflow and about a dozen more, see `mousewatch.js`)
  and the Meta and TikTok pixels are blocked whenever another site loads them, through
  the browser's own blocking (declarativeNetRequest), so pages load no slower. A site's
  own mouse use, robot checks and Facebook sign-in are untouched. The popup's switch
  turns it off for a site; right-click the toolbar button to pause it on a site for five
  minutes. The toolbar badge counts what was blocked on the page, and the popup lists it.
- **Map picker (0.4).** The location page (the add-on's options page, or "Choose on the
  map" in the popup) is a map built into Crow's Nest: drag to move; scroll, pinch,
  double-click or the plus and minus buttons zoom on the point under the cursor (the
  buttons use the last point the mouse was over on the map); tap to drop a pin, or search the bundled towns or paste coordinates. Up to five favorites.
  Since 0.4.4 the map zooms to street level, with street names and businesses, drawn by
  MapLibre GL JS (`vendor/maplibre/`, BSD-3-Clause) from OpenFreeMap's free vector map
  pictures (tiles.openfreemap.org, no key, keeps no visitor addresses). The map only asks
  for the area on screen; your location is never sent. If the street map can't load
  (offline, no WebGL, OpenFreeMap silent for about 8 seconds), the built-in map in `ink/` takes
  over, and the town search always uses the bundled list.
  Regenerate the bundled data with `node tools/ink-data.mjs <folder>` (see the file for the packages).
- **Location log (0.4.4).** The popup lists each location request the page made, what it
  asked for (how precise, how long it would wait) and what Crow's Nest gave it, so a site
  that gets no location shows why. When the browser has to ask you first, the lookup
  Crow's Nest starts while you decide is low precision and gives up after 3 seconds, so a
  site that asks with no time limit still gets its spot.
- **Shorter popup (0.4.4).** Grade letter and one reason; one line for the connection;
  location guard as one on/off switch with randomize about 1 km as a second switch; what
  the page tried to read in one line. The site switch is a pill that says ON or OFF and
  states what turning it off stops.
- **Tighter popup (0.4.6).** The Crow's Nest mark fills the on/off button, with its rings
  turning slowly while the guards run (still for anyone who asks for reduced motion). The
  off line is one sentence and says CAPTCHA. Location wording says geolocation, and the
  second switch is "1 km Location Randomization". The whole menu, footer included, fits
  without scrolling. Pages that load from a site's own cache or service worker no longer show "couldn't read this page's connection": the connection is read from
  the page's next request to the same site instead.
- **Cleaner popup (0.4.5).** A big round on/off button at the top, on a dark field. The
  site's grade, name, connection and what it tried to read sit in one block. The location
  line says what was sent: your real location, your guarded spot, or a spot about 1 km
  away. The full read list, the connection's protocol and key exchange, and the page's
  location requests are under Details, closed by default. US state names now come with
  the add-on (ink/labels.json, from the Census state shapes), since the map pictures
  leave most of them out. The footer says plainly what leaves the browser: threat lists
  and map tiles come in, nothing about your browsing goes out. Turning Crow's Nest off
  for a site now really turns the page guards off there: the page script is registered
  per site (pagescripts.js), and on a site that's off only the location guard runs
  (ink-off.js goes first and tells ink-page.js to stop after location). This needs the
  `scripting` permission, which adds no new prompt.
- **Grades that tell sites apart (0.4.4).** Post-quantum, a site you know and nothing
  wrong still earns A+. The letter now also drops for what the page does: fingerprinting
  reads (hidden drawings, graphics card, audio, fonts, network addresses) cap it at A, B
  or C as they pile up; a mouse or keystroke recorder caps it at B, two or more at C; an
  older connection caps it at B, an outdated one at C. Firefox shows add-ons the key
  exchange the connection actually agreed on, and that is what the connection line reads.
  A page loaded without a fresh connection (from the back button or a cache) shows
  "Reload to check" instead of borrowing the last site's result.
- **Quiet guards (0.4).** Optional WebRTC seal (asks for the `privacy` permission when
  you turn it on), fixed battery and connection readings, and a log of what each page
  tries to read (canvas, graphics card, audio, fonts, network, sensors), shown in the
  popup. The log only counts; it changes nothing. In the popup, the Crow's Nest mark is a
  power switch for that site: full color when on, gray when off. Off leaves the site
  alone: its location request goes to the browser untouched, and the battery and
  connection guard and the read log stop there (0.4.2). The Location card says what the
  site gets in one line (0.4.2). A location watch that gets no answer from Crow's Nest is
  told "position unavailable" instead of waiting forever (0.4.2).
- **Consistency self-check (0.4).** Every guard that lives in the page wraps the
  browser's own function in place. The realm's `Function.prototype.toString` prints each
  wrapper as the original, and after wrapping, each one is checked to print, name and
  count its arguments exactly as before; if anything differs, the original goes back.
  Location answers come back on the browser's own position objects, with nothing added.
  Inside robot-check frames (Cloudflare, hCaptcha, reCAPTCHA and others) nothing is
  touched. Crow's Nest never changes the browser's name, randomizes canvas or graphics
  output, or touches the time zone: those mismatches are what make robot checks fire.

Nothing about browsing is sent anywhere. Crow's Nest never records how you reached a
site (mail, bookmark, link). Buying the theme sends only the item name to
license.hardkeel.com and the key to Polar. Visited and trusted sites are stored locally as truncated
hashes.

## Browsers

One source folder builds for every browser (`tools/build.mjs`). `manifest.json` is the
Firefox manifest and the source of truth.

- **Firefox, desktop and Android.** One package for both (`gecko_android` in the manifest).
  On Android the pop-up opens as a full-width sheet with larger type and buttons, and the
  warning on a page scales up on pages built for desktops.
- **Chrome and Edge.** One package for both, made from the Firefox manifest: the
  background runs as a service worker (`background-sw.js`, generated), `compat.js` names
  `chrome` as `browser` and lets message listeners answer with a promise, icons are PNG,
  and the web request listener doesn't block. Chrome and Edge don't tell add-ons which key
  exchange a connection used, so there the gauge reads "Encrypted" (or "Not encrypted"),
  and the grade stops at A with a sentence saying why. Every other check is the same.
- **Restarts.** Every browser stops an idle background and starts it again on the next
  event. What's known about each open tab is kept in session storage too, so a password
  typed long after the page loaded is still checked. Alarms are set once.
- Safari waits.

## Build and check

    node tools/build.mjs --zip        # dist/firefox, dist/chromium and a zip for each store
    npx web-ext lint -s dist/firefox

The tests aren't published, so skip the two test steps in BUILD.md. Icons: `python3 tools/toolbar-icons.py icons/toolbar icons`.

## The bundled signature library

`vendor/noble.js` is @noble/curves 2.5.0 and @noble/post-quantum 0.8.0 (MIT, see
`vendor/LICENSE-noble.txt`), bundled by `tools/vendor/build.mjs` with esbuild 0.28.2
from the pinned `tools/vendor/package-lock.json`. To rebuild: copy `tools/vendor` to a
local folder (the shared project folder can't hold the symlinks npm makes), run
`npm ci && node build.mjs` there, and copy `noble.js` and `LICENSE-noble.txt` back. Mozilla
review gets the source archive with `tools/vendor` so they can rebuild it.

## Publishing

Firefox installs only signed add-ons. Signing needs a Mozilla Add-ons account for
Hard Keel; upload the Firefox zip there (listed, or unlisted for self-hosting), marked for
Firefox for Android too. Chrome takes the Chrome zip through the Chrome Web Store developer
dashboard, Edge the Edge zip through Microsoft Partner Center.

## Contributing

Bug reports and ideas are welcome. Open an issue with your browser and its version, what
you did, what you expected and what happened. Leave out the sites you visit, your location
and anything else about your browsing. Hard Keel writes and maintains every line of Crow's
Nest, so pull requests from outside the team are closed with thanks; describe the fix in an
issue and we'll take it from there.

## Security problems

Never open a public issue for a security problem. Email security@hardkeel.com with the
Crow's Nest version, your browser and the steps that show the problem. We'll confirm we
have it, keep you posted while we fix it, and credit you in the release notes if you'd like.

## License

Source available under the [PolyForm Shield License 1.0.0](LICENSE.md). It's published so
you can read, build and review every line.
