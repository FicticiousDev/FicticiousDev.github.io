/*
 * Background layer: a faint dot grid with occasional "signals" running along the grid lines,
 * plus a soft light that follows the cursor. One fixed canvas behind all page content.
 * - Pauses while the tab is hidden.
 * - prefers-reduced-motion: static grid, no signals, no easing (light still follows the mouse).
 * - Touch / coarse pointers: no cursor light.
 */
(function () {
  'use strict';

  var GAP = 28;                       // grid pitch (px)
  var DOT = 1.4;                      // dot size (px)
  var LIGHT_R = 420;                  // cursor light radius (px)
  var DOT_R = 200;                    // radius in which dots brighten near the cursor
  var MAX_SIGNALS = 5;
  var ACCENT = [142, 195, 240];       // --accent #8EC3F0
  var BONE = [228, 232, 238];         // --bone   #E4E8EE

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var fine = window.matchMedia('(hover: hover) and (pointer: fine)');

  var canvas = document.createElement('canvas');
  canvas.className = 'bg-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.insertBefore(canvas, document.body.firstChild);
  var ctx = canvas.getContext('2d');
  if (!ctx) return;

  var w = 0, h = 0, dpr = 1;
  var mouse = { x: -9999, y: -9999, tx: -9999, ty: -9999, on: false };
  var signals = [];
  var lastSpawn = 0, raf = 0, last = 0;

  function rgba(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a.toFixed(3) + ')'; }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth; h = window.innerHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (reduce.matches) draw(0);
  }

  // Grid drifts at 15% of scroll speed so it feels attached to the page without competing with it.
  function offsetY() { return -((window.scrollY * 0.15) % GAP); }

  /* ---------- Signals: short traces that run along grid lines and turn at intersections ---------- */
  function spawn(now) {
    var horiz = Math.random() < 0.5;
    var cols = Math.ceil(w / GAP) + 1, rows = Math.ceil(h / GAP) + 2;
    var s = {
      x: Math.floor(Math.random() * cols) * GAP,
      y: Math.floor(Math.random() * rows) * GAP,
      dx: horiz ? (Math.random() < 0.5 ? 1 : -1) : 0,
      dy: horiz ? 0 : (Math.random() < 0.5 ? 1 : -1),
      speed: 70 + Math.random() * 60,           // px per second
      born: now, life: 2600 + Math.random() * 2200,
      trail: [], travelled: 0
    };
    s.trail.push([s.x, s.y]);
    signals.push(s);
  }

  function stepSignal(s, dt) {
    var move = s.speed * dt;
    while (move > 0) {
      var toNext = GAP - (s.travelled % GAP);
      var d = Math.min(move, toNext);
      s.x += s.dx * d; s.y += s.dy * d; s.travelled += d; move -= d;
      if (Math.abs((s.travelled % GAP)) < 0.001 || d === toNext) {
        s.trail.push([s.x, s.y]);
        if (s.trail.length > 6) s.trail.shift();
        if (Math.random() < 0.28) {               // turn 90° at this intersection
          var t = s.dx; s.dx = s.dy; s.dy = t;
          if (Math.random() < 0.5) { s.dx = -s.dx; s.dy = -s.dy; }
        }
      }
    }
  }

  function drawSignal(s, now, oy) {
    var age = (now - s.born) / s.life;
    var fade = age < 0.15 ? age / 0.15 : age > 0.75 ? Math.max(0, (1 - age) / 0.25) : 1;
    var pts = s.trail.concat([[s.x, s.y]]);
    for (var i = 1; i < pts.length; i++) {
      var a = (i / pts.length) * 0.32 * fade;
      ctx.strokeStyle = rgba(ACCENT, a);
      ctx.beginPath();
      ctx.moveTo(pts[i - 1][0] + 0.5, pts[i - 1][1] + oy + 0.5);
      ctx.lineTo(pts[i][0] + 0.5, pts[i][1] + oy + 0.5);
      ctx.stroke();
    }
    ctx.fillStyle = rgba(ACCENT, 0.6 * fade);
    ctx.fillRect(s.x - 1.5, s.y + oy - 1.5, 3, 3);
  }

  /* ---------- Frame ---------- */
  function draw(now) {
    var dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
    last = now;
    ctx.clearRect(0, 0, w, h);
    var oy = offsetY();

    // Cursor light (eased) behind everything else on this layer.
    var lightOn = fine.matches && mouse.on;
    if (lightOn) {
      var k = reduce.matches ? 1 : 1 - Math.pow(0.0015, dt || 1);
      mouse.x += (mouse.tx - mouse.x) * k;
      mouse.y += (mouse.ty - mouse.y) * k;
      var g = ctx.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, LIGHT_R);
      g.addColorStop(0, rgba(ACCENT, 0.075));
      g.addColorStop(0.45, rgba(ACCENT, 0.03));
      g.addColorStop(1, rgba(ACCENT, 0));
      ctx.fillStyle = g;
      ctx.fillRect(mouse.x - LIGHT_R, mouse.y - LIGHT_R, LIGHT_R * 2, LIGHT_R * 2);
    }

    // Base grid in one path (cheap), then brighter dots near the light.
    ctx.fillStyle = rgba(BONE, 0.055);
    ctx.beginPath();
    for (var y = oy; y < h + GAP; y += GAP) {
      for (var x = 0; x < w + GAP; x += GAP) ctx.rect(x, y, DOT, DOT);
    }
    ctx.fill();

    if (lightOn) {
      var x0 = Math.floor((mouse.x - DOT_R) / GAP) * GAP, x1 = mouse.x + DOT_R;
      var y0 = Math.floor((mouse.y - DOT_R - oy) / GAP) * GAP + oy, y1 = mouse.y + DOT_R;
      for (var yy = y0; yy <= y1; yy += GAP) {
        for (var xx = x0; xx <= x1; xx += GAP) {
          var d = Math.hypot(xx - mouse.x, yy - mouse.y);
          if (d > DOT_R) continue;
          var a = (1 - d / DOT_R);
          ctx.fillStyle = rgba(ACCENT, 0.32 * a * a);
          ctx.fillRect(xx - 0.3, yy - 0.3, DOT + 0.6, DOT + 0.6);
        }
      }
    }

    if (!reduce.matches) {
      if (now - lastSpawn > 1100 && signals.length < MAX_SIGNALS) { spawn(now); lastSpawn = now; }
      ctx.lineWidth = 1;
      for (var i = signals.length - 1; i >= 0; i--) {
        var s = signals[i];
        if (now - s.born > s.life) { signals.splice(i, 1); continue; }
        stepSignal(s, dt);
        drawSignal(s, now, oy);
      }
    }
  }

  function loop(now) {
    draw(now);
    raf = requestAnimationFrame(loop);
  }
  function start() { if (!raf && !reduce.matches && !document.hidden) { last = 0; raf = requestAnimationFrame(loop); } }
  function stop() { if (raf) { cancelAnimationFrame(raf); raf = 0; } }

  // Reduced motion: redraw only when something changes.
  var pending = false;
  function redraw() {
    if (!reduce.matches || pending) return;
    pending = true;
    requestAnimationFrame(function (t) { pending = false; draw(t); });
  }

  window.addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'mouse') return;
    mouse.tx = e.clientX; mouse.ty = e.clientY;
    if (!mouse.on) { mouse.x = mouse.tx; mouse.y = mouse.ty; mouse.on = true; }
    redraw();
  }, { passive: true });
  document.documentElement.addEventListener('mouseleave', function () { mouse.on = false; redraw(); });
  window.addEventListener('scroll', redraw, { passive: true });
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', function () { document.hidden ? stop() : start(); });
  if (reduce.addEventListener) reduce.addEventListener('change', function () { stop(); signals = []; resize(); start(); });

  resize();
  if (reduce.matches) draw(0); else start();
})();
