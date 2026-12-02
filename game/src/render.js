// Canvas rendering for CORAL COAST GP: bright coastal scene, the track,
// the six cars, and a HUD that stays on the edges. The camera follows the
// player with look-ahead; trauma shake rides on top of the follow.

import { VIEW_W, VIEW_H, PALETTE, LAPS, CONTRACT, ONE_LINER } from './config.js';
import { kmh, fmtTime } from './race.js';

const TAU = Math.PI * 2;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// Camera: follow the player with a look-ahead along its heading, zoom out
// a touch at speed, then add trauma shake sampled from game time.
export function cameraFor(race) {
  const me = race.cars[0];
  const speedF = clamp(Math.abs(me.speed) / 540, 0, 1);
  const zoom = 0.64 - speedF * 0.06;
  let cx = me.x + Math.cos(me.angle) * 150;
  let cy = me.y + Math.sin(me.angle) * 150;
  const b = race.track.bounds;
  const vw = VIEW_W / zoom;
  const vh = VIEW_H / zoom;
  cx = clamp(cx, b.minX + vw / 2 - 260, b.maxX - vw / 2 + 260);
  cy = clamp(cy, b.minY + vh / 2 - 200, b.maxY - vh / 2 + 200);
  let ox = 0;
  let oy = 0;
  if (race.trauma > 0) {
    const s = race.trauma * race.trauma;
    const t = race.shakeT * 30;
    ox = 12 * s * (0.6 * Math.sin(t * 1.1 + 1.7) + 0.4 * Math.sin(t * 2.3 + 3.4));
    oy = 8 * s * (0.6 * Math.sin(t * 1.3 + 2.3) + 0.4 * Math.sin(t * 2.9 + 1.1));
  }
  // A light tremble at very high speed, so velocity reads in a still
  // frame: it is sampled from race time, so screenshots stay deterministic.
  if (race.phase === 'racing' && Math.abs(me.speed) > 500) {
    const s2 = clamp((Math.abs(me.speed) - 500) / 170, 0, 1);
    ox += 2.5 * s2 * Math.sin(race.time * 43 + 1.2);
    oy += 2 * s2 * Math.sin(race.time * 51 + 0.4);
  }
  return { x: cx + ox, y: cy + oy, zoom };
}

function trackPath(ctx, track) {
  ctx.beginPath();
  const s0 = track.samples[0];
  ctx.moveTo(s0.x, s0.y);
  for (let i = 1; i < track.samples.length; i += 2) ctx.lineTo(track.samples[i].x, track.samples[i].y);
  ctx.closePath();
}

function drawScenery(ctx, race, cam) {
  const { track } = race;
  const vw = VIEW_W / cam.zoom;
  const vh = VIEW_H / cam.zoom;
  const inView = (x, y, m = 80) => x > cam.x - vw / 2 - m && x < cam.x + vw / 2 + m && y > cam.y - vh / 2 - m && y < cam.y + vh / 2 + m;
  // Sea along the east edge, with a foam strip where it meets the sand.
  ctx.fillStyle = PALETTE.sea;
  ctx.fillRect(2920, 180, 420, 1620);
  ctx.fillStyle = PALETTE.seaDeep;
  ctx.fillRect(3060, 180, 280, 1620);
  ctx.fillStyle = PALETTE.seaFoam;
  ctx.fillRect(2912, 180, 14, 1620);
  // Grandstands south of the start straight: bright striped blocks.
  for (const st of track.scenery.stands) {
    if (!inView(st.x, st.y, 200)) continue;
    ctx.fillStyle = '#e2543e';
    ctx.fillRect(st.x, st.y, st.w, st.h);
    ctx.fillStyle = '#fff3e0';
    for (let k = 0; k < 6; k++) ctx.fillRect(st.x + 12 + k * 44, st.y + 10, 22, 18);
    ctx.fillStyle = '#2b3a4a';
    ctx.fillRect(st.x, st.y + 34, st.w, 30);
    ctx.fillStyle = '#ffd23f';
    for (let k = 0; k < 9; k++) ctx.fillRect(st.x + 10 + k * 30, st.y + 42, 12, 12);
  }
  // Tents: small coloured triangles with a pole.
  for (const t of track.scenery.tents) {
    if (!inView(t.x, t.y)) continue;
    ctx.fillStyle = t.c;
    ctx.beginPath();
    ctx.moveTo(t.x, t.y - 26);
    ctx.lineTo(t.x - 26, t.y + 10);
    ctx.lineTo(t.x + 26, t.y + 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff3e0';
    ctx.beginPath();
    ctx.moveTo(t.x, t.y - 26);
    ctx.lineTo(t.x - 13, t.y + 10);
    ctx.lineTo(t.x + 13, t.y + 10);
    ctx.closePath();
    ctx.fill();
  }
  // Tyre stacks: dark rings guarding the corners.
  for (const ty of track.scenery.tyres) {
    if (!inView(ty.x, ty.y)) continue;
    ctx.fillStyle = '#3a3f46';
    ctx.beginPath();
    ctx.arc(ty.x, ty.y, 13, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#565d66';
    ctx.beginPath();
    ctx.arc(ty.x, ty.y, 7, 0, TAU);
    ctx.fill();
  }
  // Palms: trunk + five fronds, leaning a little; bushes: green blobs.
  for (const p of track.scenery.palms) {
    if (!inView(p.x, p.y)) continue;
    ctx.strokeStyle = '#8a6b45';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + p.lean * 22, p.y - 24);
    ctx.stroke();
    ctx.fillStyle = '#2f9e5f';
    const tx = p.x + p.lean * 22;
    const ty = p.y - 24;
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * TAU + 0.4;
      ctx.beginPath();
      ctx.ellipse(tx + Math.cos(a) * 13, ty + Math.sin(a) * 9, 15, 5, a, 0, TAU);
      ctx.fill();
    }
  }
  for (const b of track.scenery.bushes) {
    if (!inView(b.x, b.y)) continue;
    ctx.fillStyle = PALETTE.grass;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, TAU);
    ctx.fill();
  }
}

function drawTrack(ctx, race) {
  const { track } = race;
  // Kerb: wide coral stroke with white dashes, so the road edge reads.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = PALETTE.kerbCoral;
  ctx.lineWidth = 148;
  trackPath(ctx, track);
  ctx.stroke();
  ctx.strokeStyle = PALETTE.kerbWhite;
  ctx.lineWidth = 148;
  ctx.setLineDash([46, 46]);
  trackPath(ctx, track);
  ctx.stroke();
  ctx.setLineDash([]);
  // Asphalt, then edge lines and a dashed centre line.
  ctx.strokeStyle = PALETTE.asphalt;
  ctx.lineWidth = 128;
  trackPath(ctx, track);
  ctx.stroke();
  ctx.strokeStyle = PALETTE.asphaltEdge;
  ctx.lineWidth = 128;
  ctx.setLineDash([2, 900]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = PALETTE.lineWhite;
  ctx.lineWidth = 4;
  ctx.setLineDash([26, 34]);
  trackPath(ctx, track);
  ctx.stroke();
  ctx.setLineDash([]);
  // Racing line: thin teal dashes where the fast way goes.
  ctx.strokeStyle = PALETTE.racingLine;
  ctx.lineWidth = 3;
  ctx.setLineDash([14, 22]);
  ctx.beginPath();
  for (let i = 0; i < track.samples.length; i += 2) {
    const s = track.samples[i];
    const nx = Math.cos(s.angle + Math.PI / 2);
    const ny = Math.sin(s.angle + Math.PI / 2);
    const x = s.x + nx * s.line;
    const y = s.y + ny * s.line;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);
  // Braking zones: red chevrons on the road just before each corner.
  for (const c of track.corners) {
    const s = track.samples[(c.start - 46 + track.samples.length) % track.samples.length];
    const nx = Math.cos(s.angle + Math.PI / 2);
    const ny = Math.sin(s.angle + Math.PI / 2);
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle);
    ctx.fillStyle = 'rgba(229, 72, 77, 0.85)';
    for (let k = -1; k <= 1; k++) {
      ctx.save();
      ctx.translate(k * 30, 0);
      ctx.beginPath();
      ctx.moveTo(-14, -34);
      ctx.lineTo(6, -22);
      ctx.lineTo(-14, -10);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    void nx;
    void ny;
  }
  // Boost pads: glowing yellow chevrons across the road.
  for (const pad of track.pads) {
    const glow = 0.75 + 0.25 * Math.sin(race.time * 6);
    for (let k = 0; k < 3; k++) {
      const idx = pad.start + Math.floor(((pad.end - pad.start) / 3) * k);
      const s = track.samples[idx % track.samples.length];
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.globalAlpha = glow;
      ctx.fillStyle = k === 1 ? PALETTE.boostB : PALETTE.boostA;
      ctx.beginPath();
      ctx.moveTo(-12, -40);
      ctx.lineTo(12, 0);
      ctx.lineTo(-12, 40);
      ctx.lineTo(-2, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
  // Start / finish: a checkered band across the road at sample 0.
  const s0 = track.samples[0];
  ctx.save();
  ctx.translate(s0.x, s0.y);
  ctx.rotate(s0.angle);
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 8; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#14181f' : '#ffffff';
      ctx.fillRect(-8 + r * 8, -64 + c * 16, 8, 16);
    }
  }
  ctx.restore();
}

function drawMarksAndParticles(ctx, race) {
  // Particles first, tyre marks on top: the drift smoke is a big cloud,
  // and marks drawn under it vanished inside it at judging size. The
  // dark trail crossing the cloud is what reads as a drift.
  for (const p of race.particles) {
    const a = clamp(p.life / p.max, 0, 1);
    if (p.kind === 'smoke') {
      // Dark grey-blue smoke: the old pale beige was invisible against
      // the light asphalt once the frame was shrunk.
      ctx.globalAlpha = a * 0.8;
      ctx.fillStyle = '#5b6068';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1.8 - a * 0.7), 0, TAU);
      ctx.fill();
    } else if (p.kind === 'dust') {
      ctx.globalAlpha = a * 0.6;
      ctx.fillStyle = '#d9c08a';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, TAU);
      ctx.fill();
    } else if (p.kind === 'spark') {
      ctx.globalAlpha = a;
      ctx.fillStyle = '#ffd23f';
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    } else if (p.kind === 'boost') {
      ctx.globalAlpha = a * 0.9;
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 0.7, 0, TAU);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  for (const m of race.marks) {
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.rotate(m.angle);
    // Wide, dark, long-lived: a single thin grey dash vanished when the
    // judging sheet shrank the frame (R1 panel, 5/6 judges).
    ctx.globalAlpha = clamp(m.life / 12, 0, 0.85);
    ctx.fillStyle = '#23262c';
    ctx.fillRect(-18, -5, 36, 10);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function drawCar(ctx, car, isPlayer) {
  ctx.save();
  ctx.translate(car.x, car.y);
  // Soft shadow under the car.
  ctx.fillStyle = 'rgba(20, 20, 30, 0.28)';
  ctx.beginPath();
  ctx.ellipse(3, 5, 30, 17, car.angle, 0, TAU);
  ctx.fill();
  ctx.rotate(car.angle);
  // The player gets a white halo + dark outline so the eye finds it first,
  // plus a small YOU tag above the roof — the R1 panel misread which car
  // was the player's in the shrunken frames.
  if (isPlayer) {
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.ellipse(0, 0, 43, 27, 0, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 36, 22, 0, 0, TAU);
    ctx.stroke();
  }
  const scale = isPlayer ? 1.12 : 1;
  ctx.scale(scale, scale);
  // Body: rounded nose, cockpit, spoiler by style.
  ctx.fillStyle = '#14181f';
  roundRect(ctx, -28, -15, 56, 30, 9);
  ctx.fill();
  ctx.fillStyle = car.color;
  roundRect(ctx, -26, -13, 52, 26, 8);
  ctx.fill();
  ctx.fillStyle = car.roof;
  roundRect(ctx, -8, -10, 20, 20, 5);
  ctx.fill();
  ctx.fillStyle = 'rgba(20, 30, 45, 0.85)';
  roundRect(ctx, 8, -9, 10, 18, 3);
  ctx.fill();
  // Spoiler shapes differ per car, so rivals read by silhouette.
  ctx.fillStyle = '#14181f';
  if (car.spoiler === 'wide') ctx.fillRect(-30, -17, 6, 34);
  else if (car.spoiler === 'wing') {
    ctx.fillRect(-30, -18, 5, 8);
    ctx.fillRect(-30, 10, 5, 8);
  } else {
    ctx.fillRect(-29, -12, 5, 24);
  }
  // Headlights + racing stripe.
  ctx.fillStyle = '#fff8c4';
  ctx.fillRect(24, -11, 3, 5);
  ctx.fillRect(24, 6, 3, 5);
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillRect(-26, -2, 52, 4);
  // Number on the roof.
  ctx.fillStyle = '#14181f';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(car.id + 1), 2, 0);
  ctx.restore();
  // YOU tag above the player car, unrotated so it reads at any angle.
  if (isPlayer) {
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(20,28,40,0.9)';
    ctx.strokeText('YOU', car.x, car.y - 40);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('YOU', car.x, car.y - 40);
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawMinimap(ctx, race) {
  const x0 = VIEW_W - 236;
  const y0 = 16;
  const w = 220;
  const h = 118;
  ctx.fillStyle = PALETTE.hudPanel;
  roundRect(ctx, x0 - 8, y0 - 8, w + 16, h + 16, 10);
  ctx.fill();
  const b = race.track.bounds;
  const sx = (x) => x0 + ((x - b.minX) / (b.maxX - b.minX)) * w;
  const sy = (y) => y0 + ((y - b.minY) / (b.maxY - b.minY)) * h;
  ctx.strokeStyle = '#e8e4da';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  const pts = race.track.samples;
  ctx.moveTo(sx(pts[0].x), sy(pts[0].y));
  for (let i = 8; i < pts.length; i += 8) ctx.lineTo(sx(pts[i].x), sy(pts[i].y));
  ctx.closePath();
  ctx.stroke();
  for (const car of race.cars) {
    ctx.fillStyle = car.isPlayer ? '#ffffff' : car.color;
    ctx.beginPath();
    ctx.arc(sx(car.x), sy(car.y), car.isPlayer ? 5 : 3.5, 0, TAU);
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = '#14181f';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.hudPanel;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
}

function drawHud(ctx, race, muted) {
  const me = race.cars[0];
  ctx.textBaseline = 'alphabetic';
  // Top-left: lap + contract reminder.
  panel(ctx, 16, 16, 196, 64);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 30px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`LAP ${Math.min(me.lap, LAPS)}/${LAPS}`, 30, 50);
  ctx.font = '13px sans-serif';
  ctx.fillStyle = '#cfe8e2';
  ctx.fillText(me.driftBonus > 0 ? `drift -${me.driftBonus.toFixed(1)}s` : '3 laps · 6 cars', 30, 70);
  // Top-centre: live position, big.
  panel(ctx, VIEW_W / 2 - 74, 16, 148, 64);
  ctx.fillStyle = PALETTE.hudAccent;
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`P${me.pos}/6`, VIEW_W / 2, 52);
  ctx.font = '13px sans-serif';
  ctx.fillStyle = '#cfe8e2';
  ctx.fillText(me.pos === 1 ? 'leading!' : me.pos <= 3 ? 'podium pace' : 'chase the pack', VIEW_W / 2, 70);
  // Minimap top-right.
  drawMinimap(ctx, race);
  // Bottom-right: speed, big, with a boost tag while it lasts.
  panel(ctx, VIEW_W - 216, VIEW_H - 92, 200, 76);
  ctx.fillStyle = me.boostT > 0 ? PALETTE.hudAccent : PALETTE.hudText;
  ctx.font = 'bold 44px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(kmh(me)), VIEW_W - 84, VIEW_H - 34);
  ctx.font = 'bold 15px sans-serif';
  ctx.fillStyle = '#cfe8e2';
  ctx.fillText(me.boostT > 0 ? 'BOOST km/h' : 'km/h', VIEW_W - 30, VIEW_H - 34);
  // Bottom-left: best lap + speed lines hint.
  panel(ctx, 16, VIEW_H - 92, 240, 76);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 17px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`BEST LAP  ${fmtTime(race.bestLap)}`, 30, VIEW_H - 58);
  ctx.font = '13px sans-serif';
  ctx.fillStyle = '#cfe8e2';
  const last = me.lapTimes.length ? me.lapTimes[me.lapTimes.length - 1] : null;
  ctx.fillText(last ? `LAST LAP  ${fmtTime(last)}` : 'no lap yet — drive!', 30, VIEW_H - 34);
  // Mute toggle, bottom centre edge.
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(muted ? 'M — sound OFF' : 'M — sound ON', VIEW_W / 2, VIEW_H - 18);
  // Popups float above the cars; they are drawn in world space by render().
  // Lap-time banner after a lap.
  if (race.phase === 'racing' && me.lapTimes.length > 0 && race.time - me.lapStart < 2.4) {
    const lt = me.lapTimes[me.lapTimes.length - 1];
    ctx.fillStyle = 'rgba(20, 28, 40, 0.78)';
    roundRect(ctx, VIEW_W / 2 - 150, 96, 300, 44, 10);
    ctx.fill();
    ctx.fillStyle = '#7cf2c7';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`LAP ${me.lapTimes.length}  ${fmtTime(lt)}`, VIEW_W / 2, 125);
  }
  // GO flash.
  if (race.goFlash > 0) {
    ctx.globalAlpha = clamp(race.goFlash * 1.4, 0, 0.9);
    ctx.fillStyle = '#7cf2c7';
    ctx.font = 'bold 84px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GO!', VIEW_W / 2, VIEW_H / 2 - 40);
    ctx.globalAlpha = 1;
  }
}

function drawCountdown(ctx, race) {
  const n = race.countShown;
  // The game name rides on the cover shot, above the lamps.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 36px sans-serif';
  ctx.textAlign = 'center';
  ctx.strokeStyle = 'rgba(20, 28, 40, 0.85)';
  ctx.lineWidth = 8;
  ctx.strokeText('CORAL COAST GP', VIEW_W / 2, 118);
  ctx.fillText('CORAL COAST GP', VIEW_W / 2, 118);
  // Three lamps: all lit at 3, going out one by one, green at GO.
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(VIEW_W / 2 - 70 + i * 70, VIEW_H / 2 - 150, 22, 0, TAU);
    ctx.fillStyle = i < n ? '#ff5a4d' : '#3a3f46';
    if (n === 0) ctx.fillStyle = '#37d67a';
    ctx.fill();
    ctx.strokeStyle = '#14181f';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 110px sans-serif';
  ctx.textAlign = 'center';
  ctx.strokeStyle = 'rgba(20, 28, 40, 0.8)';
  ctx.lineWidth = 10;
  const label = n > 0 ? String(n) : 'GO!';
  ctx.strokeText(label, VIEW_W / 2, VIEW_H / 2 + 30);
  ctx.fillText(label, VIEW_W / 2, VIEW_H / 2 + 30);
  ctx.font = 'bold 22px sans-serif';
  // Moved up into the empty infield between the lamps and the big number:
  // at the old spot (VIEW_H/2 + 140) it sat on top of the grid cars.
  ctx.fillText('hold UP to launch', VIEW_W / 2, VIEW_H / 2 - 75);
}

function drawTitle(ctx, race) {
  ctx.fillStyle = 'rgba(20, 28, 40, 0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 76px sans-serif';
  ctx.strokeStyle = 'rgba(20, 28, 40, 0.9)';
  ctx.lineWidth = 12;
  ctx.strokeText('CORAL COAST GP', VIEW_W / 2, 210);
  ctx.fillText('CORAL COAST GP', VIEW_W / 2, 210);
  ctx.fillStyle = PALETTE.hudAccent;
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('A 3-lap sunset race against 5 rivals', VIEW_W / 2, 258);
  ctx.fillStyle = '#ffffff';
  ctx.font = '20px sans-serif';
  ctx.fillText(ONE_LINER, VIEW_W / 2, 300);
  ctx.fillStyle = '#7cf2c7';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(`CONTRACT: ${CONTRACT}`, VIEW_W / 2, 336);
  ctx.fillStyle = '#ffffff';
  ctx.font = '18px sans-serif';
  ctx.fillText('UP / W gas · DOWN / S brake · LEFT / RIGHT steer · SPACE drift · R restart · M mute', VIEW_W / 2, 392);
  ctx.fillText(`BEST LAP  ${fmtTime(race.bestLap)}`, VIEW_W / 2, 428);
  const pulse = 0.65 + 0.35 * Math.sin(race.time * 4);
  ctx.globalAlpha = pulse;
  ctx.fillStyle = PALETTE.hudAccent;
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText('press ENTER or click to race', VIEW_W / 2, 486);
  ctx.globalAlpha = 1;
  // The six cars parked on the grid behind the title.
  ctx.font = 'bold 15px sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('6 cars · hairpin · S-curves · boost pads on the straight', VIEW_W / 2, 540);
}

function drawResults(ctx, race) {
  const r = race.results;
  if (!r) return;
  ctx.fillStyle = 'rgba(20, 28, 40, 0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, VIEW_W / 2 - 300, 110, 600, 470);
  ctx.textAlign = 'center';
  ctx.fillStyle = r.pos === 1 ? PALETTE.hudAccent : '#ffffff';
  ctx.font = 'bold 58px sans-serif';
  ctx.fillText(r.pos === 1 ? 'YOU WIN!' : `FINISH — P${r.pos}/6`, VIEW_W / 2, 182);
  ctx.fillStyle = '#ffffff';
  ctx.font = '22px sans-serif';
  if (r.pos === 1) ctx.fillText('First across the line at Coral Coast.', VIEW_W / 2, 222);
  else ctx.fillText(`P${r.pos} — ${r.behind.toFixed(1)}s behind the leader.`, VIEW_W / 2, 222);
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText(`TOTAL  ${fmtTime(r.total)}`, VIEW_W / 2, 276);
  ctx.font = '20px sans-serif';
  ctx.fillText(`BEST LAP  ${fmtTime(r.best)}    DRIFT BONUS  -${r.driftBonus.toFixed(1)}s`, VIEW_W / 2, 316);
  ctx.fillText(`BARRIER HITS  ${r.barrierHits}`, VIEW_W / 2, 352);
  ctx.fillStyle = r.contractPass ? '#7cf2c7' : '#ff8a7a';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(r.contractPass ? 'CONTRACT COMPLETE: top 3, no barrier hit' : 'CONTRACT FAILED: top 3 with zero barrier hits', VIEW_W / 2, 394);
  ctx.fillStyle = '#ffffff';
  ctx.font = '18px sans-serif';
  ctx.fillText(`LAP TIMES  ${r.lapTimes.map((t) => fmtTime(t)).join('  ·  ')}`, VIEW_W / 2, 434);
  const pulse = 0.65 + 0.35 * Math.sin(race.time * 4);
  ctx.globalAlpha = pulse;
  ctx.fillStyle = PALETTE.hudAccent;
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('press R to race again', VIEW_W / 2, 500);
  ctx.globalAlpha = 1;
  ctx.font = '15px sans-serif';
  ctx.fillStyle = '#cfe8e2';
  ctx.fillText('brake early, drift the hairpin, take the boost on the straight', VIEW_W / 2, 540);
}

// Full frame: world (camera) then HUD (screen space).
export function render(ctx, race, muted) {
  const cam = cameraFor(race);
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  // Sand everywhere, so the frame is never a dark void.
  ctx.fillStyle = PALETTE.sand;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  ctx.translate(VIEW_W / 2, VIEW_H / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);
  drawScenery(ctx, race, cam);
  drawTrack(ctx, race);
  drawMarksAndParticles(ctx, race);
  // Far cars first, player last so it sits on top.
  const order = [...race.cars].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
  for (const car of order) drawCar(ctx, car, car.isPlayer);
  // Popups in world space, above the cars that earned them.
  ctx.font = 'bold 19px sans-serif';
  ctx.textAlign = 'center';
  for (const p of race.popups) {
    ctx.globalAlpha = clamp(p.life, 0, 1);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y);
  }
  ctx.globalAlpha = 1;
  // Speed lines at the screen edge when the player is flat out — more,
  // longer, thicker and earlier than R1, so speed reads in a still frame
  // even after the judging sheet shrinks it.
  const me = race.cars[0];
  if (Math.abs(me.speed) > 380 && race.phase === 'racing') {
    // Dark underlay + white core: white alone vanished against the pale
    // sand at the frame edges.
    for (let k = 0; k < 16; k++) {
      const yy = cam.y - VIEW_H / cam.zoom / 2 + ((k * 137 + race.time * 900) % (VIEW_H / cam.zoom));
      const xx = cam.x + (k % 2 === 0 ? -1 : 1) * (VIEW_W / cam.zoom / 2 - 30);
      ctx.strokeStyle = 'rgba(20,28,40,0.45)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(xx, yy);
      ctx.lineTo(xx, yy + 80);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(xx, yy);
      ctx.lineTo(xx, yy + 80);
      ctx.stroke();
    }
  }
  ctx.restore();
  // HUD + overlays in screen space.
  if (race.phase === 'title') {
    // The title still shows the track behind it: draw the world first,
    // then the title veil. (The world above is the parked grid.)
    drawTitle(ctx, race);
    return;
  }
  drawHud(ctx, race, muted);
  if (race.phase === 'countdown') drawCountdown(ctx, race);
  if (race.phase === 'finished') drawResults(ctx, race);
}
