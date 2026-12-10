/* ==========================================================================
   Demos interactivas de cada proyecto
   Cada demo expone mount(el) y devuelve una función de limpieza.
   ========================================================================== */
window.FM = window.FM || {};

(function () {
  'use strict';

  const L = (es, en) => (FM.lang === 'en' ? en : es);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rnd = (n) => Math.floor(Math.random() * n);
  const money = (n) => '$ ' + Math.round(n).toLocaleString(FM.lang === 'en' ? 'en-US' : 'es-UY');

  const demos = {};

  /* ----------------------------------------------------------------------
     naval.py — batalla naval con barcos al azar
     ---------------------------------------------------------------------- */
  demos.naval = {
    mount(el) {
      const N = 6;
      const COLS = 'ABCDEF';
      let ships, board, shots, over, log;

      function place() {
        ships = [];
        const used = new Set();
        for (const len of [3, 2, 2]) {
          for (let tries = 0; tries < 200; tries++) {
            const horiz = Math.random() < 0.5;
            const r = rnd(horiz ? N : N - len + 1);
            const c = rnd(horiz ? N - len + 1 : N);
            const cells = Array.from({ length: len }, (_, k) => (horiz ? r * N + c + k : (r + k) * N + c));
            if (cells.some((x) => used.has(x))) continue;
            cells.forEach((x) => used.add(x));
            ships.push({ len, cells, hits: new Set() });
            break;
          }
        }
      }

      function reset() {
        place();
        board = Array(N * N).fill(0); // 0 nada, 1 agua, 2 tocado, 3 hundido
        shots = 0;
        over = false;
        log = [L('Partida nueva: 3 barcos escondidos.', 'New match: 3 hidden ships.')];
        render();
      }

      function fire(i) {
        if (over || board[i]) return;
        shots++;
        const name = COLS[i % N] + (Math.floor(i / N) + 1);
        const ship = ships.find((s) => s.cells.includes(i));
        if (!ship) {
          board[i] = 1;
          log.unshift(L(`${name}: agua.`, `${name}: miss.`));
          FM.audio.blip(220, 0.05);
        } else {
          ship.hits.add(i);
          board[i] = 2;
          if (ship.hits.size === ship.len) {
            ship.cells.forEach((x) => { board[x] = 3; });
            log.unshift(L(`${name}: ¡hundido! (barco de ${ship.len})`, `${name}: sunk! (${ship.len}-cell ship)`));
            FM.audio.beep(330, 0.09, 0.05);
            setTimeout(() => FM.audio.beep(220, 0.14, 0.05), 100);
          } else {
            log.unshift(L(`${name}: ¡tocado!`, `${name}: hit!`));
            FM.audio.beep(660, 0.06, 0.05);
          }
          if (ships.every((s) => s.hits.size === s.len)) {
            over = true;
            log.unshift(L(`Flota hundida en ${shots} disparos.`, `Fleet sunk in ${shots} shots.`));
            [523, 659, 784].forEach((f, k) => setTimeout(() => FM.audio.beep(f, 0.1, 0.05), 120 + k * 110));
          }
        }
        render();
      }

      function render() {
        const sunk = ships.filter((s) => s.hits.size === s.len).length;
        let g = '<span></span>' + COLS.split('').map((c) => '<span class="lbl">' + c + '</span>').join('');
        for (let r = 0; r < N; r++) {
          g += '<span class="lbl">' + (r + 1) + '</span>';
          for (let c = 0; c < N; c++) {
            const i = r * N + c;
            const st = board[i];
            const ch = ['·', 'o', 'X', '#'][st];
            const cls = ['', 'miss', 'hit', 'sunk'][st];
            g += '<button type="button" class="naval-cell ' + cls + '" data-i="' + i + '" aria-label="' + COLS[c] + (r + 1) + '"' + (st || over ? ' disabled' : '') + '>' + ch + '</button>';
          }
        }
        el.innerHTML =
          '<p class="d-small">&gt;&gt;&gt; python naval.py</p>' +
          '<div class="naval">' +
            '<div class="naval-grid" role="grid" aria-label="' + L('Tablero', 'Board') + '">' + g + '</div>' +
            '<div class="naval-side">' +
              '<p class="d-msg" style="margin-top:0">' + L('Disparos', 'Shots') + ': ' + shots + '   ' + L('Hundidos', 'Sunk') + ': ' + sunk + '/3</p>' +
              '<ul class="naval-log">' + log.slice(0, 5).map((l) => '<li>' + esc(l) + '</li>').join('') + '</ul>' +
              '<p class="d-row" style="margin:.8em 0 0"><button type="button" class="btn btn-small" data-new>' + L('Nueva partida', 'New match') + '</button></p>' +
              '<p class="d-small">' + L('Elegí una casilla para disparar. Cada partida ubica los barcos al azar.', 'Pick a cell to fire. Ships are placed at random every match.') + '</p>' +
            '</div>' +
          '</div>';
      }

      el.addEventListener('click', onClick);
      function onClick(e) {
        const c = e.target.closest('.naval-cell');
        if (c) { fire(Number(c.dataset.i)); const n = el.querySelector('[data-i="' + c.dataset.i + '"]'); if (n && !n.disabled) n.focus(); return; }
        if (e.target.closest('[data-new]')) { FM.audio.click(); reset(); }
      }
      reset();
      return () => el.removeEventListener('click', onClick);
    },
  };

  /* ----------------------------------------------------------------------
     alarma.hex — teclado, LCD y sensor del ATmega328P
     ---------------------------------------------------------------------- */
  demos.alarma = {
    mount(el) {
      const PIN = '1234';
      let mode = 'armed'; // armed | alarm | disarmed | locked
      let pin = '';
      let fails = 0;
      let flash = null;
      let sirenTimer = null;
      let timers = [];
      const later = (fn, ms) => { const id = setTimeout(fn, ms); timers.push(id); return id; };

      const pad16 = (s) => (s + '                ').slice(0, 16);
      function lcdLines() {
        if (flash) return flash;
        const mask = ('*'.repeat(pin.length) + '____').slice(0, 4);
        if (mode === 'alarm') return [L('!! ALARMA !!', '!! ALARM !!'), 'PIN: ' + mask];
        if (mode === 'locked') return [L('BLOQUEADO', 'LOCKED'), L('ESPERE 5 s', 'WAIT 5 s')];
        if (mode === 'disarmed') return [L('DESARMADO', 'DISARMED'), L('# PARA ARMAR', '# TO ARM')];
        return [L('SISTEMA ARMADO', 'SYSTEM ARMED'), 'PIN: ' + mask];
      }

      function render() {
        const [a, b] = lcdLines();
        const armOn = mode === 'armed' || mode === 'alarm';
        el.innerHTML =
          '<div class="alarm">' +
            '<div class="alarm-dev">' +
              '<pre class="lcd" aria-live="polite">' + esc(pad16(a)) + '\n' + esc(pad16(b)) + '</pre>' +
              '<div class="keypad" role="group" aria-label="' + L('Teclado', 'Keypad') + '">' +
                ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'].map((k) => '<button type="button" data-k="' + k + '">' + k + '</button>').join('') +
              '</div>' +
              '<div class="leds"><span><i class="' + (armOn ? 'on' : '') + (mode === 'alarm' ? ' blink' : '') + '"></i>ARM</span><span><i class="g ' + (mode === 'disarmed' ? 'on' : '') + '"></i>OK</span></div>' +
            '</div>' +
            '<div class="alarm-side">' +
              '<p class="d-row" style="margin-top:0"><button type="button" class="btn btn-small" data-intrude>' + L('Simular intrusión', 'Simulate intrusion') + '</button></p>' +
              '<p class="d-small">' + L('PIN de prueba: 1234. # confirma, * borra. Con el sistema armado, la intrusión dispara la sirena.', 'Test PIN: 1234. # confirms, * clears. While armed, an intrusion triggers the siren.') + '</p>' +
              '<p class="d-small">ATmega328P @ 16 MHz, MPLAB X</p>' +
            '</div>' +
          '</div>';
      }

      function siren(on) {
        clearInterval(sirenTimer);
        sirenTimer = null;
        if (on) {
          FM.audio.alarm();
          sirenTimer = setInterval(FM.audio.alarm, 420);
          later(() => { clearInterval(sirenTimer); sirenTimer = null; }, 9000);
        }
      }

      function show(lines, ms) {
        flash = lines;
        render();
        later(() => { flash = null; render(); }, ms);
      }

      function key(k) {
        if (mode === 'locked') return;
        FM.audio.blip(880, 0.03);
        if (k === '*') { pin = ''; render(); return; }
        if (k === '#') {
          if (mode === 'disarmed') {
            show([L('ARMANDO...', 'ARMING...'), L('SALGA YA', 'EXIT NOW')], 1400);
            later(() => { mode = 'armed'; pin = ''; render(); FM.audio.beep(660, 0.12, 0.05); }, 1400);
            return;
          }
          if (pin === PIN) {
            mode = 'disarmed';
            pin = '';
            fails = 0;
            siren(false);
            FM.audio.beep(784, 0.08, 0.05);
            setTimeout(() => FM.audio.beep(1046, 0.12, 0.05), 100);
            render();
          } else {
            pin = '';
            fails++;
            FM.audio.beep(160, 0.25, 0.06);
            if (fails >= 3) {
              const prev = mode;
              mode = 'locked';
              render();
              later(() => { mode = prev; fails = 0; render(); }, 5000);
            } else show([L('PIN INCORRECTO', 'WRONG PIN'), L('INTENTO ', 'TRY ') + fails + '/3'], 1200);
          }
          return;
        }
        if (pin.length < 4) pin += k;
        render();
      }

      function onClick(e) {
        const b = e.target.closest('[data-k]');
        if (b) { key(b.dataset.k); return; }
        if (e.target.closest('[data-intrude]')) {
          if (mode === 'armed') {
            mode = 'alarm';
            render();
            siren(true);
          } else if (mode === 'disarmed') {
            show([L('SENSOR: PUERTA', 'SENSOR: DOOR'), L('SIN ALARMA', 'NO ALARM')], 1300);
            FM.audio.blip(440, 0.05);
          }
        }
      }
      el.addEventListener('click', onClick);
      render();
      return () => {
        el.removeEventListener('click', onClick);
        siren(false);
        timers.forEach(clearTimeout);
      };
    },
  };

  /* ----------------------------------------------------------------------
     duelbot.tg — bot de Telegram con duelo en tiempo real
     ---------------------------------------------------------------------- */
  demos.bot = {
    mount(el) {
      let game = null;
      let busy = false;
      let timers = [];
      const later = (fn, ms) => { const id = setTimeout(fn, ms); timers.push(id); };
      const RIVAL = 'Ana';
      const me = L('Vos', 'You');
      const CMDS = {
        start: { es: '/start', en: '/start' },
        duel: { es: '/duelo', en: '/duel' },
        roll: { es: '/tirar', en: '/roll' },
        status: { es: '/estado', en: '/status' },
      };

      el.innerHTML =
        '<div class="chat" aria-live="polite"></div>' +
        '<div class="d-row chat-cmds">' +
          Object.keys(CMDS).map((id) => '<button type="button" class="btn btn-small" data-c="' + id + '">' + CMDS[id][FM.lang] + '</button>').join('') +
        '</div>' +
        '<div class="score" aria-live="polite"></div>';
      const chat = el.querySelector('.chat');
      const score = el.querySelector('.score');

      function msg(who, text, cls) {
        const d = document.createElement('div');
        d.className = 'msg ' + cls;
        d.innerHTML = (who ? '<b>' + esc(who) + '</b>' : '') + esc(text);
        chat.appendChild(d);
        chat.scrollTop = chat.scrollHeight;
        if (cls === 'bot') FM.audio.blip(990, 0.03);
      }
      function typing(ms, fn) {
        busy = true;
        const d = document.createElement('div');
        d.className = 'msg sys';
        d.textContent = L('DuelBot está escribiendo...', 'DuelBot is typing...');
        chat.appendChild(d);
        chat.scrollTop = chat.scrollHeight;
        later(() => { d.remove(); busy = false; fn(); }, ms);
      }
      function renderScore() {
        score.textContent = game && game.on ? `${me} ${game.a} : ${game.b} ${RIVAL}` : '';
      }
      const bot = (t) => msg('DuelBot', t, 'bot');

      function run(cmd) {
        if (busy || !CMDS[cmd]) return;
        msg(me, CMDS[cmd][FM.lang], 'me');
        if (cmd === 'start') {
          typing(500, () => bot(L('¡Hola! Soy DuelBot. Retá a alguien con /duelo y ganá llegando a 3 puntos.', 'Hi! I am DuelBot. Challenge someone with /duel and win by reaching 3 points.')));
        } else if (cmd === 'duel') {
          if (game && game.on) { typing(400, () => bot(L('Ya hay un duelo en curso. Usá /tirar.', 'A duel is already running. Use /roll.'))); return; }
          const id = 400 + rnd(500);
          typing(450, () => {
            bot(L(`Partida #${id} creada. Esperando rival...`, `Match #${id} created. Waiting for an opponent...`));
            later(() => {
              msg('', L(`${RIVAL} se unió a la partida.`, `${RIVAL} joined the match.`), 'sys');
              game = { on: true, a: 0, b: 0 };
              renderScore();
              typing(500, () => bot(L('¡Empieza el duelo! Cada uno tira un dado: gana la ronda el más alto. Usá /tirar.', 'The duel begins! Each player rolls a die, highest wins the round. Use /roll.')));
            }, 1100);
          });
        } else if (cmd === 'roll') {
          if (!game || !game.on) { typing(400, () => bot(L('No hay partida en curso. Empezá una con /duelo.', 'No match in progress. Start one with /duel.'))); return; }
          const a = 1 + rnd(6);
          typing(450, () => {
            bot(L(`Sacaste ${a}.`, `You rolled ${a}.`));
            later(() => {
              const b = 1 + rnd(6);
              bot(L(`${RIVAL} sacó ${b}.`, `${RIVAL} rolled ${b}.`));
              if (a > b) game.a++;
              else if (b > a) game.b++;
              renderScore();
              const res = a === b ? L('Empate, nadie suma.', 'Tie, no points.') : (a > b ? L('Punto para vos.', 'Point for you.') : L(`Punto para ${RIVAL}.`, `Point for ${RIVAL}.`));
              later(() => {
                bot(res + ` (${game.a}-${game.b})`);
                if (game.a === 3 || game.b === 3) {
                  const win = game.a === 3;
                  game.on = false;
                  later(() => {
                    bot(win ? L(`¡Ganaste el duelo ${game.a}-${game.b}!`, `You won the duel ${game.a}-${game.b}!`) : L(`${RIVAL} ganó ${game.b}-${game.a}. Revancha con /duelo.`, `${RIVAL} won ${game.b}-${game.a}. Rematch with /duel.`));
                    if (win) [523, 659, 784].forEach((f, k) => setTimeout(() => FM.audio.beep(f, 0.1, 0.05), k * 110));
                  }, 400);
                }
              }, 350);
            }, 800);
          });
        } else if (cmd === 'status') {
          typing(350, () => bot(game && game.on ? L(`Marcador: ${me} ${game.a} - ${game.b} ${RIVAL}.`, `Score: you ${game.a} - ${game.b} ${RIVAL}.`) : L('No hay partida en curso.', 'No match in progress.')));
        }
      }

      function onClick(e) {
        const b = e.target.closest('[data-c]');
        if (b) run(b.dataset.c);
      }
      el.addEventListener('click', onClick);
      msg('', L('Tocá un comando para hablar con el bot.', 'Tap a command to talk to the bot.'), 'sys');
      return () => { el.removeEventListener('click', onClick); timers.forEach(clearTimeout); };
    },
  };

  /* ----------------------------------------------------------------------
     arboles.html — mapa de árboles frutales (datos de ejemplo)
     ---------------------------------------------------------------------- */
  demos.mapa = {
    mount(el) {
      const SPECIES = [
        { id: 'naranjo', es: 'Naranjo', en: 'Orange', se: 'mayo a agosto', sn: 'May to August' },
        { id: 'limonero', es: 'Limonero', en: 'Lemon', se: 'todo el año', sn: 'all year round' },
        { id: 'mandarino', es: 'Mandarino', en: 'Mandarin', se: 'abril a julio', sn: 'April to July' },
        { id: 'pomelo', es: 'Pomelo', en: 'Grapefruit', se: 'junio a septiembre', sn: 'June to September' },
      ];
      const W = 600;
      const H = 280;
      const plazas = [[230, 88, 92, 72], [420, 178, 92, 72]];
      // Generador con semilla: siempre las mismas posiciones
      let seed = 7;
      const sr = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
      const trees = [];
      for (let i = 0; i < 30; i++) {
        let x, y;
        if (i < 12) {
          const p = plazas[i % 2];
          x = p[0] + 12 + sr() * (p[2] - 24);
          y = p[1] + 12 + sr() * (p[3] - 24);
        } else {
          const vertical = sr() < 0.5;
          if (vertical) { x = 120 + Math.floor(sr() * 9) * 55 + (sr() < 0.5 ? -7 : 7); y = 15 + sr() * 250; }
          else { y = 45 + Math.floor(sr() * 5) * 45 + (sr() < 0.5 ? -7 : 7); x = 110 + sr() * 470; }
        }
        trees.push({ n: i + 1, x, y, sp: SPECIES[Math.floor(sr() * 4)], plaza: i < 12 });
      }
      let filter = 'all';
      let sel = null;

      function shape(t) {
        const i = SPECIES.indexOf(t.sp);
        const x = t.x.toFixed(1);
        const y = t.y.toFixed(1);
        if (i === 0) return '<circle cx="' + x + '" cy="' + y + '" r="6"/>';
        if (i === 1) return '<circle cx="' + x + '" cy="' + y + '" r="6"/>';
        if (i === 2) return '<rect x="' + (t.x - 5.5).toFixed(1) + '" y="' + (t.y - 5.5).toFixed(1) + '" width="11" height="11"/>';
        return '<path d="M' + x + ' ' + (t.y - 7).toFixed(1) + 'L' + (t.x + 7).toFixed(1) + ' ' + (t.y + 5).toFixed(1) + 'L' + (t.x - 7).toFixed(1) + ' ' + (t.y + 5).toFixed(1) + 'Z"/>';
      }

      function svg() {
        let s = '<svg class="map-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + L('Mapa de ejemplo de Salto con árboles frutales', 'Sample map of Salto with fruit trees') + '">';
        s += '<path class="river" d="M0 0H70C60 40 84 80 66 120C52 160 82 200 64 240C58 255 66 270 62 280H0Z"/>';
        s += '<text class="river-l" transform="translate(30 200) rotate(-90)">' + L('Río Uruguay', 'Uruguay River') + '</text>';
        for (let x = 120; x < W; x += 55) s += '<line class="street" x1="' + x + '" y1="0" x2="' + x + '" y2="' + H + '"/>';
        for (let y = 45; y < H; y += 45) s += '<line class="street" x1="95" y1="' + y + '" x2="' + W + '" y2="' + y + '"/>';
        plazas.forEach((p) => { s += '<rect class="plaza" x="' + p[0] + '" y="' + p[1] + '" width="' + p[2] + '" height="' + p[3] + '"/>'; });
        trees.forEach((t) => {
          const i = SPECIES.indexOf(t.sp);
          const off = filter !== 'all' && filter !== t.sp.id;
          s += '<g class="tree' + (i === 0 ? ' f0' : '') + (off ? ' off' : '') + (sel === t ? ' sel' : '') + '" data-n="' + t.n + '" tabindex="' + (off ? -1 : 0) + '" role="button" aria-label="' + esc(t.sp[FM.lang] + ' #' + t.n) + '">' + shape(t) + '</g>';
        });
        return s + '</svg>';
      }

      function render() {
        const count = (id) => trees.filter((t) => t.sp.id === id).length;
        const info = sel
          ? `${sel.sp[FM.lang]} #${String(sel.n).padStart(2, '0')}. ${L('Cosecha', 'Harvest')}: ${FM.lang === 'en' ? sel.sp.sn : sel.sp.se}. ${L('Ubicación', 'Spot')}: ${sel.plaza ? L('plaza', 'square') : L('vereda', 'sidewalk')}.`
          : L('Tocá un árbol para ver la variedad y cuándo da fruta.', 'Tap a tree to see its variety and when it bears fruit.');
        el.innerHTML =
          '<div class="map-wrap">' + svg() + '</div>' +
          '<div class="map-legend d-row" role="group" aria-label="' + L('Filtrar por variedad', 'Filter by variety') + '">' +
            '<button type="button" class="btn btn-small" data-f="all" aria-pressed="' + (filter === 'all') + '">' + L('Todos', 'All') + ' (' + trees.length + ')</button>' +
            SPECIES.map((sp, i) => '<button type="button" class="btn btn-small" data-f="' + sp.id + '" aria-pressed="' + (filter === sp.id) + '">' + ['●', '○', '■', '▲'][i] + ' ' + sp[FM.lang] + ' (' + count(sp.id) + ')</button>').join('') +
          '</div>' +
          '<p class="d-msg">' + esc(info) + '</p>' +
          '<p class="d-small">' + L('Datos de ejemplo para la demo.', 'Sample data for the demo.') + '</p>';
      }

      function pick(n) {
        sel = trees.find((t) => t.n === n) || null;
        FM.audio.blip(740, 0.04);
        render();
        const g = el.querySelector('.tree[data-n="' + n + '"]');
        if (g) g.focus();
      }
      function onClick(e) {
        const g = e.target.closest('.tree');
        if (g) { pick(Number(g.dataset.n)); return; }
        const f = e.target.closest('[data-f]');
        if (f) {
          filter = f.dataset.f;
          if (sel && filter !== 'all' && sel.sp.id !== filter) sel = null;
          FM.audio.click();
          render();
        }
      }
      function onKey(e) {
        const g = e.target.closest && e.target.closest('.tree');
        if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pick(Number(g.dataset.n)); }
      }
      el.addEventListener('click', onClick);
      el.addEventListener('keydown', onKey);
      render();
      return () => { el.removeEventListener('click', onClick); el.removeEventListener('keydown', onKey); };
    },
  };

  /* ----------------------------------------------------------------------
     tienda.gx — inventario, pedidos y ventas
     ---------------------------------------------------------------------- */
  demos.tienda = {
    mount(el) {
      const items = [
        { es: 'Auriculares inalámbricos', en: 'Wireless headphones', price: 2490, stock: 6 },
        { es: 'Teclado mecánico', en: 'Mechanical keyboard', price: 3290, stock: 3 },
        { es: 'Mouse inalámbrico', en: 'Wireless mouse', price: 990, stock: 9 },
        { es: 'Cable USB-C', en: 'USB-C cable', price: 290, stock: 14 },
        { es: 'Parlante bluetooth', en: 'Bluetooth speaker', price: 1890, stock: 2 },
      ];
      const clients = ['Lucía P.', 'Martín G.', 'Sofía R.', 'Diego M.', 'Valentina S.', 'Joaquín F.'];
      const orders = [];
      let tab = 'inv';
      let sales = 0;

      function render() {
        const units = items.reduce((a, b) => a + b.stock, 0);
        let body;
        if (tab === 'inv') {
          body = '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>' + L('Producto', 'Product') + '</th><th class="num">Stock</th><th class="num">' + L('Precio', 'Price') + '</th><th></th></tr></thead><tbody>' +
            items.map((it, i) => {
              const low = it.stock <= 2;
              return '<tr><td>' + esc(it[FM.lang]) + '</td>' +
                '<td class="num' + (low ? ' warn' : '') + '">' + (it.stock === 0 ? L('sin stock', 'out') : it.stock) + '</td>' +
                '<td class="num">' + money(it.price) + '</td>' +
                '<td><span class="d-row" style="flex-wrap:nowrap;gap:6px">' +
                  '<button type="button" class="btn btn-small" data-sell="' + i + '"' + (it.stock === 0 ? ' disabled' : '') + '>' + L('Vender', 'Sell') + '</button>' +
                  '<button type="button" class="btn btn-small" data-add="' + i + '">+5</button>' +
                '</span></td></tr>';
            }).join('') + '</tbody></table></div>';
        } else {
          body = orders.length
            ? '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>N.º</th><th>' + L('Cliente', 'Customer') + '</th><th>' + L('Producto', 'Product') + '</th><th class="num">Total</th></tr></thead><tbody>' +
              orders.slice().reverse().slice(0, 6).map((o) => '<tr><td>' + o.id + '</td><td>' + esc(o.client) + '</td><td>' + esc(items[o.item][FM.lang]) + '</td><td class="num">' + money(o.total) + '</td></tr>').join('') +
              '</tbody></table></div>'
            : '<p class="d-small">' + L('Todavía no hay pedidos. Vendé algo desde Inventario.', 'No orders yet. Sell something from Inventory.') + '</p>';
        }
        el.innerHTML =
          '<div class="shop-kpis">' +
            '<div class="kpi"><b>' + units + '</b><span>' + L('unidades en stock', 'units in stock') + '</span></div>' +
            '<div class="kpi"><b>' + orders.length + '</b><span>' + L('pedidos', 'orders') + '</span></div>' +
            '<div class="kpi"><b>' + money(sales) + '</b><span>' + L('ventas', 'sales') + '</span></div>' +
          '</div>' +
          '<div class="shop-tabs" role="tablist">' +
            '<button type="button" class="btn btn-small" role="tab" data-tab="inv" aria-selected="' + (tab === 'inv') + '">' + L('Inventario', 'Inventory') + '</button>' +
            '<button type="button" class="btn btn-small" role="tab" data-tab="ord" aria-selected="' + (tab === 'ord') + '">' + L('Pedidos', 'Orders') + ' (' + orders.length + ')</button>' +
          '</div>' + body +
          '<p class="d-small">' + L('Las existencias bajas se marcan con "!". Al vender se crea un pedido y se actualizan los totales.', 'Low stock is flagged with "!". Selling creates an order and updates the totals.') + '</p>';
      }

      function onClick(e) {
        const s = e.target.closest('[data-sell]');
        const a = e.target.closest('[data-add]');
        const t = e.target.closest('[data-tab]');
        if (s) {
          const i = Number(s.dataset.sell);
          if (items[i].stock <= 0) return;
          items[i].stock--;
          sales += items[i].price;
          orders.push({ id: 1001 + orders.length, client: clients[rnd(clients.length)], item: i, total: items[i].price });
          FM.audio.blip(1180, 0.05);
          render();
          const again = el.querySelector('[data-sell="' + i + '"]');
          if (again && !again.disabled) again.focus();
        } else if (a) {
          items[Number(a.dataset.add)].stock += 5;
          FM.audio.blip(600, 0.05);
          render();
          const again = el.querySelector('[data-add="' + a.dataset.add + '"]');
          if (again) again.focus();
        } else if (t) {
          tab = t.dataset.tab;
          FM.audio.click();
          render();
        }
      }
      el.addEventListener('click', onClick);
      render();
      return () => el.removeEventListener('click', onClick);
    },
  };

  /* ----------------------------------------------------------------------
     tapas.ino — clasificador de tapas por color
     ---------------------------------------------------------------------- */
  demos.tapas = {
    mount(el) {
      const COLORS = [
        { es: 'ROJO', en: 'RED', css: '#e5484d', rgb: [212, 48, 51] },
        { es: 'AZUL', en: 'BLUE', css: '#3e7bfa', rgb: [40, 92, 225] },
        { es: 'VERDE', en: 'GREEN', css: '#3dd68c', rgb: [45, 190, 110] },
        { es: 'AMARILLO', en: 'YELLOW', css: '#f5d90a', rgb: [236, 210, 30] },
      ];
      el.innerHTML =
        '<div class="sorter">' +
          '<canvas aria-label="' + L('Animación del clasificador de tapas', 'Cap sorter animation') + '" role="img"></canvas>' +
          '<div class="bins">' + COLORS.map((c, i) => '<div><i style="background:' + c.css + '"></i>' + c[FM.lang] + '<b data-bin="' + i + '">0</b></div>').join('') + '</div>' +
          '<pre class="serial" aria-hidden="true"></pre>' +
          '<p class="d-row" style="margin:.6em 0 0"><button type="button" class="btn btn-small btn-solid" data-run>' + L('Encender cinta', 'Start belt') + '</button><button type="button" class="btn btn-small" data-reset>' + L('Reiniciar', 'Reset') + '</button></p>' +
          '<p class="d-small">' + L('El sensor lee RGB, decide el contenedor y el servo desvía la tapa. Monitor serie abajo.', 'The sensor reads RGB, picks a bin and the servo diverts the cap. Serial monitor below.') + '</p>' +
        '</div>';
      const cv = el.querySelector('canvas');
      const ctx = cv.getContext('2d');
      const serial = el.querySelector('.serial');
      const runBtn = el.querySelector('[data-run]');
      let W = 0;
      const H = 190;
      let running = false;
      let raf = 0;
      let last = 0;
      let spawnT = 0;
      let belt = 0;
      let caps = [];
      let counts = [0, 0, 0, 0];
      let lines = ['> tapas.ino  v1.0', L('> listo. esperando tapas...', '> ready. waiting for caps...')];
      let ph = '#ffb340';
      let phDim = '#c2832a';

      function readColors() {
        const cs = getComputedStyle(document.documentElement);
        ph = cs.getPropertyValue('--ph').trim() || ph;
        phDim = cs.getPropertyValue('--ph-dim').trim() || phDim;
      }
      function size() {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        W = cv.clientWidth || 500;
        cv.width = W * dpr;
        cv.height = H * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        draw();
      }
      const geo = () => ({
        beltY: 62, beltX0: 16, beltX1: W * 0.56, sensorX: W * 0.32,
        bins: COLORS.map((_, i) => W * (0.36 + i * 0.165) + W * 0.07),
        binW: W * 0.13, binY: 148,
      });
      function log(s) {
        lines.push(s);
        if (lines.length > 5) lines = lines.slice(-5);
        serial.textContent = lines.join('\n');
      }

      function draw() {
        const g = geo();
        ctx.clearRect(0, 0, W, H);
        ctx.font = '14px VT323, monospace';
        ctx.lineWidth = 2;
        // cinta
        ctx.strokeStyle = ph;
        ctx.beginPath();
        ctx.moveTo(g.beltX0, g.beltY + 11);
        ctx.lineTo(g.beltX1, g.beltY + 11);
        ctx.moveTo(g.beltX0, g.beltY + 19);
        ctx.lineTo(g.beltX1, g.beltY + 19);
        ctx.stroke();
        ctx.fillStyle = phDim;
        for (let x = g.beltX0 + (belt % 16); x < g.beltX1; x += 16) ctx.fillRect(x, g.beltY + 14, 7, 2);
        // rodillos
        [g.beltX0 + 4, g.beltX1 - 4].forEach((x) => { ctx.beginPath(); ctx.arc(x, g.beltY + 15, 5, 0, Math.PI * 2); ctx.stroke(); });
        // sensor
        const near = caps.some((c) => c.stage === 0 && Math.abs(c.x - g.sensorX) < 12);
        ctx.strokeStyle = ph;
        ctx.strokeRect(g.sensorX - 16, 12, 32, 20);
        ctx.fillStyle = ph;
        ctx.fillText('RGB', g.sensorX - 11, 27);
        if (near) {
          ctx.fillStyle = 'rgba(255,255,255,.18)';
          ctx.beginPath();
          ctx.moveTo(g.sensorX - 6, 32);
          ctx.lineTo(g.sensorX + 6, 32);
          ctx.lineTo(g.sensorX + 12, g.beltY + 8);
          ctx.lineTo(g.sensorX - 12, g.beltY + 8);
          ctx.fill();
        }
        // sensor IR al inicio
        ctx.strokeRect(g.beltX0 + 26, 16, 26, 18);
        ctx.fillStyle = phDim;
        ctx.fillText('IR', g.beltX0 + 32, 30);
        // contenedores
        g.bins.forEach((x, i) => {
          ctx.strokeStyle = ph;
          ctx.beginPath();
          ctx.moveTo(x - g.binW / 2, g.binY);
          ctx.lineTo(x - g.binW / 2 + 4, H - 6);
          ctx.lineTo(x + g.binW / 2 - 4, H - 6);
          ctx.lineTo(x + g.binW / 2, g.binY);
          ctx.stroke();
          ctx.fillStyle = COLORS[i].css;
          ctx.fillRect(x - 6, H - 16, 12, 4);
        });
        // servo
        const target = caps.find((c) => c.stage === 1);
        const ang = target ? Math.atan2(g.binY - g.beltY, g.bins[target.bin] - g.beltX1) : Math.PI / 2.4;
        ctx.strokeStyle = ph;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(g.beltX1 + 4, g.beltY + 18);
        ctx.lineTo(g.beltX1 + 4 + Math.cos(ang) * 30, g.beltY + 18 + Math.sin(ang) * 30);
        ctx.stroke();
        ctx.lineWidth = 2;
        // tapas
        caps.forEach((c) => {
          ctx.fillStyle = COLORS[c.color].css;
          ctx.beginPath();
          ctx.arc(c.x, c.y, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(0,0,0,.45)';
          ctx.beginPath();
          ctx.arc(c.x, c.y, 4.5, 0, Math.PI * 2);
          ctx.stroke();
        });
      }

      function step(now) {
        const dt = Math.min(48, now - (last || now));
        last = now;
        const g = geo();
        belt += dt * 0.09;
        spawnT -= dt;
        if (spawnT <= 0 && caps.filter((c) => c.stage === 0).length < 5) {
          spawnT = 700 + Math.random() * 500;
          caps.push({ x: g.beltX0 + 8, y: g.beltY + 2, color: rnd(4), stage: 0, read: false, t: 0 });
          log('[IR]  ' + L('tapa detectada', 'cap detected'));
        }
        caps.forEach((c) => {
          if (c.stage === 0) {
            c.x += dt * 0.09;
            if (!c.read && c.x >= g.sensorX) {
              c.read = true;
              c.bin = c.color;
              const [r, gg, b] = COLORS[c.color].rgb.map((v) => Math.max(0, Math.min(255, v + rnd(21) - 10)));
              log(`[RGB] R:${String(r).padStart(3)} G:${String(gg).padStart(3)} B:${String(b).padStart(3)} -> ${COLORS[c.color][FM.lang]}`);
              FM.audio.blip(1500, 0.02);
            }
            if (c.x >= g.beltX1) { c.stage = 1; c.t = 0; c.x0 = c.x; c.y0 = c.y; }
          } else if (c.stage === 1) {
            c.t += dt / 520;
            const p = Math.min(1, c.t);
            c.x = c.x0 + (g.bins[c.bin] - c.x0) * p;
            c.y = c.y0 + (g.binY + 18 - c.y0) * (p * p);
            if (p >= 1) {
              c.stage = 2;
              counts[c.bin]++;
              const b = el.querySelector('[data-bin="' + c.bin + '"]');
              if (b) b.textContent = counts[c.bin];
              FM.audio.tick();
            }
          }
        });
        caps = caps.filter((c) => c.stage < 2);
        draw();
        if (running) raf = requestAnimationFrame(step);
      }

      function setRunning(on) {
        running = on;
        runBtn.textContent = on ? L('Pausar', 'Pause') : L('Encender cinta', 'Start belt');
        runBtn.classList.toggle('btn-solid', !on);
        if (on) {
          last = 0;
          log(L('> motor ON', '> motor ON'));
          raf = requestAnimationFrame(step);
        } else {
          cancelAnimationFrame(raf);
          log(L('> motor OFF', '> motor OFF'));
        }
      }

      function onClick(e) {
        if (e.target.closest('[data-run]')) { FM.audio.click(); setRunning(!running); }
        else if (e.target.closest('[data-reset]')) {
          FM.audio.click();
          caps = [];
          counts = [0, 0, 0, 0];
          el.querySelectorAll('[data-bin]').forEach((b) => { b.textContent = '0'; });
          lines = ['> tapas.ino  v1.0', L('> contadores en cero', '> counters reset')];
          serial.textContent = lines.join('\n');
          draw();
        }
      }
      const onPh = () => { readColors(); draw(); };
      el.addEventListener('click', onClick);
      document.addEventListener('fm:phosphor', onPh);
      const ro = 'ResizeObserver' in window ? new ResizeObserver(size) : null;
      if (ro) ro.observe(cv);
      readColors();
      serial.textContent = lines.join('\n');
      size();
      return () => {
        running = false;
        cancelAnimationFrame(raf);
        el.removeEventListener('click', onClick);
        document.removeEventListener('fm:phosphor', onPh);
        if (ro) ro.disconnect();
      };
    },
  };

  /* ----------------------------------------------------------------------
     portfolio.exe — el panel de este mismo monitor
     ---------------------------------------------------------------------- */
  demos.portfolio = {
    mount(el) {
      const crt = FM.crt;
      el.innerHTML =
        '<p class="d-small" style="margin-top:0">' + L('Ya estás usando la demo. Estos botones controlan el monitor:', "You're already using the demo. These buttons drive the monitor:") + '</p>' +
        '<div class="selfpanel">' +
          '<button type="button" class="btn btn-small" data-a="degauss">Degauss</button>' +
          '<button type="button" class="btn btn-small" data-a="glitch">' + L('Glitch de VHS', 'VHS glitch') + '</button>' +
          '<button type="button" class="btn btn-small" data-a="phosphor">' + L('Cambiar fósforo', 'Switch phosphor') + '</button>' +
          '<button type="button" class="btn btn-small" data-a="rain">' + L('Que llueva', 'Make it rain') + '</button>' +
          '<button type="button" class="btn btn-small" data-a="term">' + L('Ir a la terminal', 'Go to the terminal') + '</button>' +
          '<button type="button" class="btn btn-small" data-a="reboot">' + L('Reiniciar con BIOS', 'Reboot with BIOS') + '</button>' +
        '</div>' +
        '<p class="selfstats" aria-live="off"></p>';
      const stats = el.querySelector('.selfstats');
      const upd = () => {
        const s = crt.uptime();
        const t = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
        stats.textContent = L(`Encendido hace ${t}. 0 frameworks, 1 monitor, 7 archivos JS.`, `Powered on for ${t}. 0 frameworks, 1 monitor, 7 JS files.`);
      };
      upd();
      const iv = setInterval(upd, 1000);
      function onClick(e) {
        const b = e.target.closest('[data-a]');
        if (!b) return;
        const a = b.dataset.a;
        if (a === 'degauss') crt.degauss();
        else if (a === 'glitch') { FM.audio.static(0.45, 0.12); crt.glitch(520, { strong: true }); }
        else if (a === 'phosphor') crt.nextPhosphor();
        else if (a === 'rain') crt.rain();
        else if (a === 'term') crt.seekTo('#terminal').then(() => FM.terminal.focus());
        else if (a === 'reboot') crt.reboot();
      }
      el.addEventListener('click', onClick);
      return () => { clearInterval(iv); el.removeEventListener('click', onClick); };
    },
  };

  FM.demos = demos;
})();
