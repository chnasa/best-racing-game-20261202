// Entry point for CORAL COAST GP: fixed-timestep loop, state machine,
// audio wiring, diagnostics + test hooks, and the seeded screenshot mode
// (?shot=1..4&seed=...). No network, no wall-clock randomness in the sim.

import { VIEW_W, VIEW_H, SEED } from './config.js';
import { createRace, update, startCountdown, resetRace, DT, kmh } from './race.js';
import { render } from './render.js';
import { createInput, attachPointer } from './input.js';
import { createAudio } from './audio.js';
import { applyShot } from './shots.js';
import { placeCar } from './shots.js';

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed')) || SEED;
const shot = Number(params.get('shot')) || 0;

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');

const race = createRace(seed);
const input = createInput();
attachPointer(canvas, input);
const audio = createAudio();
let muted = false;
let frame = 0;

if (shot >= 1 && shot <= 4) {
  applyShot(race, shot);
}

// Test hooks for the playtest bot: seed the race, jump to a named state,
// read the live state. The bot drives through real input, never by
// calling race internals directly.
window.__GAME_TEST_HOOKS__ = {
  seed(s) {
    const fresh = createRace(s);
    Object.keys(fresh).forEach((k) => {
      race[k] = fresh[k];
    });
    startCountdown(race);
  },
  setState(name) {
    const track = race.track;
    if (name === 'grid') {
      resetRace(race);
    } else if (name === 'racing') {
      resetRace(race);
      race.phase = 'racing';
      race.time = 0;
      for (const car of race.cars) car.lapStart = 0;
    } else if (name === 'nearFinish') {
      resetRace(race);
      race.phase = 'racing';
      race.time = 62.0;
      const me = race.cars[0];
      me.lapTimes = [21.34, 20.91];
      me.driftBonus = 0.6;
      placeCar(race, me, track.samples.length - 120, 3, 480, 0);
      me.lapStart = 41.5;
      me.lastCheckpoint = 3;
      placeCar(race, race.cars[1], track.samples.length - 400, 3, 460, 20);
    } else if (name === 'hairpin') {
      resetRace(race);
      race.phase = 'racing';
      race.time = 40;
      const apex = track.samples.reduce((bi, s, i) => (Math.abs(s.curv) > Math.abs(track.samples[bi].curv) ? i : bi), 0);
      placeCar(race, race.cars[0], apex - 120, 2, 320, 0);
    }
  },
  getState() {
    const me = race.cars[0];
    return {
      phase: race.phase,
      lap: me.lap,
      pos: me.pos,
      speedKmh: kmh(me),
      progress: me.progress,
      finished: race.phase === 'finished',
      time: race.time,
    };
  },
};

function diagnostics() {
  const me = race.cars[0];
  return {
    frame,
    shot,
    seed,
    phase: race.phase,
    lap: me.lap,
    pos: me.pos,
    speedKmh: kmh(me),
    progress: Math.round(me.progress),
    finished: race.phase === 'finished',
    particles: race.particles.length,
    marks: race.marks.length,
    barrierHits: me.barrierHits,
    angle: me.angle,
    trackAngle: race.track.samples[me.sample].angle,
    lateral: Math.round(me.lateral),
  };
}

function step() {
  frame++;
  if (!race.frozen) {
    if (input.consume('pressedM')) {
      muted = !muted;
      audio.setMuted(muted);
    }
    if (input.consume('pressedR') && race.phase !== 'title') {
      resetRace(race);
    }
    if (race.phase === 'title' && (input.consume('pressedEnter') || input.consume('clicked'))) {
      audio.resume();
      startCountdown(race);
    } else {
      input.consume('pressedEnter');
      input.consume('clicked');
    }
    if (race.phase === 'racing' || race.phase === 'countdown') audio.resume();
    update(race, input.keys, DT);
    // Drain one frame of sound events.
    for (const ev of race.events) audio.playEvent(ev);
    race.events.length = 0;
    const me = race.cars[0];
    audio.engine(kmh(me), me.drift, race.phase === 'racing');
  }
  render(ctx, race, muted);
  window.__GAME_DIAGNOSTICS__ = diagnostics();
}

let last = performance.now();
let acc = 0;
function loop(now) {
  const elapsed = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (race.frozen) {
    step();
  } else {
    acc += elapsed;
    let steps = 0;
    while (acc >= DT && steps < 5) {
      step();
      acc -= DT;
      steps++;
    }
    if (steps === 5) acc = 0;
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
window.__GAME_DIAGNOSTICS__ = diagnostics();
