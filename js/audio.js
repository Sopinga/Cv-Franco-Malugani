/* ==========================================================================
   Sonido sintetizado con Web Audio (no usa archivos de audio)
   ========================================================================== */
window.FM = window.FM || {};

(function () {
  'use strict';

  const A = {};
  let ctx = null;
  let master = null;
  let noiseBuf = null;
  let enabled = true;
  let lastKey = 0;

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
      } catch (e) {
        return null;
      }
      master = ctx.createGain();
      master.gain.value = enabled ? 0.55 : 0;
      master.connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function ready() {
    if (!enabled) return null;
    const c = ensure();
    if (!c || c.state !== 'running') return null;
    return c;
  }

  function envelope(param, t0, attack, peak, dur, release) {
    const a = Math.max(0.002, attack);
    const r = Math.max(0.01, release);
    param.cancelScheduledValues(t0);
    param.setValueAtTime(0.0001, t0);
    param.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + a);
    param.setValueAtTime(Math.max(0.0002, peak), t0 + Math.max(a, dur - r));
    param.exponentialRampToValueAtTime(0.0001, t0 + dur);
  }

  function noise(dur, o = {}) {
    const c = ready();
    if (!c) return;
    const t0 = c.currentTime + (o.when || 0);
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    src.playbackRate.value = o.rate || 1;
    const f = c.createBiquadFilter();
    f.type = o.type || 'bandpass';
    f.frequency.setValueAtTime(o.freq || 2000, t0);
    if (o.freqTo) f.frequency.exponentialRampToValueAtTime(o.freqTo, t0 + dur);
    f.Q.value = o.q == null ? 0.7 : o.q;
    const g = c.createGain();
    envelope(g.gain, t0, o.attack || 0.005, o.gain || 0.2, dur, o.release == null ? dur * 0.6 : o.release);
    src.connect(f).connect(g).connect(master);
    src.start(t0, Math.random() * 1.5);
    src.stop(t0 + dur + 0.05);
  }

  function tone(freq, dur, o = {}) {
    const c = ready();
    if (!c) return;
    const t0 = c.currentTime + (o.when || 0);
    const osc = c.createOscillator();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (o.slideTo) osc.frequency.exponentialRampToValueAtTime(o.slideTo, t0 + dur);
    const g = c.createGain();
    envelope(g.gain, t0, o.attack || 0.005, o.gain || 0.1, dur, o.release == null ? dur * 0.7 : o.release);
    let node = osc.connect(g);
    if (o.lowpass) {
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = o.lowpass;
      g.connect(f);
      node = f;
    }
    node.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  /* ---------- API pública ---------- */

  A.unlock = function () { ensure(); };
  A.isEnabled = () => enabled;
  A.setEnabled = function (v) {
    enabled = !!v;
    if (master && ctx) master.gain.setTargetAtTime(enabled ? 0.55 : 0, ctx.currentTime, 0.03);
    if (enabled && ctx) ensure();
  };

  // Encendido: golpe grave, chispazo, estática y el silbido agudo del fly-back
  A.powerOn = function () {
    tone(52, 0.55, { gain: 0.8, attack: 0.004, release: 0.5, slideTo: 30 });
    noise(0.05, { type: 'highpass', freq: 2500, gain: 0.45, release: 0.04 });
    noise(1.0, { type: 'bandpass', freq: 3200, q: 0.5, gain: 0.16, attack: 0.06, release: 0.8, when: 0.1 });
    tone(15600, 2.8, { gain: 0.012, attack: 0.5, release: 2.0, when: 0.15 });
    tone(60, 1.2, { type: 'sawtooth', gain: 0.05, attack: 0.05, release: 1.0, lowpass: 220, when: 0.05 });
  };

  A.powerOff = function () {
    noise(0.04, { type: 'highpass', freq: 3000, gain: 0.35, release: 0.03 });
    tone(9000, 0.45, { gain: 0.012, slideTo: 1500, release: 0.4 });
    tone(70, 0.3, { gain: 0.4, slideTo: 35, release: 0.28 });
  };

  // Degauss: el "BWONG" zumbante de la bobina
  A.degauss = function () {
    tone(40, 0.25, { gain: 0.7, slideTo: 28, release: 0.22 });
    tone(60, 1.7, { type: 'sawtooth', gain: 0.22, attack: 0.02, release: 1.6, lowpass: 480 });
    tone(120, 1.5, { type: 'square', gain: 0.06, attack: 0.02, release: 1.4, lowpass: 600 });
    tone(180, 1.1, { type: 'sawtooth', gain: 0.04, attack: 0.03, release: 1.0, lowpass: 900 });
  };

  A.static = function (dur = 0.25, gain = 0.12) {
    noise(dur, { type: 'bandpass', freq: 2600, q: 0.45, gain, release: dur * 0.5 });
  };

  // Avance / retroceso de cinta
  A.seek = function (dir = 1, dur = 0.7) {
    const from = dir > 0 ? 700 : 2400;
    const to = dir > 0 ? 2600 : 650;
    noise(dur, { type: 'bandpass', freq: from, freqTo: to, q: 3, gain: 0.13, attack: 0.04, release: 0.2 });
    tone(dir > 0 ? 90 : 150, dur, { type: 'sawtooth', slideTo: dir > 0 ? 150 : 85, gain: 0.03, lowpass: 400, release: 0.2 });
  };

  A.key = function () {
    const now = performance.now();
    if (now - lastKey < 28) return;
    lastKey = now;
    noise(0.022, { type: 'highpass', freq: 2600, gain: 0.09, rate: 0.8 + Math.random() * 0.6, release: 0.018 });
  };

  A.beep = function (freq = 880, dur = 0.14, gain = 0.06) {
    tone(freq, dur, { type: 'square', gain, attack: 0.003, release: 0.02 });
  };

  A.tick = function () {
    noise(0.012, { type: 'highpass', freq: 4500, gain: 0.07, release: 0.01 });
  };

  A.click = function () {
    noise(0.03, { type: 'bandpass', freq: 1400, q: 1.2, gain: 0.16, release: 0.025 });
    tone(160, 0.04, { gain: 0.08, release: 0.03 });
  };

  A.blip = function (freq = 660, dur = 0.06) {
    tone(freq, dur, { type: 'square', gain: 0.04, release: 0.03 });
  };

  A.rain = function (dur = 8) {
    noise(dur, { type: 'bandpass', freq: 1900, q: 0.25, gain: 0.07, attack: 1.2, release: 2.2 });
    noise(dur, { type: 'lowpass', freq: 500, q: 0.3, gain: 0.05, attack: 1.5, release: 2.5 });
  };

  A.alarm = function () {
    tone(1250, 0.16, { type: 'square', gain: 0.045, release: 0.02 });
    tone(950, 0.16, { type: 'square', gain: 0.045, release: 0.02, when: 0.18 });
  };

  FM.audio = A;
})();
