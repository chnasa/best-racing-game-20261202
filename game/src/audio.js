// Procedural WebAudio sound for CORAL COAST GP: engine hum that rises
// with speed, skid noise, boost whoosh, crash thud, lap blip, finish
// fanfare. No audio files, nothing downloaded. Silent until the first
// user gesture creates the context.

export function createAudio() {
  const audio = {
    ctx: null,
    master: null,
    engineOsc: null,
    engineOsc2: null,
    engineGain: null,
    skidSrc: null,
    skidGain: null,
    muted: false,
    ensure() {
      if (audio.ctx || typeof window === 'undefined') return;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        audio.ctx = new AC();
        audio.master = audio.ctx.createGain();
        audio.master.gain.value = audio.muted ? 0 : 0.5;
        audio.master.connect(audio.ctx.destination);
        // Engine: two detuned saws through a lowpass, pitch follows speed.
        audio.engineOsc = audio.ctx.createOscillator();
        audio.engineOsc.type = 'sawtooth';
        audio.engineOsc2 = audio.ctx.createOscillator();
        audio.engineOsc2.type = 'square';
        const filter = audio.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 900;
        audio.engineGain = audio.ctx.createGain();
        audio.engineGain.gain.value = 0;
        audio.engineOsc.connect(filter);
        audio.engineOsc2.connect(filter);
        filter.connect(audio.engineGain);
        audio.engineGain.connect(audio.master);
        audio.engineOsc.start();
        audio.engineOsc2.start();
        // Skid: looped noise through a bandpass, gain follows drifting.
        const len = audio.ctx.sampleRate;
        const buf = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        audio.skidSrc = audio.ctx.createBufferSource();
        audio.skidSrc.buffer = buf;
        audio.skidSrc.loop = true;
        const bp = audio.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1100;
        bp.Q.value = 0.8;
        audio.skidGain = audio.ctx.createGain();
        audio.skidGain.gain.value = 0;
        audio.skidSrc.connect(bp);
        bp.connect(audio.skidGain);
        audio.skidGain.connect(audio.master);
        audio.skidSrc.start();
      } catch {
        audio.ctx = null;
      }
    },
    resume() {
      audio.ensure();
      if (audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume().catch(() => {});
    },
    setMuted(m) {
      audio.muted = m;
      if (audio.master && audio.ctx) audio.master.gain.setTargetAtTime(m ? 0 : 0.5, audio.ctx.currentTime, 0.05);
    },
    // Called every frame with the player's speed and drift state.
    engine(speedKmh, drifting, racing) {
      if (!audio.ctx) return;
      const t = audio.ctx.currentTime;
      const f = 55 + speedKmh * 0.9;
      audio.engineOsc.frequency.setTargetAtTime(f, t, 0.06);
      audio.engineOsc2.frequency.setTargetAtTime(f * 1.5 + 3, t, 0.06);
      audio.engineGain.gain.setTargetAtTime(racing ? 0.05 + Math.min(0.09, speedKmh / 2400) : 0, t, 0.1);
      audio.skidGain.gain.setTargetAtTime(drifting ? 0.12 : 0, t, 0.05);
    },
    blip(freq, dur, type = 'sine', vol = 0.18) {
      if (!audio.ctx) return;
      const t = audio.ctx.currentTime;
      const o = audio.ctx.createOscillator();
      const g = audio.ctx.createGain();
      o.type = type;
      o.frequency.value = freq;
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g);
      g.connect(audio.master);
      o.start(t);
      o.stop(t + dur);
    },
    noiseBurst(dur, vol, freq = 800) {
      if (!audio.ctx) return;
      const t = audio.ctx.currentTime;
      const len = Math.floor(audio.ctx.sampleRate * dur);
      const buf = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = audio.ctx.createBufferSource();
      src.buffer = buf;
      const f = audio.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = freq;
      const g = audio.ctx.createGain();
      g.gain.value = vol;
      src.connect(f);
      f.connect(g);
      g.connect(audio.master);
      src.start(t);
    },
    // Named race events from race.js, drained once per frame.
    playEvent(name) {
      if (!audio.ctx) return;
      switch (name) {
        case 'count':
          audio.blip(440, 0.12, 'square', 0.12);
          break;
        case 'go':
          audio.blip(880, 0.3, 'square', 0.2);
          break;
        case 'crash':
          audio.noiseBurst(0.25, 0.5, 500);
          break;
        case 'bump':
          audio.noiseBurst(0.08, 0.2, 900);
          break;
        case 'boost':
          audio.noiseBurst(0.5, 0.25, 2400);
          audio.blip(220, 0.4, 'sawtooth', 0.1);
          break;
        case 'skid':
          break; // skid is continuous, handled by engine()
        case 'lap':
          audio.blip(660, 0.1, 'sine', 0.2);
          audio.blip(990, 0.18, 'sine', 0.2);
          break;
        case 'finish':
          [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => audio.blip(f, 0.25, 'triangle', 0.22), i * 130));
          break;
        default:
          break;
      }
    },
  };
  return audio;
}
