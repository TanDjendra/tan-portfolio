/* ═══════════════════════════════════════════════════════════════
   contour.js — INTERACTIVE TOPOGRAPHY ENGINE
   Animated marching-squares contour map over layered value noise.
   Zero dependencies. Exposes window.TOPO.
   ═══════════════════════════════════════════════════════════════ */
(function (global) {
  'use strict';

  /* ── 01. NOISE ───────────────────────────────────────────────
     Deterministic hash → bilinear value noise → fbm.
     Cheap enough to evaluate ~5k grid points every frame.        */

  function hash2(ix, iy) {
    var h = Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  }

  function vnoise(x, y) {
    var x0 = Math.floor(x), y0 = Math.floor(y);
    var fx = x - x0, fy = y - y0;
    var ux = fx * fx * (3 - 2 * fx);
    var uy = fy * fy * (3 - 2 * fy);
    var a = hash2(x0, y0),     b = hash2(x0 + 1, y0);
    var c = hash2(x0, y0 + 1), d = hash2(x0 + 1, y0 + 1);
    var top = a + (b - a) * ux;
    var bot = c + (d - c) * ux;
    return top + (bot - top) * uy;
  }

  /* 4-octave fbm with per-octave drift so the terrain never loops */
  function fbm(x, y, t) {
    var v = 0, amp = 0.5, f = 1;
    v += amp * vnoise(x * f + t * 0.045, y * f - t * 0.028);          amp *= 0.5; f *= 2.03;
    v += amp * vnoise(x * f - t * 0.075, y * f + t * 0.052);          amp *= 0.5; f *= 2.07;
    v += amp * vnoise(x * f + t * 0.115, y * f + t * 0.088);          amp *= 0.5; f *= 2.11;
    v += amp * vnoise(x * f - t * 0.160, y * f - t * 0.130);
    return v; /* ≈ 0..0.9375 */
  }

  /* ── 02. PALETTES ───────────────────────────────────────────
     Height-map ramps. Peaks read hottest, valleys sink away.     */

  var PALETTES = [
    {
      key: 'survey', name: 'SURVEY', accent: '#e2ff52',
      stops: [[38, 38, 38], [92, 92, 92], [178, 178, 178], [255, 255, 255], [226, 255, 82]],
      alpha: [0.36, 0.52, 0.70, 0.90, 1.00]
    },
    {
      key: 'nightvision', name: 'NIGHT VISION', accent: '#7cff9b',
      stops: [[8, 40, 20], [18, 92, 44], [46, 176, 84], [124, 255, 155], [223, 255, 232]],
      alpha: [0.30, 0.48, 0.68, 0.90, 1.00]
    },
    {
      key: 'cyberpunk', name: 'CYBERPUNK', accent: '#00e5ff',
      stops: [[14, 22, 58], [0, 76, 190], [0, 176, 240], [0, 229, 255], [255, 51, 0]],
      alpha: [0.30, 0.46, 0.66, 0.88, 1.00]
    },
    {
      key: 'ember', name: 'EMBER', accent: '#ff3300',
      stops: [[36, 12, 6], [110, 32, 4], [200, 58, 6], [255, 51, 0], [255, 208, 138]],
      alpha: [0.30, 0.46, 0.68, 0.90, 1.00]
    }
  ];

  function ramp(pal, t) {
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    var s = pal.stops, n = s.length - 1;
    var i = Math.min(n - 1, Math.floor(t * n));
    var f = t * n - i;
    var a = s[i], b = s[i + 1];
    var al = pal.alpha[i] + (pal.alpha[i + 1] - pal.alpha[i]) * f;
    return 'rgba(' +
      Math.round(a[0] + (b[0] - a[0]) * f) + ',' +
      Math.round(a[1] + (b[1] - a[1]) * f) + ',' +
      Math.round(a[2] + (b[2] - a[2]) * f) + ',' + al.toFixed(3) + ')';
  }

  /* ── 03. ENGINE ─────────────────────────────────────────────── */

  var TOPO = {
    palettes: PALETTES,
    ready: false
  };

  var cvs, ctx, W = 0, H = 0, dpr = 1;
  var cell = 26, cols = 0, rows = 0;
  var field = null;          /* Float32Array of (cols+1)*(rows+1) */
  var LEVELS = 20;
  var pal = PALETTES[0], palIndex = 0;
  var running = false, rafId = 0;
  var time = 0, lastT = 0;
  var scale = 0.0032;        /* world → noise space */

  /* interaction state */
  var mx = -9999, my = -9999, tmx = -9999, tmy = -9999;
  var mAmp = 0, mTargetAmp = 0;
  var pointerIn = false;
  var ripples = [];
  var summit = null;
  var audio = 0, audioSmooth = 0;
  var scrollBias = 0;        /* set by app.js — terrain drifts as you descend */
  var reduced = false;

  /* perf governor */
  var frameAcc = 0, frameCount = 0;

  /* peak labels */
  var peaks = [];
  var peakTick = 0;

  /* ── 04. SIZING ─────────────────────────────────────────────── */

  function resize() {
    var w = global.innerWidth;
    var h = global.innerHeight;
    dpr = Math.min(global.devicePixelRatio || 1, 1.75);

    W = w; H = h;
    cvs.width = Math.round(w * dpr);
    cvs.height = Math.round(h * dpr);
    cvs.style.width = w + 'px';
    cvs.style.height = h + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    cell = w < 700 ? 30 : w < 1200 ? 26 : 24;
    LEVELS = w < 700 ? 14 : 20;

    buildGrid();
  }

  function buildGrid() {
    cols = Math.ceil(W / cell) + 1;
    rows = Math.ceil(H / cell) + 1;
    field = new Float32Array((cols + 1) * (rows + 1));
  }

  /* ── 05. FIELD SAMPLING ─────────────────────────────────────── */

  function bumps(px, py) {
    var v = 0, i, dx, dy, d2, d;

    /* cursor hill — a soft dome that follows the pointer */
    if (mAmp > 0.001) {
      dx = px - mx; dy = py - my;
      d2 = dx * dx + dy * dy;
      v += mAmp * Math.exp(-d2 / 46000);
    }

    /* click shockwaves — travelling gaussian rings */
    for (i = 0; i < ripples.length; i++) {
      var r = ripples[i];
      dx = px - r.x; dy = py - r.y;
      d = Math.sqrt(dx * dx + dy * dy);
      var delta = d - r.front;
      if (delta > 300 || delta < -300) continue;
      v += r.amp * Math.exp(-(delta * delta) / 9000) * Math.cos(delta * 0.012);
    }

    /* summit command — a mountain grows out of the grid */
    if (summit) {
      dx = px - summit.x; dy = py - summit.y;
      d = Math.sqrt(dx * dx + dy * dy);
      var k = 1 - d / summit.r;
      if (k > 0) v += summit.amp * Math.pow(k, 1.7);
    }

    /* audio bed — the terrain breathes with the soundboard */
    if (audioSmooth > 0.01) {
      v += audioSmooth * 0.09 * Math.sin(px * 0.011 + time * 3.4) * Math.sin(py * 0.013 - time * 2.6);
    }

    return v;
  }

  function sampleField() {
    var i, j, idx = 0, px, py;
    var s = scale;
    var t = time;
    var amp = 1 + audioSmooth * 0.28;

    for (j = 0; j <= rows; j++) {
      py = j * cell;
      for (i = 0; i <= cols; i++) {
        px = i * cell;
        var n = fbm(px * s, (py + scrollBias) * s, t) * amp;
        field[idx++] = n + bumps(px, py);
      }
    }
  }

  /* ── 06. MARCHING SQUARES ───────────────────────────────────
     One Path2D per iso-level, stroked once — keeps draw calls
     to ~20/frame instead of thousands.                           */

  function contour() {
    var stride = cols + 1;
    var paths = new Array(LEVELS);
    var l;
    for (l = 0; l < LEVELS; l++) paths[l] = new Path2D();

    var lo = 0.10, hi = 0.92;
    var step = (hi - lo) / (LEVELS - 1);

    var i, j;
    for (j = 0; j < rows; j++) {
      var y0 = j * cell, y1 = y0 + cell;
      var rowA = j * stride, rowB = rowA + stride;

      for (i = 0; i < cols; i++) {
        var x0 = i * cell, x1 = x0 + cell;

        var v00 = field[rowA + i];       /* TL */
        var v10 = field[rowA + i + 1];   /* TR */
        var v11 = field[rowB + i + 1];   /* BR */
        var v01 = field[rowB + i];       /* BL */

        /* only visit levels that actually cross this cell */
        var mn = v00, mx2 = v00;
        if (v10 < mn) mn = v10; else if (v10 > mx2) mx2 = v10;
        if (v11 < mn) mn = v11; else if (v11 > mx2) mx2 = v11;
        if (v01 < mn) mn = v01; else if (v01 > mx2) mx2 = v01;

        var lStart = Math.ceil((mn - lo) / step);
        var lEnd = Math.floor((mx2 - lo) / step);
        if (lStart < 0) lStart = 0;
        if (lEnd > LEVELS - 1) lEnd = LEVELS - 1;

        for (l = lStart; l <= lEnd; l++) {
          var L = lo + l * step;
          var code = (v00 > L ? 1 : 0) | (v10 > L ? 2 : 0) | (v11 > L ? 4 : 0) | (v01 > L ? 8 : 0);
          if (code === 0 || code === 15) continue;

          var p = paths[l];
          /* edge intersections (linear interpolation) */
          var tT, tR, tB, tLf, ax, ay, bx, by;

          switch (code) {
            case 1: case 14:
              tT = (L - v00) / (v10 - v00); tLf = (L - v00) / (v01 - v00);
              ax = x0 + tT * cell; ay = y0; bx = x0; by = y0 + tLf * cell;
              p.moveTo(ax, ay); p.lineTo(bx, by); break;
            case 2: case 13:
              tT = (L - v00) / (v10 - v00); tR = (L - v10) / (v11 - v10);
              ax = x0 + tT * cell; ay = y0; bx = x1; by = y0 + tR * cell;
              p.moveTo(ax, ay); p.lineTo(bx, by); break;
            case 3: case 12:
              tLf = (L - v00) / (v01 - v00); tR = (L - v10) / (v11 - v10);
              p.moveTo(x0, y0 + tLf * cell); p.lineTo(x1, y0 + tR * cell); break;
            case 4: case 11:
              tR = (L - v10) / (v11 - v10); tB = (L - v01) / (v11 - v01);
              p.moveTo(x1, y0 + tR * cell); p.lineTo(x0 + tB * cell, y1); break;
            case 6: case 9:
              tT = (L - v00) / (v10 - v00); tB = (L - v01) / (v11 - v01);
              p.moveTo(x0 + tT * cell, y0); p.lineTo(x0 + tB * cell, y1); break;
            case 7: case 8:
              tLf = (L - v00) / (v01 - v00); tB = (L - v01) / (v11 - v01);
              p.moveTo(x0, y0 + tLf * cell); p.lineTo(x0 + tB * cell, y1); break;
            case 5: case 10: {
              /* saddle — disambiguate with the cell centre */
              var cen = (v00 + v10 + v11 + v01) * 0.25;
              tT = (L - v00) / (v10 - v00);
              tR = (L - v10) / (v11 - v10);
              tB = (L - v01) / (v11 - v01);
              tLf = (L - v00) / (v01 - v00);
              var pT = [x0 + tT * cell, y0], pR = [x1, y0 + tR * cell];
              var pB = [x0 + tB * cell, y1], pL = [x0, y0 + tLf * cell];
              if ((code === 5) === (cen > L)) {
                p.moveTo(pT[0], pT[1]); p.lineTo(pR[0], pR[1]);
                p.moveTo(pB[0], pB[1]); p.lineTo(pL[0], pL[1]);
              } else {
                p.moveTo(pT[0], pT[1]); p.lineTo(pL[0], pL[1]);
                p.moveTo(pB[0], pB[1]); p.lineTo(pR[0], pR[1]);
              }
              break;
            }
          }
        }
      }
    }
    return paths;
  }

  /* ── 07. DECORATION ─────────────────────────────────────────── */

  function drawGraticule() {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.030)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    var g = 132, x, y;
    for (x = 0; x <= W; x += g) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, H); }
    for (y = 0; y <= H; y += g) { ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); }
    ctx.stroke();
    ctx.restore();
  }

  /* Find a handful of local maxima and label them like a real map */
  function findPeaks() {
    var stride = cols + 1;
    var found = [];
    var stepI = 3, stepJ = 3;
    for (var j = stepJ; j < rows - stepJ; j += stepJ) {
      for (var i = stepI; i < cols - stepI; i += stepI) {
        var v = field[j * stride + i];
        if (v < 0.78) continue;
        var isMax = true;
        for (var dj = -stepJ; dj <= stepJ && isMax; dj += stepJ) {
          for (var di = -stepI; di <= stepI; di += stepI) {
            if (!di && !dj) continue;
            if (field[(j + dj) * stride + (i + di)] > v) { isMax = false; break; }
          }
        }
        if (isMax) found.push({ x: i * cell, y: j * cell, v: v });
      }
    }
    found.sort(function (a, b) { return b.v - a.v; });
    return found.slice(0, 4);
  }

  function drawPeaks() {
    if (!peaks.length) return;
    ctx.save();
    ctx.font = '9px "JetBrains Mono", ui-monospace, monospace';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = ramp(pal, 0.96);
    for (var i = 0; i < peaks.length; i++) {
      var p = peaks[i];
      if (p.fade < 0.03) continue;
      ctx.globalAlpha = p.fade;
      ctx.fillText('▲', p.dx - 4, p.dy);
      ctx.globalAlpha = p.fade * 0.7;
      ctx.fillText(Math.round(1200 + p.v * 1900).toLocaleString('en-US') + ' M', p.dx + 10, p.dy + 1);
    }
    ctx.restore();
  }

  function syncPeaks() {
    var fresh = findPeaks();
    /* match each existing label to the nearest new peak so they glide */
    var used = [];
    for (var i = 0; i < peaks.length; i++) {
      var best = -1, bd = 1e9;
      for (var k = 0; k < fresh.length; k++) {
        if (used.indexOf(k) > -1) continue;
        var dx = fresh[k].x - peaks[i].x, dy = fresh[k].y - peaks[i].y;
        var d = dx * dx + dy * dy;
        if (d < bd) { bd = d; best = k; }
      }
      if (best > -1 && bd < 260000) {
        used.push(best);
        peaks[i].x = fresh[best].x; peaks[i].y = fresh[best].y; peaks[i].v = fresh[best].v;
        peaks[i].alive = true;
      } else {
        peaks[i].alive = false;
      }
    }
    peaks = peaks.filter(function (p) { return p.alive || p.fade > 0.02; });
    for (var k2 = 0; k2 < fresh.length; k2++) {
      if (used.indexOf(k2) > -1) continue;
      if (peaks.length >= 4) break;
      peaks.push({ x: fresh[k2].x, y: fresh[k2].y, dx: fresh[k2].x, dy: fresh[k2].y, v: fresh[k2].v, fade: 0, alive: true });
    }
  }

  /* ── 08. RENDER LOOP ────────────────────────────────────────── */

  function render(now) {
    rafId = global.requestAnimationFrame(render);
    if (!lastT) lastT = now;
    var dt = Math.min((now - lastT) / 1000, 0.05);
    lastT = now;

    /* perf governor — coarsen the grid if we fall behind */
    frameAcc += dt; frameCount++;
    if (frameCount >= 90) {
      var avg = frameAcc / frameCount;
      if (avg > 0.026 && cell < 40) { cell += 4; buildGrid(); }
      frameAcc = 0; frameCount = 0;
    }

    time += dt * (reduced ? 0.15 : 1);

    /* smooth pointer + amplitude */
    mx += (tmx - mx) * Math.min(1, dt * 7);
    my += (tmy - my) * Math.min(1, dt * 7);
    mTargetAmp = pointerIn ? 0.30 : 0;
    mAmp += (mTargetAmp - mAmp) * Math.min(1, dt * 4.5);

    audioSmooth += (audio - audioSmooth) * Math.min(1, dt * 9);
    audio *= 0.94;

    /* advance ripples */
    for (var i = ripples.length - 1; i >= 0; i--) {
      var r = ripples[i];
      r.age += dt;
      r.front = r.age * 330;
      r.amp = r.amp0 * Math.exp(-r.age * 1.15);
      if (r.age > 3.4 || r.amp < 0.004) ripples.splice(i, 1);
    }

    /* summit lifecycle: rise → hold → settle */
    if (summit) {
      summit.age += dt;
      if (summit.age < 1.4) summit.amp = summit.max * easeOut(summit.age / 1.4);
      else if (summit.age < 6) summit.amp = summit.max;
      else summit.amp = summit.max * Math.max(0, 1 - (summit.age - 6) / 2.6);
      if (summit.age > 8.8) summit = null;
    }

    sampleField();

    ctx.clearRect(0, 0, W, H);
    drawGraticule();

    var paths = contour();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (var l = 0; l < LEVELS; l++) {
      var t = l / (LEVELS - 1);
      var index = (l % 5 === 0);              /* index contour */
      ctx.strokeStyle = ramp(pal, t);
      ctx.lineWidth = index ? 1.35 : 0.7;
      ctx.stroke(paths[l]);
    }

    /* peak labels, refreshed sparingly */
    peakTick += dt;
    if (peakTick > 0.5) { peakTick = 0; syncPeaks(); }
    for (var p = 0; p < peaks.length; p++) {
      var pk = peaks[p];
      pk.dx += (pk.x - pk.dx) * Math.min(1, dt * 3);
      pk.dy += (pk.y - pk.dy) * Math.min(1, dt * 3);
      pk.fade += ((pk.alive ? 1 : 0) - pk.fade) * Math.min(1, dt * 3);
    }
    drawPeaks();
  }

  function easeOut(x) { return 1 - Math.pow(1 - Math.min(1, x), 3); }

  /* ── 09. INPUT ──────────────────────────────────────────────── */

  function onMove(e) {
    var p = e.touches ? e.touches[0] : e;
    tmx = p.clientX; tmy = p.clientY;
    if (!pointerIn) { mx = tmx; my = tmy; }
    pointerIn = true;
  }

  function onLeave() { pointerIn = false; }

  function onDown(e) {
    var p = e.touches ? e.touches[0] : e;
    TOPO.pulse(p.clientX, p.clientY, 0.55);
  }

  /* ── 10. PUBLIC API ─────────────────────────────────────────── */

  TOPO.init = function (canvas) {
    cvs = typeof canvas === 'string' ? document.querySelector(canvas) : canvas;
    if (!cvs || TOPO.ready) return TOPO;
    ctx = cvs.getContext('2d', { alpha: true });
    if (!ctx) return TOPO;

    reduced = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;

    resize();
    var rt;
    global.addEventListener('resize', function () {
      clearTimeout(rt);
      rt = setTimeout(resize, 160);
    });

    global.addEventListener('mousemove', onMove, { passive: true });
    global.addEventListener('touchmove', onMove, { passive: true });
    global.addEventListener('mousedown', onDown, { passive: true });
    global.addEventListener('touchstart', onDown, { passive: true });
    document.addEventListener('mouseleave', onLeave);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) TOPO.stop(); else TOPO.start();
    });

    TOPO.ready = true;
    TOPO.start();
    return TOPO;
  };

  TOPO.start = function () {
    if (running || !TOPO.ready) return;
    running = true; lastT = 0;
    rafId = global.requestAnimationFrame(render);
  };

  TOPO.stop = function () {
    running = false;
    global.cancelAnimationFrame(rafId);
  };

  /** Displacement ring at a screen position. */
  TOPO.pulse = function (x, y, strength) {
    if (ripples.length > 7) ripples.shift();
    var a = strength == null ? 0.4 : strength;
    ripples.push({ x: x, y: y, age: 0, front: 0, amp: a, amp0: a });
    return TOPO;
  };

  /** Grow a mountain. Called by the `summit` CLI command. */
  TOPO.summit = function (x, y) {
    summit = {
      x: x == null ? W * 0.5 : x,
      y: y == null ? H * 0.52 : y,
      r: Math.max(W, H) * 0.46,
      age: 0, amp: 0, max: 0.62
    };
    TOPO.pulse(summit.x, summit.y, 0.5);
    return TOPO;
  };

  /** 0..1 amplitude from the soundboard analyser. */
  TOPO.setAudio = function (v) {
    audio = Math.max(audio, Math.max(0, Math.min(1, v)));
    return TOPO;
  };

  /** app.js feeds scroll offset so terrain drifts as you descend. */
  TOPO.setScroll = function (px) { scrollBias = px * 0.35; return TOPO; };

  TOPO.setPalette = function (which) {
    var i = typeof which === 'number'
      ? which
      : PALETTES.findIndex(function (p) { return p.key === String(which).toLowerCase(); });
    if (i < 0 || i >= PALETTES.length) return null;
    palIndex = i; pal = PALETTES[i];
    document.documentElement.setAttribute('data-palette', pal.key);
    return pal;
  };

  TOPO.nextPalette = function () {
    return TOPO.setPalette((palIndex + 1) % PALETTES.length);
  };

  TOPO.current = function () { return pal; };

  TOPO.paletteKeys = function () {
    return PALETTES.map(function (p) { return p.key; });
  };

  global.TOPO = TOPO;
})(window);
