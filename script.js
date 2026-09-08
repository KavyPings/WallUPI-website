/* ═══════════════════════════════════════════════════════════
   WallUPI site behaviour
   No scroll listeners anywhere: sticky nav state, reveals and
   carousel position all run on IntersectionObserver.
   ═══════════════════════════════════════════════════════════ */

(function () {
  'use strict';

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ── theme ─────────────────────────────────────────────
     Default is the system preference. A click stores an
     explicit choice, which then wins in both directions.   */

  var root = document.documentElement;

  function systemIsDark() {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }

  function currentTheme() {
    var set = root.getAttribute('data-theme');
    if (set === 'dark' || set === 'light') return set;
    return systemIsDark() ? 'dark' : 'light';
  }

  function applyTheme(theme) {
    root.setAttribute('data-theme', theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0B0E13' : '#F3F6FA');
  }

  try {
    var stored = localStorage.getItem('wallupi-theme');
    if (stored === 'dark' || stored === 'light') applyTheme(stored);
  } catch (e) { /* private mode or blocked storage: keep the system default */ }

  var themeBtn = document.querySelector('.theme-toggle');
  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      var next = currentTheme() === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      try { localStorage.setItem('wallupi-theme', next); } catch (e) { /* ignore */ }
      themeBtn.setAttribute('aria-label', next === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
    });
  }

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
  }

  if (burger && drawer) {
    burger.addEventListener('click', function () {
      var open = drawer.classList.toggle('is-open');
      burger.setAttribute('aria-expanded', open ? 'true' : 'false');
    });

    drawer.addEventListener('click', function (e) {
      if (e.target.closest('a')) closeDrawer();
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeDrawer();
    });

    window.matchMedia('(min-width: 941px)').addEventListener('change', closeDrawer);
  }

  /* ── scroll reveal ─────────────────────────────────── */

  var reveals = document.querySelectorAll('.reveal');
  if (!reveals.length) {
    /* nothing to do */
  } else if (reduceMotion || !('IntersectionObserver' in window)) {
    Array.prototype.forEach.call(reveals, function (el) { el.classList.add('is-in'); });
  } else {
    /* An IntersectionObserver coalesces its entries. If a fast
       flick, an anchor jump or End skips an element past the
       viewport between two observation ticks, no threshold is
       ever reported to have been crossed and that element stays
       at opacity 0 for good. So the observer is only the
       trigger: the actual decision is a sweep over everything
       still pending, which also catches anything already
       scrolled past. */

    var pending = [];
    Array.prototype.forEach.call(reveals, function (el) { pending.push(el); });

    var show = function (el) { el.classList.add('is-in'); };

    var sweep = function () {
      if (!pending.length) return;
      var limit = window.innerHeight;
      var still = [];

      for (var i = 0; i < pending.length; i++) {
        var el = pending[i];
        var top = el.getBoundingClientRect().top;
        /* on screen, or already behind us */
        if (top < limit - 40) {
          show(el);
          revealIO.unobserve(el);
        } else {
          still.push(el);
        }
      }
      pending = still;
    };

    var revealIO = new IntersectionObserver(sweep, {
      threshold: 0.15,
      rootMargin: '0px 0px -48px 0px'
    });

    Array.prototype.forEach.call(reveals, function (el) { revealIO.observe(el); });

    /* The observer alone is not enough. It fires on threshold
       crossings, so when a jump leaves an element behind the
       viewport it may never report anything again and that
       element is stranded at opacity 0. This scroll handler is
       the guarantee. It is passive and coalesced into one rAF,
       so it costs a single pass over a shrinking list, and it
       removes itself the moment everything has been shown. */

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

    function teardown() {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      window.removeEventListener('load', onScroll);
      revealIO.disconnect();
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    window.addEventListener('load', onScroll);

    sweep();
    if (!pending.length) teardown();
  }

  /* ── screenshot rail ───────────────────────────────── */

  Array.prototype.forEach.call(document.querySelectorAll('[data-rail]'), function (group) {
    var rail = group.querySelector('.rail');
    var cards = rail ? rail.querySelectorAll('.rail-card') : [];
    var prev = group.querySelector('[data-rail-prev]');
    var next = group.querySelector('[data-rail-next]');
    var dotWrap = group.querySelector('.rail-dots');
    var bar = group.querySelector('.rail-bar');
    if (!rail || !cards.length) return;

    function step() {
      var first = cards[0];
      var second = cards[1];
      if (second) return second.offsetLeft - first.offsetLeft;
      return first.getBoundingClientRect().width;
    }

    if (prev) prev.addEventListener('click', function () {
      rail.scrollBy({ left: -step(), behavior: reduceMotion ? 'auto' : 'smooth' });
    });
    if (next) next.addEventListener('click', function () {
      rail.scrollBy({ left: step(), behavior: reduceMotion ? 'auto' : 'smooth' });
    });

    if (!dotWrap) return;

    var dots = [];
    Array.prototype.forEach.call(cards, function (card, i) {
      var dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'rail-dot' + (i === 0 ? ' is-active' : '');
      dot.setAttribute('aria-label', 'Go to screen ' + (i + 1) + ' of ' + cards.length);
      dot.addEventListener('click', function () {
        /* measure against the live rects: offsetLeft depends on
           which ancestor happens to be positioned              */
        var delta = card.getBoundingClientRect().left - rail.getBoundingClientRect().left;
        rail.scrollBy({ left: delta, behavior: reduceMotion ? 'auto' : 'smooth' });
      });
      dotWrap.appendChild(dot);
      dots.push(dot);
    });

    /* the controls only mean anything when the rail actually
       scrolls: at desktop widths every card is already visible */
    function syncControls() {
      var scrollable = rail.scrollWidth > rail.clientWidth + 4;
      if (bar) bar.hidden = !scrollable;
    }
    syncControls();

    var barTimer;
    window.addEventListener('resize', function () {
      clearTimeout(barTimer);
      barTimer = setTimeout(syncControls, 160);
    });

    if (!('IntersectionObserver' in window)) return;

    /* mark the most-visible card, not merely the last one to
       report itself as intersecting */
    var ratios = new Array(cards.length).fill(0);

    var railIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var index = Array.prototype.indexOf.call(cards, entry.target);
        if (index > -1) ratios[index] = entry.intersectionRatio;
      });

      var best = 0;
      for (var i = 1; i < ratios.length; i++) {
        if (ratios[i] > ratios[best]) best = i;
      }
      dots.forEach(function (dot, i) { dot.classList.toggle('is-active', i === best); });
    }, { root: rail, threshold: [0, 0.25, 0.5, 0.75, 1] });

    Array.prototype.forEach.call(cards, function (card) { railIO.observe(card); });
  });

  /* ── FAQ category filter ───────────────────────────── */

  var chips = document.querySelectorAll('[data-faq-filter]');
  if (chips.length) {
    var groups = document.querySelectorAll('[data-faq-group]');

    Array.prototype.forEach.call(chips, function (chip) {
      chip.addEventListener('click', function () {
        var want = chip.getAttribute('data-faq-filter');

        Array.prototype.forEach.call(chips, function (c) {
          var on = c === chip;
          c.classList.toggle('is-active', on);
          c.setAttribute('aria-pressed', on ? 'true' : 'false');
        });

        Array.prototype.forEach.call(groups, function (group) {
          var show = want === 'all' || group.getAttribute('data-faq-group') === want;
          group.hidden = !show;
        });
      });
    });
  }

  /* ── Letter roll on nav labels ─────────────────────────
     styles.css styles .roll / .roll-ch and expects this to
     build them: each character becomes its own span carrying
     a stagger index and a copy of itself in ::after, one line
     below, so the word rolls on hover.

     Accessibility: the per-character spans plus the duplicated
     ::after content can be read out letter by letter, and
     doubled. So the characters are hidden from assistive tech
     and the enclosing link carries the label instead.        */

  Array.prototype.forEach.call(document.querySelectorAll('[data-roll]'), function (el) {
    var text = el.textContent;
    if (!text || el.querySelector('.roll-ch')) return;

    var link = el.closest('a');
    if (link && !link.getAttribute('aria-label')) link.setAttribute('aria-label', text.trim());

    var frag = document.createDocumentFragment();
    for (var i = 0; i < text.length; i++) {
      var ch = text.charAt(i);
      var span = document.createElement('span');
      span.className = 'roll-ch';
      span.style.setProperty('--i', String(i));
      span.setAttribute('data-ch', ch);
      span.setAttribute('aria-hidden', 'true');
      span.textContent = ch;
      frag.appendChild(span);
    }

    el.textContent = '';
    el.classList.add('roll');
    el.appendChild(frag);
  });

  /* ── hero signal field ─────────────────────────────────
     A quiet drifting particle field behind the hero, adapted
     from the galaxy background component. Runs on canvas
     rather than WebGL so the page keeps zero dependencies,
     and it stops entirely when the hero is off screen.     */

  var canvas = document.querySelector('.hero-canvas');
  if (canvas && !reduceMotion && canvas.getContext) {
    var ctx = canvas.getContext('2d');
    var dots = [];
    var raf = null;
    var w = 0;
    var h = 0;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);

    function accentRGB() {
      var probe = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
      /* tokens are hex, so parse the three pairs */
      if (probe.charAt(0) === '#' && probe.length >= 7) {
        return [
          parseInt(probe.substr(1, 2), 16),
          parseInt(probe.substr(3, 2), 16),
          parseInt(probe.substr(5, 2), 16)
        ];
      }
      return [76, 139, 255];
    }

    var rgb = accentRGB();

    function size() {
      var rect = canvas.getBoundingClientRect();
      w = rect.width;
      h = rect.height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      var target = Math.round(Math.min(58, Math.max(18, (w * h) / 16000)));
      dots = [];
      for (var i = 0; i < target; i++) {
        dots.push({
          x: Math.random() * w,
          y: Math.random() * h,
          vx: (Math.random() - 0.5) * 0.16,
          vy: (Math.random() - 0.5) * 0.16,
          r: Math.random() * 1.5 + 0.6
        });
      }
    }

    function frame() {
      ctx.clearRect(0, 0, w, h);
      var head = 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',';

      for (var i = 0; i < dots.length; i++) {
        var d = dots[i];
        d.x += d.vx;
        d.y += d.vy;

        if (d.x < -20) d.x = w + 20;
        if (d.x > w + 20) d.x = -20;
        if (d.y < -20) d.y = h + 20;
        if (d.y > h + 20) d.y = -20;

        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fillStyle = head + '0.55)';
        ctx.fill();

        /* thread nearby points together: the field reads as a
           network rather than as loose noise                 */
        for (var j = i + 1; j < dots.length; j++) {
          var o = dots[j];
          var dx = d.x - o.x;
          var dy = d.y - o.y;
          var dist = Math.sqrt(dx * dx + dy * dy);
          if (dist > 132) continue;
          ctx.beginPath();
          ctx.moveTo(d.x, d.y);
          ctx.lineTo(o.x, o.y);
          ctx.strokeStyle = head + (0.2 * (1 - dist / 132)).toFixed(3) + ')';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }

      raf = requestAnimationFrame(frame);
    }

    function start() { if (raf === null) raf = requestAnimationFrame(frame); }
    function stop() { if (raf !== null) { cancelAnimationFrame(raf); raf = null; } }

    size();
    start();

    var resizeTimer;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () { rgb = accentRGB(); size(); }, 160);
    });

    if (themeBtn) themeBtn.addEventListener('click', function () {
      setTimeout(function () { rgb = accentRGB(); }, 20);
    });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        if (entries[0].isIntersecting) start(); else stop();
      }, { threshold: 0 }).observe(canvas);
    }

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stop(); else start();
    });
  }
})();
