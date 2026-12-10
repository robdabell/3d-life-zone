# 3d-life-zone

An isometric 3D version of Conway's Game of Life running inside a resizable
"zone" (from 4x4 up to 256x256, in any topology — wrapping torus, walled cube,
or spherical ball). Living cells are rendered as photo-textured cubes (or
spheres, or a marching-cubes surface), lit by an orbiting sun, with birth/death
transition lines and an optional solar-system orrery of planets, moons, an
asteroid belt, and named comets on inclined Kepler ellipses. The control panel
collapses to its title bar ("hide"/"show"), and an "object labels" flag puts
name sprites on the planets and comets.

## Project layout

```
index.html          page shell + HUD markup + import map
style.css           all styling
js/
  main.js           entire front-end app (three.js scene, photo atlas, orrery, HUD)
  worker.js         grid simulation (Web Worker): step, topology, surface extraction
  mc-tables.js      marching-cubes lookup tables (loaded by the worker)
vendor/             vendored three.js r160 + OrbitControls (offline-friendly)
tests/              headless smoke tests (see tests/README.md)
```

## Running

Because it uses ES modules and a Web Worker, open it over HTTP rather than by
double-clicking `file://`:

```bash
python3 -m http.server 8765 --bind 127.0.0.1
# then visit http://127.0.0.1:8765/index.html
```

Photos are fetched live when online; offline the app still runs, just without
textures.

## Tests

```bash
npm install
npm test
```

See [tests/README.md](tests/README.md) for details.