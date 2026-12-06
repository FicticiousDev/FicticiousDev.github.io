/*
 * Local project editor. Talks to _admin/serve.ps1:
 *   GET    /__api/token            -> { token }
 *   PUT    /__api/file?path=...    -> write data/projects.json or images/projects/<id>/<file>
 *   DELETE /__api/file?path=...    -> remove an image
 * Nothing is written until you press Save.
 */
(function () {
  'use strict';
  var P = window.Portfolio;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var MAX_W = 1600, QUALITY = 0.85;
  var FINAL_PHASES = ['released', 'jam', 'shelved'];   // statuses that are also phases

  var state = {
    token: null,
    data: { version: 1, projects: [] },
    savedJSON: '',
    sel: -1,
    pending: {},       // path -> { blob, url }
    toDelete: {},      // path -> true (existing files removed in the editor)
    idTouched: {},     // project object index key -> user edited the id manually
    saving: false
  };

  /* ---------------- Boot ---------------- */
  fetch('/__api/token', { cache: 'no-store' })
    .then(function (r) { if (!r.ok) throw new Error(); return r.json(); })
    .then(function (j) { state.token = j.token; return load(); })
    .catch(function () {
      banner('The editor needs the local server to save. Run <code>powershell -ExecutionPolicy Bypass -File _admin\\serve.ps1</code> from the repo folder, then open the editor address it prints (normally <code>http://localhost:8080/_admin/</code>).');
      $('#ed-save').disabled = true;
      return load();
    });

  function load() {
    return fetch('../data/projects.json', { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (data) {
        data.projects = (data.projects || []).map(normalise);
        state.data = data;
        state.savedJSON = serialise();
        clearPending();
        state.sel = data.projects.length ? 0 : -1;
        renderAll();
      })
      .catch(function (e) { banner("Couldn't read <code>data/projects.json</code> (" + P.esc(e.message) + ')'); });
  }

  function normalise(p) {
    var shots = (p.screenshots || []).slice();
    (p.gallery || []).forEach(function (g) { if (g && shots.indexOf(g) === -1) shots.push(g); });
    if (p.cover && shots.indexOf(p.cover) === -1) shots.unshift(p.cover);
    return {
      id: p.id || '', title: p.title || '', category: p.category || 'game', status: p.status || 'in-progress',
      phase: p.phase || (FINAL_PHASES.indexOf(p.status) !== -1 ? p.status : ''), year: p.year || '', summary: p.summary || '', description: p.description || '',
      platforms: p.platforms || [], tags: p.tags || [], tech: p.tech || [], links: p.links || [],
      embed: p.embed || null, cover: p.cover || '', screenshots: shots, featured: !!p.featured
    };
  }

  /* Fixed key order keeps diffs of projects.json readable. */
  function serialise() {
    var out = {
      version: state.data.version || 1,
      projects: state.data.projects.map(function (p) {
        return {
          id: p.id, title: p.title, category: p.category, status: p.status, phase: p.phase, year: p.year,
          summary: p.summary, description: p.description, platforms: p.platforms, tags: p.tags, tech: p.tech,
          links: p.links, embed: p.embed, cover: p.cover, screenshots: p.screenshots, featured: p.featured
        };
      })
    };
    return JSON.stringify(out, null, 2) + '\n';
  }

  function isDirty() {
    return serialise() !== state.savedJSON || Object.keys(state.pending).length > 0 || Object.keys(state.toDelete).length > 0;
  }

  function cur() { return state.data.projects[state.sel]; }

  /* ---------------- Rendering ---------------- */
  function renderAll() { renderList(); renderForm(); renderPreview(); renderState(); }

  function renderState() {
    var el = $('#ed-state');
    var dirty = isDirty();
    el.textContent = dirty ? 'Unsaved changes' : 'All changes saved';
    el.classList.toggle('is-dirty', dirty);
    $('#ed-revert').disabled = !dirty;
  }

  function src(path) {
    if (!path) return '';
    if (state.pending[path]) return state.pending[path].url;
    return /^(https?:|data:|blob:)/.test(path) ? path : '../' + path;
  }

  function previewCopy(p) {
    var c = JSON.parse(JSON.stringify(p));
    c.cover = src(p.cover);
    c.screenshots = p.screenshots.map(src);
    return c;
  }

  function renderList() {
    var ol = $('#ed-projects');
    ol.innerHTML = state.data.projects.map(function (p, i) {
      var c = P.coverOf(p);
      return '<li class="ed-proj' + (i === state.sel ? ' is-sel' : '') + '" draggable="true" data-i="' + i + '" tabindex="0" ' +
        'aria-selected="' + (i === state.sel) + '" role="option">' +
        '<span class="ed-proj__thumb">' + (c ? '<img src="' + P.esc(src(c)) + '" alt="">' : '') + '</span>' +
        '<span><span class="ed-proj__name">' + (P.esc(p.title) || '<em>Untitled</em>') + '</span><br>' + P.statusTag(p) + '</span></li>';
    }).join('');
  }

  function renderForm() {
    var p = cur();
    $('#ed-none').hidden = !!p;
    $('#ed-fields').hidden = !p;
    if (!p) return;
    clearErrors();
    $('#ed-title').textContent = p.title || 'Untitled project';
    $('#f-title').value = p.title;
    $('#f-status').value = p.status;
    $('#f-description').value = p.description;
    var L = readLinks(p);
    $('#f-itch').value = L.itch ? L.itch.url : '';
    $('#f-steam').value = L.steam ? L.steam.url : '';
    $('#f-other-label').value = L.other ? (L.other.label || '') : '';
    $('#f-other-url').value = L.other ? L.other.url : '';
    $('#f-summary').value = p.summary;
    $('#f-category').value = p.category;
    $('#f-phase').value = p.phase;
    $('#f-year').value = p.year;
    $('#f-tags').value = p.tags.join(', ');
    $('#f-tech').value = p.tech.join(', ');
    $('#f-platforms').value = p.platforms.join(', ');
    $('#f-embed').value = p.embed && p.embed.kind === 'itch' ? p.embed.id : '';
    $('#f-embed').disabled = !!(p.embed && p.embed.kind && p.embed.kind !== 'itch');
    $('#f-featured').checked = p.featured;
    var idLocked = p.screenshots.length > 0;
    $('#f-id').value = p.id;
    $('#f-id').readOnly = idLocked;
    $('#f-id-help').textContent = idLocked
      ? 'Locked because screenshots are stored in images/projects/' + p.id + '/.'
      : 'Used in the URL (#project/…) and image folder. Generated from the name.';
    renderShots();
  }

  function renderShots() {
    var p = cur();
    if (!p.screenshots.length) {
      // Every project without screenshots (including every new one) uses the generated placeholder.
      $('#shots').innerHTML =
        '<li class="shot shot--ph" draggable="false"><div class="shot__img">' + P.placeholder(p) + '</div>' +
        '<div class="shot__bar"><span class="shot__phlabel">Placeholder in use</span></div></li>' +
        '<li class="help shot__phhelp">Shown on the site until you add a screenshot. It updates with the project name and phase. ' +
        'Want it as a real image? <a href="../images/placeholder-template.svg" download="placeholder-template.svg">Download the SVG template</a>.</li>';
      return;
    }
    $('#shots').innerHTML = p.screenshots.map(function (s, i) {
      var isCover = s === p.cover;
      return '<li class="shot' + (isCover ? ' is-cover' : '') + '" draggable="true" data-i="' + i + '">' +
        '<div class="shot__img"><img src="' + P.esc(src(s)) + '" alt="Screenshot ' + (i + 1) + '">' +
          '<span class="shot__n">' + (i + 1) + '</span>' + (state.pending[s] ? '<span class="shot__new">NEW</span>' : '') + '</div>' +
        '<div class="shot__bar">' +
          '<label title="Use as background"><input type="radio" name="cover" value="' + i + '"' + (isCover ? ' checked' : '') + '> Background</label>' +
          '<button type="button" class="icon-btn" data-move="-1" aria-label="Move screenshot ' + (i + 1) + ' earlier"' + (i === 0 ? ' disabled' : '') + '>←</button>' +
          '<button type="button" class="icon-btn" data-move="1" aria-label="Move screenshot ' + (i + 1) + ' later"' + (i === p.screenshots.length - 1 ? ' disabled' : '') + '>→</button>' +
          '<button type="button" class="icon-btn icon-btn--danger" data-remove aria-label="Remove screenshot ' + (i + 1) + '">✕</button>' +
        '</div></li>';
    }).join('') + (p.screenshots.length && !p.cover
      ? '<li class="help" style="grid-column:1/-1;margin:0">No background picked: screenshot 1 is used.</li>' : '');
  }

  function renderPreview() {
    var p = cur();
    if (!p) { $('#pv-card').innerHTML = ''; $('#pv-detail').innerHTML = ''; return; }
    var c = previewCopy(p);
    var group = P.groupOf(p);
    $('#pv-card').innerHTML = (group === 'dev' ? P.devCard(c)
      : group === 'archive' ? '<ul class="arc-list">' + P.archiveRow(c) + '</ul>'
      : '<div class="stage" style="position:static"><div class="stage__screen">' + P.media(c, { eager: true }) + '</div><div class="stage__info">' + P.levelStageInfo(c) + '</div></div>');
    $('#pv-detail').innerHTML = '<div class="dlg__body">' + P.dialogBody(c, { noEmbed: true }) + '</div>';
  }

  function refresh(opts) {
    opts = opts || {};
    if (!opts.keepList) renderList(); else updateListItem();
    renderPreview();
    renderState();
  }

  function updateListItem() {
    var li = $('#ed-projects .ed-proj[data-i="' + state.sel + '"]');
    if (!li) return renderList();
    var p = cur();
    $('.ed-proj__name', li).innerHTML = P.esc(p.title) || '<em>Untitled</em>';
    var tag = $('.status', li); if (tag) tag.outerHTML = P.statusTag(p);
  }

  /* ---------------- Links ---------------- */
  function readLinks(p) {
    var itch = null, steam = null, others = [];
    p.links.forEach(function (l) {
      if (l.kind === 'itch' && !itch) itch = l;
      else if (l.kind === 'steam' && !steam) steam = l;
      else others.push(l);
    });
    return { itch: itch, steam: steam, other: others[0] || null, extras: others.slice(1) };
  }

  function writeLinks(p) {
    var L = readLinks(p);
    var itchUrl = $('#f-itch').value.trim(), steamUrl = $('#f-steam').value.trim();
    var otherUrl = $('#f-other-url').value.trim(), otherLabel = $('#f-other-label').value.trim();
    var links = [];
    if (itchUrl) links.push({ label: (L.itch && L.itch.label) || 'Play on itch.io', url: itchUrl, kind: 'itch' });
    if (steamUrl) links.push({ label: (L.steam && L.steam.label) || 'View on Steam', url: steamUrl, kind: 'steam' });
    if (otherUrl) links.push({ label: otherLabel || 'Visit', url: otherUrl, kind: (L.other && L.other.kind) || 'web' });
    p.links = links.concat(L.extras);
  }

  /* ---------------- Form binding ---------------- */
  function list(v) { return v.split(',').map(function (s) { return s.trim(); }).filter(Boolean); }
  function slug(s) {
    return String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'project';
  }
  function uniqueId(base, except) {
    var id = base, n = 2;
    while (state.data.projects.some(function (q) { return q !== except && q.id === id; })) id = base + '-' + n++;
    return id;
  }

  $('#ed-fields').addEventListener('input', function (e) {
    var p = cur(); if (!p) return;
    var t = e.target;
    switch (t.name) {
      case 'title':
        p.title = t.value;
        $('#ed-title').textContent = p.title || 'Untitled project';
        if (!state.idTouched[p.id] && !p.screenshots.length && p._new) {
          p.id = uniqueId(slug(p.title), p);
          $('#f-id').value = p.id;
        }
        break;
      case 'status':
        p.status = t.value;
        // Released, Jam entry and Shelved are both a status and a phase: keep them in step.
        if (FINAL_PHASES.indexOf(p.status) !== -1) p.phase = p.status;
        else if (FINAL_PHASES.indexOf(p.phase) !== -1) p.phase = '';
        $('#f-phase').value = p.phase;
        break;
      case 'description': p.description = t.value; break;
      case 'itch': case 'steam': case 'otherLabel': case 'otherUrl': writeLinks(p); break;
      case 'summary': p.summary = t.value; break;
      case 'category': p.category = t.value; break;
      case 'phase':
        p.phase = t.value;
        // Picking Released, Jam entry or Shelved as the phase sets the status too;
        // moving a finished project back to a development phase makes it In progress.
        if (FINAL_PHASES.indexOf(p.phase) !== -1) p.status = p.phase;
        else if (p.phase && FINAL_PHASES.indexOf(p.status) !== -1) p.status = 'in-progress';
        $('#f-status').value = p.status;
        break;
      case 'year': p.year = t.value.trim(); break;
      case 'tags': p.tags = list(t.value); break;
      case 'tech': p.tech = list(t.value); break;
      case 'platforms': p.platforms = list(t.value); break;
      case 'embedId':
        var v = t.value.trim();
        p.embed = v ? { kind: 'itch', id: v } : null;
        break;
      case 'id':
        if (t.readOnly) return;
        state.idTouched[p.id] = true;
        p.id = slug(t.value);
        break;
      case 'featured': p.featured = t.checked; break;
      case 'cover':
        p.cover = p.screenshots[+t.value] || '';
        renderShots();
        refresh();
        return;
      default: return;
    }
    t.classList.remove('is-invalid');
    var err = $('[data-err="' + errKey(t.name) + '"]'); if (err) err.textContent = '';
    if (!p.screenshots.length) renderShots();   // keep the placeholder tile's name and phase current
    refresh({ keepList: true });
  });
  $('#ed-fields').addEventListener('change', function (e) {
    if (e.target.name === 'status' || e.target.name === 'featured') { renderList(); renderPreview(); renderState(); }

  });
  $('#ed-fields').addEventListener('submit', function (e) { e.preventDefault(); });

  function errKey(name) { return name === 'otherUrl' || name === 'otherLabel' ? 'other' : name; }

  /* ---------------- Project list ---------------- */
  var dragFrom = -1;
  var ol = $('#ed-projects');
  ol.addEventListener('click', function (e) {
    var li = e.target.closest('.ed-proj'); if (!li) return;
    select(+li.dataset.i);
  });
  ol.addEventListener('keydown', function (e) {
    var li = e.target.closest('.ed-proj'); if (!li) return;
    var i = +li.dataset.i;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(i); }
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      var j = i + (e.key === 'ArrowUp' ? -1 : 1);
      if (j < 0 || j >= state.data.projects.length) return;
      moveProject(i, j);
      var again = $('#ed-projects .ed-proj[data-i="' + j + '"]'); if (again) again.focus();
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      var n = $('#ed-projects .ed-proj[data-i="' + (i + (e.key === 'ArrowUp' ? -1 : 1)) + '"]'); if (n) n.focus();
    }
  });
  ol.addEventListener('dragstart', function (e) {
    var li = e.target.closest('.ed-proj'); if (!li) return;
    dragFrom = +li.dataset.i; li.classList.add('is-drag');
    e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', 'p' + dragFrom);
  });
  ol.addEventListener('dragover', function (e) {
    var li = e.target.closest('.ed-proj'); if (!li || dragFrom < 0) return;
    e.preventDefault();
    $$('.is-over', ol).forEach(function (x) { x.classList.remove('is-over'); });
    li.classList.add('is-over');
  });
  ol.addEventListener('drop', function (e) {
    var li = e.target.closest('.ed-proj'); if (!li || dragFrom < 0) return;
    e.preventDefault();
    moveProject(dragFrom, +li.dataset.i);
  });
  ol.addEventListener('dragend', function () { dragFrom = -1; $$('.is-over, .is-drag', ol).forEach(function (x) { x.classList.remove('is-over', 'is-drag'); }); });

  function moveProject(from, to) {
    if (from === to) return;
    var arr = state.data.projects, selected = cur();
    var item = arr.splice(from, 1)[0];
    arr.splice(to, 0, item);
    state.sel = arr.indexOf(selected);
    renderList(); renderState();
  }

  function select(i) {
    if (cur() && !validate(cur(), true)) { /* allow switching, but keep the flags visible on return */ }
    state.sel = i;
    renderAll();
  }

  $('#ed-new').addEventListener('click', function () {
    var p = normalise({ title: '', status: 'in-progress', phase: 'concept', category: 'game' });
    p.id = uniqueId('new-project', null);
    p._new = true;
    state.data.projects.unshift(p);
    state.sel = 0;
    renderAll();
    $('#f-title').focus();
  });

  $('#ed-delete').addEventListener('click', function () {
    var p = cur(); if (!p) return;
    var msg = 'Delete "' + (p.title || 'Untitled') + '"?' +
      (p.screenshots.length ? '\n\nIts ' + p.screenshots.length + ' screenshot(s) will be deleted from images/projects/' + p.id + '/ when you save.' : '') +
      '\n\nNothing changes on disk until you press Save.';
    if (!window.confirm(msg)) return;
    p.screenshots.forEach(removeFile);
    state.data.projects.splice(state.sel, 1);
    state.sel = Math.min(state.sel, state.data.projects.length - 1);
    renderAll();
    toast('Project removed. Press Save to apply.');
  });

  /* ---------------- Screenshots ---------------- */
  var drop = $('#drop'), fileInput = $('#f-files');
  drop.addEventListener('click', function () { fileInput.click(); });
  drop.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); } });
  fileInput.addEventListener('change', function () { addFiles(fileInput.files); fileInput.value = ''; });
  ['dragenter', 'dragover'].forEach(function (ev) {
    drop.addEventListener(ev, function (e) {
      if (!e.dataTransfer || Array.prototype.indexOf.call(e.dataTransfer.types, 'Files') === -1) return;
      e.preventDefault(); drop.classList.add('is-over');
    });
  });
  ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function () { drop.classList.remove('is-over'); }); });
  drop.addEventListener('drop', function (e) { e.preventDefault(); if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files); });

  function addFiles(files) {
    var p = cur(); if (!p) return;
    if (!p.title.trim()) { toast('Give the project a name first.', true); $('#f-title').focus(); return; }
    var imgs = Array.prototype.filter.call(files, function (f) { return /^image\//.test(f.type); });
    if (!imgs.length) { toast('Those files are not images.', true); return; }
    delete p._new;                      // id is now tied to the image folder
    toast('Processing ' + imgs.length + ' image' + (imgs.length > 1 ? 's' : '') + '…');
    imgs.reduce(function (chain, f) {
      return chain.then(function () {
        return convert(f).then(function (out) {
          var name = Date.now().toString(36) + Math.random().toString(36).slice(2, 5) + '.' + out.ext;
          var path = 'images/projects/' + p.id + '/' + name;
          state.pending[path] = { blob: out.blob, url: URL.createObjectURL(out.blob) };
          p.screenshots.push(path);
        });
      });
    }, Promise.resolve()).then(function () {
      if (cur() === p) renderForm();
      refresh();
      toast(imgs.length + ' screenshot' + (imgs.length > 1 ? 's' : '') + ' added. Press Save to write them.');
    }).catch(function (e) { toast("Couldn't read an image: " + e.message, true); });
  }

  function convert(file) {
    return createImageBitmap(file).then(function (bmp) {
      var scale = Math.min(1, MAX_W / bmp.width);
      var w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
      var c = document.createElement('canvas'); c.width = w; c.height = h;
      var ctx = c.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bmp, 0, 0, w, h);
      if (bmp.close) bmp.close();
      return new Promise(function (res) { c.toBlob(res, 'image/webp', QUALITY); }).then(function (b) {
        if (b && b.type === 'image/webp') return { blob: b, ext: 'webp' };
        return new Promise(function (res) { c.toBlob(res, 'image/jpeg', QUALITY); }).then(function (j) { return { blob: j, ext: 'jpg' }; });
      });
    });
  }

  function removeFile(path) {
    if (state.pending[path]) { URL.revokeObjectURL(state.pending[path].url); delete state.pending[path]; }
    else if (/^images\/projects\//.test(path)) state.toDelete[path] = true;
  }

  var shots = $('#shots'), shotFrom = -1;
  shots.addEventListener('click', function (e) {
    var li = e.target.closest('.shot'); if (!li) return;
    var p = cur(), i = +li.dataset.i;
    var mv = e.target.closest('[data-move]');
    if (mv) { moveShot(i, i + (+mv.dataset.move)); return; }
    if (e.target.closest('[data-remove]')) {
      var path = p.screenshots[i];
      p.screenshots.splice(i, 1);
      if (p.cover === path) p.cover = '';
      removeFile(path);
      renderShots(); refresh();
    }
  });
  shots.addEventListener('dragstart', function (e) {
    var li = e.target.closest('.shot'); if (!li) return;
    shotFrom = +li.dataset.i; li.classList.add('is-drag');
    e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', 's' + shotFrom);
  });
  shots.addEventListener('dragover', function (e) {
    var li = e.target.closest('.shot'); if (!li || shotFrom < 0) return;
    e.preventDefault();
    $$('.is-over', shots).forEach(function (x) { x.classList.remove('is-over'); });
    li.classList.add('is-over');
  });
  shots.addEventListener('drop', function (e) {
    var li = e.target.closest('.shot'); if (!li || shotFrom < 0) return;
    e.preventDefault(); e.stopPropagation();
    moveShot(shotFrom, +li.dataset.i);
  });
  shots.addEventListener('dragend', function () { shotFrom = -1; $$('.is-over, .is-drag', shots).forEach(function (x) { x.classList.remove('is-over', 'is-drag'); }); });

  function moveShot(from, to) {
    var arr = cur().screenshots;
    if (to < 0 || to >= arr.length || from === to) return;
    arr.splice(to, 0, arr.splice(from, 1)[0]);
    renderShots(); refresh();
    var btn = $('#shots .shot[data-i="' + to + '"] [data-move="' + (to > from ? 1 : -1) + '"]');
    if (btn && !btn.disabled) btn.focus();
  }

  /* ---------------- Validation ---------------- */
  function clearErrors() {
    $$('.err', $('#ed-fields')).forEach(function (e) { e.textContent = ''; });
    $$('.is-invalid').forEach(function (e) { e.classList.remove('is-invalid'); });
  }

  function problems(p) {
    var out = [];
    var url = /^https?:\/\/[^\s]+\.[^\s]+$/i;
    var L = readLinks(p);
    if (!p.title.trim()) out.push(['title', 'Give the project a name.']);
    if (!/^[a-z0-9-]+$/.test(p.id)) out.push(['id', 'Use lowercase letters, numbers and dashes only.']);
    else if (state.data.projects.some(function (q) { return q !== p && q.id === p.id; })) out.push(['id', 'Another project already uses this ID.']);
    if (L.itch && (!url.test(L.itch.url) || !/itch\.io/i.test(L.itch.url))) out.push(['itch', 'Enter a full itch.io URL, starting with https://']);
    if (L.steam && (!url.test(L.steam.url) || !/steam/i.test(L.steam.url))) out.push(['steam', 'Enter a full Steam store URL, starting with https://']);
    if (L.other && !url.test(L.other.url)) out.push(['other', 'Enter a full URL, starting with https://']);
    return out;
  }

  function validate(p, quiet) {
    var list = problems(p);
    if (!quiet && p === cur()) {
      clearErrors();
      list.forEach(function (pr) {
        var e = $('[data-err="' + pr[0] + '"]'); if (e) e.textContent = pr[1];
        var map = { title: '#f-title', id: '#f-id', itch: '#f-itch', steam: '#f-steam', other: '#f-other-url' };
        if (map[pr[0]]) $(map[pr[0]]).classList.add('is-invalid');
        if (pr[0] === 'id') $('#more').open = true;
      });
    }
    return list.length === 0;
  }

  /* ---------------- Save / revert ---------------- */
  function api(method, path, body) {
    return fetch('/__api/file?path=' + encodeURIComponent(path), {
      method: method, body: body, headers: { 'X-Editor-Token': state.token }
    }).then(function (r) {
      if (!r.ok) return r.text().then(function (t) { throw new Error(t || ('HTTP ' + r.status)); });
      return r.json();
    });
  }

  $('#ed-save').addEventListener('click', save);
  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); }
  });

  function save() {
    if (state.saving || !state.token) return;
    for (var i = 0; i < state.data.projects.length; i++) {
      var p = state.data.projects[i];
      if (problems(p).length) {
        state.sel = i; renderAll(); validate(p);
        toast('Fix the highlighted fields in "' + P.esc(p.title || 'Untitled') + '" first.', true);
        return;
      }
    }
    if (!isDirty()) { toast('Nothing to save.'); return; }

    state.saving = true;
    $('#ed-save').disabled = true;
    $('#ed-save').textContent = 'Saving…';

    var referenced = {};
    state.data.projects.forEach(function (p) { p.screenshots.forEach(function (s) { referenced[s] = true; }); if (p.cover) referenced[p.cover] = true; });
    var uploads = Object.keys(state.pending).filter(function (k) { return referenced[k]; });
    var deletes = Object.keys(state.toDelete).filter(function (k) { return !referenced[k]; });

    var chain = Promise.resolve();
    uploads.forEach(function (path) { chain = chain.then(function () { return api('PUT', path, state.pending[path].blob); }); });
    chain = chain.then(function () {
      state.data.projects.forEach(function (p) { delete p._new; });
      return api('PUT', 'data/projects.json', new Blob([serialise()], { type: 'application/json' }));
    });
    deletes.forEach(function (path) { chain = chain.then(function () { return api('DELETE', path); }); });

    chain.then(function () {
      state.savedJSON = serialise();
      uploads.forEach(function (k) { URL.revokeObjectURL(state.pending[k].url); });
      clearPending();
      renderAll();
      toast('Saved. To publish: <code>git add -A</code> → <code>git commit</code> → <code>git push</code>', false, 7000);
    }).catch(function (e) {
      toast('Save failed: ' + P.esc(e.message), true, 8000);
    }).then(function () {
      state.saving = false;
      $('#ed-save').disabled = false;
      $('#ed-save').textContent = 'Save';
    });
  }

  function clearPending() {
    Object.keys(state.pending).forEach(function (k) { URL.revokeObjectURL(state.pending[k].url); });
    state.pending = {}; state.toDelete = {}; state.idTouched = {};
  }

  $('#ed-revert').addEventListener('click', function () {
    if (!isDirty()) return;
    if (!window.confirm('Discard all unsaved changes and reload from disk?')) return;
    var keepId = cur() && cur().id;
    load().then(function () {
      var i = state.data.projects.findIndex(function (p) { return p.id === keepId; });
      if (i >= 0) { state.sel = i; renderAll(); }
      toast('Changes discarded.');
    });
  });

  window.addEventListener('beforeunload', function (e) {
    if (isDirty()) { e.preventDefault(); e.returnValue = ''; }
  });

  /* ---------------- UI helpers ---------------- */
  function banner(html) { var b = $('#ed-banner'); b.innerHTML = html; b.hidden = false; }
  var toastTimer;
  function toast(html, isErr, ms) {
    var t = $('#toast');
    t.innerHTML = html;
    t.classList.toggle('is-err', !!isErr);
    t.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('is-on'); }, ms || 3200);
  }

})();
