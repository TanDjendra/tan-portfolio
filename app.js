/* ═══════════════════════════════════════════════════════════════
   app.js — TAN HERADHE RAT DJENDRA / TOPOGRAPHIC PORTFOLIO
   Lenis · GSAP · custom cursor · playgrounds · secret CLI
   ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var $  = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var lerp  = function (a, b, t) { return a + (b - a) * t; };

  var REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var FINE    = window.matchMedia('(pointer:fine)').matches;
  var hasGSAP = typeof window.gsap !== 'undefined';

  if (hasGSAP && window.ScrollTrigger) gsap.registerPlugin(ScrollTrigger);

  var lenis = null;

  /* ═══════════════════════════════════════════════════════════
     01 — TOAST
     ═══════════════════════════════════════════════════════════ */
  var toastEl = $('#toast'), toastT;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('is-on');
    clearTimeout(toastT);
    toastT = setTimeout(function () { toastEl.classList.remove('is-on'); }, 2200);
  }

  /* ═══════════════════════════════════════════════════════════
     02 — SMOOTH SCROLL (LENIS)
     ═══════════════════════════════════════════════════════════ */
  function initLenis() {
    var L = window.Lenis || (window.lenis && window.lenis.default);
    if (!L || REDUCED) return;

    lenis = new L({
      duration: 1.15,
      easing: function (t) { return Math.min(1, 1.001 - Math.pow(2, -10 * t)); },
      smoothWheel: true,
      wheelMultiplier: 1,
      touchMultiplier: 1.6,
      lerp: 0.09
    });

    if (hasGSAP) {
      lenis.on('scroll', function () { if (window.ScrollTrigger) ScrollTrigger.update(); });
      gsap.ticker.add(function (t) { lenis.raf(t * 1000); });
      gsap.ticker.lagSmoothing(0);
    } else {
      (function raf(t) { lenis.raf(t); requestAnimationFrame(raf); })();
    }
  }

  function scrollTo(target, opts) {
    var el = typeof target === 'string' ? $(target) : target;
    if (!el) return;
    if (lenis) lenis.scrollTo(el, Object.assign({ offset: -60, duration: 1.4 }, opts || {}));
    else el.scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth' });
  }

  /* anchor links route through Lenis */
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a) return;
    var id = a.getAttribute('href');
    if (id.length < 2) return;
    var el = $(id);
    if (!el) return;
    e.preventDefault();
    scrollTo(el);
  });

  /* ═══════════════════════════════════════════════════════════
     03 — CUSTOM CURSOR + MAGNETIC FIELD
     ═══════════════════════════════════════════════════════════ */
  function initCursor() {
    if (!FINE || !hasGSAP) return;
    var ring = $('#cursor'), dot = $('#cursor-dot'), label = $('.cursor__label');
    if (!ring || !dot) return;

    var rx = gsap.quickTo(ring, 'x', { duration: 0.55, ease: 'power3' });
    var ry = gsap.quickTo(ring, 'y', { duration: 0.55, ease: 'power3' });
    var dx = gsap.quickTo(dot, 'x', { duration: 0.09, ease: 'power2' });
    var dy = gsap.quickTo(dot, 'y', { duration: 0.09, ease: 'power2' });

    window.addEventListener('mousemove', function (e) {
      rx(e.clientX); ry(e.clientY); dx(e.clientX); dy(e.clientY);
    }, { passive: true });

    /* state morphing */
    document.addEventListener('mouseover', function (e) {
      var t = e.target.closest && e.target.closest('[data-cursor]');
      if (t) {
        var mode = t.getAttribute('data-cursor');
        if (mode === 'play') { ring.classList.add('is-play'); label.textContent = '▶ WATCH'; }
        if (mode === 'hide') ring.classList.add('is-hide');
      }
    });
    document.addEventListener('mouseout', function (e) {
      var t = e.target.closest && e.target.closest('[data-cursor]');
      if (t) { ring.classList.remove('is-play', 'is-hide'); label.textContent = ''; }
    });
  }

  function initMagnetic() {
    if (!FINE || !hasGSAP || REDUCED) return;
    $$('[data-magnetic]').forEach(function (el) {
      var setX = gsap.quickTo(el, 'x', { duration: 0.5, ease: 'power3' });
      var setY = gsap.quickTo(el, 'y', { duration: 0.5, ease: 'power3' });
      var strength = el.classList.contains('ct__mail') ? 0.14 : 0.35;

      el.addEventListener('mousemove', function (e) {
        var r = el.getBoundingClientRect();
        setX((e.clientX - (r.left + r.width / 2)) * strength);
        setY((e.clientY - (r.top + r.height / 2)) * strength);
      });
      el.addEventListener('mouseleave', function () { setX(0); setY(0); });
    });
  }

  /* ═══════════════════════════════════════════════════════════
     03b — FITTED DISPLAY TYPE
     Solves a font-size per line so every headline sets flush to
     both margins. Syne is a wide face — CSS clamp() alone either
     overflows or leaves a ragged right edge at most viewports.
     ═══════════════════════════════════════════════════════════ */
  var refit = function () {};

  function initFitText() {
    var nodes = $$('[data-fit]');
    if (!nodes.length) return;

    /* Measure the element itself (white-space:nowrap lets an inline-block
       report its natural width even past the parent), then run one
       correction pass so hinting and kerning can't leave us off. */
    function fit(force) {
      nodes.forEach(function (el) {
        var box = el.parentElement;
        if (!box) return;

        var bs = getComputedStyle(box);
        var avail = box.getBoundingClientRect().width -
                    parseFloat(bs.paddingLeft) - parseFloat(bs.paddingRight);
        if (avail <= 0) return;

        /* width-only guard: keeps the ResizeObserver below from
           re-entering when our own resize changes the line's height */
        if (!force && Math.abs(avail - (el.__fitW || 0)) < 0.5) return;
        el.__fitW = avail;

        var fill = parseFloat(el.getAttribute('data-fit')) || 1;
        var target = avail * fill;

        el.style.fontSize = '100px';
        var w = el.getBoundingClientRect().width;
        if (!w) { el.style.fontSize = ''; return; }

        var size = target / w * 100;
        el.style.fontSize = size + 'px';

        /* correction pass — absorbs hinting and sub-pixel rounding */
        var w2 = el.getBoundingClientRect().width;
        if (w2 > 0) size *= target / w2;

        el.style.fontSize = size.toFixed(2) + 'px';
      });
    }

    fit(true);
    refit = fit;
    document.documentElement.classList.add('fit-ready');

    /* The available width moves under us more than once: the scrollbar
       appears when the preloader releases the body, and Syne swaps in
       after first paint. Observe rather than guess. */
    if (window.ResizeObserver) {
      var queued = false;
      var ro = new ResizeObserver(function () {
        if (queued) return;
        queued = true;
        requestAnimationFrame(function () { queued = false; fit(); });
      });
      nodes.forEach(function (el) { if (el.parentElement) ro.observe(el.parentElement); });
    }

    var t;
    window.addEventListener('resize', function () {
      clearTimeout(t);
      t = setTimeout(function () {
        fit(true);
        if (window.ScrollTrigger) ScrollTrigger.refresh();
      }, 150);
    });
  }

  /* ═══════════════════════════════════════════════════════════
     04 — PRELOADER / BOOT SEQUENCE
     ═══════════════════════════════════════════════════════════ */
  function boot() {
    var pre    = $('#preloader');
    var count  = $('[data-pre-count]');
    var bar    = $('[data-pre-bar]');
    var status = $('[data-pre-status]');
    var msgs = ['TRIANGULATING TERRAIN', 'SAMPLING ELEVATION GRID', 'TRACING CONTOUR LINES', 'CALIBRATING INSTRUMENTS'];

    var done = function () {
      document.body.classList.remove('is-loading');
      if (pre) pre.style.display = 'none';
      /* the scrollbar has just appeared — remeasure before revealing */
      refit(true);
      heroIn();
      if (window.ScrollTrigger) ScrollTrigger.refresh();
    };

    if (!pre || !hasGSAP || REDUCED) { done(); return; }

    var o = { v: 0 };
    gsap.to(o, {
      v: 100, duration: 2.1, ease: 'power2.inOut',
      onUpdate: function () {
        var v = Math.round(o.v);
        count.textContent = String(v).padStart(3, '0');
        bar.style.right = (100 - v) + '%';
        status.textContent = msgs[clamp(Math.floor(v / 26), 0, 3)];
      },
      onComplete: function () {
        gsap.timeline({ onComplete: done })
          .to('.pre__inner', { yPercent: 40, opacity: 0, duration: 0.6, ease: 'power3.in' })
          .to(pre, { yPercent: -100, duration: 0.9, ease: 'expo.inOut' }, '-=0.25');
      }
    });
  }

  /* ═══════════════════════════════════════════════════════════
     05 — HERO ENTRANCE
     ═══════════════════════════════════════════════════════════ */
  function heroIn() {
    if (!hasGSAP || REDUCED) return;
    var tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
    tl.from('.hero__coord .tick', { y: 14, opacity: 0, duration: 0.9, stagger: 0.08 })
      .from('.hero__title [data-reveal]', { yPercent: 118, duration: 1.35, stagger: 0.09 }, '-=0.6')
      .from('.hero__rule i', { scaleX: 0, duration: 1.2 }, '-=0.9')
      .from('.hero__role', { y: 18, opacity: 0, duration: 0.9 }, '-=0.9')
      .from('.hero__body p, .hero__cta > *', { y: 24, opacity: 0, duration: 0.9, stagger: 0.08 }, '-=0.75')
      .from('.hero__stats li', { y: 20, opacity: 0, duration: 0.8, stagger: 0.07 }, '-=0.7')
      .from('#nav > *', { y: -18, opacity: 0, duration: 0.8, stagger: 0.08 }, '-=1.0')
      .from('.marquee', { opacity: 0, duration: 0.8 }, '-=0.8');
  }

  /* ═══════════════════════════════════════════════════════════
     06 — MARQUEE
     ═══════════════════════════════════════════════════════════ */
  function initMarquee() {
    var track = $('[data-marquee]');
    if (!track || !hasGSAP) return;
    var first = track.children[0];
    var w = first.getBoundingClientRect().width;

    var tween = gsap.to(track, {
      x: -w, duration: REDUCED ? 60 : 22, ease: 'none', repeat: -1,
      modifiers: { x: function (x) { return (parseFloat(x) % w) + 'px'; } }
    });

    /* scroll velocity nudges the marquee direction */
    if (window.ScrollTrigger && !REDUCED) {
      ScrollTrigger.create({
        trigger: '#hero', start: 'top top', end: 'bottom top',
        onUpdate: function (self) {
          var v = clamp(self.getVelocity() / -420, -6, 6);
          gsap.to(tween, { timeScale: 1 + v, duration: 0.4, overwrite: true });
        }
      });
    }
  }

  /* ═══════════════════════════════════════════════════════════
     07 — SCROLL CHOREOGRAPHY
     ═══════════════════════════════════════════════════════════ */
  function initScrollFX() {
    if (!hasGSAP || !window.ScrollTrigger) return;

    /* section titles */
    $$('.sec__title [data-reveal], .ct__big [data-reveal]').forEach(function (el) {
      gsap.from(el, {
        yPercent: 118, duration: 1.2, ease: 'expo.out',
        scrollTrigger: { trigger: el, start: 'top 92%' }
      });
    });

    /* generic fades */
    $$('.motion__lede, .mf__head, .ae__head, .snd__head, .sec__alt, .sec__idx').forEach(function (el) {
      gsap.from(el, {
        y: 26, opacity: 0, duration: 1, ease: 'power3.out',
        scrollTrigger: { trigger: el, start: 'top 92%' }
      });
    });

    /* projects */
    $$('.proj').forEach(function (p) {
      gsap.from(p.querySelectorAll('.proj__media, .proj__meta, .proj__name, .proj__desc, .stack, .proj__cta'), {
        y: 44, opacity: 0, duration: 1.05, ease: 'power3.out', stagger: 0.07,
        scrollTrigger: { trigger: p, start: 'top 80%' }
      });
      if (!REDUCED) {
        gsap.to(p.querySelector('.proj__media img'), {
          yPercent: -9, ease: 'none',
          scrollTrigger: { trigger: p, start: 'top bottom', end: 'bottom top', scrub: true }
        });
      }
    });

    /* reel grid — differential parallax */
    if (!REDUCED) {
      $$('.reel__item').forEach(function (it, i) {
        gsap.fromTo(it, { y: 60 * (i % 2 ? 1 : 1.6) }, {
          y: -50 * (i % 2 ? 1.4 : 1), ease: 'none',
          scrollTrigger: { trigger: '.reel', start: 'top bottom', end: 'bottom top', scrub: 0.6 }
        });
      });
    }
    $$('.reel__item').forEach(function (it) {
      gsap.from(it, {
        opacity: 0, duration: 1, ease: 'power2.out',
        scrollTrigger: { trigger: it, start: 'top 90%' }
      });
    });

    /* accordion rows */
    $$('.acc__item').forEach(function (it) {
      gsap.from(it, {
        y: 30, opacity: 0, duration: 0.9, ease: 'power3.out',
        scrollTrigger: { trigger: it, start: 'top 90%' }
      });
    });

    /* skills bars */
    $$('.mtx__list li').forEach(function (li) {
      var pct = +li.getAttribute('data-skill') || 0;
      var bar = li.querySelector('i b');
      var num = li.querySelector('em');
      var counter = { v: 0 };
      num.textContent = '0';
      gsap.timeline({ scrollTrigger: { trigger: li, start: 'top 90%' } })
        .from(li, { x: -20, opacity: 0, duration: 0.6, ease: 'power2.out' })
        .to(bar, { width: pct + '%', duration: 1.25, ease: 'expo.out' }, 0.1)
        .to(counter, {
          v: pct, duration: 1.25, ease: 'expo.out',
          onUpdate: function () { num.textContent = String(Math.round(counter.v)); }
        }, 0.1);
    });

    /* contact links */
    $$('.ct__social li').forEach(function (li) {
      gsap.from(li, {
        y: 26, opacity: 0, duration: 0.8, ease: 'power3.out',
        scrollTrigger: { trigger: li, start: 'top 95%' }
      });
    });
  }

  /* ═══════════════════════════════════════════════════════════
     08 — 3D TILT
     ═══════════════════════════════════════════════════════════ */
  function initTilt() {
    if (!FINE || !hasGSAP || REDUCED) return;
    $$('[data-tilt]').forEach(function (card) {
      var rX = gsap.quickTo(card, 'rotationX', { duration: 0.7, ease: 'power3' });
      var rY = gsap.quickTo(card, 'rotationY', { duration: 0.7, ease: 'power3' });
      var layers = $$('[data-tilt-layer]', card).map(function (l) {
        return { el: l, z: +l.getAttribute('data-tilt-layer') || 0, set: gsap.quickTo(l, 'z', { duration: 0.7, ease: 'power3' }) };
      });

      gsap.set(card, { transformPerspective: 1400, transformStyle: 'preserve-3d' });

      card.addEventListener('mousemove', function (e) {
        var r = card.getBoundingClientRect();
        var px = (e.clientX - r.left) / r.width - 0.5;
        var py = (e.clientY - r.top) / r.height - 0.5;
        rY(px * 9); rX(-py * 9);
        layers.forEach(function (l) { l.set(l.z); });
      });
      card.addEventListener('mouseleave', function () {
        rX(0); rY(0);
        layers.forEach(function (l) { l.set(0); });
      });
    });
  }

  /* ═══════════════════════════════════════════════════════════
     09 — NAV / HUD / SECTOR TELEMETRY
     ═══════════════════════════════════════════════════════════ */
  function initTelemetry() {
    var nav = $('#nav');
    var hudBar = $('[data-hud-bar]');
    var hudAlt = $('[data-hud-alt]');
    var sector = $('[data-sector]');
    var links = $$('.nav__links a');
    var lastY = 0;

    function onScroll() {
      var y = window.scrollY || document.documentElement.scrollTop;
      var max = document.documentElement.scrollHeight - window.innerHeight;
      var p = max > 0 ? clamp(y / max, 0, 1) : 0;

      if (nav) {
        nav.classList.toggle('is-stuck', y > 40);
        nav.classList.toggle('is-hidden', y > lastY && y > 320 && !document.body.classList.contains('term-open'));
      }
      if (hudBar) hudBar.style.height = (p * 100) + '%';
      if (hudAlt) hudAlt.textContent = String(Math.round(240 + p * 2240)).padStart(4, '0');
      if (window.TOPO) TOPO.setScroll(y);
      lastY = y;
    }

    if (lenis) lenis.on('scroll', onScroll);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    if (hasGSAP && window.ScrollTrigger) {
      $$('.sec').forEach(function (sec) {
        ScrollTrigger.create({
          trigger: sec, start: 'top 55%', end: 'bottom 45%',
          onToggle: function (self) {
            if (!self.isActive) return;
            var id = sec.id;
            links.forEach(function (a) {
              a.classList.toggle('is-active', a.getAttribute('href') === '#' + id);
            });
            if (sector) sector.textContent = sec.getAttribute('data-sector-name') || '';
          }
        });
      });
    }
  }

  /* ═══════════════════════════════════════════════════════════
     10 — PALETTE TOGGLE
     ═══════════════════════════════════════════════════════════ */
  function initPalette() {
    var btn = $('[data-palette-cycle]');
    var nameEl = $('[data-palette-name]');
    if (!btn || !window.TOPO) return;

    function paint(p) {
      if (!p) return;
      if (nameEl) nameEl.textContent = p.name;
      toast('HEIGHT-MAP → ' + p.name);
    }
    btn.addEventListener('click', function () { paint(TOPO.nextPalette()); });
  }

  /* ═══════════════════════════════════════════════════════════
     10b — MOBILE INDEX OVERLAY
     ═══════════════════════════════════════════════════════════ */
  function initMenu() {
    var menu = $('#menu');
    var btn = $('[data-menu-toggle]');
    if (!menu || !btn) return;
    var open = false;

    function set(state) {
      if (state === open) return;
      open = state;
      btn.setAttribute('aria-expanded', String(open));
      document.body.classList.toggle('menu-open', open);

      if (open) {
        menu.hidden = false;
        if (lenis) lenis.stop();
        if (hasGSAP) {
          gsap.to(menu, { opacity: 1, duration: 0.35, ease: 'power2.out' });
          gsap.from('.menu__list a', { y: 26, opacity: 0, duration: 0.55, stagger: 0.06, ease: 'expo.out', delay: 0.08 });
        } else { menu.style.opacity = 1; }
      } else {
        if (lenis) lenis.start();
        var fin = function () { menu.hidden = true; };
        if (hasGSAP) gsap.to(menu, { opacity: 0, duration: 0.28, ease: 'power2.in', onComplete: fin });
        else { menu.style.opacity = 0; fin(); }
      }
    }

    btn.addEventListener('click', function () { set(!open); });
    $$('[data-menu-link]').forEach(function (a) {
      a.addEventListener('click', function () { set(false); });
    });
    window.addEventListener('keydown', function (e) { if (e.key === 'Escape' && open) set(false); });
    /* leaving the mobile breakpoint should never strand the overlay */
    window.addEventListener('resize', function () {
      if (open && window.innerWidth > 900) set(false);
    });
  }

  /* ═══════════════════════════════════════════════════════════
     11 — ACCORDION
     ═══════════════════════════════════════════════════════════ */
  function initAccordion() {
    var items = $$('.acc__item');

    function setOpen(item, open, animate) {
      var pn = item.querySelector('.acc__pn');
      var inner = item.querySelector('.acc__pn-in');
      var btn = item.querySelector('[data-acc-trigger]');
      item.classList.toggle('is-open', open);
      btn.setAttribute('aria-expanded', String(open));

      var h = open ? inner.scrollHeight : 0;
      if (hasGSAP && animate && !REDUCED) {
        gsap.to(pn, {
          height: h, duration: 0.75, ease: 'expo.out',
          onComplete: function () {
            if (open) pn.style.height = 'auto';
            if (window.ScrollTrigger) ScrollTrigger.refresh();
          }
        });
        if (open) gsap.from(inner.children, { y: 20, opacity: 0, duration: 0.7, stagger: 0.08, ease: 'power3.out', delay: 0.08 });
      } else {
        pn.style.height = open ? 'auto' : '0px';
      }
    }

    items.forEach(function (item) {
      setOpen(item, item.classList.contains('is-open'), false);
      item.querySelector('[data-acc-trigger]').addEventListener('click', function () {
        var willOpen = !item.classList.contains('is-open');
        items.forEach(function (o) { if (o !== item && o.classList.contains('is-open')) setOpen(o, false, true); });
        setOpen(item, willOpen, true);
      });
    });

    window.addEventListener('resize', function () {
      items.forEach(function (it) {
        if (it.classList.contains('is-open')) it.querySelector('.acc__pn').style.height = 'auto';
      });
    });
  }

  /* ═══════════════════════════════════════════════════════════
     12 — PLAYGROUND 01: MENFESS CARD GENERATOR
     ═══════════════════════════════════════════════════════════ */
  var MF_THEMES = {
    topo:  { bg: '#0a0a0a', fg: '#ffffff', ac: '#e2ff52', line: 'rgba(226,255,82,0.30)' },
    acid:  { bg: '#e2ff52', fg: '#0a0a0a', ac: '#0a0a0a', line: 'rgba(10,10,10,0.28)' },
    noir:  { bg: '#f2f2f0', fg: '#0a0a0a', ac: '#ff3300', line: 'rgba(10,10,10,0.22)' },
    ember: { bg: '#160603', fg: '#ffe9e0', ac: '#ff3300', line: 'rgba(255,51,0,0.35)' }
  };

  var MF_SAMPLES = [
    'Kalau kamu baca ini, aku cuma mau bilang: makasih udah jadi alasan aku semangat tiap hari.',
    'To the person who always fixes the projector before every event — we noticed. Thank you.',
    'Aku suka caramu ketawa pas lagi ngedit video sampai lupa deadline.',
    'Someone in the editing division owes me a render farm. You know who you are.',
    'Kalau nanti ketemu lagi di puncak, aku janji nggak bakal diem aja.'
  ];

  /* decorative ridgeline field — used for both the DOM preview and the PNG export */
  function drawRidges(ctx, w, h, theme, seed) {
    var t = MF_THEMES[theme] || MF_THEMES.topo;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = t.bg;
    ctx.fillRect(0, 0, w, h);

    var lines = 26;
    ctx.lineWidth = Math.max(1, w / 900);
    for (var i = 0; i < lines; i++) {
      var p = i / (lines - 1);
      var baseY = h * (0.16 + p * 0.78);
      var amp = h * 0.055 * (1 - Math.abs(p - 0.55) * 1.1);
      ctx.beginPath();
      ctx.globalAlpha = 0.22 + p * 0.55;
      ctx.strokeStyle = i % 5 === 0 ? t.ac : t.line;
      for (var x = 0; x <= w; x += Math.max(3, w / 220)) {
        var u = x / w;
        var y = baseY
          + Math.sin(u * 6.2 + i * 0.42 + seed) * amp
          + Math.sin(u * 13.7 - i * 0.31 + seed * 1.7) * amp * 0.45
          + Math.sin(u * 27.3 + i * 0.17) * amp * 0.16;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function wrapText(ctx, text, maxW) {
    var words = String(text).split(/\s+/);
    var lines = [], line = '';
    for (var i = 0; i < words.length; i++) {
      var test = line ? line + ' ' + words[i] : words[i];
      if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = words[i]; }
      else line = test;
    }
    if (line) lines.push(line);
    return lines;
  }

  function initMenfess() {
    var card  = $('[data-mf-card]');
    if (!card) return;

    var msg   = $('#mf-msg'),  to = $('#mf-to'), from = $('#mf-from'), tag = $('#mf-tag');
    var oMsg  = $('[data-mf-msgout]'), oTo = $('[data-mf-toout]');
    var oFrom = $('[data-mf-fromout]'), oTag = $('[data-mf-tagout]'), oId = $('[data-mf-id]');
    var count = $('[data-mf-count]');
    var bg    = $('[data-mf-bg]');
    var theme = 'topo';
    var seed  = Math.random() * 10;

    var serial = 1 + Math.floor(Math.random() * 8400);
    if (oId) oId.textContent = '#MF-' + String(serial).padStart(4, '0');

    function paintBG() {
      if (!bg) return;
      var r = card.getBoundingClientRect();
      var d = Math.min(window.devicePixelRatio || 1, 2);
      var w = Math.max(1, Math.round(r.width * d));
      bg.width = w; bg.height = w;
      var c = bg.getContext('2d');
      c.setTransform(1, 0, 0, 1, 0, 0);
      drawRidges(c, w, w, theme, seed);
    }

    function sync() {
      var text = (msg.value || '').trim();
      oMsg.textContent = text || 'Type it. Nobody will know it was you.';
      oMsg.style.opacity = text ? 1 : 0.45;
      oTo.textContent = to.value || '—';
      oFrom.textContent = from.value || 'anonymous';
      var tg = (tag.value || '#menfess').trim();
      oTag.textContent = tg.charAt(0) === '#' ? tg : '#' + tg;
      count.textContent = (msg.value || '').length + '/220';

      /* type scales down as the message grows */
      var len = text.length;
      var size = len < 60 ? 1 : len < 120 ? 0.84 : len < 180 ? 0.72 : 0.62;
      oMsg.style.fontSize = 'clamp(' + (13 * size).toFixed(1) + 'px,' + (2.15 * size).toFixed(2) + 'vw,' + (27 * size).toFixed(1) + 'px)';
    }

    [msg, to, from, tag].forEach(function (el) {
      el.addEventListener('input', sync);
    });

    $$('[data-mf-themes] .sw').forEach(function (b) {
      b.addEventListener('click', function () {
        $$('[data-mf-themes] .sw').forEach(function (o) { o.classList.remove('is-active'); });
        b.classList.add('is-active');
        theme = b.getAttribute('data-theme');
        card.setAttribute('data-theme', theme);
        paintBG();
        if (window.TOPO) {
          var r = card.getBoundingClientRect();
          TOPO.pulse(r.left + r.width / 2, r.top + r.height / 2, 0.3);
        }
      });
    });

    var randBtn = $('[data-mf-random]');
    if (randBtn) randBtn.addEventListener('click', function () {
      msg.value = MF_SAMPLES[Math.floor(Math.random() * MF_SAMPLES.length)];
      seed = Math.random() * 10;
      serial = 1 + Math.floor(Math.random() * 8400);
      oId.textContent = '#MF-' + String(serial).padStart(4, '0');
      paintBG(); sync();
    });

    /* ── PNG EXPORT @ 1080×1080 ─────────────────────────── */
    var exportBtn = $('[data-mf-export]');
    if (exportBtn) exportBtn.addEventListener('click', function () {
      var run = function () {
        var S = 1080;
        var cv = document.createElement('canvas');
        cv.width = S; cv.height = S;
        var c = cv.getContext('2d');
        var t = MF_THEMES[theme];

        drawRidges(c, S, S, theme, seed);

        var pad = 86;
        c.textBaseline = 'top';

        /* header */
        c.fillStyle = t.ac;
        c.font = '500 22px "JetBrains Mono", monospace';
        c.fillText(oId.textContent, pad, pad);
        var tw = c.measureText(oTag.textContent).width;
        c.fillText(oTag.textContent, S - pad - tw, pad);

        /* rules */
        c.strokeStyle = t.ac; c.globalAlpha = 0.45; c.lineWidth = 1;
        c.beginPath(); c.moveTo(pad, pad + 44); c.lineTo(S - pad, pad + 44); c.stroke();
        c.beginPath(); c.moveTo(pad, S - pad - 44); c.lineTo(S - pad, S - pad - 44); c.stroke();
        c.globalAlpha = 1;

        /* recipient */
        c.fillStyle = t.fg; c.globalAlpha = 0.7;
        c.font = '400 24px "JetBrains Mono", monospace';
        c.fillText('TO — ' + (oTo.textContent || '').toUpperCase(), pad, S * 0.30);
        c.globalAlpha = 1;

        /* body */
        var body = oMsg.textContent;
        var size = body.length < 60 ? 74 : body.length < 120 ? 60 : body.length < 180 ? 50 : 42;
        c.font = '600 ' + size + 'px Syne, "Arial Black", sans-serif';
        var lines = wrapText(c, body, S - pad * 2);
        var lh = size * 1.24;
        var startY = S * 0.30 + 62;
        var maxLines = Math.floor((S * 0.78 - startY) / lh);
        lines.slice(0, maxLines).forEach(function (ln, i) {
          c.fillText(ln, pad, startY + i * lh);
        });

        /* footer */
        c.fillStyle = t.ac;
        c.font = '400 22px "JetBrains Mono", monospace';
        c.fillText('FROM — ' + oFrom.textContent, pad, S - pad - 16);
        var bw = c.measureText('▲ AUTO-POST').width;
        c.globalAlpha = 0.75;
        c.fillText('▲ AUTO-POST', S - pad - bw, S - pad - 16);
        c.globalAlpha = 1;

        var a = document.createElement('a');
        a.download = 'menfess-' + oId.textContent.replace('#', '').toLowerCase() + '.png';
        a.href = cv.toDataURL('image/png');
        a.click();
        toast('CARD EXPORTED — 1080×1080');
      };

      if (document.fonts && document.fonts.ready) document.fonts.ready.then(run);
      else run();
    });

    var rz;
    window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(paintBG, 200); });

    sync();
    paintBG();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(paintBG);
  }

  /* ═══════════════════════════════════════════════════════════
     13 — PLAYGROUND 02: AE LAYER INSPECTOR
     ═══════════════════════════════════════════════════════════ */
  function initInspector() {
    var wrap = $('#inspector');
    if (!wrap) return;

    var stage    = $('[data-ae-stage]');
    var plate    = $('.ae__plate', wrap);
    var rows     = $$('.ae__layer', wrap);
    var track    = $('[data-ae-track]');
    var ruler    = $('[data-ae-ruler]');
    var playhead = $('[data-ae-playhead]');
    var tcEl     = $('[data-ae-tc]');
    var ramEl    = $('[data-ae-ram]');
    var actEl    = $('[data-ae-active]');
    var kt       = $('[data-ae-kt]');
    var kt2      = $('[data-ae-kt2]');
    var playBtn  = $('[data-ae-play]');
    var resetBtn = $('[data-ae-solo-clear]');

    var DUR = 5;            /* seconds */
    var FPS = 24;
    var prog = 0;
    var playing = false;
    var playTween = null;
    var WORDS = ['MOMENTUM', 'SAKURA', 'VELOCITY', 'THE CUT'];
    var SUBS  = ['EDIT · GRADE · COMPOSITE', 'ROTO · TRACK · BLUR', 'SPEED RAMP · 24 FPS', 'RENDER · H.264'];

    /* ruler ticks */
    if (ruler) {
      var html = '';
      for (var s = 0; s <= DUR; s++) {
        html += '<span style="position:absolute;left:' + (s / DUR * 100) + '%;top:6px;padding-left:4px">0' + s + 's</span>';
      }
      ruler.innerHTML = html;
    }

    function timecode(p) {
      var f = Math.round(p * DUR * FPS);
      var sec = Math.floor(f / FPS);
      return '00:00:' + String(sec).padStart(2, '0') + ':' + String(f % FPS).padStart(2, '0');
    }

    function setTime(p) {
      prog = clamp(p, 0, 1);

      /* playhead position, anchored to the ruler's time area */
      if (ruler && playhead && track) {
        var rt = ruler.getBoundingClientRect();
        var tr = track.getBoundingClientRect();
        playhead.style.left = (rt.left - tr.left + prog * rt.width) + 'px';
      }

      var tc = timecode(prog);
      if (tcEl) tcEl.textContent = tc;
      if (ramEl) ramEl.textContent = 'RAM PREVIEW · ' + tc;

      /* kinetic type keyframes */
      var idx = clamp(Math.floor(prog * WORDS.length), 0, WORDS.length - 1);
      if (kt && kt.textContent !== WORDS[idx]) {
        kt.textContent = WORDS[idx];
        if (kt2) kt2.textContent = SUBS[idx];
        if (hasGSAP && !REDUCED) {
          gsap.fromTo(kt, { scale: 1.22, opacity: 0, filter: 'blur(8px)' },
            { scale: 1, opacity: 1, filter: 'blur(0px)', duration: 0.45, ease: 'expo.out' });
        }
      }
      var local = (prog * WORDS.length) % 1;
      if (kt) {
        kt.style.transform = 'translateX(' + ((local - 0.5) * 46).toFixed(1) + 'px) scale(' + (0.95 + local * 0.12).toFixed(3) + ')';
        kt.style.letterSpacing = (-0.05 + local * 0.045).toFixed(3) + 'em';
      }

      /* light leaks swell mid-shot */
      var vfx = $('.ae__lay--vfx', wrap);
      if (vfx && !vfx.classList.contains('is-off')) {
        vfx.style.opacity = (0.45 + Math.sin(prog * Math.PI) * 0.55).toFixed(3);
      }
    }

    function countActive() {
      var n = rows.filter(function (r) { return r.classList.contains('is-on'); }).length;
      if (actEl) actEl.textContent = n + ' LAYER' + (n === 1 ? '' : 'S') + ' ACTIVE';
    }

    function applyLayer(row) {
      var name = row.getAttribute('data-layer');
      var on = row.classList.contains('is-on');
      row.querySelector('[data-eye]').textContent = on ? '◉' : '○';

      if (name === 'raw') {
        if (plate) {
          plate.style.opacity = on ? 1 : 0;
          plate.style.transition = 'opacity .4s cubic-bezier(.22,1,.36,1)';
        }
      } else if (name === 'grade') {
        stage.classList.toggle('grade-on', on);
        var g = $('.ae__lay--grade', wrap);
        if (g) g.classList.toggle('is-off', !on);
      } else {
        var el = $('.ae__lay--' + name, wrap);
        if (el) el.classList.toggle('is-off', !on);
      }
      countActive();
    }

    rows.forEach(function (row) {
      applyLayer(row);
      row.querySelector('[data-eye]').addEventListener('click', function (e) {
        e.stopPropagation();
        row.classList.toggle('is-on');
        applyLayer(row);
        if (window.TOPO) {
          var r = row.getBoundingClientRect();
          TOPO.pulse(r.left + 40, r.top + r.height / 2, 0.22);
        }
      });
      /* clicking the name toggles too — the whole row is the switch */
      row.querySelector('.nm').addEventListener('click', function () {
        row.classList.toggle('is-on');
        applyLayer(row);
      });
    });

    /* transport */
    function play() {
      if (!hasGSAP) return;
      playing = true;
      if (playBtn) playBtn.textContent = '❚❚';
      var o = { p: prog >= 0.999 ? 0 : prog };
      if (playTween) playTween.kill();
      playTween = gsap.to(o, {
        p: 1, duration: DUR * (1 - o.p), ease: 'none',
        onUpdate: function () { setTime(o.p); },
        onComplete: function () { pause(); }
      });
    }
    function pause() {
      playing = false;
      if (playBtn) playBtn.textContent = '▶';
      if (playTween) playTween.kill();
    }
    if (playBtn) playBtn.addEventListener('click', function () { playing ? pause() : play(); });

    if (resetBtn) resetBtn.addEventListener('click', function () {
      rows.forEach(function (r) { r.classList.add('is-on'); applyLayer(r); });
      pause(); setTime(0);
      toast('COMP RESET — ALL LAYERS ONLINE');
    });

    /* scrubbing */
    function scrubFrom(clientX) {
      if (!ruler) return;
      var rt = ruler.getBoundingClientRect();
      setTime((clientX - rt.left) / rt.width);
    }
    var dragging = false;
    function down(e) {
      if (e.target.closest('[data-eye]')) return;
      dragging = true; pause();
      scrubFrom((e.touches ? e.touches[0] : e).clientX);
      e.preventDefault();
    }
    ['mousedown', 'touchstart'].forEach(function (ev) {
      if (ruler) ruler.addEventListener(ev, down, { passive: false });
      if (playhead) playhead.addEventListener(ev, down, { passive: false });
    });
    window.addEventListener('mousemove', function (e) { if (dragging) scrubFrom(e.clientX); });
    window.addEventListener('touchmove', function (e) { if (dragging) scrubFrom(e.touches[0].clientX); }, { passive: true });
    window.addEventListener('mouseup', function () { dragging = false; });
    window.addEventListener('touchend', function () { dragging = false; });
    window.addEventListener('resize', function () { setTime(prog); });

    /* park the blurred light-leaks and the grain loop while off-screen */
    if (window.IntersectionObserver) {
      new IntersectionObserver(function (entries) {
        wrap.classList.toggle('is-idle', !entries[0].isIntersecting);
      }, { rootMargin: '200px' }).observe(wrap);
    }

    /* auto-play the comp once it scrolls into view */
    if (hasGSAP && window.ScrollTrigger) {
      ScrollTrigger.create({
        trigger: wrap, start: 'top 70%', once: true,
        onEnter: function () { if (!REDUCED) play(); }
      });
    }

    countActive();
    setTime(0);
  }

  /* ═══════════════════════════════════════════════════════════
     14 — PLAYGROUND 03: SOUNDBOARD + VISUALIZER
     ═══════════════════════════════════════════════════════════ */
  function initSound() {
    var pads = $$('[data-pad]');
    var scope = $('[data-scope]');
    var stateEl = $('[data-snd-state]');
    var lastEl = $('[data-snd-last]');
    if (!pads.length) return;

    var AC = window.AudioContext || window.webkitAudioContext;
    var ac = null, master = null, analyser = null, data = null, scoping = false;

    function ensure() {
      if (ac) { if (ac.state === 'suspended') ac.resume(); return ac; }
      if (!AC) { toast('WEB AUDIO UNAVAILABLE'); return null; }
      ac = new AC();
      master = ac.createGain();
      master.gain.value = 0.55;
      analyser = ac.createAnalyser();
      analyser.fftSize = 2048;
      data = new Uint8Array(analyser.fftSize);
      master.connect(analyser);
      analyser.connect(ac.destination);
      if (stateEl) stateEl.textContent = 'AUDIO ENGINE — ONLINE @ ' + ac.sampleRate + ' Hz';
      return ac;
    }

    function env(node, peak, attack, decay) {
      var t = ac.currentTime;
      node.gain.setValueAtTime(0.0001, t);
      node.gain.exponentialRampToValueAtTime(peak, t + attack);
      node.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    }

    function noiseBuffer(dur) {
      var len = Math.floor(ac.sampleRate * dur);
      var buf = ac.createBuffer(1, len, ac.sampleRate);
      var ch = buf.getChannelData(0);
      for (var i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
      return buf;
    }

    var VOICES = {
      kick: function () {
        var o = ac.createOscillator(), g = ac.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(150, ac.currentTime);
        o.frequency.exponentialRampToValueAtTime(42, ac.currentTime + 0.34);
        env(g, 0.95, 0.004, 0.42);
        o.connect(g); g.connect(master);
        o.start(); o.stop(ac.currentTime + 0.5);
      },
      snare: function () {
        var s = ac.createBufferSource(); s.buffer = noiseBuffer(0.28);
        var bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1750; bp.Q.value = 0.9;
        var g = ac.createGain(); env(g, 0.5, 0.003, 0.22);
        s.connect(bp); bp.connect(g); g.connect(master);
        s.start(); s.stop(ac.currentTime + 0.35);
      },
      blip: function () {
        [880, 1320].forEach(function (f, i) {
          var o = ac.createOscillator(), g = ac.createGain();
          o.type = i ? 'square' : 'triangle';
          o.frequency.setValueAtTime(f, ac.currentTime + i * 0.055);
          env(g, i ? 0.16 : 0.3, 0.004, 0.09);
          o.connect(g); g.connect(master);
          o.start(ac.currentTime + i * 0.055); o.stop(ac.currentTime + 0.25);
        });
      },
      sweep: function () {
        var o = ac.createOscillator(), g = ac.createGain(), lp = ac.createBiquadFilter();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(80, ac.currentTime);
        o.frequency.exponentialRampToValueAtTime(1500, ac.currentTime + 0.62);
        lp.type = 'lowpass'; lp.Q.value = 9;
        lp.frequency.setValueAtTime(300, ac.currentTime);
        lp.frequency.exponentialRampToValueAtTime(4200, ac.currentTime + 0.62);
        env(g, 0.34, 0.05, 0.55);
        o.connect(lp); lp.connect(g); g.connect(master);
        o.start(); o.stop(ac.currentTime + 0.75);
      }
    };

    function hit(pad) {
      if (!ensure()) return;
      var name = pad.getAttribute('data-sound');
      (VOICES[name] || VOICES.blip)();

      pad.classList.add('is-hit');
      setTimeout(function () { pad.classList.remove('is-hit'); }, 160);
      if (lastEl) lastEl.textContent = '[' + pad.getAttribute('data-pad') + '] ' + name.toUpperCase();

      if (window.TOPO) {
        var r = pad.getBoundingClientRect();
        TOPO.pulse(r.left + r.width / 2, r.top + r.height / 2, name === 'kick' ? 0.7 : 0.42);
      }
    }

    pads.forEach(function (p) {
      p.addEventListener('click', function () { hit(p); });
    });

    window.addEventListener('keydown', function (e) {
      if (document.body.classList.contains('term-open')) return;
      var tgt = e.target;
      if (tgt && /^(INPUT|TEXTAREA)$/.test(tgt.tagName)) return;
      var k = e.key.toUpperCase();
      var pad = pads.filter(function (p) { return p.getAttribute('data-pad') === k; })[0];
      if (pad) { e.preventDefault(); hit(pad); }
    });

    /* ── SCOPE ───────────────────────────────────────────
       Runs from page load: idle carrier wave until the audio
       engine wakes, then the real time-domain waveform.     */
    function startScope() {
      if (scoping || !scope) return;
      scoping = true;
      var c = scope.getContext('2d');
      var idleT = 0;
      var onScreen = true;

      /* don't burn a rAF on a scope nobody is looking at */
      if (window.IntersectionObserver) {
        new IntersectionObserver(function (entries) {
          onScreen = entries[0].isIntersecting;
        }, { rootMargin: '150px' }).observe(scope);
      }

      (function draw() {
        requestAnimationFrame(draw);
        if (!onScreen || document.hidden) return;
        var d = Math.min(window.devicePixelRatio || 1, 2);
        var w = scope.clientWidth, h = scope.clientHeight;
        if (!w || !h) return;
        if (scope.width !== w * d || scope.height !== h * d) {
          scope.width = w * d; scope.height = h * d;
        }
        c.setTransform(d, 0, 0, d, 0, 0);
        c.clearRect(0, 0, w, h);

        /* baseline grid */
        c.strokeStyle = 'rgba(255,255,255,0.06)';
        c.lineWidth = 1;
        c.beginPath();
        for (var gx = 0; gx <= w; gx += 40) { c.moveTo(gx, 0); c.lineTo(gx, h); }
        c.moveTo(0, h / 2); c.lineTo(w, h / 2);
        c.stroke();

        var accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#e2ff52';
        c.strokeStyle = accent;
        c.lineWidth = 1.4;
        c.beginPath();

        var x, y, sum = 0;
        if (analyser) {
          analyser.getByteTimeDomainData(data);
          var step = data.length / w;
          for (x = 0; x < w; x++) {
            var v = (data[Math.floor(x * step)] - 128) / 128;
            sum += v * v;
            y = h / 2 + v * h * 0.42;
            if (x === 0) c.moveTo(x, y); else c.lineTo(x, y);
          }
        } else {
          idleT += 0.03;
          c.globalAlpha = 0.45;
          for (x = 0; x < w; x++) {
            var u = x / w;
            y = h / 2
              + Math.sin(u * 22 + idleT) * h * 0.045
              + Math.sin(u * 61 - idleT * 1.7) * h * 0.018;
            if (x === 0) c.moveTo(x, y); else c.lineTo(x, y);
          }
        }
        c.stroke();
        c.globalAlpha = 1;

        if (analyser) {
          var rms = Math.sqrt(sum / w);
          if (window.TOPO && rms > 0.012) TOPO.setAudio(Math.min(1, rms * 4.5));
        }
      })();
    }

    startScope();
  }

  /* ═══════════════════════════════════════════════════════════
     15 — MATRIX RAIN
     ═══════════════════════════════════════════════════════════ */
  var Matrix = (function () {
    var cv, ctx, cols = [], on = false, raf = 0, w = 0, h = 0, timer = 0;
    var GLYPHS = 'アイウエオカキクケコサシスセソタチツテトナニヌネノ01234567890x1FTANDJENDRA▲△';

    function size() {
      cv.width = w = window.innerWidth;
      cv.height = h = window.innerHeight;
      var n = Math.floor(w / 16);
      cols = [];
      for (var i = 0; i < n; i++) cols.push(Math.random() * -h);
    }

    function frame() {
      raf = requestAnimationFrame(frame);
      ctx.fillStyle = 'rgba(10,10,10,0.09)';
      ctx.fillRect(0, 0, w, h);
      ctx.font = '13px "JetBrains Mono", monospace';
      for (var i = 0; i < cols.length; i++) {
        var ch = GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        var x = i * 16, y = cols[i];
        ctx.fillStyle = Math.random() > 0.975 ? '#ffffff' : '#e2ff52';
        ctx.fillText(ch, x, y);
        cols[i] = y > h + Math.random() * 900 ? 0 : y + 16;
      }
    }

    return {
      toggle: function (force, seconds) {
        cv = cv || document.getElementById('matrix-canvas');
        if (!cv) return false;
        ctx = ctx || cv.getContext('2d');
        var next = typeof force === 'boolean' ? force : !on;
        if (next === on) return on;
        on = next;
        document.body.classList.toggle('matrix-on', on);
        clearTimeout(timer);
        if (on) {
          size();
          window.addEventListener('resize', size);
          ctx.fillStyle = '#0a0a0a'; ctx.fillRect(0, 0, w, h);
          frame();
          if (seconds) timer = setTimeout(function () { Matrix.toggle(false); }, seconds * 1000);
        } else {
          cancelAnimationFrame(raf);
          window.removeEventListener('resize', size);
          setTimeout(function () { if (!on && ctx) ctx.clearRect(0, 0, w, h); }, 520);
        }
        return on;
      },
      isOn: function () { return on; }
    };
  })();

  /* ═══════════════════════════════════════════════════════════
     16 — SECRET CLI TERMINAL
     ═══════════════════════════════════════════════════════════ */
  var SUMMIT_ART = [
    "                    /\\",
    "                   /  \\        ▲ 2,480 M",
    "              /\\  /    \\",
    "             /  \\/      \\   /\\",
    "        /\\  /            \\ /  \\",
    "       /  \\/              v    \\",
    "  /\\  /                         \\  /\\",
    " /  \\/                           \\/  \\",
    "/                                     \\"
  ].join('\n');

  function initTerminal() {
    var term = $('#terminal');
    if (!term) return;
    var out   = $('[data-term-out]');
    var form  = $('[data-term-form]');
    var input = $('[data-term-input]');
    var open = false;
    var history = [], hIndex = -1;

    function write(html, cls) {
      var line = document.createElement('div');
      if (cls) line.className = cls;
      line.innerHTML = html;
      out.appendChild(line);
      out.scrollTop = out.scrollHeight;
      return line;
    }

    function banner() {
      write('<pre>  ▲ TAN.DJENDRA — TOPOGRAPHIC SHELL v1.0</pre>');
      write('Type <span class="t-ok">help</span> for the command list. <span class="t-dim">ESC to close.</span>', 't-dim');
    }

    var COMMANDS = {
      help: function () {
        write('AVAILABLE COMMANDS', 't-ok');
        [
          ['summit',   'raise a mountain out of the contour field'],
          ['matrix',   'toggle the code rain overlay'],
          ['projects', 'jump to the engineering section'],
          ['motion',   'jump to the motion & visuals section'],
          ['contact',  'jump to the contact block'],
          ['palette',  'cycle height-map — palette [survey|nightvision|cyberpunk|ember]'],
          ['whoami',   'operator profile'],
          ['socials',  'all the links'],
          ['pulse',    'fire a shockwave into the terrain'],
          ['clear',    'wipe this buffer'],
          ['exit',     'close the shell']
        ].forEach(function (c) {
          write('  <span class="t-ok">' + c[0].padEnd(10, ' ').replace(/ /g, '&nbsp;') + '</span><span class="t-dim">' + c[1] + '</span>');
        });
      },

      summit: function () {
        if (window.TOPO) TOPO.summit();
        write('<pre>' + SUMMIT_ART + '</pre>');
        write('ELEVATION EVENT TRIGGERED — TERRAIN DISPLACED.', 't-ok');
        close(600);
      },

      matrix: function (arg) {
        var state = Matrix.toggle(arg === 'off' ? false : arg === 'on' ? true : undefined, 14);
        write(state ? 'CODE RAIN ENGAGED — 14s' : 'CODE RAIN DISENGAGED', 't-ok');
        if (state) close(500);
      },

      projects: function () { write('NAVIGATING → SECTOR A.02 / ENGINEERING', 't-ok'); close(420, '#work'); },
      motion:   function () { write('NAVIGATING → SECTOR A.03 / POST-PRODUCTION', 't-ok'); close(420, '#motion'); },
      contact:  function () { write('NAVIGATING → SECTOR A.06 / SUMMIT', 't-ok'); close(420, '#contact'); },
      field:    function () { write('NAVIGATING → SECTOR A.04 / FIELD LOG', 't-ok'); close(420, '#field'); },

      palette: function (arg) {
        if (!window.TOPO) return write('topo engine offline', 't-err');
        var p = arg ? TOPO.setPalette(arg) : TOPO.nextPalette();
        if (!p) {
          write('unknown palette: ' + arg, 't-err');
          return write('available: ' + TOPO.paletteKeys().join(', '), 't-dim');
        }
        write('HEIGHT-MAP → ' + p.name, 't-ok');
      },

      pulse: function () {
        if (window.TOPO) {
          for (var i = 0; i < 3; i++) {
            TOPO.pulse(window.innerWidth * Math.random(), window.innerHeight * Math.random(), 0.5);
          }
        }
        write('3 SHOCKWAVES RELEASED.', 't-ok');
      },

      whoami: function () {
        write('TAN HERADHE RAT DJENDRA', 't-ok');
        write('Software Developer &amp; Creative Technologist');
        write('Bridging clean code and visual storytelling.', 't-dim');
        write('STACK — Python · Flutter · Kotlin · JavaScript · GSAP · After Effects · DaVinci · Blender', 't-dim');
      },

      socials: function () {
        [
          ['GITHUB',    'github.com/TanDjendra'],
          ['LINKEDIN',  'linkedin.com/in/tan-heradhe-635b782b2'],
          ['INSTAGRAM', 'instagram.com/calestaan'],
          ['TIKTOK',    'tiktok.com/@samuelltann'],
          ['DISCORD',   'TannIndomie'],
          ['EMAIL',     'tandjendra11@gmail.com']
        ].forEach(function (s) {
          write('  <span class="t-ok">' + s[0].padEnd(11, ' ').replace(/ /g, '&nbsp;') + '</span>' + s[1]);
        });
      },

      ls: function () {
        write('index.html  style.css  contour.js  app.js  assets/  README.md', 't-dim');
      },

      sudo: function () { write('nice try. this trail belongs to everyone.', 't-err'); },
      clear: function () { out.innerHTML = ''; banner(); },
      exit: function () { close(0); },
      close: function () { close(0); }
    };

    function run(raw) {
      var str = raw.trim();
      write('<span class="t-dim">visitor@trail:~$</span> <span class="t-cmd">' + escapeHTML(str) + '</span>');
      if (!str) return;
      history.unshift(str); hIndex = -1;

      var parts = str.split(/\s+/);
      var cmd = parts[0].toLowerCase();
      var arg = (parts[1] || '').toLowerCase();

      if (COMMANDS[cmd]) COMMANDS[cmd](arg);
      else write('command not found: ' + escapeHTML(cmd) + ' — try <span class="t-ok">help</span>', 't-err');
    }

    function escapeHTML(s) {
      return String(s).replace(/[&<>"]/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
      });
    }

    function openTerm() {
      if (open) return;
      open = true;
      term.hidden = false;
      document.body.classList.add('term-open');
      if (lenis) lenis.stop();
      if (!out.children.length) banner();
      if (hasGSAP) {
        gsap.to(term, { opacity: 1, duration: 0.25, ease: 'power2.out' });
        gsap.to('.term__win', { y: 0, scale: 1, duration: 0.5, ease: 'expo.out' });
      } else { term.style.opacity = 1; }
      setTimeout(function () { input.focus(); }, 60);
    }

    function close(delay, goto) {
      setTimeout(function () {
        if (!open) { if (goto) scrollTo(goto); return; }
        open = false;
        document.body.classList.remove('term-open');
        if (lenis) lenis.start();
        var finish = function () {
          term.hidden = true;
          if (goto) scrollTo(goto);
        };
        if (hasGSAP) {
          gsap.to(term, { opacity: 0, duration: 0.28, ease: 'power2.in', onComplete: finish });
          gsap.to('.term__win', { y: 18, scale: 0.985, duration: 0.28, ease: 'power2.in' });
        } else { term.style.opacity = 0; finish(); }
      }, delay || 0);
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      run(input.value);
      input.value = '';
    });

    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (hIndex < history.length - 1) { hIndex++; input.value = history[hIndex]; }
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (hIndex > 0) { hIndex--; input.value = history[hIndex]; }
        else { hIndex = -1; input.value = ''; }
      } else if (e.key === 'Tab') {
        e.preventDefault();
        var v = input.value.trim().toLowerCase();
        var m = Object.keys(COMMANDS).filter(function (k) { return k.indexOf(v) === 0; });
        if (m.length === 1) input.value = m[0];
        else if (m.length > 1) write(m.join('  '), 't-dim');
      }
    });

    $$('[data-terminal-open]').forEach(function (b) { b.addEventListener('click', openTerm); });
    $$('[data-terminal-close]').forEach(function (b) { b.addEventListener('click', function () { close(0); }); });
    term.addEventListener('mousedown', function (e) { if (e.target === term) close(0); });

    window.addEventListener('keydown', function (e) {
      var typing = /^(INPUT|TEXTAREA)$/.test((e.target && e.target.tagName) || '');

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        open ? close(0) : openTerm();
        return;
      }
      if (e.key === 'Escape' && open) { e.preventDefault(); close(0); return; }
      if ((e.key === '~' || e.key === '`') && !typing) { e.preventDefault(); openTerm(); }
    });

    /* expose for other modules */
    window.__term = { open: openTerm, close: close };
  }

  /* ═══════════════════════════════════════════════════════════
     17 — MISC UI
     ═══════════════════════════════════════════════════════════ */
  function initMisc() {
    /* year + clock */
    var y = $('[data-year]');
    if (y) y.textContent = new Date().getFullYear();

    var clock = $('[data-clock]');
    if (clock) {
      (function tick() {
        var d = new Date();
        clock.textContent = [d.getHours(), d.getMinutes(), d.getSeconds()]
          .map(function (n) { return String(n).padStart(2, '0'); }).join(':');
        setTimeout(tick, 1000);
      })();
    }

    /* copy-to-clipboard (discord handle) */
    $$('[data-copy]').forEach(function (b) {
      b.addEventListener('click', function () {
        var v = b.getAttribute('data-copy');
        if (navigator.clipboard) {
          navigator.clipboard.writeText(v).then(function () { toast('COPIED — ' + v); },
            function () { toast(v); });
        } else { toast(v); }
      });
    });

    /* embed overlay */
    var ovl = $('#embed');
    if (ovl) {
      var openO = function () {
        ovl.hidden = false;
        if (lenis) lenis.stop();
        if (hasGSAP) gsap.to(ovl, { opacity: 1, duration: 0.3 }); else ovl.style.opacity = 1;
      };
      var closeO = function () {
        if (lenis) lenis.start();
        var fin = function () { ovl.hidden = true; };
        if (hasGSAP) gsap.to(ovl, { opacity: 0, duration: 0.25, onComplete: fin }); else { ovl.style.opacity = 0; fin(); }
      };
      $$('[data-embed-open]').forEach(function (b) { b.addEventListener('click', openO); });
      $$('[data-embed-close]').forEach(function (b) { b.addEventListener('click', closeO); });
      ovl.addEventListener('mousedown', function (e) { if (e.target === ovl) closeO(); });
      window.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !ovl.hidden) closeO(); });
    }

    /* palette swatch mirrors the live accent */
    var sw = $('[data-palette-swatch]');
    if (sw) {
      setInterval(function () {
        sw.style.background = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
      }, 800);
    }
  }

  /* ═══════════════════════════════════════════════════════════
     18 — BOOTSTRAP
     ═══════════════════════════════════════════════════════════ */
  function init() {
    if (window.TOPO) TOPO.init('#topo-canvas');

    initLenis();
    initFitText();
    initCursor();
    initMagnetic();
    initTelemetry();
    initPalette();
    initMenu();
    initScrollFX();
    initTilt();
    initAccordion();
    initMenfess();
    initInspector();
    initSound();
    initTerminal();
    initMisc();

    boot();

    /* Images arrive late (placeholders come over the network) and every
       one of them shifts the page. Stale ScrollTrigger positions leave
       `from` tweens parked at opacity 0, so remeasure as things land. */
    var settle = (function () {
      var t;
      return function () {
        clearTimeout(t);
        t = setTimeout(function () {
          refit(true);
          if (window.ScrollTrigger) ScrollTrigger.refresh();
        }, 120);
      };
    })();

    $$('img').forEach(function (img) {
      if (img.complete) return;
      img.addEventListener('load', settle);
      img.addEventListener('error', settle);
    });
    window.addEventListener('load', settle);

    /* type metrics are only trustworthy once Syne has actually landed */
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () {
        refit();
        initMarquee();
        if (window.ScrollTrigger) ScrollTrigger.refresh();
      });
    } else {
      initMarquee();
    }

    /* one console easter egg for the curious */
    if (window.console && console.log) {
      console.log('%c▲ TAN HERADHE RAT DJENDRA',
        'font:700 20px/1.4 Syne,sans-serif;color:#e2ff52');
      console.log('%cPress ~ or Ctrl+K anywhere on the page.',
        'font:12px/1.6 monospace;color:#8a8a8a');
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
