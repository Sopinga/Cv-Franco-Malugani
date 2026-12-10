/* ==========================================================================
   El monitor: encendido, BIOS, efectos VHS, OSD y controles físicos
   ========================================================================== */
window.FM = window.FM || {};

(function () {
  'use strict';

  const CFG = window.FM_CONFIG || {};
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const root = document.documentElement;
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Preferencias guardadas ---------- */
  FM.store = {
    get(key, fallback) {
      try {
        const v = window.localStorage.getItem('fm-' + key);
        return v === null ? fallback : JSON.parse(v);
      } catch (e) { return fallback; }
    },
    set(key, value) {
      try { window.localStorage.setItem('fm-' + key, JSON.stringify(value)); } catch (e) { /* sin almacenamiento */ }
    },
  };
  const session = {
    get(k) { try { return window.sessionStorage.getItem('fm-' + k); } catch (e) { return null; } },
    set(k, v) { try { window.sessionStorage.setItem('fm-' + k, v); } catch (e) { /* nada */ } },
  };

  /* ---------- Idioma ---------- */
  (function resolveLang() {
    let lang = null;
    try {
      const p = new URLSearchParams(window.location.search).get('lang');
      if (p === 'es' || p === 'en') lang = p;
    } catch (e) { /* nada */ }
    if (!lang) lang = FM.store.get('lang', null);
    if (lang !== 'es' && lang !== 'en') lang = CFG.defaultLang === 'en' ? 'en' : 'es';
    FM.lang = lang;
  })();

  FM.t = function (key, vars) {
    const dict = FM.I18N[FM.lang] || FM.I18N.es;
    let s = dict[key];
    if (s == null) s = FM.I18N.es[key];
    if (s == null) return key;
    if (vars) Object.keys(vars).forEach((k) => { s = s.replace('{' + k + '}', vars[k]); });
    return s;
  };
  // Texto bilingüe en los datos: string o {es, en}
  FM.tx = (v) => (v && typeof v === 'object' ? (v[FM.lang] || v.es) : v);

  const emit = (name, detail) => document.dispatchEvent(new CustomEvent(name, { detail }));

  /* ---------- Elementos ---------- */
  const monitor = $('#monitor');
  const tube = $('#tube');
  const content = $('#content');
  const boot = $('#boot');
  const bootText = $('#bootText');
  const afterglow = $('.afterglow');
  const track = $('#fxTrack');
  const warpNoise = $('#warpNoise');
  const warpMap = $('#warpMap');
  const osdMode = $('#osdMode');
  const osdTime = $('#osdTime');
  const osdDate = $('#osdDate');
  const osdCh = $('#osdCh');
  const osdMsg = $('#osdMsg');
  const powerBtn = $('#powerBtn');

  const CRT = { reduced };
  let state = 'off'; // off | powering | booting | on | powering-off
  let noiseLevel = 0.55;
  let glitchTimer = null;
  let clockTimer = null;
  let powerOnAt = 0;
  let bootRun = null;
  let everPowered = false;

  CRT.state = () => state;
  CRT.isOn = () => state === 'on';

  /* ---------- Textura de ruido (generada, sin archivos) ---------- */
  (function makeNoise() {
    const c = document.createElement('canvas');
    c.width = c.height = 200;
    const x = c.getContext('2d');
    const img = x.createImageData(200, 200);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = Math.random() < 0.5 ? 255 : 0;
      d[i] = d[i + 1] = d[i + 2] = v;
      d[i + 3] = Math.random() * Math.random() * 255;
    }
    x.putImageData(img, 0, 0);
    root.style.setProperty('--noise-img', 'url(' + c.toDataURL('image/png') + ')');
  })();

  /* ---------- Esperas que se pueden saltar ---------- */
  function makeRun() {
    const run = { skipped: false, waiters: new Set() };
    run.sleep = (ms) => new Promise((res) => {
      if (run.skipped) return res();
      const w = () => { clearTimeout(id); res(); };
      const id = setTimeout(() => { run.waiters.delete(w); res(); }, ms);
      run.waiters.add(w);
    });
    run.skip = () => {
      run.skipped = true;
      run.waiters.forEach((w) => w());
      run.waiters.clear();
    };
    return run;
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  /* ---------- OSD ---------- */
  let modeTimer, chTimer, msgTimer;

  CRT.osdMode = function (key, hold = 2600) {
    osdMode.textContent = FM.t('osd.' + key);
    osdMode.classList.add('show');
    clearTimeout(modeTimer);
    if (hold) modeTimer = setTimeout(() => osdMode.classList.remove('show'), hold);
  };

  CRT.osdChannel = function (n, label) {
    const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    osdCh.innerHTML = 'CH ' + String(n).padStart(2, '0') + (label ? '<span class="osd-ch-label"> ' + esc(label.toUpperCase()) + '</span>' : '');
    osdCh.classList.add('show');
    clearTimeout(chTimer);
    chTimer = setTimeout(() => osdCh.classList.remove('show'), 1700);
  };

  CRT.osdMessage = function (html, hold = 1600) {
    osdMsg.innerHTML = html;
    osdMsg.classList.add('show');
    clearTimeout(msgTimer);
    msgTimer = setTimeout(() => osdMsg.classList.remove('show'), hold);
  };

  const MONTHS = {
    es: ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'],
    en: ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'],
  };
  function renderDate() {
    const d = new Date();
    const m = MONTHS[FM.lang][d.getMonth()];
    const day = String(d.getDate()).padStart(2, '0');
    osdDate.textContent = FM.lang === 'en' ? `${m}. ${day} ${d.getFullYear()}` : `${day} ${m}. ${d.getFullYear()}`;
  }
  function tickClock() {
    const s = Math.floor((performance.now() - powerOnAt) / 1000);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    osdTime.textContent = `${h}:${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }
  CRT.uptime = () => (powerOnAt ? Math.floor((performance.now() - powerOnAt) / 1000) : 0);
  document.addEventListener('fm:lang', renderDate);

  /* ---------- Glitch de tracking ---------- */
  function animateWarp(dur, amp, onFrame) {
    return new Promise((resolve) => {
      const start = performance.now();
      let lastSeed = 0;
      function frame(now) {
        const p = Math.min(1, (now - start) / dur);
        if (now - lastSeed > 40) {
          lastSeed = now;
          warpNoise.setAttribute('seed', String((Math.random() * 9999) | 0));
          warpNoise.setAttribute('baseFrequency', `0.0002 ${rand(0.008, 0.07).toFixed(3)}`);
          track.style.setProperty('--track-y', rand(2, 88).toFixed(1) + '%');
          track.style.setProperty('--track-h', rand(3, 16).toFixed(1) + '%');
        }
        warpMap.setAttribute('scale', (Math.sin(p * Math.PI) * amp).toFixed(1));
        if (onFrame) onFrame(p);
        if (p < 1) requestAnimationFrame(frame);
        else { warpMap.setAttribute('scale', '0'); resolve(); }
      }
      requestAnimationFrame(frame);
    });
  }

  CRT.glitch = function (dur = 260, opts = {}) {
    if (reduced) return Promise.resolve();
    if (!opts.strong && noiseLevel < 0.03) return Promise.resolve();
    const amp = opts.strong ? 70 : 18 + 60 * noiseLevel;
    tube.classList.add('is-glitching');
    return animateWarp(dur, amp).then(() => tube.classList.remove('is-glitching'));
  };

  function scheduleGlitch() {
    clearTimeout(glitchTimer);
    if (reduced || state !== 'on') return;
    const min = 5000 + (1 - noiseLevel) * 10000;
    const delay = rand(min, min + 9000);
    glitchTimer = setTimeout(() => {
      if (!document.hidden && state === 'on' && noiseLevel >= 0.03) {
        CRT.glitch(rand(110, 360));
        if (Math.random() < 0.55) FM.audio.static(0.18, 0.02 + 0.05 * noiseLevel);
      }
      scheduleGlitch();
    }, delay);
  }

  /* ---------- Avance y retroceso (navegación) ---------- */
  const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
  let seeking = false;

  CRT.seekTo = function (target, opts = {}) {
    const el = typeof target === 'string' ? document.querySelector(target) : target;
    if (!el) return Promise.resolve();
    const margin = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
    const to = Math.max(0, Math.min(
      el.getBoundingClientRect().top - content.getBoundingClientRect().top + content.scrollTop - margin,
      content.scrollHeight - content.clientHeight,
    ));
    const from = content.scrollTop;
    const dist = to - from;
    const focusTarget = () => {
      const h = el.querySelector('h1, h2');
      if (h) {
        if (!h.hasAttribute('tabindex')) h.setAttribute('tabindex', '-1');
        h.focus({ preventScroll: true });
      }
    };
    if (Math.abs(dist) < 3) { focusTarget(); return Promise.resolve(); }
    if (reduced || opts.instant || state !== 'on' || seeking) {
      content.scrollTop = to;
      focusTarget();
      return Promise.resolve();
    }
    seeking = true;
    const dir = dist > 0 ? 1 : -1;
    const dur = clamp(380 + Math.abs(dist) * 0.1, 480, 950);
    CRT.osdMode(dir > 0 ? 'ff' : 'rew', 0);
    FM.audio.seek(dir, dur / 1000);
    tube.classList.add('is-seeking');
    return animateWarp(dur, 26 + 50 * Math.max(0.3, noiseLevel), (p) => {
      content.scrollTop = from + dist * ease(p);
    }).then(() => {
      content.scrollTop = to;
      tube.classList.remove('is-seeking');
      seeking = false;
      CRT.osdMode('play', 2200);
      focusTarget();
    });
  };

  /* ---------- BIOS ---------- */
  function line(html = '') {
    bootText.insertAdjacentHTML('beforeend', html + '\n');
    FM.audio.key();
  }
  function part(html) {
    bootText.insertAdjacentHTML('beforeend', html);
    FM.audio.key();
  }

  async function runBios(run) {
    const en = FM.lang === 'en';
    bootText.innerHTML = '<span class="boot-logo" aria-hidden="true">FM</span>';
    line('<span class="hi">MALUGANI BIOS v26.11</span>, (C) 2026 Malugani Systems Inc.');
    await run.sleep(110);
    line('<span class="dim">FM-26 ' + (en ? 'Color Display' : 'Monitor color') + ', Salto, Uruguay</span>');
    await run.sleep(260);
    line('');
    line((en ? 'CPU    : Programmer Analyst, 4th semester @ UCU' : 'CPU    : Analista Programador, 4.º semestre @ UCU'));
    await run.sleep(220);
    part((en ? 'Memory : ' : 'Memoria: ') + '<span id="bootMem">0</span>K');
    const mem = $('#bootMem');
    for (let k = 32; k <= 640; k += 32) {
      if (run.skipped) break;
      mem.textContent = k;
      if (k % 128 === 0) FM.audio.tick();
      await run.sleep(22);
    }
    mem.textContent = '640';
    line(' <span class="ok">OK</span>');
    await run.sleep(220);
    line('');
    line(en ? 'Detecting devices...' : 'Detectando dispositivos...');
    await run.sleep(260);

    const devs = en
      ? [['Languages', 'Python, C#, JavaScript'], ['Data', 'MS SQL Server'], ['Hardware', 'ATmega328P, Arduino UNO'], ['Tools', 'Visual Studio, GitHub, GeneXus'], ['Spoken', 'ES, EN (B2), PT']]
      : [['Lenguajes', 'Python, C#, JavaScript'], ['Datos', 'MS SQL Server'], ['Hardware', 'ATmega328P, Arduino UNO'], ['Herramientas', 'Visual Studio, GitHub, GeneXus'], ['Idiomas', 'ES, EN (B2), PT']];
    for (const [k, v] of devs) {
      part('  ' + (k + ' ').padEnd(15, '.') + ' ' + v.padEnd(31, ' '));
      await run.sleep(rand(130, 260));
      line('<span class="ok">[ OK ]</span>');
    }
    await run.sleep(200);
    line('');
    part((en ? 'Loading' : 'Cargando') + ' PORTFOLIO.EXE  <span class="boot-bar"><i id="bootBar"></i></span> <span id="bootPct">0</span>%');
    const bar = $('#bootBar');
    const pct = $('#bootPct');
    for (let p = 0; p <= 20; p++) {
      if (run.skipped) break;
      bar.style.setProperty('--p', p / 20);
      pct.textContent = p * 5;
      await run.sleep(p === 13 ? 220 : 32);
    }
    bar.style.setProperty('--p', 1);
    pct.textContent = '100';
    line('');
    line('');
    line(en ? 'Starting...' : 'Iniciando...');
    FM.audio.beep(988, 0.13);
    await run.sleep(420);
  }

  /* ---------- Encendido / apagado ---------- */
  function setPowerLabel() {
    const on = state !== 'off';
    powerBtn.setAttribute('aria-label', FM.t(on ? 'bezel.powerOff' : 'bezel.powerOn'));
    powerBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  document.addEventListener('fm:lang', setPowerLabel);

  CRT.powerOn = async function (opts = {}) {
    if (state !== 'off') return;
    everPowered = true;
    clearTimeout(autoTimer);
    const short = opts.short != null ? opts.short : session.get('booted') === '1';
    state = 'powering';
    setPowerLabel();
    FM.audio.powerOn();
    afterglow.classList.remove('is-on');
    content.classList.remove('is-revealing');
    bootText.innerHTML = '';
    boot.hidden = false;
    monitor.classList.remove('is-off');
    monitor.classList.add('is-powering', 'is-booting');
    emit('fm:powering');

    bootRun = makeRun();
    await wait(reduced ? 260 : 1150);
    if (state !== 'powering') return;
    monitor.classList.remove('is-powering');
    monitor.classList.add('is-on');
    state = 'booting';
    powerOnAt = performance.now();
    renderDate();
    tickClock();
    clearInterval(clockTimer);
    clockTimer = setInterval(tickClock, 1000);

    if (!short && !reduced) await runBios(bootRun);
    else await bootRun.sleep(reduced ? 100 : 380);
    if (state !== 'booting') return;

    session.set('booted', '1');
    FM.audio.static(0.32, 0.09);
    CRT.glitch(360, { strong: true });
    await wait(reduced ? 0 : 140);
    boot.hidden = true;
    monitor.classList.remove('is-booting');
    state = 'on';
    setPowerLabel();
    if (!reduced) {
      content.classList.add('is-revealing');
      setTimeout(() => content.classList.remove('is-revealing'), 1600);
    }
    CRT.osdMode('play', 3200);
    scheduleGlitch();
    emit('fm:poweron');
  };

  CRT.powerOff = async function () {
    if (state === 'off' || state === 'powering-off') return;
    if (bootRun) bootRun.skip();
    state = 'powering-off';
    clearTimeout(glitchTimer);
    FM.audio.powerOff();
    monitor.classList.remove('is-powering');
    monitor.classList.add('is-powering-off');
    emit('fm:poweroff');
    await wait(reduced ? 150 : 620);
    monitor.classList.remove('is-on', 'is-powering-off', 'is-booting');
    monitor.classList.add('is-off');
    boot.hidden = true;
    clearInterval(clockTimer);
    if (!reduced) {
      afterglow.classList.remove('is-on');
      void afterglow.offsetWidth;
      afterglow.classList.add('is-on');
    }
    state = 'off';
    setPowerLabel();
    const promptBtn = $('#powerPromptBtn');
    if (promptBtn) promptBtn.focus({ preventScroll: true });
  };

  CRT.toggle = function () {
    if (state === 'off') CRT.powerOn();
    else CRT.powerOff();
  };

  CRT.reboot = async function () {
    await CRT.powerOff();
    await wait(900);
    session.set('booted', '0');
    CRT.powerOn({ short: false });
  };

  CRT.skipBoot = function () {
    if (state === 'booting' && bootRun) bootRun.skip();
  };

  /* ---------- Degauss ---------- */
  CRT.degauss = function () {
    if (state !== 'on') { FM.audio.click(); return; }
    FM.audio.degauss();
    if (reduced) { CRT.osdMessage(FM.t('osd.degauss')); return; }
    tube.classList.remove('is-degauss');
    void tube.offsetWidth;
    tube.classList.add('is-degauss');
    CRT.osdMessage(FM.t('osd.degauss'), 1300);
    setTimeout(() => tube.classList.remove('is-degauss'), 1450);
  };

  /* ---------- Fósforo ---------- */
  const PHOSPHORS = ['amber', 'green', 'white'];
  CRT.setPhosphor = function (name, opts = {}) {
    if (!PHOSPHORS.includes(name)) return;
    root.dataset.phosphor = name;
    $$('.ph-switch [data-ph]').forEach((b) => b.setAttribute('aria-checked', b.dataset.ph === name ? 'true' : 'false'));
    FM.store.set('phosphor', name);
    emit('fm:phosphor', name);
    if (!opts.silent) {
      FM.audio.click();
      if (state === 'on') {
        CRT.osdMessage(FM.t('osd.' + name));
        CRT.glitch(170, { strong: true });
      }
    }
  };
  CRT.phosphor = () => root.dataset.phosphor;
  CRT.nextPhosphor = function () {
    const i = PHOSPHORS.indexOf(root.dataset.phosphor);
    CRT.setPhosphor(PHOSPHORS[(i + 1) % PHOSPHORS.length]);
  };

  /* ---------- Perillas ---------- */
  function osdBar(label, v) {
    return label + ' <span class="osd-bar"><i style="width:' + Math.round(v) + '%"></i></span>';
  }

  function applyBright(v) {
    const dim = v < 60 ? ((60 - v) / 60) * 0.62 : 0;
    root.style.setProperty('--dim', dim.toFixed(3));
    root.style.setProperty('--glow-k', (0.45 + (v / 100) * 1.25).toFixed(2));
  }
  function applyNoise(v) {
    noiseLevel = v / 100;
    root.style.setProperty('--noise', noiseLevel.toFixed(2));
    root.style.setProperty('--ca', (noiseLevel * 1.7).toFixed(2));
  }

  function setupKnob(el, initial, def, onChange, label) {
    let v = initial;
    const render = () => {
      el.style.setProperty('--rot', (-135 + v * 2.7).toFixed(1) + 'deg');
      el.setAttribute('aria-valuenow', String(Math.round(v)));
    };
    const set = (nv, user) => {
      nv = clamp(nv, 0, 100);
      const changed = Math.round(nv) !== Math.round(v);
      const crossed = Math.floor(nv / 5) !== Math.floor(v / 5);
      v = nv;
      render();
      if (!changed) return;
      onChange(v);
      if (user) {
        if (crossed) FM.audio.tick();
        if (state === 'on') CRT.osdMessage(osdBar(FM.t(label), v), 1300);
      }
    };
    render();
    onChange(v);

    let drag = null;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      el.focus({ preventScroll: true });
      el.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, y: e.clientY, v };
    });
    el.addEventListener('pointermove', (e) => {
      if (!drag) return;
      set(drag.v + ((drag.y - e.clientY) + (e.clientX - drag.x)) * 0.7, true);
    });
    const end = () => { drag = null; };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      set(v - Math.sign(e.deltaY) * 5, true);
    }, { passive: false });
    el.addEventListener('dblclick', () => set(def, true));
    el.addEventListener('keydown', (e) => {
      const step = { ArrowUp: 5, ArrowRight: 5, ArrowDown: -5, ArrowLeft: -5, PageUp: 15, PageDown: -15 }[e.key];
      if (step) { e.preventDefault(); set(v + step, true); }
      else if (e.key === 'Home') { e.preventDefault(); set(0, true); }
      else if (e.key === 'End') { e.preventDefault(); set(100, true); }
    });
    return { set: (nv) => set(nv, true), get: () => v };
  }

  CRT.knobs = {};

  /* ---------- Lluvia (easter egg) ---------- */
  let rainRaf = 0;
  CRT.rain = function (ms = 9000) {
    const cv = $('#fxRain');
    if (!cv || state !== 'on') return;
    cancelAnimationFrame(rainRaf);
    const ctx = cv.getContext('2d');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = tube.clientWidth;
    const h = tube.clientHeight;
    cv.width = w * dpr;
    cv.height = h * dpr;
    ctx.scale(dpr, dpr);
    cv.classList.add('is-active');
    const color = getComputedStyle(root).getPropertyValue('--ph-rgb').trim().split(/\s+/).join(',');
    const drops = Array.from({ length: Math.round(w / 7) }, () => ({
      x: rand(-w * 0.2, w), y: rand(-h, 0), l: rand(10, 26), v: rand(9, 17),
    }));
    const splashes = [];
    const start = performance.now();
    FM.audio.rain(ms / 1000);
    (function frame(now) {
      const p = (now - start) / ms;
      const fade = p < 0.1 ? p / 0.1 : p > 0.85 ? Math.max(0, (1 - p) / 0.15) : 1;
      ctx.clearRect(0, 0, w, h);
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = `rgba(${color},${0.55 * fade})`;
      ctx.beginPath();
      for (const d of drops) {
        d.x += d.v * 0.18;
        d.y += d.v;
        if (d.y > h) {
          if (Math.random() < 0.4) splashes.push({ x: d.x, y: h - rand(2, 30), r: 1, a: 1 });
          d.y = rand(-60, -10);
          d.x = rand(-w * 0.2, w);
        }
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x - d.l * 0.18, d.y - d.l);
      }
      ctx.stroke();
      for (let i = splashes.length - 1; i >= 0; i--) {
        const s = splashes[i];
        s.r += 0.9;
        s.a -= 0.06;
        if (s.a <= 0) { splashes.splice(i, 1); continue; }
        ctx.strokeStyle = `rgba(${color},${s.a * 0.5 * fade})`;
        ctx.beginPath();
        ctx.ellipse(s.x, s.y, s.r * 2, s.r * 0.5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (p < 1 && state === 'on') rainRaf = requestAnimationFrame(frame);
      else { ctx.clearRect(0, 0, w, h); cv.classList.remove('is-active'); }
    })(start);
  };

  /* ---------- Conexión de controles ---------- */
  let autoTimer = null;

  function wireControls() {
    // Encendido desde el vidrio apagado
    $('#powerPromptBtn').addEventListener('click', () => {
      FM.audio.unlock();
      CRT.powerOn();
    });
    $('#screen').addEventListener('click', (e) => {
      if (state === 'off' && !e.target.closest('.power-prompt-opts')) {
        FM.audio.unlock();
        CRT.powerOn();
      }
      if (state === 'booting' && !e.target.closest('.content')) CRT.skipBoot();
    });

    powerBtn.addEventListener('click', () => {
      FM.audio.unlock();
      CRT.toggle();
    });

    document.addEventListener('keydown', (e) => {
      if (state === 'off') {
        const ignore = ['Tab', 'Shift', 'Alt', 'Control', 'Meta', 'CapsLock', 'Escape'];
        if (ignore.includes(e.key) || e.metaKey || e.ctrlKey || e.altKey) return;
        if (e.target.closest && e.target.closest('.prompt-opt, .controls, .power-prompt-btn')) return;
        e.preventDefault();
        FM.audio.unlock();
        CRT.powerOn();
      } else if (state === 'booting' && (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        CRT.skipBoot();
      }
    });
    $('#bootSkip').addEventListener('click', (e) => { e.stopPropagation(); CRT.skipBoot(); });

    // Degauss
    $('#degaussBtn').addEventListener('click', () => { FM.audio.unlock(); CRT.degauss(); });

    // Fósforo
    $$('.ph-switch [data-ph]').forEach((b) => {
      b.addEventListener('click', () => { FM.audio.unlock(); CRT.setPhosphor(b.dataset.ph); });
    });
    $('.ph-switch').addEventListener('keydown', (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
      e.preventDefault();
      const i = PHOSPHORS.indexOf(root.dataset.phosphor);
      const n = PHOSPHORS[(i + (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? 2 : 1)) % 3];
      CRT.setPhosphor(n);
      $(`.ph-switch [data-ph="${n}"]`).focus();
    });

    // Sonido
    const soundBtn = $('#soundBtn');
    const promptSound = $('#promptSound');
    const renderSound = () => {
      const on = FM.audio.isEnabled();
      soundBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      promptSound.setAttribute('aria-pressed', on ? 'true' : 'false');
      $('#promptSoundVal').textContent = FM.t(on ? 'power.on' : 'power.off');
    };
    CRT.setSound = function (on, silent) {
      FM.audio.setEnabled(on);
      FM.store.set('sound', on);
      renderSound();
      if (!silent) {
        if (on) FM.audio.click();
        if (state === 'on') CRT.osdMessage(FM.t(on ? 'osd.soundOn' : 'osd.soundOff'));
      }
    };
    soundBtn.addEventListener('click', () => { FM.audio.unlock(); CRT.setSound(!FM.audio.isEnabled()); });
    promptSound.addEventListener('click', (e) => { e.stopPropagation(); CRT.setSound(!FM.audio.isEnabled(), true); });
    document.addEventListener('fm:lang', renderSound);

    const savedSound = FM.store.get('sound', CFG.soundOnByDefault !== false);
    FM.audio.setEnabled(savedSound);
    renderSound();

    // Perillas
    CRT.knobs.bright = setupKnob($('#knobBright'), FM.store.get('bright', 60), 60, (v) => { applyBright(v); FM.store.set('bright', Math.round(v)); }, 'osd.bright');
    CRT.knobs.noise = setupKnob($('#knobNoise'), FM.store.get('noise', 55), 55, (v) => {
      applyNoise(v);
      FM.store.set('noise', Math.round(v));
      if (state === 'on') scheduleGlitch();
    }, 'osd.noise');

    // Reanudar el audio en la primera interacción si se encendió solo
    const resume = () => { FM.audio.unlock(); };
    document.addEventListener('pointerdown', resume, { once: true });

    // Encendido automático si nadie toca nada
    const ms = Number(CFG.autoPowerOnMs) || 0;
    if (ms > 0) {
      autoTimer = setTimeout(() => { if (state === 'off' && !everPowered) CRT.powerOn(); }, ms);
      document.addEventListener('pointerdown', () => clearTimeout(autoTimer), { once: true });
    }
  }

  CRT.init = function () {
    CRT.setPhosphor(FM.store.get('phosphor', CFG.defaultPhosphor || 'amber'), { silent: true });
    wireControls();
    setPowerLabel();
    renderDate();
  };

  FM.crt = CRT;
})();
