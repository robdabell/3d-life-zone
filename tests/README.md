# Tests

Headless smoke tests for the 3D Game of Life app. They start a tiny static HTTP
server for the project (three.js ES modules require `http://`, not `file://`),
drive the page with headless Chrome, and assert the core behaviors.

## Requirements

- Node.js (any recent version; the tests use only built-ins + `puppeteer-core`)
- Google Chrome installed at the default macOS path, or set `CHROME_PATH`:

```bash
CHROME_PATH="/path/to/Chrome" npm test
```

## Running

```bash
npm install     # once, installs puppeteer-core
npm test        # runs tests/smoke.mjs
```

Optional port argument (default 8799):

```bash
node tests/smoke.mjs 8123
```

## Coverage

| Area | Checks |
|------|--------|
| load | no JS console/page errors, `window.__dbg` hook present |
| simulation | generation counter advances (worker stepping) |
| resize | grid options span 4..256, resize triggers no errors |
| topology | topology `<select>` change sticks |
| render mode | every `renderMode` option (cells/spheres/surface) switches |
| orbits + comets | enabling orbits & extras keeps comets on bounded, focus-centered ellipses |
| transitions | toggling the `trans` checkbox hides the transition lines |

The tests rely on the `window.__dbg` automation hook exposed at the end of
`js/main.js`. It exposes the live sim state (gen/pop), the comets array, and
scene groups for assertions. Offline photo `404`s are tolerated by design.