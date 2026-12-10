import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const $ = (id) => document.getElementById(id);

/* ---------- worker ---------- */
const worker = new Worker('./js/worker.js');

let curSize = 16, HALF = (curSize - 1) / 2, MASK = curSize - 1;
const densityFor = (n) => (n <= 8 ? 0.4 : 0.14);

/* ---------- renderer / scene ---------- */
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
$('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x05070d);
const fog = new THREE.Fog(0x05070d, 100, 500);
scene.fog = fog;

const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 1000);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.autoRotate = true;
controls.autoRotateSpeed = 0.6;

const hemi = new THREE.HemisphereLight(0x8fa8ff, 0x1a1408, 0.55);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xfff2d8, 2.2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
scene.add(sun);
scene.add(sun.target);

const sunBall = new THREE.Mesh(
  new THREE.SphereGeometry(1, 20, 20),
  new THREE.MeshBasicMaterial({ color: 0xffe9b0 }));
scene.add(sunBall);
const glow = new THREE.Sprite(new THREE.SpriteMaterial({
  map: (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,238,190,0.9)');
    grad.addColorStop(0.35, 'rgba(255,220,140,0.35)');
    grad.addColorStop(1, 'rgba(255,200,100,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })(),
  blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
sunBall.add(glow);

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(1, 1),
  new THREE.ShadowMaterial({ opacity: 0.35 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

/* ---------- deep-sky cube (procedural, one unique random image per face) ---------- */
const BG_COLOR = 0x05070d;
let skyTex = null;

function drawSpaceFace(g, S) {
  // random base hue pair for this face's nebulae
  const h1 = Math.random() * 360, h2 = h1 + 60 + Math.random() * 240;
  // deep gradient background
  const bg = g.createLinearGradient(0, 0, S, S);
  bg.addColorStop(0, `hsl(${h1}, 60%, 3%)`);
  bg.addColorStop(1, `hsl(${h2}, 70%, 5%)`);
  g.fillStyle = bg; g.fillRect(0, 0, S, S);
  // nebula clouds: layered radial gradients
  const neb = 5 + (Math.random() * 6 | 0);
  for (let i = 0; i < neb; i++) {
    const x = Math.random() * S, y = Math.random() * S;
    const r = S * (0.15 + Math.random() * 0.45);
    const hue = Math.random() < 0.5 ? h1 : h2;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `hsla(${hue + Math.random() * 50 - 25}, 90%, ${18 + Math.random() * 22}%, ${0.25 + Math.random() * 0.3})`);
    gr.addColorStop(0.55, `hsla(${hue}, 80%, 10%, 0.12)`);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
  }
  // dark dust lanes
  for (let i = 0; i < 4; i++) {
    g.save();
    g.translate(Math.random() * S, Math.random() * S);
    g.rotate(Math.random() * Math.PI);
    g.scale(1, 0.18 + Math.random() * 0.2);
    const dr = S * (0.25 + Math.random() * 0.4);
    const dg = g.createRadialGradient(0, 0, 0, 0, 0, dr);
    dg.addColorStop(0, 'rgba(2,3,8,0.55)');
    dg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = dg; g.beginPath(); g.arc(0, 0, dr, 0, 7); g.fill();
    g.restore();
  }
  // faint far stars
  const nStars = 900 + (Math.random() * 600 | 0);
  for (let i = 0; i < nStars; i++) {
    const x = Math.random() * S, y = Math.random() * S;
    const s = Math.random();
    const rad = s < 0.85 ? 0.5 + Math.random() * 0.7 : 1.2 + Math.random() * 1.3;
    const a = 0.25 + Math.random() * 0.7;
    const tint = Math.random();
    g.fillStyle = tint < 0.7 ? `rgba(255,255,255,${a})`
      : tint < 0.85 ? `rgba(255,220,180,${a})` : `rgba(170,200,255,${a})`;
    g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill();
  }
  // a few bright stars with diffraction spikes
  const bright = 2 + (Math.random() * 5 | 0);
  for (let i = 0; i < bright; i++) {
    const x = Math.random() * S, y = Math.random() * S, R = 6 + Math.random() * 14;
    const tint = Math.random();
    const col = tint < 0.6 ? '255,244,220' : tint < 0.8 ? '200,220,255' : '255,200,160';
    const halo = g.createRadialGradient(x, y, 0, x, y, R * 2.2);
    halo.addColorStop(0, `rgba(${col},0.95)`);
    halo.addColorStop(0.2, `rgba(${col},0.5)`);
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = halo; g.beginPath(); g.arc(x, y, R * 2.2, 0, 7); g.fill();
    g.strokeStyle = `rgba(${col},0.55)`; g.lineWidth = 1;
    for (let k = 0; k < 4; k++) {
      const ang = k * Math.PI / 2 + Math.random() * 0.2;
      g.beginPath();
      g.moveTo(x - Math.cos(ang) * R * 2, y - Math.sin(ang) * R * 2);
      g.lineTo(x + Math.cos(ang) * R * 2, y + Math.sin(ang) * R * 2);
      g.stroke();
    }
  }
  // rare distant galaxy swirl
  if (Math.random() < 0.5) {
    const x = Math.random() * S, y = Math.random() * S;
    g.save(); g.translate(x, y); g.rotate(Math.random() * Math.PI); g.scale(1, 0.35);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 22);
    gr.addColorStop(0, 'rgba(255,240,210,0.55)');
    gr.addColorStop(0.4, 'rgba(180,190,255,0.18)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 22, 0, 7); g.fill();
    g.restore();
  }
}

function rollDeepSky() {
  const S = 1024;
  const canvases = [];
  for (let f = 0; f < 6; f++) {
    const c = document.createElement('canvas');
    c.width = c.height = S;
    drawSpaceFace(c.getContext('2d'), S);
    canvases.push(c);
  }
  const old = skyTex;
  skyTex = new THREE.CubeTexture(canvases);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  skyTex.needsUpdate = true;
  if (old) old.dispose();
  scene.background = skyTex;
  return skyTex;
}

/* ---------- real deep-space photos (Wikimedia Commons: public-domain NASA/ESA imagery) ---------- */
const imgLoader = new THREE.ImageLoader();
imgLoader.setCrossOrigin('anonymous');

const POOL_QUERIES = [
  'hubble telescope nebula filetype:bitmap',
  'hubble telescope galaxy filetype:bitmap',
  'hubble deep field filetype:bitmap',
  'james webb space telescope filetype:bitmap',
  'planetary nebula hubble filetype:bitmap',
  'carina nebula hubble filetype:bitmap',
  'orion nebula hubble filetype:bitmap',
  'pillars of creation filetype:bitmap',
  'andromeda galaxy hubble filetype:bitmap',
  'crab nebula hubble filetype:bitmap',
  'spiral galaxy hubble filetype:bitmap',
  'star field telescope filetype:bitmap',
];

// Collect up to `want` unique image thumb URLs from Commons searches.
// Random search offset + shuffled merge so every roll samples a different slice.
async function fetchPhotoPool(want = 150) {
  const urls = [];
  const seen = new Set();
  const base = 'https://commons.wikimedia.org/w/api.php?action=query'
    + '&generator=search&gsrnamespace=6&gsrlimit=50&prop=imageinfo'
    + '&iiprop=url|mime&iiurlwidth=1280&format=json&origin=*';
  for (const q of POOL_QUERIES) {
    if (urls.length >= want) break;
    const offset = 200 * Math.floor(Math.random() * 4); // random slice of results
    const u = base + '&gsrsearch=' + encodeURIComponent(q) + '&gsroffset=' + offset;
    try {
      const j = await (await fetch(u)).json();
      const pages = (j.query && j.query.pages) || {};
      const list = Object.values(pages).sort((a, b) => a.index - b.index);
      for (const p of list) {
        const ii = (p.imageinfo && p.imageinfo[0]) || {};
        if (ii.mime !== 'image/jpeg' || !ii.thumburl) continue;
        const t = p.title.toLowerCase();
        if (/chart|calibration|plate|coordinates/.test(t)) continue;
        if (!seen.has(ii.thumburl)) { seen.add(ii.thumburl); urls.push(ii.thumburl); }
      }
    } catch (e) { /* offline: skip this query */ }
  }
  return urls;
}

let cosmosRolling = false;
let sizeBeforeCosmos = null;

// semi-transparent photo panels wrapping the zone cube (one distinct photo per face)
let photoCube = null;
// composite the 6 photos into the 3x2 atlas and put it on the small cubes
function buildCellAtlas(imgs) {
  if (!atlasCanvas) {
    atlasCanvas = document.createElement('canvas');
    atlasCanvas.width = 512 * ATLAS_COLS;
    atlasCanvas.height = 512 * ATLAS_ROWS;
    atlasCtx = atlasCanvas.getContext('2d');
  }
  const cw = atlasCanvas.width / ATLAS_COLS, chh = atlasCanvas.height / ATLAS_ROWS;
  for (let i = 0; i < imgs.length && i < ATLAS_COLS * ATLAS_ROWS; i++) {
    const img = imgs[i];
    const tx = (i % ATLAS_COLS) * cw, ty = ((i / ATLAS_COLS) | 0) * chh;
    // cover-crop the photo into its tile
    const s = Math.max(cw / img.width, chh / img.height);
    const dw = img.width * s, dh = img.height * s;
    atlasCtx.drawImage(img, tx + (cw - dw) / 2, ty + (chh - dh) / 2, dw, dh);
  }
  if (!atlasTex) {
    atlasTex = new THREE.CanvasTexture(atlasCanvas);
    atlasTex.colorSpace = THREE.SRGBColorSpace;
  } else {
    atlasTex.needsUpdate = true;
  }
  photoTiles = true;
  if (boxMat.map !== atlasTex) { boxMat.map = atlasTex; boxMat.needsUpdate = true; }
}
function setCellPhotos(on) {
  photoTiles = on && !!atlasTex;
  const want = photoTiles ? atlasTex : null;
  if (boxMat.map !== want) { boxMat.map = want; boxMat.needsUpdate = true; }
}
function buildPhotoBox(imgs) {
  if (photoCube) {
    scene.remove(photoCube);
    photoCube.geometry.dispose();
    photoCube.material.forEach(m => { m.map.dispose(); m.dispose(); });
  }
  const mats = imgs.map(img => new THREE.MeshBasicMaterial({
    map: new THREE.Texture(img),
    transparent: true,
    opacity: 0.35,
    side: THREE.FrontSide,   // only outward faces; avoids double-blend mud
    depthWrite: false,
    fog: false,              // panels must stay visible at zone scale, not fog out
  }));
  for (const m of mats) { m.map.colorSpace = THREE.SRGBColorSpace; m.map.needsUpdate = true; }
  photoCube = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mats);
  photoCube.scale.setScalar(curSize * 1.02);   // just outside the cell volume
  photoCube.visible = $('cosmos').checked;
  scene.add(photoCube);
}
async function rollDeepSkyPhotos() {
  if (cosmosRolling) return;
  cosmosRolling = true;
  $('rerollBtn').disabled = true;
  $('rerollBtn').textContent = '…';
  // show the procedural sky instantly while photos stream in
  rollDeepSky();
  try {
    const pool = await fetchPhotoPool(150);
    if (pool.length >= 6) {
      // Fisher–Yates partial shuffle, pick 12 distinct photos:
      // first 6 become skybox/zone-panel faces, next 6 tile the small cubes
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      const imgs = await Promise.all(
        pool.slice(0, 12).map(u => imgLoader.loadAsync(u).catch(() => null)));
      const ok = imgs.filter(Boolean);
      const faces = ok.slice(0, 6);
      if (faces.length === 6) {
        const old = skyTex;
        skyTex = new THREE.CubeTexture(faces);
        skyTex.colorSpace = THREE.SRGBColorSpace;
        skyTex.needsUpdate = true;
        scene.background = skyTex;
        if (old) old.dispose();
        buildPhotoBox(faces);
        const cellImgs = ok.slice(6, 12);
        buildCellAtlas(cellImgs.length === 6 ? cellImgs : faces);
      }
    }
  } finally {
    cosmosRolling = false;
    $('rerollBtn').disabled = false;
    $('rerollBtn').textContent = 'reroll';
  }
}

$('cosmos').onchange = () => {
  scene.background = $('cosmos').checked
    ? rollDeepSky()                       // instant procedural placeholder
    : new THREE.Color(BG_COLOR);
  if (photoCube) photoCube.visible = $('cosmos').checked;
  setCellPhotos($('cosmos').checked);
  if ($('cosmos').checked) {
    if (!$('size').disabled) {
      sizeBeforeCosmos = $('size').value;
      $('size').value = '16';             // 16^3 is the comfortable zone for photo faces
      sendInit();
    }
    rollDeepSkyPhotos();
  } else if (sizeBeforeCosmos) {
    $('size').value = sizeBeforeCosmos;
    sizeBeforeCosmos = null;
    sendInit();
  }
};
$('rerollBtn').onclick = () => {
  if ($('cosmos').checked) rollDeepSkyPhotos();
};

let shell = null;
const shellMat = new THREE.LineBasicMaterial({
  color: 0x3d5a99, transparent: true, opacity: 0.45 });

/* ---------- solar system orrery (unit space; scaled by curSize) ---------- */
const sysGroup = new THREE.Group();
sysGroup.visible = false;
scene.add(sysGroup);

const PLANETS = [
  { name: 'Mercury', au: 0.39, color: 0x9c9a92, size: 0.012, moons: 0 },
  { name: 'Venus',   au: 0.72, color: 0xd9b87a, size: 0.020, moons: 0 },
  { name: 'Earth',   au: 1.00, color: 0x4f83c2, size: 0.021, moons: 1 },
  { name: 'Mars',    au: 1.52, color: 0xc1653f, size: 0.016, moons: 2 },
  { name: 'Jupiter', au: 5.20, color: 0xc89b6a, size: 0.055, moons: 4 },
  { name: 'Saturn',  au: 9.54, color: 0xdec188, size: 0.047, ring: true, moons: 3 },
  { name: 'Uranus',  au: 19.2, color: 0x9fd4d8, size: 0.032, moons: 2 },
  { name: 'Neptune', au: 30.1, color: 0x5a7fd6, size: 0.031, moons: 1 },  // Triton: retrograde
];
// orbit radius in zone-sizes: compress the real AU range so everything stays watchable
// (Mercury ~1.27, Earth ~1.42, Jupiter ~1.93, Saturn ~2.25, Neptune ~3.21)
const orbitRadius = (au) => 1.02 + 0.40 * Math.pow(au, 0.5);

const sysBodies = [];   // { mesh, angle, speed, radius }
{
  const sphereGeo = new THREE.SphereGeometry(1, 20, 20);
  for (const p of PLANETS) {
    // faint orbit ring
    const pts = [];
    const R = orbitRadius(p.au);
    for (let i = 0; i <= 128; i++) {
      const a = (i / 128) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * R, 0, Math.sin(a) * R));
    }
    const ring = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: 0x44507a, transparent: true, opacity: 0.4 }));
    sysGroup.add(ring);

    const mesh = new THREE.Mesh(sphereGeo,
      new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.7, metalness: 0.05 }));
    mesh.castShadow = true;
    if (p.ring) {
      const halo = new THREE.Mesh(
        new THREE.RingGeometry(1.4, 2.3, 48),
        new THREE.MeshBasicMaterial({
          color: 0xcbb28a, side: THREE.DoubleSide, transparent: true, opacity: 0.55 }));
      halo.rotation.x = -Math.PI / 2.4;
      mesh.add(halo);   // halo radii are in planet-radius units already
    }
    sysGroup.add(mesh);
    sysBodies.push({
      mesh,
      radius: R,
      angle: Math.random() * Math.PI * 2,
      // Kepler-ish: period grows with au^1.5; Earth completes one lap in ~40s
      speed: (Math.PI * 2) / (40 * Math.pow(p.au, 1.5)),
      size: p.size,
    });
  }
}
// moons for each planet (count from PLANETS.moons); hidden until "moons & extras"
const moonGroup = new THREE.Group();
moonGroup.visible = false;
sysGroup.add(moonGroup);
{
  const moonGeo = new THREE.SphereGeometry(1, 12, 10);
  sysBodies.forEach((b, i) => {
    const p = PLANETS[i];
    if (!p.moons) return;
    b.moons = [];
    for (let k = 0; k < p.moons; k++) {
      const mesh = new THREE.Mesh(moonGeo,
        new THREE.MeshStandardMaterial({ color: 0xbfbcb4, roughness: 0.95 }));
      mesh.scale.setScalar(b.size * (0.34 - 0.05 * k));
      moonGroup.add(mesh);
      b.moons.push({
        mesh,
        angle: Math.random() * Math.PI * 2,
        // outer moons slower; Triton (Neptune) orbits backwards
        speed: (2.2 - 0.4 * k) * (p.name === 'Neptune' ? -1 : 1),
        dist: b.size * (2.4 + k * 0.9),
      });
    }
  });
}

/* asteroid belt + comets ("other spatial objects"), also gated by extras */
const extrasGroup = new THREE.Group();
extrasGroup.visible = false;
sysGroup.add(extrasGroup);
const beltBodies = [];
const comets = [];
let beltMesh = null;
{
  const rockGeo = new THREE.IcosahedronGeometry(1, 0);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x8a8072, roughness: 1 });
  const BELT = 220;
  beltMesh = new THREE.InstancedMesh(rockGeo, rockMat, BELT);
  beltMesh.frustumCulled = false;
  for (let i = 0; i < BELT; i++) {
    const au = 2.15 + Math.random() * 1.2;   // Mars–Jupiter gap
    beltBodies.push({
      r: orbitRadius(au),
      angle: Math.random() * Math.PI * 2,
      speed: (Math.PI * 2) / (40 * Math.pow(au, 1.5)),
      y: (Math.random() - 0.5) * 0.05,
      s: 0.0025 + Math.random() * 0.004,
    });
  }
  beltMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  extrasGroup.add(beltMesh);

  // comets on inclined Kepler ellipses with the zone (the "star") at one focus:
  // fast at perihelion, slow and far at aphelion, tails stretching near the zone
  const headGeo = new THREE.SphereGeometry(1, 12, 10);
  const cometMat = new THREE.MeshStandardMaterial({
    color: 0xcfe6ff, roughness: 0.4, emissive: 0x88aaff, emissiveIntensity: 0.5 });
  const tailGeo = new THREE.ConeGeometry(0.03, 0.3, 10, 1, true);
  tailGeo.translate(0, -0.15, 0);   // apex at origin, opening toward -Y
  const tailMat = new THREE.MeshBasicMaterial({
    color: 0x9fc4ff, transparent: true, opacity: 0.3,
    depthWrite: false, fog: false, side: THREE.DoubleSide });
  const DOWN = new THREE.Vector3(0, -1, 0);
  const dir = new THREE.Vector3();
  for (const cdef of [
    { q: 0.9,  Q: 3.8, tilt: 0.42,  period: 80,  M0: 0.3, name: 'Halley' },
    { q: 1.25, Q: 2.9, tilt: -0.55, period: 130, M0: 2.6, name: 'Encke' },
  ]) {
    const a = (cdef.q + cdef.Q) / 2, e = (cdef.Q - cdef.q) / (cdef.Q + cdef.q);
    const b = a * Math.sqrt(1 - e * e);
    const st = Math.sin(cdef.tilt), ct = Math.cos(cdef.tilt);
    // faint fixed line tracing the same ellipse
    const pts = [];
    for (let k = 0; k <= 96; k++) {
      const E = k / 96 * Math.PI * 2;
      const px = a * (Math.cos(E) - e), pz = b * Math.sin(E);
      pts.push(new THREE.Vector3(px, pz * st, pz * ct));
    }
    const path = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: 0x6f9fdf, transparent: true, opacity: 0.14 }));
    path.frustumCulled = false;
    extrasGroup.add(path);
    const grp = new THREE.Group();
    const head = new THREE.Mesh(headGeo, cometMat);
    head.scale.setScalar(0.009);
    const tail = new THREE.Mesh(tailGeo, tailMat);
    grp.add(head); grp.add(tail);
    extrasGroup.add(grp);
    comets.push({ tilt: cdef.tilt, a, e, b, n: Math.PI * 2 / cdef.period,
                  M: cdef.M0, grp, tail, dir: dir.clone(), DOWN, name: cdef.name });
  }
}

const beltDummy = new THREE.Object3D();

/* ---------- name labels (gated by the "object labels" flag) ---------- */
const labelGroup = new THREE.Group();
labelGroup.visible = false;
sysGroup.add(labelGroup);
const makeLabel = (text) => {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  const font = '600 30px ui-monospace, Menlo, monospace';
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + 20;
  c.width = w; c.height = 44;
  ctx.font = font;
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.9)';
  ctx.shadowBlur = 6;
  ctx.fillStyle = '#dce8ff';
  ctx.fillText(text, 10, c.height / 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex, transparent: true, depthWrite: false, depthTest: false }));
  spr.renderOrder = 20;
  // sprites carry their own size; sysGroup scales the whole orrery, so
  // pick a fixed fraction of a zone-unit that stays legible while orbiting
  spr.userData.aspect = w / c.height;
  return spr;
};
const LABEL_H = 0.085;               // label height in zone units
const setLabel = (spr, x, y, z, lift) => {
  spr.position.set(x, y + lift, z);
  spr.scale.set(LABEL_H * spr.userData.aspect, LABEL_H, 1);
};
sysBodies.forEach((b, i) => {
  b.label = makeLabel(PLANETS[i].name);
  labelGroup.add(b.label);
});
for (const c of comets) {
  c.label = makeLabel(c.name);
  c.label.visible = false;   // shown only with extras + labels
  labelGroup.add(c.label);
}

function updateSystem(dt) {
  if (!sysGroup.visible) return;
  sysGroup.scale.setScalar(curSize);
  for (const b of sysBodies) {
    b.angle += b.speed * dt;
    // slight per-planet bob for depth; keep mostly planar
    b.mesh.position.set(Math.cos(b.angle) * b.radius,
                        Math.sin(b.angle * 0.5) * 0.02,
                        Math.sin(b.angle) * b.radius);
    b.mesh.scale.setScalar(b.size);
    b.mesh.rotation.y += dt * 0.8;
    if (labelGroup.visible)
      setLabel(b.label, b.mesh.position.x, b.mesh.position.y,
               b.mesh.position.z, b.size + 0.09);
    if (b.moons) for (const m of b.moons) {
      m.angle += m.speed * dt;
      m.mesh.position.set(
        b.mesh.position.x + Math.cos(m.angle) * m.dist,
        b.mesh.position.y + m.dist * 0.18,
        b.mesh.position.z + Math.sin(m.angle) * m.dist);
    }
  }
  if (extrasGroup.visible) {
    for (let i = 0; i < beltBodies.length; i++) {
      const b = beltBodies[i];
      b.angle += b.speed * dt;
      beltDummy.position.set(Math.cos(b.angle) * b.r, b.y, Math.sin(b.angle) * b.r);
      beltDummy.scale.setScalar(b.s);
      beltDummy.rotation.set(b.angle, b.angle * 0.7, 0);
      beltDummy.updateMatrix();
      beltMesh.setMatrixAt(i, beltDummy.matrix);
    }
    beltMesh.instanceMatrix.needsUpdate = true;
    for (const c of comets) {
      // advance mean anomaly, solve Kepler's equation for eccentric anomaly
      c.M += c.n * dt;
      let E = c.M + c.e * Math.sin(c.M);
      for (let k = 0; k < 4; k++) {
        E -= (E - c.e * Math.sin(E) - c.M) / (1 - c.e * Math.cos(E));
      }
      const px = c.a * (Math.cos(E) - c.e), pz = c.b * Math.sin(E);
      const x = px, y = pz * Math.sin(c.tilt), z = pz * Math.cos(c.tilt);
      c.grp.position.set(x, y, z);
      // tail always points away from the zone; stretches as the comet nears it
      const r = Math.hypot(x, y, z);
      c.dir.set(x, y, z).normalize();
      c.tail.quaternion.setFromUnitVectors(c.DOWN, c.dir);
      c.tail.scale.set(1, THREE.MathUtils.clamp(1.3 / r, 0.5, 2.5), 1);
      if (labelGroup.visible)
        setLabel(c.label, x, y, z, 0.07);
    }
  }
}

$('orbits').onchange = () => {
  sysGroup.visible = $('orbits').checked;
  camera.zoom = sysGroup.visible ? 0.22 : 1;
  camera.updateProjectionMatrix();
};
$('extras').onchange = () => {
  moonGroup.visible = extrasGroup.visible = $('extras').checked;
  for (const c of comets) c.label.visible = $('extras').checked;
};
$('labels').onchange = () => {
  labelGroup.visible = $('labels').checked;
};

/* HUD collapse: title bar stays, everything else hides */
$('hudToggle').onclick = () => {
  const collapsed = $('hud').classList.toggle('collapsed');
  $('hudToggle').textContent = collapsed ? 'show' : 'hide';
};

/* ---------- cell boxes (instanced) ---------- */
// photo tiles: a 3x2 atlas canvas maps each small cube onto one of the deep-sky photos
const ATLAS_COLS = 3, ATLAS_ROWS = 2;
let atlasTex = null, atlasCanvas = null, atlasCtx = null;
const boxGeo = new THREE.BoxGeometry(0.92, 0.92, 0.92);
const roundGeo = new THREE.SphereGeometry(0.56, 16, 12);
let cellShape = 'boxes';   // 'boxes' | 'spheres' (render-mode driven)
const cellGeo = () => (cellShape === 'spheres' ? roundGeo : boxGeo);
const boxMat = new THREE.MeshStandardMaterial({ metalness: 0.15, roughness: 0.55 });
// when boxMat has the atlas map, remap each instance's UVs onto its photo tile(s)
boxMat.customProgramCacheKey = () =>
  boxMat.map ? (cellShape === 'spheres' ? 'tiles-round' : 'tiles-face') : 'plain';
boxMat.onBeforeCompile = (s) => {
  let tail = '';
  if (boxMat.map) {
    if (cellShape === 'spheres') {
      // sphere: one photo per instance
      tail = '\nfloat tile = aTile;\n';
    } else {
      // box: dominant local axis picks the face; aTile offsets each face to a
      // different photo, so all 6 cube faces show different images
      tail = `
        vec3 ap = abs(position);
        float face = ap.x >= max(ap.y, ap.z) ? (position.x >= 0.0 ? 0.0 : 1.0)
                   : ap.y >= ap.z ? (position.y >= 0.0 ? 2.0 : 3.0)
                                  : (position.z >= 0.0 ? 4.0 : 5.0);
        float tile = mod(aTile + face, ${ATLAS_COLS * ATLAS_ROWS}.0);
      `;
    }
    tail += `\nvMapUv = (vMapUv + vec2(mod(tile, ${ATLAS_COLS}.0), floor(tile / ${ATLAS_COLS}.0)))`
         +  ` / vec2(${ATLAS_COLS}.0, ${ATLAS_ROWS}.0);`;
  }
  s.vertexShader = 'attribute float aTile;\n' +
    s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>' + tail);
};
let photoTiles = false;   // true while the deep-sky photo faces are enabled
let instMesh = null, instCap = 0;
const dummy = new THREE.Object3D();
const tmpColor = new THREE.Color();

function assignTiles(geo, cap) {
  const tiles = new Float32Array(cap);
  for (let i = 0; i < cap; i++) tiles[i] = (Math.random() * ATLAS_COLS * ATLAS_ROWS) | 0;
  geo.setAttribute('aTile', new THREE.InstancedBufferAttribute(tiles, 1));
}

function ensureCapacity(cap) {
  if (cap <= instCap && instMesh) {
    // geometry may have been swapped (boxes <-> spheres) without new capacity
    if (instMesh.geometry !== cellGeo()) {
      const g = cellGeo();
      if (!g.getAttribute('aTile')) assignTiles(g, instCap);
      instMesh.geometry = g;
    }
    return;
  }
  let c = Math.max(4096, instCap);
  while (c < cap) c *= 2;
  if (instMesh) { scene.remove(instMesh); instMesh.dispose(); }
  const g = cellGeo();
  instMesh = new THREE.InstancedMesh(g, boxMat, c);
  assignTiles(g, c);
  instMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  instMesh.castShadow = true;
  instMesh.receiveShadow = true;
  instMesh.frustumCulled = false;
  instMesh.count = 0;
  instCap = c;
  scene.add(instMesh);
}
ensureCapacity(65536);

/* ---------- surface (marching cubes) ---------- */
const surfMat = new THREE.MeshStandardMaterial({
  color: 0x7fb4ff, metalness: 0.1, roughness: 0.45, side: THREE.DoubleSide });
const surfMesh = new THREE.Mesh(new THREE.BufferGeometry(), surfMat);
surfMesh.frustumCulled = false;
surfMesh.castShadow = true;
surfMesh.visible = false;
scene.add(surfMesh);
let surfGeo = null;

/* ---------- life-transition lines ---------- */
const TR_MAXSEG = 8000;
const transGeo = new THREE.BufferGeometry();
transGeo.setAttribute('position',
  new THREE.BufferAttribute(new Float32Array(TR_MAXSEG * 6), 3).setUsage(THREE.DynamicDrawUsage));
transGeo.setAttribute('color',
  new THREE.BufferAttribute(new Float32Array(TR_MAXSEG * 6), 3).setUsage(THREE.DynamicDrawUsage));
const transLines = new THREE.LineSegments(transGeo, new THREE.LineBasicMaterial({
  vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false }));
transLines.frustumCulled = false;
transLines.visible = false;
scene.add(transLines);
const BIRTH_A = [0.15, 0.95, 0.45], BIRTH_B = [0.8, 1, 0.85];
const DEATH_A = [1, 0.55, 0.15], DEATH_B = [0.95, 0.15, 0.3];
function updateTrans(m) {
  const pos = transGeo.attributes.position.array, col = transGeo.attributes.color.array;
  let n = 0;
  const push = (buf, len, ca, cb) => {
    for (let s = 0; s + 5 < len && n < TR_MAXSEG; s += 6) {
      const o = n * 6;
      pos[o]     = buf[s] - HALF;     pos[o + 1] = buf[s + 1] - HALF; pos[o + 2] = buf[s + 2] - HALF;
      pos[o + 3] = buf[s + 3] - HALF; pos[o + 4] = buf[s + 4] - HALF; pos[o + 5] = buf[s + 5] - HALF;
      col[o] = ca[0]; col[o + 1] = ca[1]; col[o + 2] = ca[2];
      col[o + 3] = cb[0]; col[o + 4] = cb[1]; col[o + 5] = cb[2];
      n++;
    }
  };
  if (m) {
    if (m.birthLen) push(new Float32Array(m.births), m.birthLen, BIRTH_A, BIRTH_B);
    if (m.deathLen) push(new Float32Array(m.deaths), m.deathLen, DEATH_A, DEATH_B);
  }
  transGeo.setDrawRange(0, n * 2);
  transGeo.attributes.position.needsUpdate = true;
  transGeo.attributes.color.needsUpdate = true;
  transLines.visible = n > 0 && $('trans').checked;
}

/* ---------- worker messages in ---------- */
let lastMode = 'cells';
worker.onmessage = (e) => {
  const m = e.data;
  if (m.type !== 'state') return;
  bumpStats(m);
  if (m.mode === 'cells') {
    lastMode = 'cells';
    const N = curSize;
    ensureCapacity(Math.max(m.pop, 1024));
    const cells = m.cells, cnts = m.cnts;
    for (let i = 0; i < m.pop; i++) {
      const idx = cells[i];
      const x = (idx / (N * N)) | 0, y = ((idx / N) | 0) % N, z = idx % N;
      dummy.position.set(x - HALF, y - HALF, z - HALF);
      dummy.updateMatrix();
      instMesh.setMatrixAt(i, dummy.matrix);
      const c = cnts[i];
      if (photoTiles) tmpColor.setRGB(1, 1, 1);          // let the photo tile speak
      else tmpColor.setHSL(0.55 - Math.min(c, 14) / 14 * 0.55, 0.85, 0.55);
      instMesh.setColorAt(i, tmpColor);
    }
    instMesh.count = m.pop;
    instMesh.instanceMatrix.needsUpdate = true;
    if (instMesh.instanceColor) instMesh.instanceColor.needsUpdate = true;
    surfMesh.visible = false;
    instMesh.visible = true;
    updateTrans(m);
  } else {
    lastMode = 'surface';
    const surf = new Float32Array(m.surf, 0, m.surfLen);
    const ib = new THREE.InterleavedBuffer(surf, 6);
    ib.setUsage(THREE.DynamicDrawUsage);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0));
    g.setAttribute('normal', new THREE.InterleavedBufferAttribute(ib, 3, 3));
    g.setDrawRange(0, m.surfLen / 6);
    g.computeBoundingSphere();
    if (surfGeo) surfGeo.dispose();
    surfGeo = g;
    surfMesh.geometry = g;
    instMesh.visible = false;
    surfMesh.visible = true;
    transLines.visible = false;
  }
};

/* ---------- HUD wiring ---------- */
const maskOf = (bits) => { let m = 0; for (const ch of bits) if (ch >= '0' && ch <= '9') m |= 1 << (+ch); return m; };
const sendRule = () => {
  const [b, s] = $('rule').value.split(',');
  worker.postMessage({ cmd: 'rule', born: maskOf(b), alive: maskOf(s) });
};
const sendInit = () => {
  const N = +$('size').value;
  curSize = N; HALF = (N - 1) / 2; MASK = N - 1;
  adaptVisuals(N);
  worker.postMessage({
    cmd: 'init', size: N, topology: $('topology').value, density: densityFor(N) });
};

$('size').onchange = sendInit;
$('topology').onchange = sendInit;
$('rule').onchange = sendRule;
$('speed').oninput = () => {
  const v = +$('speed').value;
  $('speedVal').textContent = v;
  worker.postMessage({ cmd: 'setSpeed', speed: v });
};
$('renderMode').onchange = () => {
  const shape = $('renderMode').value === 'spherecells' ? 'spheres' : 'boxes';
  if (shape !== cellShape) {
    cellShape = shape;
    boxMat.needsUpdate = true;     // program cache key depends on the shape
    ensureCapacity(instCap);       // swaps instanced geometry in place
  }
  worker.postMessage({ cmd: 'renderMode', mode: $('renderMode').value });
};
$('stepBtn').onclick = () => {
  $('speed').value = 0; $('speedVal').textContent = '0';
  worker.postMessage({ cmd: 'setSpeed', speed: 0 });
  worker.postMessage({ cmd: 'stepOnce' });
};
$('trans').onchange = () => {
  transLines.visible = $('trans').checked && transGeo.drawRange.count > 0 && lastMode === 'cells';
};
$('randBtn').onclick = () =>
  worker.postMessage({ cmd: 'randomize', density: densityFor(curSize) });
$('clearBtn').onclick = () => worker.postMessage({ cmd: 'clear' });
$('brush').oninput = () => { $('brushVal').textContent = (+$('brush').value).toFixed(1); };
$('paintOn').onchange = () => {
  controls.enabled = !$('paintOn').checked;
  renderer.domElement.style.cursor = $('paintOn').checked ? 'crosshair' : 'grab';
};

/* ---------- painting ---------- */
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const hitP = new THREE.Vector3();
const camDir = new THREE.Vector3();
const plane = new THREE.Plane();
let painting = false;

function paintAt(ev) {
  const rect = renderer.domElement.getBoundingClientRect();
  ndc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
  ndc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
  camera.getWorldDirection(camDir);
  plane.setFromNormalAndCoplanarPoint(camDir, controls.target);
  raycaster.setFromCamera(ndc, camera);
  if (!raycaster.ray.intersectPlane(plane, hitP)) return;
  const cx = Math.round(hitP.x + HALF), cy = Math.round(hitP.y + HALF), cz = Math.round(hitP.z + HALF);
  const r = Math.max(1, Math.round(curSize / 32 * (+$('brush').value || 1)));
  const torus = $('topology').value === 'torus';
  const out = [];
  for (let dx = -r; dx <= r; dx++)
    for (let dy = -r; dy <= r; dy++)
      for (let dz = -r; dz <= r; dz++) {
        if (dx * dx + dy * dy + dz * dz > r * r) continue;
        let x = cx + dx, y = cy + dy, z = cz + dz;
        if (torus) { x &= MASK; y &= MASK; z &= MASK; }
        else if (x < 0 || y < 0 || z < 0 || x >= curSize || y >= curSize || z >= curSize) continue;
        out.push((x * curSize + y) * curSize + z);
      }
  if (!out.length) return;
  const u = new Uint32Array(out);
  worker.postMessage(
    { cmd: 'paint', cells: u, mode: $('paintMode').value }, [u.buffer]);
}

renderer.domElement.addEventListener('pointerdown', (ev) => {
  if (!$('paintOn').checked || ev.button !== 0) return;
  painting = true;
  renderer.domElement.setPointerCapture(ev.pointerId);
  paintAt(ev);
});
renderer.domElement.addEventListener('pointermove', (ev) => {
  if (painting) paintAt(ev);
});
addEventListener('pointerup', () => { painting = false; });

/* ---------- stats ---------- */
let genNow = 0, popNow = 0, msgTimes = [];
function bumpStats(m) {
  genNow = m.gen; popNow = m.pop;
  const t = performance.now();
  msgTimes.push(t);
  while (msgTimes.length && t - msgTimes[0] > 1000) msgTimes.shift();
}
setInterval(() => {
  $('stats').textContent =
    `gen ${genNow} · pop ${popNow.toLocaleString()} · ${msgTimes.length}/s`;
}, 250);

/* ---------- adapt scene to zone size ---------- */
function adaptVisuals(N) {
  const fs = N * 0.72;
  camera.left = -fs; camera.right = fs; camera.top = fs; camera.bottom = -fs;
  camera.near = 0.1; camera.far = N * 12;
  camera.updateProjectionMatrix();
  const d = N * 1.4;
  camera.position.set(d, d * 1.13, d);
  camera.zoom = sysGroup.visible ? 0.22 : 1;
  camera.updateProjectionMatrix();
  controls.target.set(0, 0, 0);

  if (shell) { scene.remove(shell); shell.geometry.dispose(); }
  shell = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(N, N, N)), shellMat);
  scene.add(shell);
  if (photoCube) photoCube.scale.setScalar(N * 1.02);

  ground.scale.set(N * 3, N * 3, 1);
  ground.position.y = -(N * 0.5 + N * 0.06);

  fog.near = N * 1.2; fog.far = N * 7;

  sun.shadow.camera.left = -N * 0.85;
  sun.shadow.camera.right = N * 0.85;
  sun.shadow.camera.top = N * 0.85;
  sun.shadow.camera.bottom = -N * 0.85;
  sun.shadow.camera.near = 0.1;
  sun.shadow.camera.far = N * 6;
  sun.shadow.camera.updateProjectionMatrix();
  sunBall.scale.setScalar(Math.max(0.8, N * 0.02));
  glow.scale.setScalar(Math.max(6, N * 0.32));

  surfMesh.position.set(-HALF, -HALF, -HALF);
}

/* ---------- main loop ---------- */
let sunAngle = 0.8;
let prevT = performance.now();
function animate() {
  requestAnimationFrame(animate);
  const t = performance.now();
  const dt = Math.min(0.1, (t - prevT) / 1000);
  prevT = t;
  sunAngle += dt * 0.35;
  const r = curSize * 1.5, h = curSize * 1.0;
  sun.position.set(Math.cos(sunAngle) * r, h, Math.sin(sunAngle) * r);
  sunBall.position.copy(sun.position);
  updateSystem(dt);
  controls.update();
  renderer.render(scene, camera);
}

function onResize() {
  const w = innerWidth, hgt = innerHeight;
  renderer.setSize(w, hgt);
  const fs = curSize * 0.72 * (hgt >= w ? 1 : w / hgt);
  const fs2 = curSize * 0.72 * (w >= hgt ? 1 : hgt / w);
  camera.left = -fs2; camera.right = fs2;
  camera.top = fs; camera.bottom = -fs;
  camera.updateProjectionMatrix();
}
addEventListener('resize', onResize);

/* ---------- boot ---------- */
onResize();
adaptVisuals(curSize);
sendRule();
sendInit();
$('speed').dispatchEvent(new Event('input'));  // kick the sim into motion
animate();

// automation/test hook (used by tests/smoke.mjs); safe to leave in production
window.__dbg = {
  scene, camera, worker,
  get gen() { return genNow; },
  get pop() { return popNow; },
  get transCount() { return transGeo.drawRange.count / 2; },
  trans: () => transLines.visible,
  comets, sysGroup, extrasGroup, beltBodies, moonGroup,
  get labels() { return labelGroup.visible; },
  labelCount: () => labelGroup.children.length,
  hudCollapsed: () => document.getElementById('hud').classList.contains('collapsed'),
};
