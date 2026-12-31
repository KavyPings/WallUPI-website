/* ═══════════════════════════════════════════════════════════
   WallUPI site behaviour
   No dependencies.
   ═══════════════════════════════════════════════════════════ */

(function () {
  'use strict';

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var each = function (list, fn) { Array.prototype.forEach.call(list, fn); };

  /* ── sticky nav border ─────────────────────────────── */

  var nav = document.querySelector('.nav');
  if (nav && 'IntersectionObserver' in window) {
    var sentinel = document.createElement('div');
    sentinel.setAttribute('aria-hidden', 'true');
    sentinel.style.cssText = 'position:absolute;top:0;left:0;width:1px;height:1px;pointer-events:none;';
    document.body.prepend(sentinel);
    new IntersectionObserver(function (entries) {
      nav.classList.toggle('is-stuck', !entries[0].isIntersecting);
    }).observe(sentinel);
  }

  /* ── mobile drawer ─────────────────────────────────── */

  var burger = document.querySelector('.burger');
  var drawer = document.querySelector('.nav-drawer');

  function closeDrawer() {
    if (!drawer || !burger) return;
    drawer.classList.remove('is-open');
    burger.setAttribute('aria-expanded', 'false');
    burger.setAttribute('aria-label', 'Open menu');
  }

  if (burger && drawer) {
    burger.addEventListener('click', function () {
      var open = drawer.classList.toggle('is-open');
      burger.setAttribute('aria-expanded', open ? 'true' : 'false');
      burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    });
    drawer.addEventListener('click', function (e) { if (e.target.closest('a')) closeDrawer(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeDrawer(); });
    window.matchMedia('(min-width: 1301px)').addEventListener('change', closeDrawer);
  }

  /* ── scroll reveal ─────────────────────────────────────
     The observer is only the trigger. The decision is a sweep
     over everything still pending, so an element skipped past
     by a fast flick or an anchor jump is never left hidden.  */

  var reveals = document.querySelectorAll('.reveal');
  if (reveals.length) {
    if (reduceMotion || !('IntersectionObserver' in window)) {
      each(reveals, function (el) { el.classList.add('is-in'); });
    } else {
      var pending = Array.prototype.slice.call(reveals);
      var revealIO;

      var sweep = function () {
        if (!pending.length) return;
        var limit = window.innerHeight;
        pending = pending.filter(function (el) {
          if (el.getBoundingClientRect().top < limit - 40) {
            el.classList.add('is-in');
            revealIO.unobserve(el);
            return false;
          }
          return true;
        });
      };

      revealIO = new IntersectionObserver(sweep, { threshold: 0.12, rootMargin: '0px 0px -48px 0px' });
      each(reveals, function (el) { revealIO.observe(el); });

      var ticking = false;
      var onScroll = function () {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(function () {
          ticking = false;
          sweep();
          if (!pending.length) teardown();
        });
      };
      var teardown = function () {
        window.removeEventListener('scroll', onScroll);
        window.removeEventListener('resize', onScroll);
        window.removeEventListener('load', onScroll);
        revealIO.disconnect();
      };
      window.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('resize', onScroll, { passive: true });
      window.addEventListener('load', onScroll);
      sweep();
    }
  }

  /* ── letter roll on nav labels ─────────────────────────
     Each character becomes its own span with a copy of itself
     one line below. The characters are hidden from assistive
     tech and the link carries the label instead.            */

  each(document.querySelectorAll('[data-roll]'), function (el) {
    var text = el.textContent;
    if (!text || el.querySelector('.roll-ch')) return;
    var link = el.closest('a');
    if (link && !link.getAttribute('aria-label')) link.setAttribute('aria-label', text.trim());
    var frag = document.createDocumentFragment();
    for (var i = 0; i < text.length; i++) {
      var span = document.createElement('span');
      span.className = 'roll-ch';
      span.style.setProperty('--i', String(i));
      span.setAttribute('data-ch', text.charAt(i));
      span.setAttribute('aria-hidden', 'true');
      span.textContent = text.charAt(i);
      frag.appendChild(span);
    }
    el.textContent = '';
    el.classList.add('roll');
    el.appendChild(frag);
  });

  /* ── hero: network above, safety layer below ───────────
     Payments leave the drifting network and drop onto a dotted
     surface. Ordinary ones pass through. A suspicious one is
     held there, then released. Plain 2D canvas, no library.   */

  var canvas = document.querySelector('.hero-canvas');
  if (canvas && canvas.getContext) {
    var ctx = canvas.getContext('2d');
    var heroCopy = document.querySelector('.hero-copy');
    var BLUE = '42,77,176', NAVY = '30,56,120', RED = '180,35,24';
    var LOOP = 11, LINK = 140, REACH = 180, ROWS = 24, FALL = 1.5;
    var w = 0, h = 0, cx = 0, top = 0, box = null, gap = 34, pts = [];
    var clock = 0, last = 0, raf = null;
    var pointer = { x: -9999, y: -9999 };

    /* u: across the layer, -1 to 1. r: row, 0 is the far edge */
    var PAYMENTS = [
      { at: 0,   u: -0.62, r: 11 }, { at: 0,   u: 0.62, r: 11 },
      { at: 2,   u: -0.34, r: 15 }, { at: 2,   u: 0.34, r: 15 },
      { at: 4.2, u: 0,     r: 14, held: 3.6 }
    ];

    var clamp = function (v) { return v < 0 ? 0 : v > 1 ? 1 : v; };

    /* perspective: how big things are on a given row */
    var FAR = 0.26;
    var rowScale = function (r) { return 1 / (1 + (1 - r / (ROWS - 1)) * (1 / FAR - 1)); };
    var place = function (x, r) {
      var s = rowScale(r);
      var side = (x - cx) / (w / 2);
      return top + (h + 24 - top) * (s - FAR) / (1 - FAR) + side * side * 46 * (1 - s * 0.5);
    };

    var size = function () {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var r = canvas.getBoundingClientRect(), c = heroCopy.getBoundingClientRect();
      w = r.width; h = r.height; cx = w / 2;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      top = c.bottom - r.top + 34;
      box = { y: (c.top + c.bottom) / 2 - r.top, rx: Math.min(w * 0.5, 620), ry: c.height * 0.62 };
      gap = w < 700 ? 26 : 34;
      var target = Math.round(Math.min(90, Math.max(24, (w * top) / 11000)));
      pts = [];
      /* one point per cell of a loose grid, so no corner is empty */
      var cols = Math.max(4, Math.round(Math.sqrt(target * w / top))), rows = Math.ceil(target / cols);
      for (var i = 0; i < cols * rows; i++) {
        pts.push({
          x: (i % cols + Math.random()) * w / cols, y: (Math.floor(i / cols) + Math.random()) * top / rows,
          vx: (Math.random() - 0.5) * 0.22, vy: (Math.random() - 0.5) * 0.22,
          r: Math.random() * 1.6 + 1
        });
      }
    };

    /* the network steps back behind the words and near the layer */
    var strength = function (x, y) {
      var dx = (x - cx) / box.rx, dy = (y - box.y) / box.ry;
      return (0.14 + 0.86 * clamp((Math.sqrt(dx * dx + dy * dy) - 0.55) / 0.6)) * clamp((top + 10 - y) / 90);
    };

    var line = function (x1, y1, x2, y2, a) {
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
      ctx.strokeStyle = 'rgba(' + NAVY + ',' + a.toFixed(3) + ')';
      ctx.stroke();
    };

    var drawNetwork = function (move) {
      ctx.lineWidth = 1;
      var i, j, p, o, d;
      for (i = 0; i < pts.length; i++) {
        p = pts[i];
        if (move) {
          p.x += p.vx; p.y += p.vy;
          if (p.x < -20) p.x = w + 20; else if (p.x > w + 20) p.x = -20;
          if (p.y < -20) p.y = top; else if (p.y > top) p.y = -20;
        }
        p.k = strength(p.x, p.y);
      }
      for (i = 0; i < pts.length; i++) {
        p = pts[i];
        for (j = i + 1; j < pts.length; j++) {
          o = pts[j];
          d = Math.hypot(p.x - o.x, p.y - o.y);
          if (d < LINK) line(p.x, p.y, o.x, o.y, 0.26 * (1 - d / LINK) * Math.min(p.k, o.k));
        }
        d = Math.hypot(p.x - pointer.x, p.y - pointer.y);
        if (d < REACH) line(p.x, p.y, pointer.x, pointer.y, 0.42 * (1 - d / REACH) * p.k);
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(' + NAVY + ',' + (0.6 * p.k).toFixed(3) + ')';
        ctx.fill();
      }
    };

    var drawLayer = function (ripples) {
      for (var r = 0; r < ROWS; r++) {
        var s = rowScale(r), step = gap * s, half = Math.ceil(cx / step);
        var alpha = 0.3 + 0.5 * s;
        var fadeIn = clamp((r + 1) / 4);
        for (var c = -half; c <= half; c++) {
          var x = cx + c * step;
          var wave = Math.sin(c * 0.26 + clock * 0.8) * Math.cos(r * 0.42 - clock * 0.55);
          var y = place(x, r) - wave * 9 * s;
          var a = alpha * (0.8 + 0.35 * wave) * fadeIn * (1 - 0.55 * Math.pow(Math.abs(x - cx) / cx, 2));
          var dot = 0.8 + 1.35 * s, rgb = BLUE;
          for (var n = 0; n < ripples.length; n++) {
            var q = ripples[n];
            var d = Math.hypot(c - q.c, (r - q.r) * 1.25);
            var hit = Math.exp(-Math.pow((d - q.radius) / 1.1, 2)) * q.power;
            if (q.core) hit = Math.max(hit, clamp(1 - d / 5) * q.core);
            if (hit > 0.05) { y -= hit * 9 * s; a = Math.max(a, hit); dot += hit * 1.8 * s; if (hit > 0.14) rgb = q.rgb; }
          }
          ctx.beginPath(); ctx.arc(x, y, dot, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(' + rgb + ',' + Math.min(a, 1).toFixed(3) + ')';
          ctx.fill();
        }
      }
    };

    /* the path a payment has just fallen along */
    var drawTrail = function (x, y, rgb, a) {
      if (a <= 0) return;
      var g = ctx.createLinearGradient(0, y - 120, 0, y);
      g.addColorStop(0, 'rgba(' + rgb + ',0)');
      g.addColorStop(1, 'rgba(' + rgb + ',' + (0.5 * a).toFixed(3) + ')');
      ctx.fillStyle = g;
      ctx.fillRect(x - 1, y - 120, 2, 120);
    };

    var drawCoin = function (x, y, radius, rgb, a) {
      if (a <= 0) return;
      ctx.globalAlpha = a;
      ctx.beginPath(); ctx.arc(x, y, radius + 4, 0, Math.PI * 2);
      ctx.fillStyle = '#F7F6F2'; ctx.fill();
      ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = 'rgb(' + rgb + ')'; ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = '600 ' + Math.round(radius * 1.15) + 'px Inter, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('₹', x, y + radius * 0.06);
      ctx.globalAlpha = 1;
    };

    var draw = function (move) {
      ctx.clearRect(0, 0, w, h);
      var t = clock % LOOP, ripples = [], coins = [];
      PAYMENTS.forEach(function (p) {
        var age = t - p.at;
        if (age < 0) return;
        var s = rowScale(p.r), x = cx + p.u * Math.min(w / 2, 640), land = place(x, p.r);
        var drop = Math.min(170, (land - top) + 60);
        var radius = (10 + 12 * s) * (p.held ? 1.25 : 1), c = (x - cx) / (gap * s);
        var after = age - FALL;
        if (after < 0) {
          var k = age / FALL; k = k * k;
          coins.push([x, land - radius - drop * (1 - k), radius, BLUE, clamp(age / 0.5), false]);
          return;
        }
        if (p.held) {
          var out = clamp((after - p.held) / 0.6);
          ripples.push({ c: c, r: p.r, radius: after * 5, power: clamp(1 - after / 2) * 0.9, core: 0.95 * clamp(after / 0.2) * (1 - out), rgb: RED });
          coins.push([x, land - radius - 5, radius, RED, 1 - out, true]);
        } else {
          ripples.push({ c: c, r: p.r, radius: after * 5, power: clamp(1 - after / 1.5) * 0.75, core: 0, rgb: BLUE });
          coins.push([x, land - radius + 70 * after, radius, BLUE, 1 - clamp(after / 0.6), false]);
        }
      });
      drawNetwork(move);
      drawLayer(ripples);
      coins.forEach(function (c) {
        if (!c[5]) drawTrail(c[0], c[1], c[3], c[4]);
        drawCoin(c[0], c[1], c[2], c[3], c[4]);
        if (!c[5]) return;
        ctx.globalAlpha = c[4];
        ctx.font = '600 15px Inter, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 6; ctx.lineJoin = 'round'; ctx.strokeStyle = '#F7F6F2';
        ctx.strokeText('Payment paused', c[0], c[1] - c[2] - 18);
        ctx.fillStyle = 'rgb(' + RED + ')';
        ctx.fillText('Payment paused', c[0], c[1] - c[2] - 18);
        ctx.globalAlpha = 1;
      });
    };

    var frame = function (now) {
      clock += Math.min((now - last) / 1000, 0.05); last = now;
      draw(true);
      raf = requestAnimationFrame(frame);
    };
    var start = function () { if (!reduceMotion && raf === null) { last = performance.now(); raf = requestAnimationFrame(frame); } };
    var stop = function () { if (raf !== null) { cancelAnimationFrame(raf); raf = null; } };

    /* reduced motion: one still frame, with the payment held */
    var still = function () { clock = 8; draw(false); };
    size();
    if (reduceMotion) still(); else start();

    var heroBox = canvas.parentElement;
    heroBox.addEventListener('pointermove', function (e) {
      var r = canvas.getBoundingClientRect();
      pointer.x = e.clientX - r.left; pointer.y = e.clientY - r.top;
    });
    heroBox.addEventListener('pointerleave', function () { pointer.x = pointer.y = -9999; });

    /* the words change height when the web font arrives */
    var refit = function () { size(); if (reduceMotion) still(); };
    var refitTimer;
    window.addEventListener('resize', function () { clearTimeout(refitTimer); refitTimer = setTimeout(refit, 160); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(refit);

    var heroSeen = true;
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (e) { heroSeen = e[0].isIntersecting; if (heroSeen) start(); else stop(); }).observe(canvas);
    }
    document.addEventListener('visibilitychange', function () { if (document.hidden || !heroSeen) stop(); else start(); });
  }

  /* ── page openings ─────────────────────────────────────
     Each page starts with its own symbol, built from the same
     dots as the home page. The dots gather, then breathe, and
     move aside for the pointer.                              */

  var art = document.querySelector('[data-art]');
  if (art && art.getContext) {
    /* drawn on a 24 x 24 box: b = blue strokes, r = red accents */
    var SYMBOLS = {
      pause:   { b: ['M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19z'], r: ['M9.4 8.4v7.2', 'M14.6 8.4v7.2'] },
      search:  { b: ['M10.5 2.5a8 8 0 1 0 0 16 8 8 0 0 0 0-16z', 'M16.4 16.4l5.1 5.1'], r: ['M10.5 6.4v4.6', 'M10.5 14.4v.2'] },
      bank:    { b: ['M2.5 9L12 2.8 21.5 9z', 'M5.5 12v5.5', 'M18.5 12v5.5', 'M2.5 21h19'], r: ['M12 12v5.5'] },
      lock:    { b: ['M4 10.5h16v11H4z', 'M7.5 10.5V7a4.5 4.5 0 0 1 9 0v3.5'], r: ['M12 14.6v2.8'] },
      shield:  { b: ['M12 2.2l8.6 3.4v6c0 5.2-3.6 8.6-8.6 10.3C7 20.2 3.4 16.8 3.4 11.600V5.600z'], r: ['M8 11.800l2.900 2.900L16.200 9.200'] },
      ask:     { b: ['M3 3h18v14h-8.500l-5 4.500V17H3z'], r: ['M9.600 8.200a2.500 2.300 0 1 1 3.600 2.100c-.9.400-1.200.8-1.200 1.500', 'M12 14.200v.1'] },
      team:    { b: ['M12 2.500a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', 'M4.800 15.500a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', 'M19.200 15.500a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', 'M10.200 9.800l-3.600 5', 'M13.800 9.800l3.600 5', 'M9 18.500h6'], r: [] },
      install: { b: ['M12 2.500v12', 'M6.800 9.800L12 15l5.200-5.200', 'M3 16.500v5h18v-5'], r: [] }
    };
    var actx = art.getContext('2d');
    var CELLS = 30, dots = [], field = [], aw = 0, ah = 0, ax = 0, ay = 0, cell = 7;
    var began = 0, araf = null, aim = { x: -9999, y: -9999 };

    /* read the symbol back as a grid of dots */
    var sample = function (name) {
      var k = 6, c = document.createElement('canvas');
      c.width = c.height = CELLS * k;
      var g = c.getContext('2d', { willReadFrequently: true }), sym = SYMBOLS[name], out = [];
      g.scale(CELLS * k / 24, CELLS * k / 24);
      g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = 2;
      g.strokeStyle = '#00f'; sym.b.forEach(function (d) { g.stroke(new Path2D(d)); });
      g.strokeStyle = '#f00'; sym.r.forEach(function (d) { g.stroke(new Path2D(d)); });
      var px = g.getImageData(0, 0, c.width, c.height).data;
      for (var y = 0; y < CELLS; y++) {
        for (var x = 0; x < CELLS; x++) {
          var fill = 0, red = 0;
          for (var i = 0; i < k * k; i++) {
            var at = ((y * k + Math.floor(i / k)) * c.width + x * k + i % k) * 4;
            fill += px[at + 3] / 255; red += px[at] / 255;
          }
          fill /= k * k;
          if (fill > 0.22) out.push({ x: x - (CELLS - 1) / 2, y: y - (CELLS - 1) / 2, fill: fill, red: red / (k * k) > fill / 2 });
        }
      }
      return out;
    };

    var fitArt = function () {
      var dpr = Math.min(window.devicePixelRatio || 1, 2), r = art.getBoundingClientRect();
      aw = r.width; ah = r.height;
      art.width = Math.round(aw * dpr); art.height = Math.round(ah * dpr);
      actx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var slot = document.querySelector('.page-art-slot').getBoundingClientRect();
      ax = aw / 2; ay = slot.top - r.top + slot.height / 2;
      cell = slot.height / CELLS;
      field = [];
      var step = cell * 3.4, reach = Math.max(aw * 0.52, 320);
      for (var x = ax % step; x < aw; x += step) {
        for (var y = ay % step; y < ah; y += step) {
          var dx = x - ax, dy = y - ay, d = Math.sqrt(dx * dx + dy * dy * 1.8);
          if (d < cell * CELLS * 0.72) continue;
          /* quieter under the words, stronger at the sides */
          var words = y > ay + slot.height * 0.5 ? Math.min(1, Math.max(0, (Math.abs(dx) - 260) / 260)) : 1;
          var a = 0.42 * (1 - d / reach) * words * Math.min(1, (ah - y) / 90);
          if (a > 0.02) field.push({ x: x, y: y, d: d, a: a });
        }
      }
    };

    var drawArt = function (t) {
      actx.clearRect(0, 0, aw, ah);
      var i, p;
      for (i = 0; i < field.length; i++) {
        p = field[i];
        var ring = 0.5 + 0.5 * Math.sin(p.d * 0.022 - t * 1.3);
        actx.beginPath(); actx.arc(p.x, p.y, 1 + ring * 0.9, 0, Math.PI * 2);
        actx.fillStyle = 'rgba(42,77,176,' + (p.a * (0.45 + 0.75 * ring) * Math.min(1, t / 0.8)).toFixed(3) + ')';
        actx.fill();
      }
      for (i = 0; i < dots.length; i++) {
        p = dots[i];
        var far = Math.hypot(p.x, p.y);
        var k = Math.min(1, Math.max(0, (t - far * 0.018) / 0.8)); k = 1 - Math.pow(1 - k, 3);
        var spread = 1 + (1 - k) * 1.6;
        var x = ax + p.x * cell * spread, y = ay + p.y * cell * spread;
        var dx = x - aim.x, dy = y - aim.y, d = Math.hypot(dx, dy) || 1;
        if (d < 70) { var push = Math.pow(1 - d / 70, 2) * 26; x += dx / d * push; y += dy / d * push; }
        var pulse = 0.5 + 0.5 * Math.sin((p.x + p.y) * 0.28 - t * 1.8);
        actx.beginPath();
        actx.arc(x, y, cell * (0.2 + 0.2 * p.fill + 0.09 * pulse), 0, Math.PI * 2);
        actx.fillStyle = 'rgba(' + (p.red ? '180,35,24' : '42,77,176') + ',' + (k * (0.72 + 0.28 * pulse)).toFixed(3) + ')';
        actx.fill();
      }
    };

    var artFrame = function (now) { if (!began) began = now; drawArt((now - began) / 1000); araf = requestAnimationFrame(artFrame); };
    var artStart = function () { if (!reduceMotion && araf === null) araf = requestAnimationFrame(artFrame); };
    var artStop = function () { if (araf !== null) { cancelAnimationFrame(araf); araf = null; } };
    var refitArt = function () { fitArt(); if (reduceMotion) drawArt(5); };

    dots = sample(art.getAttribute('data-art'));
    refitArt(); artStart();
    art.parentElement.addEventListener('pointermove', function (e) {
      var r = art.getBoundingClientRect(); aim.x = e.clientX - r.left; aim.y = e.clientY - r.top;
    });
    art.parentElement.addEventListener('pointerleave', function () { aim.x = aim.y = -9999; });
    var artTimer;
    window.addEventListener('resize', function () { clearTimeout(artTimer); artTimer = setTimeout(refitArt, 160); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(refitArt);
    var artSeen = true;
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (e) { artSeen = e[0].isIntersecting; if (artSeen) artStart(); else artStop(); }).observe(art);
    }
    document.addEventListener('visibilitychange', function () { if (document.hidden || !artSeen) artStop(); else artStart(); });
  }

  /* ── interactive demo ──────────────────────────────────
     Illustration only. Each combination of switches maps to a
     made-up score and message. This is not how the product
     scores a payment.                                        */

  var sim = document.querySelector('[data-sim]');
  if (sim) {
    var q = function (n) { return sim.querySelector('[data-sim-' + n + ']'); };
    var LOOK = [
      { score: 8,  level: 1, verdict: 'Nothing to flag', text: 'The payment goes through. You would not see WallUPI at all.' },
      { score: 31, level: 2, verdict: 'Worth a look', text: 'You are on a call while paying. If the caller asked for this payment, hang up first.' },
      { score: 22, level: 1, verdict: 'Nothing to flag', text: 'A first payment is not suspicious on its own. It goes through.' },
      { score: 58, level: 3, verdict: 'Read this first', text: 'You are on a call and have never paid this number. Is the caller telling you to pay?' },
      { score: 42, level: 2, verdict: 'Worth a look', text: 'A scam message reached you recently. Check that this payment has nothing to do with it.' },
      { score: 71, level: 3, verdict: 'Read this first', text: 'A scam message, and now a call while you pay. That is how account-blocked scams usually go.' },
      { score: 67, level: 3, verdict: 'Read this first', text: 'This new number is linked to a message that looks like a scam: “Your account is BLOCKED. Pay ₹99 now.”' },
      { score: 92, level: 4, verdict: 'Payment paused', text: 'A scam message, a stranger on the call, and a number you have never paid. Take ten seconds. Hang up, then decide.' }
    ];
    var BIT = { call: 1, payee: 2, sms: 4 };
    var inputs = sim.querySelectorAll('[data-sim-key]');
    var screen = q('screen'), num = q('num'), pay = q('pay'), cancel = q('cancel');
    var ack = q('ack'), ackBox = q('ackbox'), live = q('live'), message = q('message');
    var now = LOOK[0], at = 8, countRaf = null, wait = null, spoken = null, done = false;

    var countTo = function (target) {
      if (countRaf) cancelAnimationFrame(countRaf);
      if (reduceMotion) { at = target; num.textContent = at; return; }
      var from = at, t0 = null;
      var tick = function (t) {
        if (t0 === null) t0 = t;
        var k = Math.min(1, (t - t0) / 450);
        at = Math.round(from + (target - from) * (1 - Math.pow(1 - k, 3)));
        num.textContent = at;
        countRaf = k < 1 ? requestAnimationFrame(tick) : null;
      };
      countRaf = requestAnimationFrame(tick);
    };
    var say = function (text) {
      clearTimeout(spoken);
      spoken = setTimeout(function () { live.textContent = text; }, 350);
    };
    var update = function () {
      var key = 0, isNew = false;
      each(inputs, function (i) {
        if (i.checked) key |= BIT[i.getAttribute('data-sim-key')];
      });
      isNew = !!(key & BIT.payee);
      now = LOOK[key];
      done = false;
      clearInterval(wait);
      q('to').textContent = isNew ? '+91 99XXXXXXXX' : 'Rahul';
      screen.setAttribute('data-level', String(now.level));
      q('verdict').textContent = now.verdict;
      q('meter').style.transform = 'scaleX(' + now.score / 100 + ')';
      message.textContent = now.text;
      ack.hidden = now.level !== 3;
      ackBox.checked = false;
      cancel.hidden = false;
      pay.textContent = 'Pay ₹2,200';
      pay.disabled = now.level >= 3;
      countTo(now.score);
      if (now.level === 4) {
        var left = 10;
        pay.textContent = 'Wait ' + left + ' s';
        wait = setInterval(function () {
          left -= 1;
          if (left > 0) { pay.textContent = 'Wait ' + left + ' s'; return; }
          clearInterval(wait);
          pay.textContent = 'Pay anyway';
          pay.disabled = false;
          say('The wait is over. You can cancel or pay.');
        }, 1000);
      }
      say('Risk score ' + now.score + ' out of 100. ' + now.verdict + '. ' + now.text);
    };
    var finish = function (text) {
      clearInterval(wait);
      done = true;
      message.textContent = text;
      ack.hidden = true;
      cancel.hidden = true;
      pay.disabled = false;
      pay.textContent = 'Start again';
      pay.focus();
      say(text);
    };
    each(inputs, function (i) { i.addEventListener('change', update); });
    ackBox.addEventListener('change', function () { pay.disabled = !ackBox.checked; });
    cancel.addEventListener('click', function () { finish('You cancelled. No money moved.'); });
    pay.addEventListener('click', function () {
      if (done) {
        each(inputs, function (i) { i.checked = false; });
        update();
        return;
      }
      finish(now.level === 1 ? 'Paid. WallUPI stayed out of the way.' : 'Paid. The choice was yours, and you had seen the reasons.');
    });
    update();
  }

  /* ── message languages ─────────────────────────────── */

  each(document.querySelectorAll('[data-langs]'), function (box) {
    var picks = box.querySelectorAll('[data-lang]');
    each(picks, function (b) {
      b.addEventListener('click', function () {
        each(picks, function (o) { o.setAttribute('aria-pressed', o === b ? 'true' : 'false'); });
        each(box.querySelectorAll('[data-lang-msg]'), function (m) {
          m.hidden = m.getAttribute('data-lang-msg') !== b.getAttribute('data-lang');
        });
      });
    });
  });

  /* ── pilot request ─────────────────────────────────────
     There is no form server. This writes an email for the
     visitor to check and send themselves.                    */

  var pilot = document.querySelector('[data-pilot]');
  if (pilot) {
    pilot.addEventListener('submit', function (e) {
      e.preventDefault();
      var get = function (n) { return pilot.elements[n].value.trim(); };
      var body = 'Name: ' + get('name') + '\nOrganisation: ' + get('org') + '\nWork email: ' + get('email') +
        '\nWe are: ' + get('kind') + '\n\n' + (get('note') || 'We would like to talk about a pilot.');
      window.location.href = 'mailto:wallupi.wallcorps@gmail.com?subject=' +
        encodeURIComponent('Pilot request: ' + get('org')) + '&body=' + encodeURIComponent(body);
      pilot.querySelector('[data-pilot-done]').hidden = false;
    });
  }

  /* ── page counts ───────────────────────────────────────
     Vercel Web Analytics, no cookies. Live site only. Needs
     Analytics switched on for the project in Vercel.         */

  if (/(^|\.)wallupi\.dev$/.test(window.location.hostname)) {
    window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
    var stats = document.createElement('script');
    stats.defer = true;
    stats.src = '/_vercel/insights/script.js';
    document.head.appendChild(stats);
  }

  /* ── use cases: tabs and genuine / scam toggle ─────── */

  each(document.querySelectorAll('[data-cases]'), function (box) {
    var tabs = Array.prototype.slice.call(box.querySelectorAll('[role="tab"]'));

    var select = function (tab, focus) {
      tabs.forEach(function (t) {
        var on = t === tab;
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        t.tabIndex = on ? 0 : -1;
        var panel = document.getElementById(t.getAttribute('aria-controls'));
        if (panel) panel.hidden = !on;
      });
      if (focus) tab.focus();
      tab.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
    };

    tabs.forEach(function (tab, i) {
      tab.addEventListener('click', function () { select(tab, false); });
      tab.addEventListener('keydown', function (e) {
        var n = null;
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') n = (i + 1) % tabs.length;
        if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') n = (i - 1 + tabs.length) % tabs.length;
        if (e.key === 'Home') n = 0;
        if (e.key === 'End') n = tabs.length - 1;
        if (n !== null) { e.preventDefault(); select(tabs[n], true); }
      });
    });

    each(box.querySelectorAll('.case-example'), function (ex) {
      var btns = ex.querySelectorAll('[data-set]');
      each(btns, function (b) {
        b.addEventListener('click', function () {
          ex.setAttribute('data-show', b.getAttribute('data-set'));
          each(btns, function (o) { o.setAttribute('aria-pressed', o === b ? 'true' : 'false'); });
        });
      });
    });
  });

  /* ── FAQ category filter ───────────────────────────── */

  var chips = document.querySelectorAll('[data-faq-filter]');
  if (chips.length) {
    var groups = document.querySelectorAll('[data-faq-group]');
    each(chips, function (chip) {
      chip.addEventListener('click', function () {
        var want = chip.getAttribute('data-faq-filter');
        each(chips, function (c) {
          var on = c === chip;
          c.classList.toggle('is-active', on);
          c.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        each(groups, function (g) {
          g.hidden = !(want === 'all' || g.getAttribute('data-faq-group') === want);
        });
      });
    });
  }
})();
