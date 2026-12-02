// Logic tests for CORAL COAST GP (node --test). The race is pure logic:
// every test drives it with fixed inputs and a fixed seed, no browser.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createRace,
  update,
  startCountdown,
  driveAutopilot,
  DT,
  fmtTime,
} from '../game/src/race.js';
import { buildTrack, nearestSample, cornerSpeed } from '../game/src/track.js';
import { placeCar, hairpinApex } from '../game/src/shots.js';

function racingRace(seed = 20261203) {
  const race = createRace(seed);
  startCountdown(race);
  // Fast-forward the countdown with no input.
  for (let i = 0; i < 240; i++) update(race, {}, DT);
  assert.equal(race.phase, 'racing');
  return race;
}

// Drive the player with the same autopilot the rivals use, so the test
// proves the track is finishable with the steering the game itself does.
function autopilotInput(race) {
  const ctl = driveAutopilot(race, race.cars[0], DT);
  return { steer: ctl.steer, up: ctl.throttle === 1, down: ctl.brake === 1, drift: false };
}

test('track: 2600 samples, closed loop, start line is sample 0', () => {
  const track = buildTrack(20261203);
  assert.equal(track.samples.length, 2600);
  assert.ok(track.length > 5000, `track length ${track.length}`);
  const first = track.samples[0];
  const last = track.samples[2599];
  assert.ok(Math.hypot(first.x - last.x, first.y - last.y) < 30);
  assert.ok(track.corners.length >= 3, `corners: ${track.corners.length}`);
  assert.equal(track.pads.length, 3);
  assert.equal(track.grid.length, 6);
});

test('track: corner speed is much lower at the hairpin than on a straight', () => {
  const track = buildTrack(20261203);
  const apex = hairpinApex(track);
  const hairpin = cornerSpeed(track, apex, 540);
  const straight = cornerSpeed(track, 100, 540);
  assert.ok(hairpin < 380, `hairpin speed ${hairpin}`);
  assert.equal(straight, 540);
});

test('countdown locks the cars until GO', () => {
  const race = createRace();
  startCountdown(race);
  const x0 = race.cars[0].x;
  for (let i = 0; i < 120; i++) update(race, { up: true }, DT);
  assert.equal(race.phase, 'countdown');
  assert.equal(race.cars[0].x, x0);
  assert.equal(race.cars[0].speed, 0);
  for (let i = 0; i < 120; i++) update(race, { up: true }, DT);
  assert.equal(race.phase, 'racing');
});

test('autopilot completes a lap and records a lap time', () => {
  const race = racingRace();
  let ticks = 0;
  while (race.cars[0].lap < 2 && ticks < 60 * 150) {
    update(race, autopilotInput(race), DT);
    ticks++;
  }
  assert.equal(race.cars[0].lap, 2, `no lap after ${ticks} ticks`);
  assert.equal(race.cars[0].lapTimes.length, 1);
  assert.ok(race.cars[0].lapTimes[0] > 5 && race.cars[0].lapTimes[0] < 150);
  assert.ok(race.bestLap !== null, 'best lap recorded');
});

test('positions rank cars by progress', () => {
  const race = racingRace();
  placeCar(race, race.cars[0], 500, 1, 300, 0);
  placeCar(race, race.cars[1], 900, 1, 300, 0);
  placeCar(race, race.cars[2], 200, 1, 300, 0);
  placeCar(race, race.cars[3], 100, 1, 300, 0);
  placeCar(race, race.cars[4], 50, 1, 300, 0);
  placeCar(race, race.cars[5], 10, 1, 300, 0);
  update(race, { up: true }, DT);
  assert.equal(race.cars[1].pos, 1);
  assert.equal(race.cars[0].pos, 2);
  assert.equal(race.cars[2].pos, 3);
});

test('barrier hit: speed is cut and the hit is counted', () => {
  const race = racingRace();
  const me = race.cars[0];
  placeCar(race, me, 300, 1, 420, 0);
  // Shove the car past the barrier line, then let one step run.
  const s = race.track.samples[300];
  const nx = Math.cos(s.angle + Math.PI / 2);
  const ny = Math.sin(s.angle + Math.PI / 2);
  me.x = s.x + nx * 110;
  me.y = s.y + ny * 110;
  me.vx = Math.cos(s.angle) * 420;
  me.vy = Math.sin(s.angle) * 420;
  update(race, { up: true }, DT);
  assert.equal(me.barrierHits, 1);
  assert.ok(me.speed < 420, `speed after hit ${me.speed}`);
  assert.ok(Math.abs(me.lateral) <= 64 + 26 + 1, `lateral ${me.lateral}`);
});

test('drift: steering + brake at speed slides the car and leaves marks', () => {
  const race = racingRace();
  const me = race.cars[0];
  placeCar(race, me, 300, 1, 340, 0);
  for (let i = 0; i < 90; i++) {
    update(race, { up: true, right: true, drift: true }, DT);
  }
  assert.ok(me.drift || race.marks.length > 0, `drift=${me.drift} marks=${race.marks.length}`);
  assert.ok(race.marks.length > 0, 'tyre marks spawned while drifting');
  assert.ok(me.driftTime > 0, `driftTime ${me.driftTime}`);
});

test('boost pad: crossing it fires the boost and raises speed', () => {
  const race = racingRace();
  const me = race.cars[0];
  const pad = race.track.pads[0];
  placeCar(race, me, pad.start - 4, 1, 400, 0);
  for (let i = 0; i < 12 && me.boostT <= 0; i++) update(race, { up: true }, DT);
  assert.ok(me.boostT > 0, `boostT ${me.boostT}`);
  assert.ok(me.speed > 400, `speed ${me.speed}`);
});

test('off-track sand slows the car', () => {
  const race = racingRace();
  const me = race.cars[0];
  placeCar(race, me, 300, 1, 300, 0);
  const s = race.track.samples[300];
  const nx = Math.cos(s.angle + Math.PI / 2);
  const ny = Math.sin(s.angle + Math.PI / 2);
  me.x = s.x + nx * 80; // sand, before the barrier
  me.y = s.y + ny * 80;
  me.vx = Math.cos(s.angle) * 300;
  me.vy = Math.sin(s.angle) * 300;
  const before = me.speed;
  for (let i = 0; i < 30; i++) update(race, { up: false }, DT);
  assert.ok(me.speed < before, `sand should scrub speed: ${before} -> ${me.speed}`);
});

test('determinism: same seed + same inputs = identical car states', () => {
  const run = () => {
    const race = racingRace();
    for (let i = 0; i < 600; i++) update(race, autopilotInput(race), DT);
    return JSON.stringify(race.cars.map((c) => [c.x, c.y, c.angle, c.speed, c.sample, c.lap]));
  };
  assert.equal(run(), run());
});

test('full race: autopilot finishes 3 laps and produces results', () => {
  const race = racingRace();
  let ticks = 0;
  while (race.phase !== 'finished' && ticks < 60 * 300) {
    update(race, autopilotInput(race), DT);
    ticks++;
  }
  assert.equal(race.phase, 'finished', `not finished after ${ticks} ticks`);
  assert.ok(race.results, 'results exist');
  assert.equal(race.results.lapTimes.length, 3);
  assert.ok(race.results.total > 0);
  assert.ok(typeof race.results.contractPass === 'boolean');
  assert.ok(fmtTime(race.results.total).includes(':'));
});

test('nearest sample follows the car around the loop', () => {
  const track = buildTrack(20261203);
  const s = track.samples[1200];
  const near = nearestSample(track, s.x + 5, s.y - 3, 1150);
  assert.ok(Math.abs(near.index - 1200) < 10, `index ${near.index}`);
  assert.ok(near.dist < 10);
});
