/* ==========================================================================
   Terminal FM-DOS: comandos, historial, autocompletado y easter eggs
   ========================================================================== */
window.FM = window.FM || {};

(function () {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const L = (es, en) => (FM.lang === 'en' ? en : es);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const PS1 = 'franco@fm-26:~$';

  let out, input, form, body, hints;
  const history = [];
  let hIdx = 0;
  let typed = 0;
  let busy = false;

  function print(html, cls) {
    const p = document.createElement('p');
    if (cls) p.className = cls;
    p.innerHTML = html;
    out.appendChild(p);
    body.scrollTop = body.scrollHeight;
    return p;
  }
  const blank = () => print('&nbsp;');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const link = (label, action) => '<button type="button" class="t-link" data-act="' + esc(action) + '">' + esc(label) + '</button>';

  function welcome() {
    out.innerHTML = '';
    print('FM-DOS 2.6 (tty1)', 't-dim');
    print(L('Escribí <span class="t-hi">ayuda</span> y presioná Enter. Tab autocompleta, ↑↓ recorren el historial.', 'Type <span class="t-hi">help</span> and press Enter. Tab autocompletes, ↑↓ walk the history.'));
  }

  /* ---------- Comandos ---------- */
  const CMDS = [];
  function def(names, desc, run, hidden) { CMDS.push({ names, desc, run, hidden: !!hidden }); }
  const find = (n) => CMDS.find((c) => c.names.includes(n));

  def(['ayuda', 'help', '?'], { es: 'lista los comandos', en: 'list the commands' }, () => {
    print(L('Comandos disponibles:', 'Available commands:'), 't-hi');
    CMDS.filter((c) => !c.hidden).forEach((c) => {
      const name = FM.lang === 'en' ? (c.names[1] || c.names[0]) : c.names[0];
      print('  ' + esc(name.padEnd(12, ' ')) + '<span class="t-dim">' + esc(FM.tx(c.desc)) + '</span>');
    });
    print(L('Hay algunos comandos ocultos. Curioseá.', 'There are a few hidden commands. Go explore.'), 't-dim');
  });

  def(['sobremi', 'about', 'sobre_mi', 'whois'], { es: 'quién soy, en corto', en: 'who I am, briefly' }, () => {
    print(L('Franco Malugani. Estudiante de Analista Programador (UCU, 4.º semestre) en Salto, Uruguay.', 'Franco Malugani. Programmer Analyst student (UCU, 4th semester) in Salto, Uruguay.'), 't-hi');
    print(L('Me interesa todo el recorrido de un sistema: base de datos, lógica, web y hardware.', 'I care about the whole path of a system: database, logic, web and hardware.'));
    print(link(L('ir a la sección', 'go to the section'), 'seek:#sobre-mi'));
  });

  def(['neofetch'], { es: 'ficha técnica con paraguas', en: 'tech sheet with umbrella' }, () => {
    const info = FM.DATA.neofetch[FM.lang];
    const art = FM.DATA.umbrella;
    const rows = Math.max(art.length, info.length + 2);
    for (let i = 0; i < rows; i++) {
      const a = (art[i] || '').padEnd(40, ' ');
      let r = '';
      if (i === 0) r = '<span class="t-hi">franco@malugani</span>';
      else if (i === 1) r = '---------------';
      else if (info[i - 2]) r = '<span class="t-hi">' + esc(info[i - 2][0]) + ':</span> ' + esc(info[i - 2][1]);
      print('<span class="t-dim">' + esc(a) + '</span>' + r);
    }
  });

  def(['stack', 'stack', 'skills'], { es: 'tecnologías y herramientas', en: 'technologies and tools' }, () => {
    FM.DATA.stack.forEach((g) => {
      print(esc(FM.tx(g.group)), 't-hi');
      print('  ' + g.items.map((it) => esc(FM.tx(it.k))).join(', '));
    });
    print(link(L('abrir el setup de BIOS', 'open the BIOS setup'), 'seek:#stack'));
  });

  def(['proyectos', 'projects', 'ls', 'dir'], { es: 'lista de proyectos', en: 'list of projects' }, () => {
    print(' C:\\FRANCO\\PROYECTOS', 't-dim');
    FM.DATA.projects.forEach((p, i) => {
      print(' ' + (i + 1) + '  ' + esc((p.file + '.' + p.ext).padEnd(14, ' ')) + p.year + '  ' + link(FM.tx(p.title), 'open:' + p.id));
    });
    print(L('Usá abrir &lt;número o nombre&gt; para ver uno.', 'Use open &lt;number or name&gt; to see one.'), 't-dim');
    if (FM.DATA.wip && FM.DATA.wip.length) {
      print(L(' C:\\FRANCO\\EN_CURSO', ' C:\\FRANCO\\IN_PROGRESS'), 't-dim');
      FM.DATA.wip.forEach((w) => print(' *  ' + esc(w.file.padEnd(14, ' ')) + esc(FM.tx(w.title))));
    }
  });

  def(['abrir', 'open', 'run', 'ejecutar'], { es: 'abre un proyecto: abrir naval', en: 'opens a project: open naval' }, (args) => {
    const q = (args[0] || '').toLowerCase();
    if (!q) { print(L('Falta el proyecto. Ejemplo: abrir 7 o abrir naval', 'Missing the project. Example: open 7 or open naval'), 't-dim'); return; }
    const list = FM.DATA.projects;
    const p = /^\d+$/.test(q) ? list[Number(q) - 1] : list.find((x) => x.id === q || x.file === q || (x.file + '.' + x.ext) === q);
    if (!p) { print(L('No encontré ese proyecto. Probá proyectos.', "Couldn't find that project. Try projects."), 't-dim'); return; }
    print(L('Cargando ', 'Loading ') + esc((p.file + '.' + p.ext).toUpperCase()) + '...');
    setTimeout(() => FM.app.openProject(p.id), 350);
  });

  def(['contacto', 'contact'], { es: 'cómo escribirme', en: 'how to reach me' }, () => {
    const C = window.FM_CONFIG || {};
    print(L('Correo: ', 'Email: ') + '<a href="mailto:' + esc(C.email) + '">' + esc(C.email) + '</a>  ' + link(L('copiar', 'copy'), 'copy'));
    if (C.linkedin) print('LinkedIn: <a href="' + esc(C.linkedin) + '" target="_blank" rel="noopener">' + esc(C.linkedin) + '</a>');
    if (C.github) print('GitHub: <a href="' + esc(C.github) + '" target="_blank" rel="noopener">' + esc(C.github) + '</a>');
    print(L('Ubicación: Salto, Uruguay (GMT-3)', 'Location: Salto, Uruguay (GMT-3)'));
  });

  def(['correo', 'email', 'mail'], { es: 'copia mi correo', en: 'copies my email' }, () => {
    const e = FM.app.copyEmail();
    print(L('Copiado: ', 'Copied: ') + esc(e), 't-hi');
  });

  def(['idioma', 'lang', 'language'], { es: 'idioma: idioma en', en: 'language: lang es' }, (args) => {
    const v = (args[0] || '').toLowerCase();
    const next = v === 'es' || v === 'en' ? v : (FM.lang === 'es' ? 'en' : 'es');
    FM.app.setLang(next);
    print(next === 'en' ? 'Language: English' : 'Idioma: español', 't-hi');
  });

  def(['fosforo', 'phosphor', 'color', 'fósforo'], { es: 'color: fosforo verde', en: 'color: phosphor green' }, (args) => {
    const map = { ambar: 'amber', ámbar: 'amber', amber: 'amber', verde: 'green', green: 'green', blanco: 'white', white: 'white' };
    const v = map[(args[0] || '').toLowerCase()];
    if (v) FM.crt.setPhosphor(v);
    else FM.crt.nextPhosphor();
    print(L('Fósforo: ', 'Phosphor: ') + FM.crt.phosphor(), 't-hi');
  });

  def(['degauss'], { es: 'desmagnetiza el tubo', en: 'degausses the tube' }, () => {
    FM.crt.degauss();
    print('*BWONG*', 't-dim');
  });

  def(['glitch'], { es: 'un glitch de VHS a pedido', en: 'a VHS glitch on demand' }, () => {
    FM.audio.static(0.45, 0.12);
    FM.crt.glitch(520, { strong: true });
  }, true);

  def(['lluvia', 'rain'], { es: 'ponete el paraguas', en: 'grab an umbrella' }, () => {
    print(L('Llueve en Salto. Tranqui, traje paraguas.', 'Rain in Salto. No worries, I brought an umbrella.'), 't-hi');
    FM.crt.rain();
  });

  def(['limpiar', 'clear', 'cls'], { es: 'limpia la pantalla', en: 'clears the screen' }, () => { out.innerHTML = ''; });

  def(['fecha', 'date'], { es: 'fecha y hora', en: 'date and time' }, () => {
    print(new Date().toLocaleString(FM.lang === 'en' ? 'en-US' : 'es-UY', { dateStyle: 'full', timeStyle: 'short' }));
  }, true);

  def(['whoami'], { es: 'quién está del otro lado', en: 'who is on the other side' }, () => {
    print(L('reclutador@internet (o alguien muy curioso)', 'recruiter@internet (or someone very curious)'));
  }, true);

  def(['echo'], { es: 'repite lo que escribas', en: 'repeats what you type' }, (args, raw) => {
    print(esc(raw.replace(/^\S+\s?/, '')) || '&nbsp;');
  }, true);

  def(['historial', 'history'], { es: 'comandos usados', en: 'used commands' }, () => {
    history.forEach((h, i) => print(String(i + 1).padStart(3, ' ') + '  ' + esc(h)));
  }, true);

  def(['uptime'], { es: 'tiempo encendido', en: 'time powered on' }, () => {
    const s = FM.crt.uptime();
    print(L('encendido hace ', 'up ') + Math.floor(s / 60) + ' min ' + (s % 60) + ' s');
  }, true);

  def(['cv', 'resumen', 'cat'], { es: 'resumen del CV', en: 'résumé summary' }, () => {
    print(L('== CV.TXT ==', '== RESUME.TXT =='), 't-hi');
    print(L('Estudios ... Analista Programador, UCU (4.º semestre, en curso)', 'Studies .... Programmer Analyst, UCU (4th semester, in progress)'));
    print(L('Base ....... Bachillerato Físico-Matemático', 'Background . Physics & Math high school track'));
    print(L('Lenguajes .. Python, C#, JavaScript, HTML, CSS', 'Languages .. Python, C#, JavaScript, HTML, CSS'));
    print(L('Datos ...... MS SQL Server', 'Data ....... MS SQL Server'));
    print(L('Hardware ... ATmega328P, Arduino UNO, redes de datos', 'Hardware ... ATmega328P, Arduino UNO, data networks'));
    print(L('Idiomas .... español nativo, inglés B2, portugués básico', 'Spoken ..... Spanish native, English B2, Portuguese basic'));
  }, true);

  def(['cafe', 'coffee', 'café'], { es: 'combustible', en: 'fuel' }, () => {
    ['     ( (', '      ) )', '   ........', '   |      |]', '   \\      /', "    `----'"].forEach((l) => print(esc(l)));
    print(L('Un café para quien me está entrevistando.', 'A coffee for whoever is interviewing me.'), 't-hi');
  }, true);

  def(['hola', 'hello', 'hi'], { es: 'saludo', en: 'greeting' }, () => {
    print(L('¡Hola! Gracias por pasar. Probá neofetch o proyectos.', 'Hi! Thanks for stopping by. Try neofetch or projects.'));
  }, true);

  def(['reiniciar', 'reboot'], { es: 'reinicia con BIOS', en: 'reboots with BIOS' }, () => {
    print(L('Reiniciando...', 'Rebooting...'));
    setTimeout(() => FM.crt.reboot(), 500);
  });

  def(['apagar', 'shutdown', 'exit', 'salir'], { es: 'apaga el monitor', en: 'turns the monitor off' }, () => {
    print(L('Hasta luego.', 'See you.'));
    setTimeout(() => FM.crt.powerOff(), 450);
  });

  def(['sudo'], { es: 'superpoderes', en: 'superpowers' }, async (args) => {
    const rest = args.join(' ').toLowerCase();
    if (/^(contratar|hire)( franco)?$/.test(rest) || rest === 'hire franco' || rest === 'contratar franco') {
      busy = true;
      const steps = [
        [L('[sudo] contraseña para reclutador: ********', '[sudo] password for recruiter: ********'), 500],
        [L('Verificando credenciales...', 'Checking credentials...'), 600],
        [L('Analizando stack............ OK', 'Analyzing stack............. OK'), 500],
        [L('Revisando proyectos......... 7 encontrados', 'Reviewing projects.......... 7 found'), 500],
        [L('Ganas de aprender........... 100%', 'Eagerness to learn.......... 100%'), 600],
      ];
      for (const [txt, ms] of steps) {
        print(esc(txt));
        FM.audio.key();
        await sleep(ms);
      }
      print('<span class="t-inv">' + L('ACCESO CONCEDIDO', 'ACCESS GRANTED') + '</span>');
      FM.audio.beep(784, 0.1, 0.05);
      setTimeout(() => FM.audio.beep(1046, 0.16, 0.05), 110);
      await sleep(500);
      print(L('Excelente decisión. Abriendo canal de contacto...', 'Excellent choice. Opening the contact channel...'), 't-hi');
      await sleep(900);
      busy = false;
      FM.crt.seekTo('#contacto');
      return;
    }
    print(L('Permiso denegado. Este incidente será reportado. (Mentira.)', 'Permission denied. This incident will be reported. (Not really.)'), 't-dim');
    print(L('Pista: sudo contratar franco', 'Hint: sudo hire franco'), 't-dim');
  });

  /* ---------- Ejecución ---------- */
  async function run(raw) {
    const line = raw.trim();
    print('<span class="t-cmd">' + PS1 + '</span> ' + esc(line));
    if (!line) return;
    history.push(line);
    hIdx = history.length;
    typed++;
    const [name, ...args] = line.split(/\s+/);
    const cmd = find(name.toLowerCase());
    if (!cmd) {
      print(L('comando no encontrado: ', 'command not found: ') + esc(name) + L('. Probá ayuda.', '. Try help.'), 't-dim');
      FM.audio.beep(180, 0.12, 0.04);
      return;
    }
    try {
      await cmd.run(args, line);
    } catch (e) {
      print('error: ' + esc(e.message), 't-dim');
    }
    body.scrollTop = body.scrollHeight;
  }

  // Escribe el comando letra por letra y lo ejecuta (para los atajos)
  async function typeAndRun(cmd) {
    if (busy) return;
    busy = true;
    input.value = '';
    for (const ch of cmd) {
      input.value += ch;
      FM.audio.key();
      await sleep(38 + Math.random() * 30);
    }
    await sleep(120);
    input.value = '';
    busy = false;
    await run(cmd);
  }

  function complete() {
    const v = input.value.trimStart();
    if (!v || v.includes(' ')) return;
    const names = Array.from(new Set([].concat(...CMDS.map((c) => c.names))));
    const hits = names.filter((n) => n.startsWith(v.toLowerCase()));
    if (hits.length === 1) input.value = hits[0] + ' ';
    else if (hits.length > 1) print('<span class="t-dim">' + hits.map(esc).join('  ') + '</span>');
  }

  function renderHints() {
    const list = FM.lang === 'en'
      ? ['help', 'neofetch', 'projects', 'rain', 'sudo hire franco']
      : ['ayuda', 'neofetch', 'proyectos', 'lluvia', 'sudo contratar franco'];
    hints.innerHTML = '<span>' + esc(FM.t('terminal.try')) + '</span>' +
      list.map((c) => '<button type="button" class="btn btn-small" data-cmd="' + esc(c) + '">' + esc(c) + '</button>').join('');
  }

  function init() {
    out = $('#termOut');
    input = $('#termInput');
    form = $('#termForm');
    body = $('#termBody');
    hints = $('#termHints');
    welcome();
    renderHints();

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (busy) return;
      const v = input.value;
      input.value = '';
      run(v);
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Tab') { e.preventDefault(); complete(); return; }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (hIdx > 0) { hIdx--; input.value = history[hIdx] || ''; }
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (hIdx < history.length) { hIdx++; input.value = history[hIdx] || ''; }
        return;
      }
      if (e.key === 'l' && e.ctrlKey) { e.preventDefault(); out.innerHTML = ''; return; }
      if (e.key.length === 1 || e.key === 'Backspace' || e.key === 'Enter') FM.audio.key();
    });
    body.addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]');
      if (act) {
        const a = act.dataset.act;
        if (a.startsWith('seek:')) FM.crt.seekTo(a.slice(5));
        else if (a.startsWith('open:')) FM.app.openProject(a.slice(5));
        else if (a === 'copy') FM.app.copyEmail();
        return;
      }
      if (e.target.closest('a, button')) return;
      if (window.getSelection && String(window.getSelection())) return;
      input.focus({ preventScroll: true });
    });
    hints.addEventListener('click', (e) => {
      const b = e.target.closest('[data-cmd]');
      if (!b) return;
      input.focus({ preventScroll: true });
      typeAndRun(b.dataset.cmd);
    });

    document.addEventListener('fm:lang', () => {
      renderHints();
      if (!typed) welcome();
    });
  }

  FM.terminal = {
    init,
    focus() { if (input) input.focus({ preventScroll: true }); },
    run,
  };
})();
