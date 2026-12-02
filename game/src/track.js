// Track geometry for CORAL COAST GP: the coastal loop, its racing line,
// braking zones, boost pads, start grid, and the scenery that fills the
// frame. Pure geometry — no canvas, no DOM — so tests can import it.

import { CONTROL_POINTS, SAMPLES, TRACK_HALF, BOOST_PADS } from './config.js';
import { makeRng } from './random.js';

const TAU = Math.PI * 2;

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function normAngle(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}

// Build the sampled centerline once. Each sample knows its position,
// heading, distance along the loop, signed curvature, and the lateral
// offset of the ideal racing line (inside of each corner, smoothed).
export function buildTrack(seed) {
  const pts = CONTROL_POINTS;
  const n = pts.length;
  const raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const steps = Math.max(8, Math.round(SAMPLES / n));
    for (let s = 0; s < steps; s++) raw.push(catmull(p0, p1, p2, p3, s / steps));
  }
  // Resample to exactly SAMPLES evenly spaced points.
  const samples = [];
  let total = 0;
  const segLen = [];
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i];
    const b = raw[(i + 1) % raw.length];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    segLen.push(d);
    total += d;
  }
  const step = total / SAMPLES;
  let acc = 0;
  let ri = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const target = i * step;
    while (acc + segLen[ri] < target) {
      acc += segLen[ri];
      ri = (ri + 1) % raw.length;
    }
    const a = raw[ri];
    const b = raw[(ri + 1) % raw.length];
    const f = segLen[ri] === 0 ? 0 : (target - acc) / segLen[ri];
    samples.push({ x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, angle: 0, dist: target, curv: 0, line: 0 });
  }
  for (let i = 0; i < SAMPLES; i++) {
    const a = samples[(i - 1 + SAMPLES) % SAMPLES];
    const b = samples[(i + 1) % SAMPLES];
    samples[i].angle = Math.atan2(b.y - a.y, b.x - a.x);
  }
  for (let i = 0; i < SAMPLES; i++) {
    const a = samples[(i - 2 + SAMPLES) % SAMPLES].angle;
    const b = samples[(i + 2) % SAMPLES].angle;
    samples[i].curv = normAngle(b - a) / (4 * step);
  }
  // Racing line: drift toward the inside of corners, smoothed over neighbours.
  const rawLine = samples.map((s) => {
    const c = s.curv * 2600;
    return Math.max(-30, Math.min(30, -c));
  });
  for (let i = 0; i < SAMPLES; i++) {
    let sum = 0;
    for (let k = -14; k <= 14; k++) sum += rawLine[(i + k + SAMPLES) % SAMPLES];
    samples[i].line = sum / 29;
  }
  // Corners: runs of high curvature, for braking zones and the AI.
  const corners = [];
  let i = 0;
  while (i < SAMPLES) {
    if (Math.abs(samples[i].curv) > 0.0016) {
      const start = i;
      let apex = i;
      let peak = 0;
      while (i < SAMPLES && Math.abs(samples[i].curv) > 0.0011) {
        if (Math.abs(samples[i].curv) > peak) {
          peak = Math.abs(samples[i].curv);
          apex = i;
        }
        i++;
      }
      const end = i;
      if (end - start > 12) corners.push({ start, apex, end, peak });
    } else i++;
  }
  // Boost pads: sample ranges on the straights, from the config fractions.
  const pads = BOOST_PADS.map((p) => {
    const at = Math.floor(p.frac * SAMPLES);
    const len = Math.max(20, Math.floor(p.len * SAMPLES));
    return { start: at, end: at + len, cx: samples[at].x, cy: samples[at].y, angle: samples[at].angle };
  });
  // Grid slots: two columns behind the start line, player last on the grid.
  const grid = [];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 2; col++) {
      const idx = (SAMPLES - 26 - row * 34 + SAMPLES) % SAMPLES;
      const s = samples[idx];
      const nx = Math.cos(s.angle + Math.PI / 2);
      const ny = Math.sin(s.angle + Math.PI / 2);
      const lat = col === 0 ? -30 : 30;
      grid.push({ x: s.x + nx * lat, y: s.y + ny * lat, angle: s.angle });
    }
  }
  const track = {
    samples,
    length: total,
    corners,
    pads,
    grid,
    half: TRACK_HALF,
    bounds: { minX: 180, minY: 180, maxX: 3020, maxY: 1760 },
    scenery: buildScenery(seed, samples),
  };
  return track;
}

// Closest centerline sample to a point. A hint from the previous frame
// makes this a small local search; a full scan is the fallback.
export function nearestSample(track, x, y, hint) {
  const samples = track.samples;
  const n = samples.length;
  let best = hint ?? 0;
  let bestD = Infinity;
  const scan = (from, to) => {
    for (let k = from; k < to; k++) {
      const idx = ((k % n) + n) % n;
      const s = samples[idx];
      const dx = s.x - x;
      const dy = s.y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = idx;
      }
    }
  };
  if (hint === undefined || hint === null) {
    scan(0, n);
  } else {
    // Local search only: the car moves a few samples per tick, so its
    // section is always near the hint. A full scan could snap to another
    // part of the loop where the road folds close to itself.
    scan(hint - 60, hint + 60);
  }
  const s = samples[best];
  const nx = Math.cos(s.angle + Math.PI / 2);
  const ny = Math.sin(s.angle + Math.PI / 2);
  const lateral = (x - s.x) * nx + (y - s.y) * ny;
  return { index: best, dist: Math.sqrt(bestD), lateral, sample: s };
}

// Speed a car can carry through the corner starting at sample i.
export function cornerSpeed(track, i, top) {
  let worst = 0;
  for (let k = 0; k < 46; k++) {
    const c = Math.abs(track.samples[(i + k) % SAMPLES].curv);
    if (c > worst) worst = c;
  }
  if (worst <= 0.0004) return top;
  // Cornering speed from lateral grip: v = sqrt(a_lat / curvature).
  return Math.max(170, Math.min(top, Math.sqrt(1150 / worst)));
}

// Scenery placed once from the seed: palms and bushes outside the road,
// grandstands along the main straight, tents, and tyre stacks by corners.
function buildScenery(seed, samples) {
  const rng = makeRng(seed ^ 0x5f3a);
  const palms = [];
  const bushes = [];
  const stands = [];
  const tents = [];
  const tyres = [];
  const onRoad = (x, y) => {
    const near = nearestSample({ samples }, x, y, null);
    return near.dist < TRACK_HALF + 70;
  };
  let guard = 0;
  while (palms.length < 110 && guard++ < 4000) {
    const x = rng.range(240, 2960);
    const y = rng.range(240, 1700);
    if (x > 2880) continue; // the sea owns the east edge
    if (!onRoad(x, y)) palms.push({ x, y, r: rng.range(9, 15), lean: rng.range(-0.3, 0.3) });
  }
  guard = 0;
  while (bushes.length < 90 && guard++ < 3000) {
    const x = rng.range(240, 2920);
    const y = rng.range(240, 1700);
    if (!onRoad(x, y)) bushes.push({ x, y, r: rng.range(6, 12) });
  }
  // Grandstands face the start straight from the outside (south side).
  for (let k = 0; k < 5; k++) {
    stands.push({ x: 1050 + k * 330, y: 1700, w: 280, h: 56 });
  }
  // Tents cluster near the hairpin and the S-curves.
  const tentSpots = [[2520, 760], [2380, 820], [1560, 1220], [1150, 700], [880, 1330]];
  for (const [x, y] of tentSpots) tents.push({ x, y, c: rng.pick(['#ff6f61', '#12b5a5', '#ffb400', '#8b5cf6']) });
  // Tyre stacks guard the outside of the hairpin and turn 1.
  for (const s of samples.filter((_, idx) => idx % 47 === 0)) {
    const nx = Math.cos(s.angle + Math.PI / 2);
    const ny = Math.sin(s.angle + Math.PI / 2);
    tyres.push({ x: s.x + nx * (TRACK_HALF + 26), y: s.y + ny * (TRACK_HALF + 26) });
  }
  return { palms, bushes, stands, tents, tyres };
}
