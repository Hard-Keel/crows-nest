# Building Crow's Nest on Windows

## What you need

- Node.js 22 or newer (`node -v`)
- The icon files in `icons/` (see `icons/README.md`)
- For the Firefox lint and package: web-ext, run through npx (no install needed)
- Optional, to redraw the PNG icons: Python 3 with Pillow (`py -m pip install pillow`)

## Steps (PowerShell, from the repository folder)

1. Once, install the test helpers (the signature libraries the feed tests use):

   ```
   cd tools\vendor
   npm ci
   cd ..\..
   ```

2. Run the tests:

   ```
   node --test "test/*.test.mjs"
   ```

3. Build the Firefox and Chromium folders:

   ```
   node tools/build.mjs
   ```

   This writes `dist\firefox` and `dist\chromium`. Leave off `--zip` on Windows: that flag calls the `zip` command, which Windows doesn't have.

4. Lint the Firefox build the way Mozilla checks it:

   ```
   npx web-ext lint --self-hosted -s dist\firefox
   ```

   Expect 0 errors. `--self-hosted` is needed because the manifest names our own update file
   (`update_url`); without it the linter treats that as an error meant for addons.mozilla.org listings.
   Sign on the unlisted (self-distributed) channel, the only one that accepts `update_url`.
   One warning about innerHTML in `vendor/maplibre` is known and comes from the map library.

5. Make the packages:

   ```
   npx web-ext build -s dist\firefox -a dist -n crowsnest-{version}-firefox.zip --overwrite-dest
   Compress-Archive -Path dist\chromium\* -DestinationPath dist\crowsnest-chrome.zip -Force
   ```

   The Chrome zip also serves Edge.

6. To try it in Firefox before sending it to Mozilla: open `about:debugging`, This Firefox, Load Temporary Add-on, and pick `dist\firefox\manifest.json`.

## Mozilla source upload

Mozilla asks for the source with each version, because `vendor/noble.js` is built. Zip the repository folder without `dist` and `node_modules`. `tools/vendor` holds how `vendor/noble.js` is made (`npm ci` then `npm run build` in that folder).

## Version

Change `"version"` in `manifest.json`. The build copies it into the Chromium manifest.
