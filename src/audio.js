// Procedural lo-fi music, ambience and sound effects (Web Audio, no files).
const Sound = (() => {
  let ctx = null;
  let master, musicBus, musicGain, musicFilter, sfxBus, ambBus, revIn, delayIn, rainGain, crackleGain;
  let noiseBuf = null;
  let musicOn = true;
  let volume = 0.75;
  let songIndex = 0;
  let step = 0;
  let nextTime = 0;
  let timer = null;
  let lastMel = 0;
  let lastClink = 0;
  let clinkCount = 0;

  const SONGS = [
    {
      title: 'Rainy Window',
      bpm: 70,
      chords: [
        [53, 57, 60, 64],
        [52, 55, 59, 62],
        [50, 53, 57, 60],
        [48, 52, 55, 59],
      ],
      bass: [41, 40, 38, 36],
      scale: [72, 74, 76, 79, 81, 84, 86, 88],
    },
    {
      title: 'Warm Tea',
      bpm: 66,
      chords: [
        [50, 53, 57, 60, 64],
        [55, 59, 64, 65],
        [48, 52, 55, 59, 62],
        [45, 48, 52, 55, 59],
      ],
      bass: [38, 43, 36, 33],
      scale: [69, 72, 74, 76, 79, 81, 84, 86],
    },
    {
      title: 'Lantern Light',
      bpm: 74,
      chords: [
        [51, 55, 58, 62],
        [48, 51, 55, 58],
        [44, 48, 51, 55, 58],
        [46, 50, 53, 55],
      ],
      bass: [39, 36, 32, 34],
      scale: [70, 72, 75, 77, 79, 82, 84, 87],
    },
  ];

  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

  function makeNoise(sec) {
    const len = Math.floor(ctx.sampleRate * sec);
    const b = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  function makePink(sec) {
    const len = Math.floor(ctx.sampleRate * sec);
    const b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856;
        b4 = 0.55 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
        if (Math.random() < 0.00012) d[i] += (Math.random() - 0.5) * 0.9;
      }
    }
    return b;
  }
  function makeCrackle(sec) {
    const len = Math.floor(ctx.sampleRate * sec);
    const b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        let v = (Math.random() * 2 - 1) * 0.012;
        if (Math.random() < 0.0006) v += (Math.random() * 2 - 1) * 0.6;
        d[i] = v;
      }
    }
    return b;
  }
  function makeImpulse(dur, decay) {
    const len = Math.floor(ctx.sampleRate * dur);
    const b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return b;
  }

  function init() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = volume;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 3;
    master.connect(comp);
    comp.connect(ctx.destination);

    musicFilter = ctx.createBiquadFilter();
    musicFilter.type = 'lowpass';
    musicFilter.frequency.value = 3800;
    musicFilter.Q.value = 0.4;
    musicGain = ctx.createGain();
    musicGain.gain.value = musicOn ? 0.62 : 0;
    musicBus = ctx.createGain();
    musicBus.connect(musicFilter);
    musicFilter.connect(musicGain);
    musicGain.connect(master);

    const rev = ctx.createConvolver();
    rev.buffer = makeImpulse(3.0, 2.4);
    revIn = ctx.createGain();
    revIn.gain.value = 1;
    const revOut = ctx.createGain();
    revOut.gain.value = 0.32;
    revIn.connect(rev);
    rev.connect(revOut);
    revOut.connect(musicFilter);

    const delay = ctx.createDelay(2);
    delay.delayTime.value = 0.43;
    const fb = ctx.createGain();
    fb.gain.value = 0.33;
    const dlp = ctx.createBiquadFilter();
    dlp.type = 'lowpass';
    dlp.frequency.value = 2000;
    delayIn = ctx.createGain();
    delayIn.connect(delay);
    delay.connect(dlp);
    dlp.connect(fb);
    fb.connect(delay);
    const dOut = ctx.createGain();
    dOut.gain.value = 0.45;
    dlp.connect(dOut);
    dOut.connect(musicFilter);

    sfxBus = ctx.createGain();
    sfxBus.gain.value = 0.8;
    sfxBus.connect(master);
    const sfxRev = ctx.createGain();
    sfxRev.gain.value = 0.12;
    sfxBus.connect(sfxRev);
    sfxRev.connect(revIn);

    ambBus = ctx.createGain();
    ambBus.gain.value = 0.55;
    ambBus.connect(master);

    noiseBuf = makeNoise(2);

    // Record-player crackle and rain ambience are permanently off: the music is clean,
    // the rain is purely visual. crackleGain and rainGain stay silent so toggleMusic and
    // setRain are no-ops below.
    crackleGain = ctx.createGain();
    crackleGain.gain.value = 0;
    crackleGain.connect(ambBus);
    rainGain = ctx.createGain();
    rainGain.gain.value = 0;
    rainGain.connect(ambBus);

    nextTime = ctx.currentTime + 0.2;
    step = 0;
    timer = setInterval(schedule, 25);
  }

  // ---------- instruments ----------
  function ePiano(t, midi, vel, dur) {
    const f = mtof(midi);
    const car = ctx.createOscillator();
    car.type = 'sine';
    car.frequency.value = f;
    const mod = ctx.createOscillator();
    mod.type = 'sine';
    mod.frequency.value = f;
    const mg = ctx.createGain();
    mg.gain.setValueAtTime(f * 1.6 * vel, t);
    mg.gain.exponentialRampToValueAtTime(f * 0.08 + 0.01, t + 0.7);
    mod.connect(mg);
    mg.connect(car.frequency);
    const g = ctx.createGain();
    const peak = 0.075 * vel;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.012);
    g.gain.exponentialRampToValueAtTime(peak * 0.35, t + 0.6);
    g.gain.setTargetAtTime(0.0001, t + dur, 0.3);
    const pan = ctx.createStereoPanner();
    pan.pan.value = (Math.random() - 0.5) * 0.5;
    car.connect(g);
    g.connect(pan);
    pan.connect(musicBus);
    pan.connect(revIn);
    car.start(t);
    mod.start(t);
    car.stop(t + dur + 2);
    mod.stop(t + dur + 2);
  }
  function pad(t, midi, dur) {
    const f = mtof(midi);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(400, t);
    lp.frequency.linearRampToValueAtTime(900, t + dur * 0.5);
    lp.frequency.linearRampToValueAtTime(450, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.012, t + 1.2);
    g.gain.setValueAtTime(0.012, t + dur - 0.6);
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.8);
    for (const det of [-7, 7]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.detune.value = det;
      o.connect(lp);
      o.start(t);
      o.stop(t + dur + 1);
    }
    lp.connect(g);
    g.connect(musicBus);
    g.connect(revIn);
  }
  function bass(t, midi, dur) {
    const f = mtof(midi);
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = f;
    const o2 = ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.value = f;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 380;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.16, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.07, t + 0.4);
    g.gain.setTargetAtTime(0.0001, t + dur, 0.12);
    o.connect(lp);
    o2.connect(lp);
    lp.connect(g);
    g.connect(musicBus);
    o.start(t);
    o2.start(t);
    o.stop(t + dur + 1);
    o2.stop(t + dur + 1);
  }
  function bell(t, midi, vel, toBus = musicBus, fx = true) {
    const f = mtof(midi);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.06 * vel, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
    for (const [m, a] of [[1, 1], [2, 0.25], [3.01, 0.08]]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f * m;
      const og = ctx.createGain();
      og.gain.value = a;
      o.connect(og);
      og.connect(g);
      o.start(t);
      o.stop(t + 1.8);
    }
    g.connect(toBus);
    if (fx) {
      g.connect(delayIn);
      g.connect(revIn);
    }
  }
  function kick(t, vel) {
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(115, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.34 * vel, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
    o.connect(g);
    g.connect(musicBus);
    o.start(t);
    o.stop(t + 0.4);
  }
  function noiseHit(t, type, freq, q, gain, dur, bus) {
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f);
    f.connect(g);
    g.connect(bus);
    s.start(t, Math.random() * 1.5);
    s.stop(t + dur + 0.05);
    return { f, g };
  }

  // ---------- sequencer ----------
  function schedule() {
    if (!ctx) return;
    const song = SONGS[songIndex];
    const eighth = 60 / song.bpm / 2;
    while (nextTime < ctx.currentTime + 0.15) {
      if (musicOn) playStep(step, nextTime + (step % 2 === 1 ? eighth * 0.16 : 0), song, eighth);
      nextTime += eighth;
      step++;
    }
  }
  function playStep(s, t, song, eighth) {
    const barIdx = Math.floor(s / 8);
    const pos = s % 8;
    const ci = barIdx % song.chords.length;
    const chord = song.chords[ci];
    const section = barIdx % 16;
    const drums = barIdx >= 2 && section < 14;
    const beat = eighth * 2;
    if (pos === 0) {
      chord.forEach((n, i) => ePiano(t + i * 0.018, n, 0.75, beat * 2.6));
      chord.slice(0, 3).forEach((n) => pad(t, n, beat * 4));
      bass(t, song.bass[ci], beat * 1.4);
    }
    if (pos === 3 && Math.random() < 0.55) chord.slice(-2).forEach((n, i) => ePiano(t + i * 0.02, n + 12, 0.32, beat));
    if (pos === 5 && Math.random() < 0.6) bass(t, song.bass[ci] + (Math.random() < 0.5 ? 7 : 0), beat * 0.9);
    if (pos === 6 && Math.random() < 0.35) chord.slice(1, 3).forEach((n) => ePiano(t, n + 12, 0.28, beat));
    if (drums) {
      if (pos === 0 || (pos === 5 && Math.random() < 0.7) || (pos === 4 && Math.random() < 0.15)) kick(t, pos === 0 ? 1 : 0.7);
      if (pos === 2 || pos === 6) noiseHit(t, 'bandpass', 1800, 0.7, 0.05, 0.22, musicBus);
      if (Math.random() < 0.85) noiseHit(t, 'highpass', 7500, 0.5, pos % 2 === 0 ? 0.018 : 0.011, 0.05, musicBus);
    }
    const melodyOn = barIdx >= 4 && section % 8 < 6;
    if (melodyOn && Math.random() < (pos % 2 === 0 ? 0.32 : 0.14)) {
      const sc = song.scale;
      lastMel = Math.max(0, Math.min(sc.length - 1, lastMel + Math.floor(Math.random() * 5) - 2));
      bell(t, sc[lastMel], 0.55 + Math.random() * 0.3);
    }
  }

  // ---------- sfx ----------
  const now = () => ctx.currentTime;
  const sfx = {
    beep() {
      if (!ctx) return;
      const t = now();
      for (const [dt, f] of [[0, 1760], [0.1, 2350]]) {
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = f;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t + dt);
        g.gain.linearRampToValueAtTime(0.07, t + dt + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.09);
        o.connect(g);
        g.connect(sfxBus);
        o.start(t + dt);
        o.stop(t + dt + 0.12);
      }
    },
    printer(dur = 1.4) {
      if (!ctx) return;
      const t = now();
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = 150;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1100;
      bp.Q.value = 2;
      const g = ctx.createGain();
      g.gain.value = 0;
      const lfo = ctx.createOscillator();
      lfo.type = 'square';
      lfo.frequency.value = 16;
      const lg = ctx.createGain();
      lg.gain.value = 0.012;
      lfo.connect(lg);
      lg.connect(g.gain);
      g.gain.setValueAtTime(0.018, t);
      g.gain.setValueAtTime(0.018, t + dur);
      g.gain.linearRampToValueAtTime(0, t + dur + 0.05);
      o.connect(bp);
      bp.connect(g);
      g.connect(sfxBus);
      o.start(t);
      lfo.start(t);
      o.stop(t + dur + 0.1);
      lfo.stop(t + dur + 0.1);
      noiseHit(t + dur, 'bandpass', 3200, 1, 0.05, 0.18, sfxBus);
    },
    clink(intensity = 1) {
      if (!ctx) return;
      const t = now();
      if (t - lastClink < 0.03) {
        clinkCount++;
        if (clinkCount > 3) return;
      } else clinkCount = 0;
      lastClink = t;
      const f = 2200 + Math.random() * 2400;
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.022 * intensity, t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
      o.connect(g);
      g.connect(sfxBus);
      o.start(t);
      o.stop(t + 0.06);
      noiseHit(t, 'bandpass', 5000, 2, 0.02 * intensity, 0.03, sfxBus);
    },
    tick(count) {
      if (!ctx) return;
      const t = now();
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = 880 + (count % 5) * 90;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.05, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      o.connect(g);
      g.connect(sfxBus);
      o.start(t);
      o.stop(t + 0.14);
    },
    untick() {
      if (!ctx) return;
      const t = now();
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(700, t);
      o.frequency.exponentialRampToValueAtTime(420, t + 0.1);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.04, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      o.connect(g);
      g.connect(sfxBus);
      o.start(t);
      o.stop(t + 0.14);
    },
    chime() {
      if (!ctx) return;
      const t = now();
      bell(t, 88, 0.9, sfxBus, false);
      bell(t + 0.08, 95, 0.7, sfxBus, false);
    },
    sparkle() {
      if (!ctx) return;
      const t = now();
      [84, 88, 91, 96].forEach((m, i) => bell(t + i * 0.07, m, 0.8, sfxBus, false));
    },
    doorbell() {
      if (!ctx) return;
      const t = now();
      [0, 0.13, 0.29, 0.5].forEach((dt, i) => {
        const base = i % 2 ? 1568 : 1318;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t + dt);
        g.gain.linearRampToValueAtTime(0.05 / (1 + i * 0.4), t + dt + 0.003);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 1.4);
        for (const [m, a] of [[1, 1], [2.76, 0.35], [5.4, 0.12]]) {
          const o = ctx.createOscillator();
          o.type = 'sine';
          o.frequency.value = base * m;
          const og = ctx.createGain();
          og.gain.value = a;
          o.connect(og);
          og.connect(g);
          o.start(t + dt);
          o.stop(t + dt + 1.5);
        }
        g.connect(sfxBus);
      });
    },
    coin() {
      if (!ctx) return;
      const t = now();
      [[0, 1568], [0.08, 2093]].forEach(([dt, f]) => {
        const o = ctx.createOscillator();
        o.type = 'square';
        o.frequency.value = f;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 3500;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t + dt);
        g.gain.linearRampToValueAtTime(0.03, t + dt + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.35);
        o.connect(lp);
        lp.connect(g);
        g.connect(sfxBus);
        o.start(t + dt);
        o.stop(t + dt + 0.4);
      });
    },
    happy() {
      if (!ctx) return;
      const t = now();
      [72, 76, 79, 84].forEach((m, i) => bell(t + i * 0.09, m, 1, sfxBus, false));
    },
    soft() {
      if (!ctx) return;
      const t = now();
      [76, 72].forEach((m, i) => bell(t + i * 0.14, m, 0.8, sfxBus, false));
    },
    paper() {
      if (!ctx) return;
      const t = now();
      const h = noiseHit(t, 'bandpass', 2500, 0.8, 0.045, 0.22, sfxBus);
      h.f.frequency.setValueAtTime(1800, t);
      h.f.frequency.linearRampToValueAtTime(4200, t + 0.2);
    },
    pickup() {
      if (!ctx) return;
      noiseHit(now(), 'bandpass', 1200, 1.2, 0.04, 0.08, sfxBus);
    },
    place() {
      if (!ctx) return;
      const t = now();
      noiseHit(t, 'lowpass', 900, 0.8, 0.07, 0.09, sfxBus);
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(210, t);
      o.frequency.exponentialRampToValueAtTime(120, t + 0.08);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.06, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      o.connect(g);
      g.connect(sfxBus);
      o.start(t);
      o.stop(t + 0.15);
    },
    lid() {
      if (!ctx) return;
      const t = now();
      noiseHit(t, 'bandpass', 3000, 1.5, 0.06, 0.05, sfxBus);
      noiseHit(t + 0.01, 'lowpass', 600, 0.7, 0.05, 0.08, sfxBus);
    },
    cap() {
      if (!ctx) return;
      const t = now();
      [0, 0.09, 0.18].forEach((dt) => noiseHit(t + dt, 'bandpass', 2600, 3, 0.05, 0.03, sfxBus));
      noiseHit(t + 0.3, 'bandpass', 1500, 2, 0.07, 0.06, sfxBus);
    },
    step() {
      if (!ctx) return;
      const t = now();
      noiseHit(t, 'lowpass', 320 + Math.random() * 120, 0.8, 0.05, 0.11, sfxBus);
    },
    purr(dur = 2.6) {
      if (!ctx) return;
      const t = now();
      const s = ctx.createBufferSource();
      s.buffer = noiseBuf;
      s.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 260;
      const am = ctx.createGain();
      am.gain.value = 0;
      const lfo = ctx.createOscillator();
      lfo.type = 'sawtooth';
      lfo.frequency.value = 24;
      const lg = ctx.createGain();
      lg.gain.value = 0.5;
      lfo.connect(lg);
      lg.connect(am.gain);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      const cycles = Math.floor(dur / 1.1);
      for (let i = 0; i < cycles; i++) {
        const c = t + i * 1.1;
        g.gain.linearRampToValueAtTime(0.5, c + 0.35);
        g.gain.linearRampToValueAtTime(0.12, c + 0.6);
        g.gain.linearRampToValueAtTime(0.38, c + 0.9);
        g.gain.linearRampToValueAtTime(0.05, c + 1.1);
      }
      g.gain.linearRampToValueAtTime(0.0001, t + cycles * 1.1 + 0.2);
      s.connect(lp);
      lp.connect(am);
      am.connect(g);
      g.connect(sfxBus);
      s.start(t);
      lfo.start(t);
      s.stop(t + dur + 0.5);
      lfo.stop(t + dur + 0.5);
    },
    pant(dur = 2.2) {
      if (!ctx) return;
      const t = now();
      for (let i = 0; i < Math.floor(dur / 0.22); i++) {
        const h = noiseHit(t + i * 0.22, 'bandpass', i % 2 ? 1500 : 1100, 1.4, 0.035, 0.12, sfxBus);
        h.f.frequency.setValueAtTime(i % 2 ? 1500 : 1000, t + i * 0.22);
        h.f.frequency.linearRampToValueAtTime(i % 2 ? 1200 : 1350, t + i * 0.22 + 0.12);
      }
    },
    yip() {
      if (!ctx) return;
      const t = now();
      for (const [dt, f0, f1] of [[0, 820, 1350], [0.16, 900, 1500]]) {
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.setValueAtTime(f0, t + dt);
        o.frequency.exponentialRampToValueAtTime(f1, t + dt + 0.05);
        o.frequency.exponentialRampToValueAtTime(f0 * 0.9, t + dt + 0.11);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1500;
        bp.Q.value = 1.2;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t + dt);
        g.gain.linearRampToValueAtTime(0.07, t + dt + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.13);
        o.connect(bp);
        bp.connect(g);
        g.connect(sfxBus);
        o.start(t + dt);
        o.stop(t + dt + 0.15);
      }
    },
    ding() {
      if (!ctx) return;
      const t = now();
      bell(t, 93, 1.4, sfxBus, false);
    },
    // soft two-tone phone trill
    ring() {
      if (!ctx) return;
      const t = now();
      for (let i = 0; i < 10; i++) {
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = i % 2 ? 1180 : 940;
        const g = ctx.createGain();
        const s = t + i * 0.055;
        g.gain.setValueAtTime(0.0001, s);
        g.gain.linearRampToValueAtTime(0.028, s + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, s + 0.05);
        o.connect(g);
        g.connect(sfxBus);
        o.start(s);
        o.stop(s + 0.06);
      }
    },
    // gentle glug of liquid
    pour(level = 0.5) {
      if (!ctx) return;
      const t = now();
      const h = noiseHit(t, 'bandpass', 500 + level * 900, 6, 0.03, 0.16, sfxBus);
      h.f.frequency.exponentialRampToValueAtTime(800 + level * 1400, t + 0.14);
    },
    // sticker peel and press
    pop() {
      if (!ctx) return;
      const t = now();
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(420, t);
      o.frequency.exponentialRampToValueAtTime(880, t + 0.07);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.06, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      o.connect(g);
      g.connect(sfxBus);
      o.start(t);
      o.stop(t + 0.14);
      noiseHit(t, 'highpass', 4000, 0.7, 0.02, 0.05, sfxBus);
    },
    levelup() {
      if (!ctx) return;
      const t = now();
      [72, 76, 79, 84, 88].forEach((n, i) => bell(t + i * 0.11, n, 0.9, sfxBus, false));
    },
    // cardboard box landing
    thud() {
      if (!ctx) return;
      const t = now();
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(120, t);
      o.frequency.exponentialRampToValueAtTime(55, t + 0.18);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.16, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
      o.connect(g);
      g.connect(sfxBus);
      o.start(t);
      o.stop(t + 0.3);
      noiseHit(t, 'lowpass', 900, 0.7, 0.07, 0.16, sfxBus);
    },
    // box cutter along packing tape
    tape() {
      if (!ctx) return;
      const t = now();
      const h = noiseHit(t, 'bandpass', 2600, 3, 0.035, 0.09, sfxBus);
      h.f.frequency.exponentialRampToValueAtTime(4200, t + 0.08);
    },
    // kibble pouring into a bowl
    kibble(dur = 1.2) {
      if (!ctx) return;
      const t = now();
      const n = Math.floor(dur * 26);
      for (let i = 0; i < n; i++) {
        const s = t + i / 26 + Math.random() * 0.02;
        noiseHit(s, 'bandpass', 2200 + Math.random() * 2400, 5, 0.018 + Math.random() * 0.02, 0.035, sfxBus);
      }
    },
    // a soft squeak of a box being straightened
    shuffle() {
      if (!ctx) return;
      const t = now();
      noiseHit(t, 'bandpass', 700 + Math.random() * 400, 1.5, 0.05, 0.12, sfxBus);
      noiseHit(t + 0.06, 'bandpass', 1400, 2, 0.025, 0.07, sfxBus);
    },
  };

  // ---------- animal-style babble ("animalese"): one quick, sung vowel per letter ----------
  // Each letter is a short buzzy blip (sawtooth) shaped by two vowel formant filters, so it
  // sounds like a tiny sped-up voice. Consonants are shorter, with a little breath of noise.
  const FORMANTS = { a: [800, 1250], e: [520, 1900], i: [330, 2300], o: [520, 900], u: [360, 820], y: [330, 2200] };
  const VOWEL_OF = 'aeeiiouuy';
  function babbleInto(ac, dest, t0, text, voice = {}, speed = 26) {
    const base = (voice.pitch || 300) * 1.3; // voices sit a bit higher, chirpier
    const chars = [...text.toLowerCase()].slice(0, 90);
    const end = text.trim().slice(-1);
    let i = 0;
    for (let n = 0; n < chars.length; n++) {
      const ch = chars[n];
      const t = t0 + i / speed;
      i++;
      if (!/[a-z0-9]/.test(ch)) continue;
      const code = ch.charCodeAt(0);
      const vowel = 'aeiouy'.includes(ch);
      // consonants borrow the mouth shape of the next vowel, like real speech
      let vk = ch;
      if (!vowel) {
        const nx = chars.slice(n + 1).find((c) => 'aeiouy'.includes(c));
        vk = nx || VOWEL_OF[code % VOWEL_OF.length];
      }
      const [f1, f2] = FORMANTS[vk] || FORMANTS.a;
      const tail = chars.length - n < 6;
      const rise = end === '?' && tail ? 1.2 : end === '!' && tail ? 1.1 : 1;
      const f = base * (1 + (((code * 7) % 9) - 4) * 0.045) * rise;
      const len = vowel ? 0.075 : 0.05;
      const o = ac.createOscillator();
      o.type = voice.wave === 'square' ? 'square' : 'sawtooth';
      o.frequency.setValueAtTime(f * 1.06, t);
      o.frequency.exponentialRampToValueAtTime(f * (vowel ? 0.92 : 1.0), t + len);
      const g = ac.createGain();
      const peak = vowel ? 0.085 : 0.055;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.008);
      g.gain.setValueAtTime(peak, t + len * 0.5);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      for (const [ff, q, lvl] of [[f1, 6, 1], [f2, 8, 0.55]]) {
        const bp = ac.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = ff;
        bp.Q.value = q;
        const lg = ac.createGain();
        lg.gain.value = lvl * 2.4;
        o.connect(bp);
        bp.connect(lg);
        lg.connect(g);
      }
      // a little of the dry voice keeps the pitch clear
      const lp = ac.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1400;
      const dry = ac.createGain();
      dry.gain.value = 0.35;
      o.connect(lp);
      lp.connect(dry);
      dry.connect(g);
      g.connect(dest);
      o.start(t);
      o.stop(t + len + 0.03);
    }
    return chars.length / speed;
  }
  function babble(text, voice = {}, speed = 26) {
    if (!ctx) return 0;
    if (ctx.state === 'suspended') ctx.resume();
    return babbleInto(ctx, sfxBus, now() + 0.03, text, voice, speed);
  }

  return {
    init,
    sfx,
    babble,
    babbleInto,
    get started() {
      return !!ctx;
    },
    get musicOn() {
      return musicOn;
    },
    get songTitle() {
      return SONGS[songIndex].title;
    },
    toggleMusic() {
      musicOn = !musicOn;
      if (ctx) {
        musicGain.gain.setTargetAtTime(musicOn ? 0.62 : 0, ctx.currentTime, 0.3);
      }
      return musicOn;
    },
    nextSong() {
      songIndex = (songIndex + 1) % SONGS.length;
      if (ctx) {
        nextTime = ctx.currentTime + 0.4;
        step = 0;
        lastMel = 2;
      }
      if (!musicOn) this.toggleMusic();
      return SONGS[songIndex].title;
    },
    setVolume(v) {
      volume = v;
      if (ctx) master.gain.setTargetAtTime(v, ctx.currentTime, 0.05);
    },
    setRain(_x) {
      // Rain is visual only now; the audio side stays muted.
    },
  };
})();
