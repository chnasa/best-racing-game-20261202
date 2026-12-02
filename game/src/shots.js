// Screenshot scenes for CORAL COAST GP. Each shot is produced by the real
// simulation: cars are placed on the track from its geometry, then the
// race runs forward a fixed number of ticks with scripted inputs, so tyre
// marks, smoke, boost, and positions are genuine play, not a posed still.
// A fixed seed + fixed tick count makes every shot byte-identical on repeat.

import { DT, update, startCountdown, resetRace, driveAutopilot } from './race.js';

// Put one car on the track at a sample index, with a speed and a lap.
export function placeCar(race, car, sampleIdx, lap, speed, lateral = 0) {
  const track = race.track;
  const n = track.samples.length;
  const s = track.samples[((sampleIdx % n) + n) % n];
  const nx = Math.cos(s.angle + Math.PI / 2);
  const ny = Math.sin(s.angle + Math.PI / 2);
  car.x = s.x + nx * lateral;
  car.y = s.y + ny * lateral;
  car.angle = s.angle;
  car.vx = Math.cos(s.angle) * speed;
  car.vy = Math.sin(s.angle) * speed;
  car.speed = speed;
  car.sample = ((sampleIdx % n) + n) % n;
  car.lateral = lateral;
  car.lap = lap;
  car.lastCheckpoint = 2;
  car.progress = (lap - 1) * track.length + s.dist;
}

// The hairpin apex: the sharpest left/right bend on the loop.
export function hairpinApex(track) {
  let best = 0;
  let peak = 0;
  for (let i = 0; i < track.samples.length; i++) {
    const c = Math.abs(track.samples[i].curv);
    if (c > peak) {
      peak = c;
      best = i;
    }
  }
  return best;
}

// Run the race forward N ticks with a scripted player input. AI rivals
// drive themselves through the same update the live game uses.
function runTicks(race, input, ticks) {
  for (let i = 0; i < ticks; i++) update(race, input, DT);
}

// Run the race forward with the player driven by the same autopilot the
// rivals use — the shot stays a real simulation, with steering the game
// itself produces, instead of a throttle-only run into the nearest wall.
function runAutopilot(race, ticks) {
  for (let i = 0; i < ticks; i++) {
    const ctl = driveAutopilot(race, race.cars[0], DT);
    update(race, { steer: ctl.steer, up: ctl.throttle === 1, down: ctl.brake === 1, drift: false }, DT);
  }
}

function skipCountdown(race, time = 0) {
  race.phase = 'racing';
  race.time = time;
  for (const car of race.cars) car.lapStart = time;
}

export function applyShot(race, n) {
  resetRace(race);
  const track = race.track;
  const nSamples = track.samples.length;
  if (n === 1) {
    // 1-start: the grid, countdown on 3, LAP 1/3, speed 0.
    race.countdown = 3.4;
    race.countShown = 3;
    race.frozen = true;
    return;
  }
  if (n === 2) {
    // 2-race: lap 2, the hairpin, the player drifting with tyre marks and
    // smoke, two rivals ahead on the road.
    const apex = hairpinApex(track);
    const dir = Math.sign(track.samples[apex].curv) || 1;
    skipCountdown(race, 41.5);
    const me = race.cars[0];
    placeCar(race, me, apex - 130, 2, 320, -18);
    me.lapTimes = [21.34];
    placeCar(race, race.cars[1], apex + 55, 2, 300, 12);
    placeCar(race, race.cars[2], apex + 150, 2, 295, -22);
    placeCar(race, race.cars[3], apex - 210, 2, 310, 20);
    placeCar(race, race.cars[4], apex - 320, 2, 315, -8);
    placeCar(race, race.cars[5], apex - 430, 2, 305, 26);
    const steer = dir > 0 ? { left: false, right: true } : { left: true, right: false };
    const counter = dir > 0 ? { left: true, right: false } : { left: false, right: true };
    // Drift in for 15 ticks, then catch the slide with counter-steer for
    // 10 — a held drift slides the car into the outside wall.
    runTicks(race, { up: true, down: false, drift: true, ...steer }, 15);
    runTicks(race, { up: true, down: false, drift: false, ...counter }, 10);
    race.frozen = true;
    return;
  }
  if (n === 3) {
    // 3-boost: the long straight, the boost pad firing, an overtake at
    // high speed.
    const pad = track.pads[0];
    skipCountdown(race, 12.0);
    const me = race.cars[0];
    placeCar(race, me, pad.start - 24, 1, 505, 0);
    me.lapTimes = [];
    placeCar(race, race.cars[1], pad.start + 90, 1, 470, 26);
    placeCar(race, race.cars[2], pad.start + 150, 1, 465, -28);
    placeCar(race, race.cars[3], pad.start - 90, 1, 490, -24);
    placeCar(race, race.cars[4], pad.start - 180, 1, 485, 24);
    placeCar(race, race.cars[5], pad.start - 260, 1, 480, 0);
    runTicks(race, { up: true, down: false, left: false, right: false, drift: false }, 42);
    race.frozen = true;
    return;
  }
  // 4-finish: the chequered line, the results panel, "press R".
  skipCountdown(race, 62.0);
  const me = race.cars[0];
  me.lapTimes = [21.34, 20.91];
  me.driftBonus = 0.6;
  placeCar(race, me, nSamples - 46, 3, 490, 6);
  me.lapStart = 41.5;
  me.lastCheckpoint = 3;
  placeCar(race, race.cars[4], nSamples - 12, 3, 495, -24);
  race.cars[4].lapTimes = [21.1, 20.7];
  race.cars[4].lapStart = 41.2;
  race.cars[4].lastCheckpoint = 3;
  placeCar(race, race.cars[1], nSamples - 190, 3, 470, 20);
  placeCar(race, race.cars[2], nSamples - 320, 3, 465, -18);
  placeCar(race, race.cars[3], nSamples - 480, 3, 460, 24);
  placeCar(race, race.cars[5], nSamples - 640, 3, 455, -26);
  let guard = 0;
  while (race.phase !== 'finished' && guard++ < 600) runAutopilot(race, 1);
  race.frozen = true;
}

export const SHOT_NAMES = {
  1: '1-start.jpg',
  2: '2-race.jpg',
  3: '3-boost.jpg',
  4: '4-finish.jpg',
};
