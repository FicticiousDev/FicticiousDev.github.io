/*
 * Shared, side-effect-free renderers for project data.
 * Used by the public site (js/site.js) and the local editor (_admin/editor.js).
 * Classic script: exposes window.Portfolio.
 */
(function (global) {
  'use strict';

  var STATUS = {
    'released':    { label: 'Released',    group: 'live',    tone: 'mint' },
    'jam':         { label: 'Jam entry',   group: 'live',    tone: 'sea' },
    'in-progress': { label: 'In progress', group: 'dev',     tone: 'ember' },
    'design':      { label: 'Design',      group: 'dev',     tone: 'lilac' },
    'paused':      { label: 'Paused',      group: 'archive', tone: 'sand' },
    'shelved':     { label: 'Shelved',     group: 'archive', tone: 'rose' }
  };

  var CATEGORY = {
    'game':       'Game',
    'app':        'App / tool',
    'experiment': 'Experiment'
  };

  /* Phase track, in order. "shelved" is also a valid phase but sits outside the track. */
  var PHASES = ['concept', 'design', 'prototype', 'production', 'polish', 'released'];

  var TECH_GROUPS = [
    { name: 'Engines',     items: ['Godot', 'Unity', 'XNA'] },
    { name: 'Languages',   items: ['GDScript', 'C#', 'C++', 'JavaScript', 'TypeScript', 'Python', 'HTML', 'CSS'] },
    { name: 'Graphics',    items: ['WebGL2', 'OpenGL', 'PixiJS'] },
    { name: 'Art & audio', items: ['Krita', 'Blender', 'Aseprite', 'LMMS', 'Audacity'] },
    { name: 'AI & workflow', items: ['Claude', 'Agentic development'] }
  ];

  /* Skills shown in the Toolkit even when no project lists them in "Made with".
     They become clickable filters automatically once a project uses them. */
  var ALWAYS_SHOW = ['Claude', 'Agentic development'];

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function cap(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); }

  function statusOf(p) { return STATUS[p.status] || STATUS.shelved; }
  // Paused and shelved projects stay under Playable now if they can still be launched
  // (any link) and have at least one image.
  function launchable(p) { return (p.links || []).some(function (l) { return l && l.url; }); }
  function groupOf(p) {
    var g = statusOf(p).group;
    return g === 'archive' && launchable(p) && images(p).length ? 'live' : g;
  }

  /* Screenshots in display order. `cover` picks the background image; it falls back to the first screenshot. */
  function images(p) {
    var list = (p.screenshots || []).filter(Boolean);
    if (p.cover && list.indexOf(p.cover) === -1) list.unshift(p.cover);
    return list;
  }

  function coverOf(p) { return p.cover || images(p)[0] || ''; }

  var LINK_LABEL = { itch: 'Play on itch.io', steam: 'View on Steam', codepen: 'View on CodePen', web: 'Open', other: 'Visit' };
  function linkLabel(l) { return l.label || LINK_LABEL[l.kind] || 'Visit'; }

  function paragraphs(text) {
    return String(text || '').split(/\n\s*\n/).filter(Boolean)
      .map(function (para) { return '<p>' + esc(para.trim()) + '</p>'; }).join('');
  }

  function statusTag(p) {
    var s = statusOf(p);
    return '<span class="status status--' + s.tone + '"><i aria-hidden="true"></i>' + esc(s.label) + '</span>';
  }

  function phaseTrack(p) {
    if (p.phase === 'shelved') {
      var off = PHASES.map(function () { return '<span class="phase__seg"></span>'; }).join('');
      return '<div class="phase phase--shelved" aria-label="Phase: shelved">' +
        '<div class="phase__track">' + off + '</div><span class="phase__label">Shelved</span></div>';
    }
    // A jam entry is a finished state, so it fills the track like "released".
    var idx = p.phase === 'jam' ? PHASES.indexOf('released') : PHASES.indexOf(p.phase);
    if (idx < 0) return '';
    var phaseName = p.phase === 'jam' ? 'Jam entry' : p.phase;
    var segs = PHASES.map(function (ph, i) {
      return '<span class="phase__seg' + (i <= idx ? ' is-done' : '') + '" title="' + esc(cap(ph)) + '"></span>';
    }).join('');
    return '<div class="phase' + (p.phase === 'jam' ? ' phase--jam' : '') + '" aria-label="Phase ' + (idx + 1) + ' of ' + PHASES.length + ': ' + esc(cap(phaseName)) + '">' +
      '<div class="phase__track">' + segs + '</div>' +
      '<span class="phase__label">Phase ' + (idx + 1) + '/' + PHASES.length + ' · ' + esc(phaseName) + '</span></div>';
  }

  function placeholder(p) {
    var phase = p.phase === 'jam' ? 'Jam entry' : p.phase ? cap(p.phase) : statusOf(p).label;
    return '<div class="ph" role="img" aria-label="' + esc(p.title) + ': no visuals yet">' +
      '<span class="ph__kicker">Under construction</span>' +
      '<span class="ph__title">' + esc(p.title) + '</span>' +
      '<span class="ph__phase">' + esc(phase) + '</span></div>';
  }

  function media(p, opts) {
    opts = opts || {};
    var src = coverOf(p);
    if (!src) return placeholder(p);
    return '<img src="' + esc(src) + '" alt="' + esc(opts.alt || (p.title + ' screenshot')) + '"' +
      (opts.eager ? '' : ' loading="lazy"') + ' decoding="async">';
  }

  function meta(p) {
    var bits = [CATEGORY[p.category] || p.category];
    if (p.year) bits.push(p.year);
    return bits.map(esc).join(' · ');
  }

  function tags(list, cls) {
    if (!list || !list.length) return '';
    return '<ul class="' + (cls || 'tags') + '">' + list.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>';
  }

  function primaryLink(p) {
    var l = (p.links || [])[0];
    if (!l) return '';
    return '<a class="btn btn--primary" href="' + esc(l.url) + '" target="_blank" rel="noopener">' + esc(linkLabel(l)) + ' <span aria-hidden="true">↗</span></a>';
  }

  /* ---------- Level select (Playable now) ---------- */

  function levelItem(p, i) {
    var n = String(i + 1).padStart(2, '0');
    return '<li class="ls__item" data-id="' + esc(p.id) + '">' +
      '<button type="button" class="ls__btn" data-open="' + esc(p.id) + '" data-index="' + i + '">' +
        '<span class="ls__num">' + n + '</span>' +
        '<span class="ls__title">' + esc(p.title) + '</span>' +
        '<span class="ls__thumb">' + media(p) + '</span>' +
        '<span class="ls__sub">' + esc(p.summary) + '</span>' +
      '</button></li>';
  }

  function levelStageInfo(p) {
    return '<div class="stage__meta">' + statusTag(p) + '<span class="label">' + meta(p) + '</span></div>' +
      '<h3 class="stage__title">' + esc(p.title) + '</h3>' +
      '<p class="stage__summary">' + esc(p.summary) + '</p>' +
      tags(p.tags) +
      '<div class="stage__actions">' + primaryLink(p) +
        '<button type="button" class="btn" data-open="' + esc(p.id) + '">Details</button></div>';
  }

  /* ---------- In development ---------- */

  function devCard(p) {
    return '<article class="dev" data-id="' + esc(p.id) + '">' +
      '<button type="button" class="dev__hit" data-open="' + esc(p.id) + '" aria-label="Open ' + esc(p.title) + '"></button>' +
      '<div class="dev__media">' + media(p) + '</div>' +
      '<div class="dev__body">' +
        '<div class="dev__meta">' + statusTag(p) + '<span class="label">' + meta(p) + '</span></div>' +
        '<h4 class="dev__title">' + esc(p.title) + '</h4>' +
        '<p class="dev__summary">' + esc(p.summary) + '</p>' +
        phaseTrack(p) +
      '</div></article>';
  }

  /* ---------- Archive ---------- */

  function archiveRow(p) {
    var thumb = coverOf(p) ? '<img src="' + esc(coverOf(p)) + '" alt="" loading="lazy">' : '<span class="arc__ph" aria-hidden="true"></span>';
    return '<li class="arc" data-id="' + esc(p.id) + '">' +
      '<button type="button" class="arc__btn" data-open="' + esc(p.id) + '">' +
        '<span class="arc__thumb">' + thumb + '</span>' +
        '<span class="arc__title">' + esc(p.title) + '<span class="arc__sum">' + esc(p.summary) + '</span></span>' +
        '<span class="arc__cat label">' + esc(CATEGORY[p.category] || '') + '</span>' +
        '<span class="arc__status">' + statusTag(p) + '</span>' +
      '</button></li>';
  }

  /* ---------- Detail dialog ---------- */

  function embed(p) {
    var e = p.embed;
    if (!e || !e.id) return '';
    if (e.kind === 'itch') {
      return '<iframe class="embed embed--itch" title="' + esc(p.title) + ' on itch.io" loading="lazy" ' +
        'src="https://itch.io/embed/' + encodeURIComponent(e.id) +
        '?linkback=true&amp;border_width=0&amp;bg_color=141518&amp;fg_color=e9e4da&amp;link_color=f0a548&amp;border_color=2a2c31" height="167"></iframe>';
    }
    if (e.kind === 'codepen' && e.user) {
      return '<iframe class="embed embed--codepen" title="' + esc(p.title) + ' on CodePen" loading="lazy" ' +
        'src="https://codepen.io/' + encodeURIComponent(e.user) + '/embed/' + encodeURIComponent(e.id) +
        '?default-tab=result&amp;theme-id=dark" height="440" allowfullscreen></iframe>';
    }
    return '';
  }

  function dialogBody(p, opts) {
    opts = opts || {};
    var imgs = images(p);
    var gallery;
    if (imgs.length) {
      gallery = '<figure class="dlg__shot"><img src="' + esc(imgs[0]) + '" alt="' + esc(p.title) + ' screenshot 1" data-shot></figure>';
      if (imgs.length > 1) {
        gallery += '<div class="dlg__thumbs" role="list">' + imgs.map(function (src, i) {
          return '<button type="button" role="listitem" class="dlg__thumb' + (i === 0 ? ' is-active' : '') + '" data-src="' + esc(src) + '" aria-label="Show screenshot ' + (i + 1) + '">' +
            '<img src="' + esc(src) + '" alt="" loading="lazy"></button>';
        }).join('') + '</div>';
      }
    } else {
      gallery = '<div class="dlg__shot">' + placeholder(p) + '</div>';
    }

    var facts = '';
    if (p.platforms && p.platforms.length) facts += '<div><dt>Platforms</dt><dd>' + esc(p.platforms.join(', ')) + '</dd></div>';
    if (p.tech && p.tech.length) facts += '<div><dt>Made with</dt><dd>' + esc(p.tech.join(', ')) + '</dd></div>';
    if (p.year) facts += '<div><dt>Year</dt><dd>' + esc(p.year) + '</dd></div>';

    var links = (p.links || []).map(function (l, i) {
      return '<a class="btn' + (i === 0 ? ' btn--primary' : '') + '" href="' + esc(l.url) + '" target="_blank" rel="noopener">' +
        esc(linkLabel(l)) + ' <span aria-hidden="true">↗</span></a>';
    }).join('');

    return '<div class="dlg__media">' + gallery + '</div>' +
      '<div class="dlg__text">' +
        '<div class="dlg__meta">' + statusTag(p) + '<span class="label">' + meta(p) + '</span></div>' +
        '<h2 class="dlg__title" id="dlg-title">' + esc(p.title) + '</h2>' +
        phaseTrack(p) +
        '<div class="dlg__desc">' + paragraphs(p.description || p.summary) + '</div>' +
        tags(p.tags) +
        (facts ? '<dl class="facts">' + facts + '</dl>' : '') +
        (links ? '<div class="dlg__links">' + links + '</div>' : '') +
        (opts.noEmbed ? '' : '<div class="dlg__embed">' + embed(p) + '</div>') +
      '</div>';
  }

  /* ---------- Toolkit ---------- */

  function techCounts(projects) {
    var counts = {};
    projects.forEach(function (p) { (p.tech || []).forEach(function (t) { counts[t] = (counts[t] || 0) + 1; }); });
    return counts;
  }

  function toolkit(projects) {
    var counts = techCounts(projects);
    var seen = {};
    var groups = TECH_GROUPS.map(function (g) {
      var items = g.items.filter(function (t) { return counts[t] || ALWAYS_SHOW.indexOf(t) !== -1; });
      items.forEach(function (t) { seen[t] = true; });
      return { name: g.name, items: items };
    });
    var other = Object.keys(counts).filter(function (t) { return !seen[t]; }).sort();
    if (other.length) groups.push({ name: 'Other', items: other });
    return groups.filter(function (g) { return g.items.length; }).map(function (g) {
      return '<div class="tk__group"><h3 class="label">' + esc(g.name) + '</h3><div class="chips">' +
        g.items.map(function (t) {
          if (!counts[t]) return '<span class="chip chip--static">' + esc(t) + '</span>';
          return '<button type="button" class="chip" data-tech="' + esc(t) + '" aria-pressed="false">' + esc(t) +
            ' <span class="chip__n">' + counts[t] + '</span></button>';
        }).join('') + '</div></div>';
    }).join('');
  }

  global.Portfolio = {
    STATUS: STATUS, CATEGORY: CATEGORY, PHASES: PHASES, TECH_GROUPS: TECH_GROUPS,
    esc: esc, statusOf: statusOf, groupOf: groupOf, images: images, coverOf: coverOf, linkLabel: linkLabel,
    statusTag: statusTag, phaseTrack: phaseTrack, placeholder: placeholder, media: media,
    levelItem: levelItem, levelStageInfo: levelStageInfo, devCard: devCard, archiveRow: archiveRow,
    dialogBody: dialogBody, embed: embed, toolkit: toolkit
  };
})(window);
