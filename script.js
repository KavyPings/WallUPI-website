/* ═══════════════════════════════════════════════════════════
   WallUPI site behaviour
   No dependencies. Reveals, the hero field and the live check
   all pause when they are off screen.
   ═══════════════════════════════════════════════════════════ */

(function () {
  'use strict';

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var root = document.documentElement;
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
    window.matchMedia('(min-width: 1021px)').addEventListener('change', closeDrawer);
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

  /* ── hero signal field ─────────────────────────────────
     A drifting network behind the hero. Colour and strength
     come from CSS tokens, tuned to read clearly on the light
     paper. Nearby points thread to the pointer.             */

  var canvas = document.querySelector('.hero-canvas');
  if (canvas && canvas.getContext) {
    var ctx = canvas.getContext('2d');
    var pts = [];
    var raf = null;
    var w = 0, h = 0;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var pointer = { x: -9999, y: -9999 };
    var tone = { rgb: '30,56,120', dot: 0.55, line: 0.24 };

    var readTone = function () {
      var cs = getComputedStyle(root);
      tone.rgb = (cs.getPropertyValue('--field-rgb') || '30,56,120').trim().replace(/\s+/g, '');
      tone.dot = parseFloat(cs.getPropertyValue('--field-dot')) || 0.55;
      tone.line = parseFloat(cs.getPropertyValue('--field-line')) || 0.24;
    };

    var size = function () {
      var rect = canvas.getBoundingClientRect();
      w = rect.width; h = rect.height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var target = Math.round(Math.min(90, Math.max(26, (w * h) / 13000)));
      pts = [];
      for (var i = 0; i < target; i++) {
        pts.push({
          x: Math.random() * w, y: Math.random() * h,
          vx: (Math.random() - 0.5) * 0.22, vy: (Math.random() - 0.5) * 0.22,
          r: Math.random() * 1.6 + 0.9
        });
      }
    };

    var LINK = 140, REACH = 180;

    var draw = function (move) {
      ctx.clearRect(0, 0, w, h);
      var head = 'rgba(' + tone.rgb + ',';
      for (var i = 0; i < pts.length; i++) {
        var p = pts[i];
        if (move) {
          p.x += p.vx; p.y += p.vy;
          if (p.x < -20) p.x = w + 20; else if (p.x > w + 20) p.x = -20;
          if (p.y < -20) p.y = h + 20; else if (p.y > h + 20) p.y = -20;
        }

        for (var j = i + 1; j < pts.length; j++) {
          var o = pts[j];
          var dx = p.x - o.x, dy = p.y - o.y;
          var d2 = dx * dx + dy * dy;
          if (d2 > LINK * LINK) continue;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y); ctx.lineTo(o.x, o.y);
          ctx.strokeStyle = head + (tone.line * (1 - Math.sqrt(d2) / LINK)).toFixed(3) + ')';
          ctx.lineWidth = 1;
          ctx.stroke();
        }

        var px = p.x - pointer.x, py = p.y - pointer.y;
        var pd = Math.sqrt(px * px + py * py);
        if (pd < REACH) {
          ctx.beginPath();
          ctx.moveTo(p.x, p.y); ctx.lineTo(pointer.x, pointer.y);
          ctx.strokeStyle = head + (tone.line * 1.8 * (1 - pd / REACH)).toFixed(3) + ')';
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = head + tone.dot + ')';
        ctx.fill();
      }
    };

    var frame = function () { draw(true); raf = requestAnimationFrame(frame); };
    var start = function () { if (!reduceMotion && raf === null) raf = requestAnimationFrame(frame); };
    var stop = function () { if (raf !== null) { cancelAnimationFrame(raf); raf = null; } };

    readTone();
    size();
    if (reduceMotion) draw(false); else start();

    var hero = canvas.parentElement;
    hero.addEventListener('pointermove', function (e) {
      var r = canvas.getBoundingClientRect();
      pointer.x = e.clientX - r.left; pointer.y = e.clientY - r.top;
    });
    hero.addEventListener('pointerleave', function () { pointer.x = pointer.y = -9999; });

    var resizeTimer;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () { size(); if (reduceMotion) draw(false); }, 160);
    });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        if (entries[0].isIntersecting) start(); else stop();
      }).observe(canvas);
    }
    document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); else start(); });
  }

  /* ── live check (home) ─────────────────────────────────
     Plays the demo's paused payment as a sequence: read the
     payment, light each signal while the reading climbs, then
     settle on the verdict. Loops while on screen.           */

  var check = document.querySelector('[data-check]');
  if (check) {
    var sigs = check.querySelectorAll('.check-sig');
    var numEl = check.querySelector('[data-check-num]');
    var verdictEl = check.querySelector('[data-check-verdict]');
    var meter = check.querySelector('.check-meter span');
    var stepsList = document.querySelector('[data-check-steps]');
    var steps = stepsList ? stepsList.querySelectorAll('li') : [];
    var replay = document.querySelector('[data-check-replay]');
    var timers = [];
    var frames = [];
    var shown = 0;
    var running = false;

    var VERDICTS = ['Waiting', 'Clear', 'Flag it', 'Warn', 'Payment paused'];
    var levelFor = function (s) { return s === 0 ? 0 : s < 25 ? 1 : s < 50 ? 2 : s < 75 ? 3 : 4; };

    var setScore = function (target, ms) {
      var from = shown;
      var t0 = null;
      var tick = function (now) {
        /* time from the first frame, so k can never go negative */
        if (t0 === null) t0 = now;
        var k = Math.max(0, Math.min(1, (now - t0) / ms));
        var eased = 1 - Math.pow(1 - k, 3);
        shown = Math.round(from + (target - from) * eased);
        numEl.textContent = shown;
        if (k < 1) frames.push(requestAnimationFrame(tick));
      };
      frames.push(requestAnimationFrame(tick));
      meter.style.setProperty('--score', target + '%');
      var lvl = levelFor(target);
      check.setAttribute('data-level', String(lvl));
      verdictEl.textContent = VERDICTS[lvl];
    };

    var activate = function (i, ms) {
      each(steps, function (s, n) {
        s.classList.toggle('is-active', n === i);
        if (n === i) s.style.setProperty('--step-ms', ms + 'ms');
      });
    };

    var clear = function () {
      timers.forEach(clearTimeout);
      frames.forEach(cancelAnimationFrame);
      timers = [];
      frames = [];
    };

    var reset = function () {
      clear();
      each(sigs, function (s) { s.classList.remove('is-on'); });
      each(steps, function (s) { s.classList.remove('is-active'); });
      shown = 0;
      numEl.textContent = '0';
      meter.style.setProperty('--score', '0%');
      check.setAttribute('data-level', '0');
      verdictEl.textContent = VERDICTS[0];
    };

    var later = function (fn, ms) { timers.push(setTimeout(fn, ms)); };

    var play = function () {
      reset();
      running = true;
      var READ = 1400, PER = 1000, HOLD = 4200;
      activate(0, READ);
      later(function () {
        activate(1, PER * sigs.length);
        var total = 0;
        each(sigs, function (s, i) {
          later(function () {
            s.classList.add('is-on');
            total += parseInt(s.getAttribute('data-add'), 10) || 0;
            setScore(Math.min(100, total), 650);
          }, i * PER + 150);
        });
        later(function () {
          activate(2, HOLD);
          later(play, HOLD + 400);
        }, PER * sigs.length);
      }, READ);
    };

    var finalState = function () {
      clear();
      each(sigs, function (s) { s.classList.add('is-on'); });
      shown = 100; numEl.textContent = '100';
      meter.style.setProperty('--score', '100%');
      check.setAttribute('data-level', '4');
      verdictEl.textContent = VERDICTS[4];
      if (stepsList) stepsList.classList.add('is-static');
    };

    if (reduceMotion || !('IntersectionObserver' in window)) {
      finalState();
      if (replay) replay.hidden = true;
    } else {
      new IntersectionObserver(function (entries) {
        if (entries[0].isIntersecting) { if (!running) play(); }
        else { running = false; reset(); }
      }, { threshold: 0.35 }).observe(check);
      if (replay) replay.addEventListener('click', play);
    }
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
