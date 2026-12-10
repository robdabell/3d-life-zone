'use strict';
importScripts('./mc-tables.js');
'use strict';
// 3D Game of Life simulation worker — pure JS, no imports.
// Topologies: 'torus' (wrap all axes), 'cube' (hard walls), 'sphere' (ball interior).

let N = 64, MASK = 63, TOTAL = N * N * N;
let topo = 0; // 0 torus, 1 cube, 2 sphere
let cur = new Uint8Array(TOTAL), nxt = new Uint8Array(TOTAL), counts = new Uint8Array(TOTAL);
let prev = new Uint8Array(TOTAL); // previous generation, for transition lines
let insideMask = null;
let bornMask = 0b01110000, aliveMask = 0b01110000;
let gen = 0, running = false, intervalMs = 500, timer = null, doing = false, lastMs = 0;
let surfaceMode = false;

// Marching-cubes corner ordering must match EDGE_TABLE/TRI_TABLE (Bourke / three.js):
// corner k at offset (dx,dy,dz) = (k&1, (k>>1)&1, (k>>2)&1)
const COFF = [[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]];
const ECORN = [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]];

const sv = (x, y, z) => {
  if (topo === 0) return cur[(((x & MASK) * N + (y & MASK)) * N + (z & MASK))];
  if (topo === 2) { const i = (x * N + y) * N + z; return insideMask[i] ? cur[i] : 0; }
  return cur[(x * N + y) * N + z];
};

// Build non-indexed triangle soup (stride-6 interleaved: pos3 + face normal3).
function buildSurface() {
  const nn = topo === 0 ? N : N - 1; // torus wraps the last cell too
  let buf = new Float32Array(1 << 20);
  let len = 0;
  const ev = new Float32Array(36); // 12 edges × xyz
  const ensure = (need) => {
    if (len + need <= buf.length) return;
    while (buf.length < len + need) buf = new Float32Array(Math.min(buf.length * 2, len + need) + (1 << 16));
  };
  for (let x = 0; x < nn; x++) {
    const xp = topo === 0 ? (x + 1) & MASK : x + 1;
    for (let y = 0; y < nn; y++) {
      const yp = topo === 0 ? (y + 1) & MASK : y + 1;
      for (let z = 0; z < nn; z++) {
        const zp = topo === 0 ? (z + 1) & MASK : z + 1;
        // Bourke corner-bit order: bit1..7 = (x,y,z) offsets with y before x+y
        let ci =
          (sv(x, y, z) ? 1 : 0) | (sv(xp, y, z) ? 2 : 0) |
          (sv(xp, yp, z) ? 4 : 0) | (sv(x, yp, z) ? 8 : 0) |
          (sv(x, y, zp) ? 16 : 0) | (sv(xp, y, zp) ? 32 : 0) |
          (sv(x, yp, zp) ? 64 : 0) | (sv(xp, yp, zp) ? 128 : 0);
        if (ci === 0 || ci === 255) continue;
        const tri = ci * 16;
        // compute the edges this case actually uses (binary field → midpoint)
        const emask = EDGE_TABLE[ci];
        for (let e = 0; e < 12; e++) {
          if (!(emask & (1 << e))) continue;
          const [a, b] = ECORN[e];
          const ox = x + COFF[a][0], oy = y + COFF[a][1], oz = z + COFF[a][2];
          ev[e * 3]     = ox + 0.5 * (COFF[b][0] - COFF[a][0]);
          ev[e * 3 + 1] = oy + 0.5 * (COFF[b][1] - COFF[a][1]);
          ev[e * 3 + 2] = oz + 0.5 * (COFF[b][2] - COFF[a][2]);
        }
        for (let t = 0; ; t += 3) {
          const e1 = TRI_TABLE[tri + t];
          if (!(e1 >= 0)) break; // -1 terminator or out-of-table safety
          const e2 = TRI_TABLE[tri + t + 1], e3 = TRI_TABLE[tri + t + 2];
          ensure(18);
          const ax = ev[e1 * 3], ay = ev[e1 * 3 + 1], az = ev[e1 * 3 + 2];
          const bx = ev[e2 * 3], by = ev[e2 * 3 + 1], bz = ev[e2 * 3 + 2];
          const cx = ev[e3 * 3], cy = ev[e3 * 3 + 1], cz = ev[e3 * 3 + 2];
          let nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay);
          let ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
          let nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
          const nl = Math.hypot(nx, ny, nz) || 1;
          nx /= nl; ny /= nl; nz /= nl;
          buf[len++] = ax; buf[len++] = ay; buf[len++] = az; buf[len++] = nx; buf[len++] = ny; buf[len++] = nz;
          buf[len++] = bx; buf[len++] = by; buf[len++] = bz; buf[len++] = nx; buf[len++] = ny; buf[len++] = nz;
          buf[len++] = cx; buf[len++] = cy; buf[len++] = cz; buf[len++] = nx; buf[len++] = ny; buf[len++] = nz;
        }
      }
    }
  }
  return buf.subarray(0, len);
}

const idx = (x, y, z) => ((x * N + y) * N + z);

const init = (n, topology) => {
  N = n; MASK = n - 1; TOTAL = N * N * N;
  cur = new Uint8Array(TOTAL);
  nxt = new Uint8Array(TOTAL);
  counts = new Uint8Array(TOTAL);
  prev = new Uint8Array(TOTAL);
  gen = 0;
  topo = topology === 'cube' ? 1 : topology === 'sphere' ? 2 : 0;
  if (topo === 2) {
    insideMask = new Uint8Array(TOTAL);
    const c = (N - 1) / 2;
    const r2 = (N / 2 - 0.5) * (N / 2 - 0.5);
    for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) for (let z = 0; z < N; z++) {
      const dx = x - c, dy = y - c, dz = z - c;
      insideMask[idx(x, y, z)] = dx * dx + dy * dy + dz * dz <= r2 ? 1 : 0;
    }
  } else insideMask = null;
};

const randomize = (density) => {
  cur.fill(0);
  for (let i = 0; i < TOTAL; i++) {
    if (topo === 2 && !insideMask[i]) continue;
    cur[i] = Math.random() < density ? 1 : 0;
  }
  prev.set(cur);
  gen = 0;
  computeCounts();
};

// Neighbor value respecting topology (only used for cube/sphere; torus unrolls).
const g = (ax, ay, az) => {
  if (ax < 0 || ay < 0 || az < 0 || ax >= N || ay >= N || az >= N) return 0;
  const i = (ax * N + ay) * N + az;
  return (!insideMask || insideMask[i]) ? cur[i] : 0;
};

const computeCounts = () => {
  counts.fill(0);
  if (topo === 0) {
    // Wrapped kernel: sum all 27 cells of the neighborhood, minus the center.
    for (let x = 0; x < N; x++) {
      const xm = (x - 1) & MASK, xp = (x + 1) & MASK;
      const bxm = (xm * N) * N, bx = (x * N) * N, bxp = (xp * N) * N;
      for (let y = 0; y < N; y++) {
        const ym = (y - 1) & MASK, yp = (y + 1) & MASK;
        const r1 = bxm + ym * N, r2 = bx + ym * N, r3 = bxp + ym * N;
        const r4 = bxm + y * N,  r5 = bx + y * N,  r6 = bxp + y * N;
        const r7 = bxm + yp * N, r8 = bx + yp * N, r9 = bxp + yp * N;
        for (let z = 0; z < N; z++) {
          const zm = (z - 1) & MASK, zp = (z + 1) & MASK;
          const sum27 =
            cur[r1 + zm] + cur[r2 + zm] + cur[r3 + zm] +
            cur[r4 + zm] + cur[r5 + zm] + cur[r6 + zm] +
            cur[r7 + zm] + cur[r8 + zm] + cur[r9 + zm] +
            cur[r1 + z]  + cur[r2 + z]  + cur[r3 + z] +
            cur[r4 + z]  + cur[r5 + z]  + cur[r6 + z] +
            cur[r7 + z]  + cur[r8 + z]  + cur[r9 + z] +
            cur[r1 + zp] + cur[r2 + zp] + cur[r3 + zp] +
            cur[r4 + zp] + cur[r5 + zp] + cur[r6 + zp] +
            cur[r7 + zp] + cur[r8 + zp] + cur[r9 + zp];
          counts[(x * N + y) * N + z] = sum27 - cur[r5 + z];
        }
      }
    }
    return;
  }
  for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) for (let z = 0; z < N; z++) {
    const i = (x * N + y) * N + z;
    if (topo === 2 && !insideMask[i]) continue;
    let c = 0;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      if (!dx && !dy && !dz) continue;
      c += g(x + dx, y + dy, z + dz);
    }
    counts[i] = c;
  }
};

const ruleState = (alive, c) =>
  alive ? (((aliveMask >> c) & 1) ? 1 : 0) : (((bornMask >> c) & 1) ? 1 : 0);

const computeNext = () => {
  for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) for (let z = 0; z < N; z++) {
    const i = (x * N + y) * N + z;
    if (topo === 2 && !insideMask[i]) { nxt[i] = 0; continue; }
    nxt[i] = ruleState(cur[i], counts[i]);
  }
};

const stepCore = () => {
  const t0 = performance.now();
  computeCounts();
  computeNext();
  prev.set(cur); // cur is still the old generation here
  const old = cur; cur = nxt; nxt = old;
  gen++;
  lastMs = performance.now() - t0;
  postState();
};

const postState = () => {
  let pop = 0;
  for (let i = 0; i < TOTAL; i++) pop += cur[i];
  if (surfaceMode) {
    const surf = buildSurface();
    const out = surf.slice().buffer;
    self.postMessage({ type: 'state', gen, pop, ms: lastMs, mode: 'surface', surf: out, surfLen: surf.length }, [out]);
    return;
  }
  const cells = new Uint32Array(pop), cnts = new Uint8Array(pop);
  let k = 0;
  for (let i = 0; i < TOTAL; i++) if (cur[i]) { cells[k] = i; cnts[k] = counts[i]; k++; }
  // transition segments: live neighbour (source) -> changed cell
  const TR_CAP = 4000;
  const bArr = [], dArr = [];
  for (let i = 0; i < TOTAL && (bArr.length < TR_CAP * 6 || dArr.length < TR_CAP * 6); i++) {
    if (cur[i] === prev[i]) continue;
    const arr = cur[i] ? bArr : dArr;
    if (arr.length >= TR_CAP * 6) continue;
    const grid = cur[i] ? cur : prev; // who contributed/is losing the life
    const x = (i / (N * N)) | 0, y = ((i / N) | 0) % N, z = i % N;
    let found = false;
    for (let dx = -1; dx <= 1 && !found; dx++)
      for (let dy = -1; dy <= 1 && !found; dy++)
        for (let dz = -1; dz <= 1 && !found; dz++) {
          if (!dx && !dy && !dz) continue;
          let X = x + dx, Y = y + dy, Z = z + dz;
          if (topo === 0) { X &= MASK; Y &= MASK; Z &= MASK; }
          else if (X < 0 || Y < 0 || Z < 0 || X >= N || Y >= N || Z >= N) continue;
          const j = (X * N + Y) * N + Z;
          if (topo === 2 && !insideMask[j]) continue;
          if (!grid[j]) continue;
          arr.push(X, Y, Z, x, y, z);
          found = true;
        }
  }
  const births = new Float32Array(bArr), deaths = new Float32Array(dArr);
  self.postMessage({ type: 'state', gen, pop, ms: lastMs, mode: 'cells', cells, cnts,
    births: births.buffer, deaths: deaths.buffer, birthLen: births.length, deathLen: deaths.length },
    [cells.buffer, cnts.buffer, births.buffer, deaths.buffer]);
};

const tick = () => { if (doing) return; doing = true; stepCore(); doing = false; };
const setTimer = () => {
  if (timer) clearInterval(timer);
  timer = running ? setInterval(tick, Math.max(16, Math.round(intervalMs))) : null;
};

self.onmessage = (e) => {
  const m = e.data;
  switch (m.cmd) {
    case 'init':
      init(m.size, m.topology);
      randomize(m.density === undefined ? 0.4 : m.density);
      lastMs = 0;
      postState();
      break;
    case 'rule':
      bornMask = m.born; aliveMask = m.alive;
      if (!running) { computeCounts(); postState(); }
      break;
    case 'randomize':
      randomize(m.density);
      postState();
      break;
    case 'clear':
      cur.fill(0); counts.fill(0); prev.fill(0); gen = 0; lastMs = 0;
      postState();
      break;
    case 'setSpeed':
      running = m.speed > 0;
      intervalMs = 1000 / Math.max(0.1, m.speed);
      setTimer();
      if (running) tick();
      break;
    case 'stepOnce':
      stepCore();
      break;
    case 'renderMode':
      surfaceMode = m.mode === 'surface';
      postState();
      break;
    case 'paint': {
      const cs = m.cells;
      for (let k = 0; k < cs.length; k++) {
        const i = cs[k];
        if (i < 0 || i >= TOTAL) continue;
        if (topo === 2 && insideMask && !insideMask[i]) continue;
        cur[i] = m.mode === 'add' ? 1 : 0;
      }
      prev.set(cur);
      if (!running) { computeCounts(); postState(); }
      break;
    }
  }
};
