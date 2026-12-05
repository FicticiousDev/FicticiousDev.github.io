(function () {
  'use strict';
  var P = window.Portfolio;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var state = { projects: [], cat: 'all', tech: null, live: [], active: 0 };

  /* ---------- Data ---------- */
  fetch('data/projects.json', { cache: 'no-cache' })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (data) {
      state.projects = data.projects || [];
      renderWork();
      renderToolkit();
      initAttract();
      openFromHash();
    })
    .catch(function () {
      $('#work-empty').hidden = false;
      $('#work-empty').textContent = "Projects couldn't load. Try refreshing, or find the games on itch.io.";
    });

  function visible() {
    return state.projects.filter(function (p) {
      if (state.cat !== 'all' && p.category !== state.cat) return false;
      if (state.tech && (p.tech || []).indexOf(state.tech) === -1) return false;
      return true;
    });
  }

  function byId(id) { for (var i = 0; i < state.projects.length; i++) if (state.projects[i].id === id) return state.projects[i]; }

  /* ---------- Work ---------- */
  function renderWork() {
    var list = visible();
    var live = list.filter(function (p) { return P.groupOf(p) === 'live'; });
    var dev = list.filter(function (p) { return P.groupOf(p) === 'dev'; });
    var arc = list.filter(function (p) { return P.groupOf(p) === 'archive'; });
    state.live = live;

    setGroup('#group-live', live.length);
    setGroup('#group-dev', dev.length);
    setGroup('#group-archive', arc.length);
    $('#work-empty').hidden = list.length > 0;

    $('#ls-list').innerHTML = live.map(P.levelItem).join('');
    $('#dev-grid').innerHTML = dev.map(P.devCard).join('');
    $('#arc-list').innerHTML = arc.map(P.archiveRow).join('');

    state.active = -1;
    if (live.length) setActive(0, true);
  }

  function setGroup(sel, n) {
    var el = $(sel);
    el.hidden = n === 0;
    var c = $('[data-count]', el);
    if (c) c.textContent = String(n).padStart(2, '0');
  }

  /* Level select */
  function setActive(i, instant) {
    if (i === state.active || !state.live[i]) return;
    state.active = i;
    var p = state.live[i];
    $$('#ls-list .ls__item').forEach(function (li, n) { li.classList.toggle('is-active', n === i); });

    var screen = $('#stage-screen');
    var old = $$('img, .ph', screen);
    var tmp = document.createElement('div');
    tmp.innerHTML = P.media(p, { eager: true });
    var next = tmp.firstChild;
    if (!instant && !reduced) next.classList.add('is-out');
    screen.appendChild(next);
    requestAnimationFrame(function () {
      next.classList.remove('is-out');
      old.forEach(function (o) { o.classList.add('is-out'); setTimeout(function () { o.remove(); }, 420); });
    });
    $('#stage-info').innerHTML = P.levelStageInfo(p);
  }

  var lsList = $('#ls-list');
  lsList.addEventListener('mouseover', function (e) {
    var b = e.target.closest('.ls__btn');
    if (b && window.matchMedia('(min-width: 900px)').matches) setActive(+b.dataset.index);
  });
  lsList.addEventListener('focusin', function (e) {
    var b = e.target.closest('.ls__btn');
    if (b) setActive(+b.dataset.index);
  });
  lsList.addEventListener('keydown', function (e) {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    var n = state.live.length;
    var i = (state.active + (e.key === 'ArrowDown' ? 1 : -1) + n) % n;
    var btn = $$('.ls__btn', lsList)[i];
    if (btn) btn.focus();
  });

  /* Filters */
  $$('.filters .chip').forEach(function (chip) {
    chip.addEventListener('click', function () {
      state.cat = chip.dataset.cat;
      $$('.filters .chip').forEach(function (c) { c.setAttribute('aria-pressed', String(c === chip)); });
      renderWork();
    });
  });

  function setTech(t) {
    state.tech = t;
    $$('#toolkit-groups .chip').forEach(function (c) { c.setAttribute('aria-pressed', String(c.dataset.tech === t)); });
    var note = $('#tech-note');
    if (t) {
      note.innerHTML = 'Showing projects made with <strong>' + P.esc(t) + '</strong> <button type="button" class="linkish" data-clear-tech>Clear</button>';
      note.classList.add('is-on');
    } else {
      note.textContent = '';
      note.classList.remove('is-on');
    }
    renderWork();
  }

  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-clear-tech]')) setTech(null);
    if (e.target.closest('[data-clear]')) {
      state.cat = 'all';
      $$('.filters .chip').forEach(function (c) { c.setAttribute('aria-pressed', String(c.dataset.cat === 'all')); });
      setTech(null);
    }
  });

  /* ---------- Toolkit ---------- */
  function renderToolkit() {
    var box = $('#toolkit-groups');
    box.innerHTML = P.toolkit(state.projects);
    box.addEventListener('click', function (e) {
      var chip = e.target.closest('[data-tech]');
      if (!chip) return;
      var t = chip.dataset.tech;
      setTech(state.tech === t ? null : t);
      if (state.tech) document.getElementById('work').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
    });
  }

  /* ---------- Dialog ---------- */
  var dlg = $('#dlg');
  var lastFocus = null;

  function openProject(id, fromHash) {
    var p = byId(id);
    if (!p) return;
    lastFocus = document.activeElement;
    $('#dlg-body').innerHTML = P.dialogBody(p);
    if (!dlg.open) { if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', ''); }
    document.body.classList.add('dlg-open');
    dlg.scrollTop = 0;
    if (!fromHash) history.replaceState(null, '', '#project/' + encodeURIComponent(id));
  }

  function closeProject() {
    if (dlg.open) dlg.close();
    onClosed();
  }

  // Runs on explicit close and on the (async) native close event, e.g. Esc. Idempotent,
  // and ignores a late close event if the dialog has already been reopened.
  function onClosed() {
    if (dlg.open || !document.body.classList.contains('dlg-open')) return;
    $('#dlg-body').innerHTML = '';          // unloads embeds (stops audio)
    document.body.classList.remove('dlg-open');
    if (location.hash.indexOf('#project/') === 0) history.replaceState(null, '', location.pathname + location.search);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  dlg.addEventListener('close', onClosed);
  dlg.addEventListener('cancel', function (e) { e.preventDefault(); closeProject(); });   // Esc
  dlg.addEventListener('click', function (e) {
    var r = dlg.getBoundingClientRect();
    var onBackdrop = e.target === dlg && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom);
    if (onBackdrop || e.target.closest('[data-close]')) { closeProject(); return; }
    var t = e.target.closest('.dlg__thumb');
    if (t) {
      $('[data-shot]', dlg).src = t.dataset.src;
      $$('.dlg__thumb', dlg).forEach(function (x) { x.classList.toggle('is-active', x === t); });
    }
  });

  document.addEventListener('click', function (e) {
    var o = e.target.closest('[data-open]');
    if (o && !dlg.contains(o)) { e.preventDefault(); openProject(o.dataset.open); }
  });

  function openFromHash() {
    var m = /^#project\/(.+)$/.exec(location.hash);
    if (m) openProject(decodeURIComponent(m[1]), true);
  }
  window.addEventListener('hashchange', openFromHash);

  /* ---------- Attract mode (hero) ---------- */
  function initAttract() {
    var feat = state.projects.filter(function (p) { return p.featured && P.coverOf(p); });
    if (!feat.length) return;
    var box = $('#attract'), screen = $('#attract-screen'), pips = $('#attract-pips'), title = $('#attract-title');
    box.hidden = false;
    screen.innerHTML = feat.map(function (p, i) {
      return '<img src="' + P.esc(P.coverOf(p)) + '" alt="' + P.esc(p.title) + '"' + (i ? ' loading="lazy"' : '') + '>';
    }).join('');
    pips.innerHTML = feat.map(function (p, i) {
      return '<button type="button" aria-label="Show ' + P.esc(p.title) + '"></button>';
    }).join('');
    var i = 0, timer = null;
    function show(n) {
      i = (n + feat.length) % feat.length;
      $$('img', screen).forEach(function (im, k) { im.classList.toggle('is-on', k === i); });
      $$('button', pips).forEach(function (b, k) { b.classList.toggle('is-on', k === i); });
      title.textContent = feat[i].title;
    }
    function play() { if (!reduced && feat.length > 1) { clearInterval(timer); timer = setInterval(function () { show(i + 1); }, 5000); } }
    pips.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      show($$('button', pips).indexOf(b)); play();
    });
    screen.addEventListener('click', function () { openProject(feat[i].id); });
    box.addEventListener('mouseenter', function () { clearInterval(timer); });
    box.addEventListener('mouseleave', play);
    show(0); play();
  }

  /* ---------- Header, nav, reveal ---------- */
  var header = $('.header');
  window.addEventListener('scroll', function () { header.classList.toggle('is-scrolled', window.scrollY > 8); }, { passive: true });

  var navLinks = $$('.nav a');
  if ('IntersectionObserver' in window) {
    var secs = navLinks.map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); });
    var navObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        navLinks.forEach(function (a) { a.classList.toggle('is-active', a.getAttribute('href') === '#' + en.target.id); });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    secs.forEach(function (s) { if (s) navObs.observe(s); });

    var revObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('is-in'); revObs.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -8% 0px' });
    $$('.reveal').forEach(function (el) { revObs.observe(el); });
  } else {
    $$('.reveal').forEach(function (el) { el.classList.add('is-in'); });
  }

  /* ---------- Contact ---------- */
  $('#copy-mail').addEventListener('click', function () {
    var btn = this, mail = 'patrick.connor.j@gmail.com';
    (navigator.clipboard ? navigator.clipboard.writeText(mail) : Promise.reject()).then(function () {
      btn.textContent = 'Copied';
    }, function () { btn.textContent = mail; }).then(function () {
      setTimeout(function () { btn.textContent = 'Copy email'; }, 2000);
    });
  });

  $('#year').textContent = new Date().getFullYear();

})();
