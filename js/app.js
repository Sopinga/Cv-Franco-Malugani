/* ==========================================================================
   Contenido: idioma, navegación, secciones y conexiones generales
   ========================================================================== */
(function () {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const CFG = window.FM_CONFIG || {};
  const D = FM.DATA;
  const T = FM.t;
  const tx = FM.tx;
  const crt = FM.crt;
  const content = $('#content');
  const reduced = crt.reduced;

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  FM.esc = esc;

  const app = {};
  FM.app = app;

  /* ======================================================================
     Idioma
     ====================================================================== */
  function applyStatic() {
    document.documentElement.lang = FM.lang;
    document.title = T('meta.title');
    const md = $('meta[name="description"]');
    if (md) md.setAttribute('content', T('meta.desc'));
    $$('[data-i18n]').forEach((el) => { el.textContent = T(el.dataset.i18n); });
    $$('[data-i18n-attr]').forEach((el) => {
      el.dataset.i18nAttr.split(';').forEach((pair) => {
        const [attr, key] = pair.split(':').map((s) => s.trim());
        if (attr && key) el.setAttribute(attr, T(key));
      });
    });
    $$('.lang [data-lang]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.lang === FM.lang ? 'true' : 'false'));
    $('#promptLangVal').textContent = FM.lang.toUpperCase();
  }

  app.setLang = function (lang, opts = {}) {
    if (lang !== 'es' && lang !== 'en') return;
    const changed = lang !== FM.lang;
    FM.lang = lang;
    FM.store.set('lang', lang);
    renderAll();
    document.dispatchEvent(new CustomEvent('fm:lang', { detail: lang }));
    if (changed && !opts.silent && crt.isOn()) {
      FM.audio.static(0.2, 0.07);
      crt.glitch(240, { strong: true });
      crt.osdMessage(T('osd.lang'));
    }
  };

  /* ======================================================================
     Navegación (FF / REW) y canal actual
     ====================================================================== */
  const sections = $$('main > .sec');
  const navLinks = $$('.nav a');

  content.setAttribute('tabindex', '-1');

  // Alto real de la barra superior (cambia en pantallas chicas)
  const topbar = $('.topbar');
  const syncTopbar = () => { $('#tube').style.setProperty('--topbar-h', topbar.offsetHeight + 'px'); };
  if ('ResizeObserver' in window) new ResizeObserver(syncTopbar).observe(topbar);
  syncTopbar();
  content.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    const id = a.getAttribute('href');
    if (id.length < 2 || !document.querySelector(id)) return;
    e.preventDefault();
    FM.audio.click();
    crt.seekTo(id).then(() => {
      if (id === '#terminal') FM.terminal.focus();
    });
  });

  const navEl = $('.nav');
  const navEdge = () => navEl.classList.toggle('at-end', navEl.scrollLeft + navEl.clientWidth >= navEl.scrollWidth - 4);
  navEl.addEventListener('scroll', navEdge, { passive: true });
  window.addEventListener('resize', navEdge);

  let currentCh = 1;
  let chReady = false;
  function setCurrent(sec) {
    const ch = Number(sec.dataset.ch);
    sections.forEach((s) => s.classList.toggle('is-current', s === sec));
    navLinks.forEach((a) => {
      if (Number(a.dataset.ch) === ch) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    });
    const active = navLinks.find((a) => Number(a.dataset.ch) === ch);
    const nav = active && active.parentElement;
    if (nav && nav.scrollWidth > nav.clientWidth) {
      nav.scrollTo({ left: active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2, behavior: reduced ? 'auto' : 'smooth' });
    }
    if (ch !== currentCh && chReady && crt.isOn()) {
      const link = navLinks.find((a) => Number(a.dataset.ch) === ch);
      crt.osdChannel(ch, link ? link.textContent.replace(/^\d+/, '').trim() : '');
    }
    currentCh = ch;
  }
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) setCurrent(en.target); });
    }, { root: content, rootMargin: '-38% 0px -58% 0px', threshold: 0 });
    sections.forEach((s) => io.observe(s));
  }
  setCurrent(sections[0]);

  // Atajos de teclado: 1-6 cambian de canal
  document.addEventListener('keydown', (e) => {
    if (!crt.isOn() || e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || e.target.isContentEditable) return;
    if (/^[1-6]$/.test(e.key)) {
      const sec = sections.find((s) => s.dataset.ch === e.key);
      if (sec) { e.preventDefault(); crt.seekTo(sec); }
    }
  });

  /* ======================================================================
     Inicio: rol que se escribe solo y foto
     ====================================================================== */
  const roleEl = $('#roleText');
  let typeTimer = null;
  function stopTyping() { clearTimeout(typeTimer); }
  function startTyping() {
    stopTyping();
    const roles = D.roles[FM.lang];
    if (reduced) { roleEl.textContent = roles[0]; return; }
    let r = 0;
    let i = roles[0].length;
    let deleting = false;
    roleEl.textContent = roles[0];
    const step = () => {
      const word = roles[r];
      if (!deleting) {
        if (i < word.length) {
          i++;
          roleEl.textContent = word.slice(0, i);
          typeTimer = setTimeout(step, 42 + Math.random() * 40);
        } else {
          deleting = true;
          typeTimer = setTimeout(step, 2600);
        }
      } else if (i > 0) {
        i--;
        roleEl.textContent = word.slice(0, i);
        typeTimer = setTimeout(step, 22);
      } else {
        deleting = false;
        r = (r + 1) % roles.length;
        typeTimer = setTimeout(step, 250);
      }
    };
    typeTimer = setTimeout(step, 2400);
  }

  const photo = $('#photo');
  const photoPh = $('#photoPh');
  const photoToggle = $('#photoToggle');
  let photoLoaded = false;

  function renderPhotoToggle() {
    const color = photo.dataset.mode === 'color';
    photoToggle.textContent = T(color ? 'photo.toPhosphor' : 'photo.toColor');
    photoToggle.setAttribute('aria-pressed', color ? 'true' : 'false');
    $('#photoMeta').textContent = color ? '560×686 RGB' : '280×343 ' + (crt.phosphor() || 'amber').toUpperCase();
  }
  function togglePhoto() {
    photo.dataset.mode = photo.dataset.mode === 'color' ? 'phosphor' : 'color';
    FM.audio.static(0.28, 0.08);
    if (!reduced) {
      photo.classList.remove('is-tuning');
      void photo.offsetWidth;
      photo.classList.add('is-tuning');
      setTimeout(() => photo.classList.remove('is-tuning'), 520);
    }
    renderPhotoToggle();
  }
  photoToggle.addEventListener('click', togglePhoto);
  photo.addEventListener('click', togglePhoto);

  function loadPhoto() {
    if (photoLoaded || reduced) { photoLoaded = true; return; }
    photoLoaded = true;
    const pct = $('#photoPct');
    photo.classList.add('is-loading');
    photo.style.setProperty('--load', '0');
    const rows = 34;
    let k = 0;
    const tick = () => {
      k++;
      photo.style.setProperty('--load', (k / rows).toFixed(3));
      pct.textContent = Math.round((k / rows) * 100);
      if (k % 6 === 0) FM.audio.tick();
      if (k < rows) setTimeout(tick, 34 + (k === 20 ? 260 : 0));
      else setTimeout(() => photo.classList.remove('is-loading'), 120);
    };
    setTimeout(tick, 500);
  }

  document.addEventListener('fm:phosphor', (e) => {
    photoPh.src = 'assets/img/franco-' + e.detail + '.png';
    renderPhotoToggle();
  });

  // Glitch del nombre al tocarlo (en pantallas táctiles no hay hover)
  const heroName = $('#heroName');
  heroName.addEventListener('click', () => {
    heroName.classList.remove('is-glitch');
    void heroName.offsetWidth;
    heroName.classList.add('is-glitch');
    FM.audio.static(0.12, 0.05);
    setTimeout(() => heroName.classList.remove('is-glitch'), 420);
  });

  /* ======================================================================
     Sobre mí
     ====================================================================== */
  function renderAbout() {
    $('#neoArt').innerHTML = D.umbrella
      .map((l) => esc(l).replace(/[`,]/g, (c) => '<span class="drop">' + c + '</span>'))
      .join('\n');

    $('#neoList').innerHTML = D.neofetch[FM.lang]
      .map(([k, v]) => '<div style="display:contents"><dt>' + esc(k) + '</dt><dd>' + esc(v) + '</dd></div>')
      .join('');

    $('#eduList').innerHTML = D.education.map((ed) =>
      '<li class="' + (ed.current ? 'is-current' : '') + '">' +
        '<span class="edu-place">' + esc(ed.place) + '</span>' +
        '<span class="edu-title">' + esc(tx(ed.title)) + '</span>' +
        '<span class="edu-state">' + esc(tx(ed.state)) + '</span>' +
      '</li>').join('');

    $('#psBody').innerHTML = D.processes.map((p, i) =>
      '<tr><td>' + (101 + i * 7) + '</td>' +
      '<td><span class="ps-name">' + esc(tx(p.name)) + '</span><span class="ps-detail">' + esc(tx(p.detail)) + '</span></td>' +
      '<td class="ps-state">' + esc(T('about.running')) + '</td></tr>').join('');
  }

  /* ======================================================================
     Stack: setup de BIOS
     ====================================================================== */
  const biosList = $('#biosList');
  const biosHelp = $('#biosHelp');
  const flatStack = [];
  D.stack.forEach((g) => g.items.forEach((it) => flatStack.push(Object.assign({ group: g.group }, it))));
  let biosSel = 0;

  function projectById(id) { return D.projects.find((p) => p.id === id); }
  function fileName(p) { return p.file + '.' + p.ext; }

  function renderBios() {
    let n = 0;
    biosList.innerHTML = D.stack.map((g, gi) => {
      const items = g.items.map((it) => {
        const idx = n++;
        return '<div class="bios-item" role="option" id="bios-opt-' + idx + '" data-idx="' + idx + '" aria-selected="' + (idx === biosSel) + '">' +
          '<span class="k">' + esc(tx(it.k)) + '</span><span class="dots" aria-hidden="true"></span>' +
          '<span class="v">[' + esc(tx(it.v)) + ']</span></div>';
      }).join('');
      return '<div class="bios-group" role="group" aria-labelledby="bios-g-' + gi + '"><p class="bios-group-title" id="bios-g-' + gi + '">' + esc(tx(g.group)) + '</p>' + items + '</div>';
    }).join('');
    biosList.setAttribute('aria-activedescendant', 'bios-opt-' + biosSel);
    renderBiosHelp();
  }

  function renderBiosHelp() {
    const it = flatStack[biosSel];
    const rel = it.projects.map(projectById).filter(Boolean);
    biosHelp.innerHTML =
      '<p class="help-name">' + esc(tx(it.k)) + '</p>' +
      '<p class="help-cat">' + esc(tx(it.group)) + '</p>' +
      '<p class="help-text">' + esc(tx(it.text)) + '</p>' +
      (rel.length
        ? '<p class="help-rel">' + esc(T('stack.related')) + '</p><div class="help-links">' +
          rel.map((p) => '<button type="button" class="btn btn-small" data-open="' + p.id + '">' + esc(T('stack.open')) + ' ' + esc(fileName(p)) + '</button>').join('') + '</div>'
        : '<p class="help-rel">' + esc(T('stack.none')) + '</p>');
  }

  function selectBios(i, sound = true) {
    biosSel = (i + flatStack.length) % flatStack.length;
    $$('.bios-item', biosList).forEach((el) => el.setAttribute('aria-selected', String(Number(el.dataset.idx) === biosSel)));
    biosList.setAttribute('aria-activedescendant', 'bios-opt-' + biosSel);
    const el = $('#bios-opt-' + biosSel);
    if (el) {
      const lr = biosList.getBoundingClientRect();
      const er = el.getBoundingClientRect();
      if (er.top < lr.top || er.bottom > lr.bottom) el.scrollIntoView({ block: 'nearest' });
    }
    renderBiosHelp();
    if (sound) FM.audio.blip(520, 0.04);
  }

  biosList.addEventListener('click', (e) => {
    const it = e.target.closest('.bios-item');
    if (it) selectBios(Number(it.dataset.idx));
  });
  biosList.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); selectBios(biosSel + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); selectBios(biosSel - 1); }
    else if (e.key === 'Home') { e.preventDefault(); selectBios(0); }
    else if (e.key === 'End') { e.preventDefault(); selectBios(flatStack.length - 1); }
    else if (e.key === 'Enter') {
      const first = flatStack[biosSel].projects[0];
      if (first) { e.preventDefault(); app.openProject(first); }
    }
  });
  biosHelp.addEventListener('click', (e) => {
    const b = e.target.closest('[data-open]');
    if (b) app.openProject(b.dataset.open);
  });

  /* ======================================================================
     Proyectos: commander
     ====================================================================== */
  const cmList = $('#cmList');
  const cmView = $('#cmView');
  const cmCount = $('#cmCount');
  let cmFilter = 'all';
  let cmSel = D.projects[0].id;
  let demoCleanup = null;

  function filtered() {
    return D.projects.filter((p) => cmFilter === 'all' || p.cat === cmFilter);
  }

  function renderCmList() {
    const list = filtered();
    cmList.innerHTML = list.map((p) =>
      '<li class="cm-item" role="option" id="cm-opt-' + p.id + '" data-id="' + p.id + '" aria-selected="' + (p.id === cmSel) + '">' +
        '<span><span class="name">' + esc(p.file) + '</span><span class="ext">.' + esc(p.ext) + '</span></span>' +
        '<span class="yr">' + p.year + '</span>' +
      '</li>').join('');
    cmList.setAttribute('aria-activedescendant', 'cm-opt-' + cmSel);
    cmCount.textContent = list.length === 1 ? T('projects.count1') : T('projects.count', { n: list.length });
    $$('#cmKeys [data-filter]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.filter === cmFilter)));
  }

  function renderCmView() {
    if (demoCleanup) { try { demoCleanup(); } catch (e) { /* nada */ } demoCleanup = null; }
    const p = projectById(cmSel);
    if (!p) { cmView.innerHTML = ''; return; }
    cmView.innerHTML =
      '<p class="cm-file">C:\\FRANCO\\PROYECTOS\\' + esc(fileName(p).toUpperCase()) + '</p>' +
      '<h3 class="cm-title">' + esc(tx(p.title)) + '</h3>' +
      '<p class="cm-meta">' + p.year + ', ' + esc(T('projects.cat.' + p.cat)) + '</p>' +
      '<p class="cm-desc">' + esc(tx(p.desc)) + '</p>' +
      '<ul class="tags">' + p.tags.map((t) => '<li>' + esc(tx(t)) + '</li>').join('') + '</ul>' +
      '<div class="demo">' +
        '<div class="demo-bar"><span>' + esc(T('projects.demo')) + '</span>' +
        (p.illustrative ? '<span class="demo-note">' + esc(T('projects.note')) + '</span>' : '') + '</div>' +
        '<div class="demo-body" id="demoBody"></div>' +
      '</div>';
    const demo = FM.demos && FM.demos[p.id];
    if (demo) demoCleanup = demo.mount($('#demoBody')) || null;
  }

  function selectProject(id, sound = true) {
    if (id === cmSel && cmView.childElementCount) return;
    cmSel = id;
    $$('.cm-item', cmList).forEach((el) => el.setAttribute('aria-selected', String(el.dataset.id === id)));
    cmList.setAttribute('aria-activedescendant', 'cm-opt-' + id);
    renderCmView();
    if (sound) FM.audio.blip(440, 0.04);
  }

  cmList.addEventListener('click', (e) => {
    const it = e.target.closest('.cm-item');
    if (it) selectProject(it.dataset.id);
  });
  cmList.addEventListener('keydown', (e) => {
    const list = filtered();
    const i = list.findIndex((p) => p.id === cmSel);
    let n = null;
    if (e.key === 'ArrowDown') n = Math.min(list.length - 1, i + 1);
    else if (e.key === 'ArrowUp') n = Math.max(0, i - 1);
    else if (e.key === 'Home') n = 0;
    else if (e.key === 'End') n = list.length - 1;
    else if (e.key === 'Enter') {
      e.preventDefault();
      const first = cmView.querySelector('.demo-body button, .demo-body [tabindex]');
      if (first) first.focus();
      return;
    }
    if (n !== null && list[n]) { e.preventDefault(); selectProject(list[n].id); }
  });
  $('#cmKeys').addEventListener('click', (e) => {
    const b = e.target.closest('[data-filter]');
    if (!b) return;
    cmFilter = b.dataset.filter;
    const list = filtered();
    if (!list.some((p) => p.id === cmSel)) cmSel = list[0].id;
    renderCmList();
    renderCmView();
    FM.audio.click();
  });

  app.openProject = function (id) {
    if (!projectById(id)) return false;
    if (cmFilter !== 'all' && projectById(id).cat !== cmFilter) { cmFilter = 'all'; renderCmList(); }
    selectProject(id, false);
    crt.seekTo('#proyectos');
    return true;
  };
  app.projects = () => D.projects;

  function renderWip() {
    $('#wipList').innerHTML = (D.wip || []).map((w) =>
      '<li class="wip-item">' +
        '<p class="wip-head"><span class="wip-file">' + esc(w.file) + '</span><span class="wip-state">' + esc(T('wip.state')) + '</span></p>' +
        '<p class="wip-name">' + esc(tx(w.title)) + '</p>' +
        '<p class="wip-desc">' + esc(tx(w.desc)) + '</p>' +
        '<p class="wip-tech">' + esc(tx(w.tech)) + '</p>' +
      '</li>').join('');
  }

  /* ======================================================================
     Contacto
     ====================================================================== */
  const email = CFG.email || 'famalugani@gmail.com';
  $$('.js-email').forEach((el) => { el.textContent = email; });
  $$('.js-mailto').forEach((el) => { el.setAttribute('href', 'mailto:' + email); });

  function renderLinks() {
    $$('.dial-row.is-link').forEach((el) => el.remove());
    const list = $('#contactList');
    [['LinkedIn', CFG.linkedin], ['GitHub', CFG.github]].forEach(([name, url]) => {
      if (!url) return;
      const row = document.createElement('div');
      row.className = 'dial-row is-link';
      row.innerHTML = '<dt>' + name + '</dt><dd><a href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')) + '</a></dd>';
      list.appendChild(row);
    });
  }

  app.copyEmail = function () {
    const done = (ok) => {
      const st = $('#dialStatus');
      st.textContent = T(ok ? 'contact.dialOk' : 'contact.dialFail');
      if (ok) {
        const b = $('#copyEmail');
        b.textContent = T('contact.copied');
        setTimeout(() => { b.textContent = T('contact.copy'); }, 2000);
        crt.osdMessage(T('osd.copied'));
        FM.audio.beep(1320, 0.07, 0.04);
        setTimeout(() => FM.audio.beep(1760, 0.09, 0.04), 90);
      }
    };
    const fallback = () => {
      try {
        const ta = document.createElement('textarea');
        ta.value = email;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        done(ok);
      } catch (e) { done(false); }
    };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(email).then(() => done(true), fallback);
    } else fallback();
    return email;
  };
  $('#copyEmail').addEventListener('click', app.copyEmail);
  $('#footPower').addEventListener('click', () => crt.powerOff());

  /* ======================================================================
     Selector de idioma
     ====================================================================== */
  $$('.lang [data-lang]').forEach((b) => b.addEventListener('click', () => { FM.audio.click(); app.setLang(b.dataset.lang); }));
  $('#promptLang').addEventListener('click', (e) => {
    e.stopPropagation();
    app.setLang(FM.lang === 'es' ? 'en' : 'es', { silent: true });
  });

  /* ======================================================================
     Render general y ciclo de encendido
     ====================================================================== */
  function renderAll() {
    applyStatic();
    renderPhotoToggle();
    renderAbout();
    renderBios();
    renderCmList();
    renderCmView();
    renderWip();
    if (crt.isOn()) startTyping();
    else roleEl.textContent = D.roles[FM.lang][0];
  }

  document.addEventListener('fm:powering', () => {
    content.scrollTop = 0;
    chReady = false;
  });
  document.addEventListener('fm:poweron', () => {
    startTyping();
    loadPhoto();
    content.focus({ preventScroll: true });
    setTimeout(() => { chReady = true; }, 600);
  });
  document.addEventListener('fm:poweroff', () => {
    stopTyping();
    if (demoCleanup) { try { demoCleanup(); } catch (e) { /* nada */ } demoCleanup = null; }
    renderCmView();
  });

  crt.init();
  renderLinks();
  renderAll();
  if (FM.terminal) FM.terminal.init();
})();
