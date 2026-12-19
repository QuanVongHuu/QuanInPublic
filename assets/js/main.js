// ── Theme switch: light (default) / dark / auto (follows the device) ──
(function () {
  var root = document.documentElement;
  var mq = window.matchMedia('(prefers-color-scheme: dark)');
  var buttons = document.querySelectorAll('[data-theme-option]');

  var fadeTimer;
  function apply(pref, animate) {
    var theme = pref === 'dark' || (pref === 'auto' && mq.matches) ? 'dark' : 'light';
    if (animate && theme !== root.getAttribute('data-theme')) {
      root.classList.add('theme-changing');
      clearTimeout(fadeTimer);
      fadeTimer = setTimeout(function () { root.classList.remove('theme-changing'); }, 400);
    }
    root.setAttribute('data-theme-pref', pref);
    root.setAttribute('data-theme', theme);
    buttons.forEach(function (b) {
      b.setAttribute('aria-checked', String(b.getAttribute('data-theme-option') === pref));
    });
  }

  function choose(pref) {
    try { localStorage.setItem('theme', pref); } catch (e) {}
    apply(pref, true);
  }

  buttons.forEach(function (b) {
    b.addEventListener('click', function () { choose(b.getAttribute('data-theme-option')); });
  });

  // Drag the thumb across the segments; on release it snaps to the nearest one
  var sw = document.querySelector('.theme-switch');
  if (sw) {
    var thumb = sw.querySelector('.theme-switch__thumb');
    var opts = Array.prototype.map.call(buttons, function (b) { return b.getAttribute('data-theme-option'); });
    var drag = null;

    sw.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return;
      drag = { id: e.pointerId, x: e.clientX, start: opts.indexOf(root.getAttribute('data-theme-pref')), w: buttons[0].offsetWidth, on: false, i: 0 };
    });

    sw.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = e.clientX - drag.x;
      if (!drag.on) {
        if (Math.abs(dx) < 4) return;
        drag.on = true;
        sw.setPointerCapture(e.pointerId);
        sw.classList.add('is-dragging');
      }
      var max = (opts.length - 1) * drag.w;
      var pos = Math.max(0, Math.min(max, drag.start * drag.w + dx));
      thumb.style.transform = 'translateX(' + pos + 'px)';
      drag.i = Math.round(pos / drag.w);
      buttons.forEach(function (b, i) { b.classList.toggle('is-over', i === drag.i); });
    });

    function end() {
      if (!drag) return;
      if (drag.on) {
        sw.classList.remove('is-dragging');
        buttons.forEach(function (b) { b.classList.remove('is-over'); });
        thumb.style.transform = '';
        choose(opts[drag.i]);
      }
      drag = null;
    }
    sw.addEventListener('pointerup', end);
    sw.addEventListener('pointercancel', end);
  }

  mq.addEventListener('change', function () {
    if (root.getAttribute('data-theme-pref') === 'auto') apply('auto', true);
  });

  apply(root.getAttribute('data-theme-pref') || 'light', false);
})();

// ── Galaxy: a starfield behind the page in dark theme. Switching to dark sparks
//    little stars out of the switch, and the sky lights up outward from there. ──
(function () {
  var canvas = document.querySelector('.galaxy');
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext('2d');
  // sparks get their own canvas above the header, so they show around the switch
  var fx = document.createElement('canvas');
  fx.className = 'galaxy galaxy--fx';
  fx.setAttribute('aria-hidden', 'true');
  document.body.appendChild(fx);
  var fctx = fx.getContext('2d');
  var root = document.documentElement;
  var still = window.matchMedia('(prefers-reduced-motion: reduce)');
  var W = 0, H = 0, dpr = 1;
  var sparks = [], shooter = null, nextShooter = 0;
  var reveal = { x: 0, y: 0, t: -1e9 }; // where and when the sky started lighting up
  var raf = 0;

  function rand(a, b) { return a + Math.random() * (b - a); }

  // The sky is endless and random: it is cut into screen-high bands, each made from its own seed,
  // so scrolling travels to new parts of the sky (and scrolling back finds the same ones).
  // A new sky every visit.
  var SEED = (Math.random() * 1e9) | 0;
  function rng(a) { // mulberry32
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  var bands = new Map();
  function band(kind, i, make) {
    var key = kind + i;
    if (!bands.has(key)) {
      if (bands.size > 80) bands.clear();
      var r = rng(SEED ^ Math.imul(i + 7919, 2654435761) ^ (kind.charCodeAt(0) * 40503));
      bands.set(key, make(function (a, b) { return a + r() * (b - a); }, i));
    }
    return bands.get(key);
  }
  // Each layer moves slower than the page; far things slowest, so the sky has depth
  function visible(drift, scroll, pad, fn) {
    var off = scroll * drift, first = Math.floor((off - pad) / H), last = Math.floor((off + H + pad) / H);
    for (var i = first; i <= last; i++) fn(i, i * H - off);
  }

  // Three depths of stars: far ones tiny and slow, near ones brighter and faster
  var LAYERS = [
    { share: .62, r: [.35, .8],  a: [.25, .6],  drift: .25 },
    { share: .30, r: [.6, 1.15], a: [.45, .85], drift: .35 },
    { share: .08, r: [1, 1.7],   a: [.7, 1],    drift: .5 }
  ];
  var TINTS = ['255,255,255', '255,255,255', '255,255,255', '200,215,255', '170,195,255', '255,236,210', '255,214,190'];
  var HUES = ['120,110,220', '160,90,200', '90,140,230', '230,170,200', '200,190,255', '80,90,180', '190,120,210'];
  var BLOOM_DRIFT = .2, BLOOM_RES = .5, BLOOM_PAD = 320;

  function starBand(L) {
    return function (R) {
      var list = [], n = Math.round(W * H / 2600 * L.share);
      for (var k = 0; k < n; k++) list.push({
        x: R(0, W), y: R(0, H), r: R(L.r[0], L.r[1]), a: R(L.a[0], L.a[1]),
        tint: TINTS[(R(0, TINTS.length)) | 0], sp: R(.4, 1.8), ph: R(0, 6.28),
        glint: L.drift > .3 && R(0, 1) < .12 // these flare now and then
      });
      return list;
    };
  }

  // A band of nebula: 0–3 blooms scattered anywhere, each a few soft clouds wrapped in star dust.
  // Painted once at half size (it is all blur anyway), with room above and below so blooms cross bands without seams.
  function bloomBand(R) {
    var c = document.createElement('canvas');
    c.width = Math.ceil(W * BLOOM_RES); c.height = Math.ceil((H + BLOOM_PAD * 2) * BLOOM_RES);
    var g = c.getContext('2d');
    g.scale(BLOOM_RES, BLOOM_RES);
    var dust = [], n = Math.floor(R(0, 3.6));
    for (var b = 0; b < n; b++) {
      var bx = R(-.1, 1.1) * W, by = R(0, H) + BLOOM_PAD, size = R(90, 260), ang = R(0, 3.14);
      var hue = HUES[(R(0, HUES.length)) | 0], hue2 = HUES[(R(0, HUES.length)) | 0];
      for (var k = 0, m = 3 + Math.floor(R(0, 5)); k < m; k++) {
        var t = R(-1, 1) * size * 1.4, o = R(-1, 1) * size * .35;
        var x = bx + Math.cos(ang) * t - Math.sin(ang) * o, y = by + Math.sin(ang) * t + Math.cos(ang) * o;
        var rad = R(.4, 1) * size, grd = g.createRadialGradient(x, y, 0, x, y, rad);
        grd.addColorStop(0, 'rgba(' + (k % 2 ? hue : hue2) + ',' + R(.05, .12) + ')');
        grd.addColorStop(1, 'rgba(' + (k % 2 ? hue : hue2) + ',0)');
        g.fillStyle = grd; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
      // dust gathers along the bloom
      for (var d = 0, dn = size * 2.2; d < dn; d++) {
        var tt = R(-1.3, 1.3) * size * 1.4, oo = (R(0, 1) + R(0, 1) + R(0, 1) - 1.5) * size * .45;
        dust.push({ x: bx + Math.cos(ang) * tt - Math.sin(ang) * oo, y: by - BLOOM_PAD + Math.sin(ang) * tt + Math.cos(ang) * oo, s: R(.3, .9), a: R(.08, .45) });
      }
    }
    return { canvas: n ? c : null, dust: dust };
  }

  // ── Easter eggs ──
  // A black hole, very far away: now and then a band of sky holds one, out in the side margins.
  // Drawn once: lensed halo, the back of the disk, the shadow, the photon ring, then the front of the disk.
  var HOLE_DRIFT = .12, hole = null;
  function holeSprite() {
    var r = 9, S = r * 9, c = document.createElement('canvas');
    c.width = c.height = S * 2;
    var g = c.getContext('2d');
    g.scale(2, 2); g.translate(S / 2, S / 2);
    var glow = g.createRadialGradient(0, 0, r, 0, 0, r * 4.2);
    glow.addColorStop(0, 'rgba(255,190,120,.22)'); glow.addColorStop(1, 'rgba(255,190,120,0)');
    g.fillStyle = glow; g.fillRect(-S / 2, -S / 2, S, S);
    // the far side of the disk, bent up and over the hole by its gravity
    g.strokeStyle = 'rgba(255,214,160,.55)'; g.lineWidth = r * .45;
    g.beginPath(); g.arc(0, 0, r * 1.45, 0, 6.29); g.stroke();
    function disk(from, to) {
      g.save(); g.scale(1, .22);
      var d = g.createRadialGradient(0, 0, r * 1.2, 0, 0, r * 3.8);
      d.addColorStop(0, 'rgba(255,236,200,.95)'); d.addColorStop(.35, 'rgba(255,170,90,.7)'); d.addColorStop(1, 'rgba(200,90,40,0)');
      g.fillStyle = d; g.beginPath(); g.moveTo(0, 0); g.ellipse(0, 0, r * 3.8, r * 3.8, 0, from, to); g.closePath(); g.fill();
      g.restore();
    }
    disk(Math.PI, Math.PI * 2);
    g.fillStyle = '#000'; g.beginPath(); g.arc(0, 0, r, 0, 6.29); g.fill();
    g.strokeStyle = 'rgba(255,240,215,.9)'; g.lineWidth = .7;
    g.beginPath(); g.arc(0, 0, r * 1.06, 0, 6.29); g.stroke();
    disk(0, Math.PI);
    return { canvas: c, size: S };
  }
  function holeBand(R) {
    if (R(0, 1) > .3) return null;
    var margin = (W - 728) / 2, x; // keep clear of the text column when there is room
    if (margin > 110) x = R(0, 1) < .5 ? R(40, margin - 50) : W - R(40, margin - 50);
    else x = R(40, W - 40);
    return { x: x, y: R(60, H - 60), scale: R(.7, 1.15), tilt: R(-.35, .35) };
  }

  // Visitors that cross the sky now and then: a ring ship spinning as it goes, or an astronaut tumbling by
  var visitor = null, nextVisitor = 0;
  function spawnVisitor(now) {
    var kind = Math.random() < .5 ? 'ship' : 'astronaut', left = Math.random() < .5;
    var v = kind === 'ship' ? rand(.025, .04) : rand(.012, .02);
    visitor = {
      kind: kind, born: now, scroll0: window.scrollY,
      x0: left ? -60 : W + 60, y0: rand(H * .1, H * .8),
      vx: left ? v : -v, vy: rand(-.006, .006), life: (W + 120) / v,
      rot: rand(0, 6.28), spin: rand(-.0004, .0004), tilt: rand(-.4, .4), scale: rand(.8, 1.2)
    };
  }
  function drawShip(c, now, p) {
    var R = 17, spin = now / 1000; // one full turn every ~6 seconds
    c.rotate(p.tilt);
    // faint glow from the drive, trailing behind
    var dir = p.vx > 0 ? -1 : 1, eg = c.createRadialGradient(dir * 7, 0, 0, dir * 7, 0, 14);
    eg.addColorStop(0, 'rgba(150,190,255,.45)'); eg.addColorStop(1, 'rgba(150,190,255,0)');
    c.fillStyle = eg; c.fillRect(dir * 7 - 14, -14, 28, 28);
    c.save(); c.scale(1, .42);
    c.strokeStyle = 'rgba(190,198,215,.55)'; c.lineWidth = 1.2;
    c.beginPath(); c.arc(0, 0, R, 0, 6.29); c.stroke();
    for (var k = 0; k < 12; k++) {
      var a = spin + k * Math.PI / 6, x = Math.cos(a) * R, y = Math.sin(a) * R;
      var lit = .45 + .45 * (Math.sin(a) + 1) / 2; // the near side catches more light
      if (k % 3 === 0) { c.beginPath(); c.moveTo(0, 0); c.lineTo(x, y); c.stroke(); }
      c.save(); c.translate(x, y); c.rotate(a);
      c.fillStyle = 'rgba(225,228,235,' + lit + ')'; c.fillRect(-2, -3.2, 4, 6.4);
      c.restore();
    }
    c.restore();
    c.fillStyle = 'rgba(235,238,245,.9)'; c.beginPath(); c.arc(0, 0, 2.6, 0, 6.29); c.fill();
    if ((now / 900 | 0) % 2) { c.fillStyle = 'rgba(255,90,80,.9)'; c.beginPath(); c.arc(0, -2.8, .9, 0, 6.29); c.fill(); }
  }
  function drawAstronaut(c, now, p) {
    c.rotate(p.rot + p.spin * (now - p.born));
    c.fillStyle = 'rgba(170,175,185,.95)'; c.fillRect(-5.5, -4, 11, 9);                   // backpack
    c.fillStyle = 'rgba(240,242,246,.97)';
    c.fillRect(-4.5, -3, 9, 9);                                                           // suit
    c.save(); c.translate(-5, -1); c.rotate(.6); c.fillRect(-1.6, 0, 3.2, 6.5); c.restore();   // arms, floating loose
    c.save(); c.translate(5, -1); c.rotate(-1.1); c.fillRect(-1.6, 0, 3.2, 6.5); c.restore();
    c.fillRect(-4.2, 5.5, 3.6, 6.5);                                                      // legs
    c.save(); c.translate(1.5, 5.5); c.rotate(-.3); c.fillRect(0, 0, 3.6, 6.5); c.restore();
    c.beginPath(); c.arc(0, -7, 5, 0, 6.29); c.fill();                                    // helmet
    var vg = c.createLinearGradient(-2, -9, 3, -5);
    vg.addColorStop(0, 'rgb(255,215,130)'); vg.addColorStop(1, 'rgb(150,90,40)');
    c.fillStyle = vg; c.beginPath(); c.ellipse(.8, -7, 3.4, 2.6, 0, 0, 6.29); c.fill();  // gold visor
    c.fillStyle = 'rgba(255,255,255,.8)'; c.beginPath(); c.arc(-.6, -8.2, .8, 0, 6.29); c.fill();
  }

  function build() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = fx.width = W * dpr; canvas.height = fx.height = H * dpr;
    bands.clear();
    visitor = null;
  }

  // A four-pointed glint for sparks and the brightest stars
  function glint(c, x, y, size, a, rgb) {
    c.strokeStyle = 'rgba(' + rgb + ',' + a + ')';
    c.lineWidth = .8;
    c.beginPath();
    c.moveTo(x - size, y); c.lineTo(x + size, y);
    c.moveTo(x, y - size); c.lineTo(x, y + size);
    c.stroke();
  }

  function sparkle(x, y) {
    for (var i = 0; i < 36; i++) {
      var ang = Math.random() * 6.28, v = rand(.04, .32);
      sparks.push({ x: x, y: y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v + .04, born: -1, life: rand(700, 1500), size: rand(1.5, 4), tint: TINTS[(Math.random() * TINTS.length) | 0] });
    }
  }

  function frame(now) {
    raf = 0;
    fctx.setTransform(1, 0, 0, 1, 0, 0);
    fctx.clearRect(0, 0, fx.width, fx.height);
    if (root.getAttribute('data-theme') !== 'dark') { ctx.clearRect(0, 0, canvas.width, canvas.height); sparks = []; return; }
    var moving = !still.matches;
    var since = now - reveal.t;
    var scroll = window.scrollY;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // blooms and their dust, fading in when the sky lights up
    ctx.globalAlpha = Math.min(1, Math.max(0, since / 1400));
    ctx.fillStyle = 'rgb(230,230,255)';
    visible(BLOOM_DRIFT, scroll, BLOOM_PAD, function (i, top) {
      var b = band('b', i, bloomBand);
      if (b.canvas) ctx.drawImage(b.canvas, 0, top - BLOOM_PAD, W, H + BLOOM_PAD * 2);
      var fade = ctx.globalAlpha;
      for (var k = 0; k < b.dust.length; k++) {
        var d = b.dust[k], y = top + d.y;
        if (y < -2 || y > H + 2) continue;
        ctx.globalAlpha = fade * d.a;
        ctx.fillRect(d.x, y, d.s, d.s);
      }
      ctx.globalAlpha = fade;
    });
    // the far-away black hole, slowest of all, breathing faintly
    if (!hole) hole = holeSprite();
    var holeFade = ctx.globalAlpha;
    visible(HOLE_DRIFT, scroll, hole.size, function (i, top) {
      var h = band('h', i, holeBand);
      if (!h) return;
      var s = hole.size * h.scale;
      ctx.save();
      ctx.globalAlpha = holeFade * (moving ? .8 + .2 * Math.sin(now / 2200 + h.x) : .9);
      ctx.translate(h.x, top + h.y); ctx.rotate(h.tilt);
      ctx.drawImage(hole.canvas, -s / 2, -s / 2, s, s);
      ctx.restore();
    });
    ctx.globalAlpha = 1;

    var maxD = Math.hypot(W, H);
    LAYERS.forEach(function (L, li) {
      visible(L.drift, scroll, 0, function (i, top) {
        var list = band('s' + li + '_', i, starBand(L));
        for (var k = 0; k < list.length; k++) {
          var s = list[k], y = top + s.y;
          if (y < -10 || y > H + 10) continue;
          // the sky lights up in a wave spreading from where the switch was pressed
          var at = Math.hypot(s.x - reveal.x, y - reveal.y) / maxD * 1100;
          var on = Math.min(1, Math.max(0, (since - at) / 350));
          if (!on) continue;
          var tw = moving ? .55 + .45 * Math.sin(now / 1000 * s.sp + s.ph) : .8;
          // a star switching on flares briefly
          var flare = on < 1 ? (1 - on) * 2.2 : 0;
          ctx.fillStyle = 'rgba(' + s.tint + ',' + Math.min(1, s.a * tw * on + flare * .4) + ')';
          ctx.beginPath(); ctx.arc(s.x, y, s.r + flare, 0, 6.28); ctx.fill();
          if (s.glint) {
            var peak = moving ? Math.pow(Math.max(0, Math.sin(now / 1000 * s.sp * .6 + s.ph)), 12) : 0;
            if (peak > .05) glint(ctx, s.x, y, s.r * 2 + 5 * peak, peak * .8, s.tint);
          }
        }
      });
    });

    if (moving) {
      // a visitor crossing: the first one soon after the sky lights up, then rarely
      if (!visitor && since > 3000 && now > nextVisitor) {
        if (nextVisitor) spawnVisitor(now);
        nextVisitor = now + (nextVisitor ? rand(35000, 75000) : rand(6000, 12000));
      }
      if (visitor) {
        var va = now - visitor.born;
        if (va > visitor.life) visitor = null;
        else {
          var vx = visitor.x0 + visitor.vx * va;
          var vy = visitor.y0 + visitor.vy * va - (scroll - visitor.scroll0) * .3;
          ctx.save();
          ctx.globalAlpha = Math.min(1, va / 1500, (visitor.life - va) / 1500) * .85;
          ctx.translate(vx, vy); ctx.scale(visitor.scale, visitor.scale);
          (visitor.kind === 'ship' ? drawShip : drawAstronaut)(ctx, now, visitor);
          ctx.restore();
        }
      }

      // shooting star now and then
      if (!shooter && now > nextShooter) {
        if (nextShooter) shooter = { x: rand(W * .2, W * 1.1), y: rand(-20, H * .35), born: now, ang: rand(2.4, 2.8), v: rand(.7, 1.1) };
        nextShooter = now + rand(7000, 16000);
      }
      if (shooter) {
        var st = now - shooter.born, life = 900;
        if (st > life) shooter = null;
        else {
          var hx = shooter.x + Math.cos(shooter.ang) * shooter.v * st, hy = shooter.y + Math.sin(shooter.ang) * shooter.v * st;
          var tail = 140, fade = Math.sin(st / life * Math.PI);
          var grd = ctx.createLinearGradient(hx, hy, hx - Math.cos(shooter.ang) * tail, hy - Math.sin(shooter.ang) * tail);
          grd.addColorStop(0, 'rgba(255,255,255,' + .9 * fade + ')');
          grd.addColorStop(1, 'rgba(180,200,255,0)');
          ctx.strokeStyle = grd; ctx.lineWidth = 1.3; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx - Math.cos(shooter.ang) * tail, hy - Math.sin(shooter.ang) * tail); ctx.stroke();
        }
      }

      // sparks from the switch
      fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      sparks = sparks.filter(function (p) {
        if (p.born < 0) p.born = now; // start on the frame clock
        var age = now - p.born;
        if (age > p.life) return false;
        var k = age / p.life;
        var x = p.x + p.vx * age, y = p.y + p.vy * age + .00004 * age * age;
        var a = (1 - k) * (.6 + .4 * Math.sin(age / 40));
        glint(fctx, x, y, p.size * (1 - k * .5), a, p.tint);
        fctx.fillStyle = 'rgba(' + p.tint + ',' + a + ')';
        fctx.beginPath(); fctx.arc(x, y, .9, 0, 6.28); fctx.fill();
        return true;
      });
    }

    if (moving && !document.hidden) raf = requestAnimationFrame(frame);
  }

  function start() { if (!raf) raf = requestAnimationFrame(frame); }

  build();
  var last = root.getAttribute('data-theme');
  new MutationObserver(function () {
    var now = root.getAttribute('data-theme');
    if (now === last) return;
    last = now;
    if (now === 'dark') {
      // light the sky from the switch that was pressed
      var btn = document.querySelector('[data-theme-option][aria-checked="true"]');
      var r = btn ? btn.getBoundingClientRect() : { left: W - 60, top: 20, width: 0, height: 0 };
      reveal = { x: r.left + r.width / 2, y: r.top + r.height / 2, t: performance.now() };
      if (!still.matches) sparkle(reveal.x, reveal.y);
      else reveal.t = -1e9;
    }
    start();
  }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });

  var resizeTimer;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () { build(); start(); }, 150);
  });
  // with motion off the sky is drawn once, so redraw it as the page scrolls
  window.addEventListener('scroll', function () { if (still.matches) start(); }, { passive: true });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) start(); });
  still.addEventListener('change', start);
  start();
})();

// ── Light theme: a contour map, like mountains seen from above, in the side margins.
//    Endless and random like the galaxy; it moves only as you scroll. Switching to light drops
//    ripples from the switch and the map draws itself outward from there. ──
(function () {
  var canvas = document.querySelector('.terrain');
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext('2d');
  var fx = document.createElement('canvas');
  fx.className = 'ripples';
  fx.setAttribute('aria-hidden', 'true');
  document.body.appendChild(fx);
  var fctx = fx.getContext('2d');
  var root = document.documentElement;
  var still = window.matchMedia('(prefers-reduced-motion: reduce)');
  var W = 0, H = 0, dpr = 1, raf = 0;
  var DRIFT = .4, BAND = 480, STEP = 8, SCALE = 1 / 430, LEVEL = .045, COLUMN = 360;
  var reveal = { x: 0, y: 0, t: -1e9 };
  var SEED = (Math.random() * 1e9) | 0; // a new land every visit

  // smooth random height: value noise in a few octaves
  function hash(x, y) {
    var h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + SEED) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function noise(x, y) {
    var xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi;
    u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    var a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function height(x, y) {
    var h = 0, amp = .5, f = SCALE;
    for (var o = 0; o < 4; o++) { h += amp * noise(x * f + o * 17.3, y * f - o * 9.1); amp *= .5; f *= 2.03; }
    return h;
  }

  // Trace the contour lines of one band of land (marching squares), only where the margins are
  var bands = new Map();
  function band(i) {
    if (bands.has(i)) return bands.get(i);
    if (bands.size > 40) bands.clear();
    var lines = [], index = [], y0 = i * BAND, rows = BAND / STEP;
    var edge = Math.floor((W / 2 - COLUMN) / STEP) + 1; // columns per margin
    if (edge > 0) {
      var cols = Math.ceil(W / STEP), xs = [], heights = {};
      // heights down one grid line; each point is shared by four squares, so work it out once
      function column(cx) {
        if (!heights[cx]) { var h = heights[cx] = []; for (var r = 0; r <= rows; r++) h.push(height(cx * STEP, y0 + r * STEP)); }
        return heights[cx];
      }
      for (var cx = 0; cx < cols; cx++) if (cx < edge || cx >= cols - edge) xs.push(cx);
      xs.forEach(function (cx) {
        var x = cx * STEP, left = column(cx), right = column(cx + 1);
        for (var r = 0; r < rows; r++) {
          var y = y0 + r * STEP;
          var a = left[r], b = right[r], c = right[r + 1], d = left[r + 1];
          var lo = Math.min(a, b, c, d), hi = Math.max(a, b, c, d);
          for (var k = Math.floor(lo / LEVEL) + 1; k * LEVEL <= hi; k++) {
            var t = k * LEVEL, pts = [];
            function cut(p, q, x1, y1, x2, y2) {
              if ((p >= t) !== (q >= t)) { var f = (t - p) / (q - p); pts.push(x1 + (x2 - x1) * f, y1 + (y2 - y1) * f - y0); }
            }
            cut(a, b, x, y, x + STEP, y);
            cut(b, c, x + STEP, y, x + STEP, y + STEP);
            cut(d, c, x, y + STEP, x + STEP, y + STEP);
            cut(a, d, x, y, x, y + STEP);
            var out = k % 5 === 0 ? index : lines; // every fifth line a little stronger, like a real map
            for (var p = 0; p + 3 < pts.length; p += 4) out.push(pts[p], pts[p + 1], pts[p + 2], pts[p + 3]);
          }
        }
      });
    }
    var b2 = { lines: lines, index: index };
    bands.set(i, b2);
    return b2;
  }

  function stroke(list, top) {
    for (var k = 0; k < list.length; k += 4) { ctx.moveTo(list[k], list[k + 1] + top); ctx.lineTo(list[k + 2], list[k + 3] + top); }
  }

  function frame(now) {
    raf = 0;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fctx.clearRect(0, 0, W, H);
    if (root.getAttribute('data-theme') === 'dark') return;
    var off = window.scrollY * DRIFT, first = Math.floor(off / BAND), last = Math.floor((off + H) / BAND);
    [['lines', 'rgba(29,29,31,.13)', 1], ['index', 'rgba(29,29,31,.20)', 1]].forEach(function (s) {
      ctx.strokeStyle = s[1]; ctx.lineWidth = s[2];
      ctx.beginPath();
      for (var i = first; i <= last; i++) stroke(band(i)[s[0]], i * BAND - off);
      ctx.stroke();
    });

    if (reveal.t === null) reveal.t = now;
    var since = now - reveal.t;
    if (since < 1300) {
      // the map draws itself outward from the switch
      var R = since / 1000 * Math.hypot(W, H);
      var g = ctx.createRadialGradient(reveal.x, reveal.y, Math.max(0, R - 160), reveal.x, reveal.y, R + 1);
      g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalCompositeOperation = 'destination-in';
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'source-over';
      // ripples, like a stone dropped in water
      for (var r = 0; r < 3; r++) {
        var k = (since - r * 170) / 1100;
        if (k <= 0 || k >= 1) continue;
        var ease = 1 - Math.pow(1 - k, 3);
        fctx.strokeStyle = 'rgba(29,29,31,' + .35 * (1 - k) + ')';
        fctx.lineWidth = 1.2 * (1 - k) + .4;
        fctx.beginPath(); fctx.arc(reveal.x, reveal.y, 6 + ease * 150, 0, 6.28); fctx.stroke();
      }
      raf = requestAnimationFrame(frame);
    }
  }
  function draw() { if (!raf) raf = requestAnimationFrame(frame); }

  function build() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = fx.width = W * dpr; canvas.height = fx.height = H * dpr;
    bands.clear();
  }

  build();
  var last = root.getAttribute('data-theme');
  new MutationObserver(function () {
    var now = root.getAttribute('data-theme');
    if (now === last) return;
    last = now;
    if (now === 'light' && !still.matches) {
      var btn = document.querySelector('[data-theme-option][aria-checked="true"]');
      var r = btn ? btn.getBoundingClientRect() : { left: W - 60, top: 20, width: 0, height: 0 };
      reveal = { x: r.left + r.width / 2, y: r.top + r.height / 2, t: null }; // starts on the next frame
    }
    draw();
  }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });

  var resizeTimer;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () { build(); draw(); }, 150);
  });
  window.addEventListener('scroll', draw, { passive: true });
  draw();
})();

// ── Share menu ──
(function () {
  function closeAll(except) {
    document.querySelectorAll('[data-share-toggle]').forEach(function (btn) {
      if (btn === except) return;
      btn.setAttribute('aria-expanded', 'false');
      btn.nextElementSibling.hidden = true;
    });
  }

  document.addEventListener('click', function (e) {
    var toggle = e.target.closest('[data-share-toggle]');
    if (toggle) {
      var menu = toggle.nextElementSibling;
      closeAll(toggle);
      menu.hidden = !menu.hidden;
      toggle.setAttribute('aria-expanded', String(!menu.hidden));
      return;
    }

    var copy = e.target.closest('[data-copy-link]');
    if (copy) {
      navigator.clipboard.writeText(location.href.split('#')[0]).then(function () {
        copy.textContent = 'Copied ✓';
        setTimeout(function () { copy.textContent = 'Copy link'; closeAll(); }, 1200);
      });
      return;
    }

    if (!e.target.closest('.share__menu')) closeAll();
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeAll();
  });
})();

// ── Table of contents (left side of a post), built from the post's headings ──
(function () {
  var toc = document.querySelector('.toc');
  if (!toc) return;
  var heads = Array.prototype.filter.call(
    document.querySelectorAll('.prose h1, .prose h2, .prose h3, .prose h4'),
    function (h) { return h.id; }
  );
  if (heads.length < 2) return;
  var list = toc.querySelector('.toc__list');
  // Bars (shown at rest) live in their own evenly spaced column, apart from the text list
  var bars = document.createElement('ul');
  bars.className = 'toc__bars';
  bars.setAttribute('aria-hidden', 'true');
  toc.appendChild(bars);
  var links = heads.map(function (h) {
    var level = h.tagName.toLowerCase();
    var li = document.createElement('li');
    li.className = 'toc__item toc__item--' + level;
    var a = document.createElement('a');
    a.href = '#' + h.id;
    a.textContent = h.textContent;
    li.appendChild(a);
    list.appendChild(li);
    var bar = document.createElement('li');
    bar.className = 'toc__bar toc__bar--' + level;
    bars.appendChild(bar);
    a.bar = bar;
    return a;
  });
  toc.hidden = false;

  // Highlight the section being read: the last heading that has scrolled past the top
  var current = -1;
  function update() {
    var i = 0;
    heads.forEach(function (h, j) { if (h.getBoundingClientRect().top <= 140) i = j; });
    if (i === current) return;
    if (current >= 0) { links[current].classList.remove('is-active'); links[current].bar.classList.remove('is-active'); }
    links[i].classList.add('is-active');
    links[i].bar.classList.add('is-active');
    current = i;
  }
  var ticking = false;
  window.addEventListener('scroll', function () {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () { update(); ticking = false; });
  }, { passive: true });
  update();
})();

// ── In-post contents box: folded to a few lines, an arrow opens the rest ──
(function () {
  var box = document.querySelector('.toc-box');
  var list = box && box.querySelector('#markdown-toc');
  if (!list) return;
  var FOLDED = 170; // px of the list shown while folded
  if (list.scrollHeight <= FOLDED + 60) return; // short enough to show whole

  var fade = document.createElement('div');
  fade.className = 'toc-box__fade';
  var btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'toc-box__toggle';
  btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="7 4 12 8 17 4" opacity=".3"/><polyline points="7 10 12 14 17 10" opacity=".6"/><polyline points="7 16 12 20 17 16"/></svg>';
  box.appendChild(fade);
  box.appendChild(btn);
  box.classList.add('is-collapsible');

  function set(open) {
    box.classList.toggle('is-collapsed', !open);
    list.style.maxHeight = (open ? list.scrollHeight : FOLDED) + 'px';
    btn.setAttribute('aria-expanded', String(open));
    btn.setAttribute('aria-label', open ? 'Collapse contents' : 'Expand contents');
  }
  set(false);
  btn.addEventListener('click', function () { set(box.classList.contains('is-collapsed')); });
  // Tabbing into a hidden link opens the box so focus is never invisible
  list.addEventListener('focusin', function () { if (box.classList.contains('is-collapsed')) set(true); });
})();

// ── Expanding code blocks (copy + expand buttons, top right) and images (click, then zoom) ──
(function () {
  var blocks = document.querySelectorAll('.prose div.highlight');
  var images = document.querySelectorAll('.prose img');
  if (!blocks.length && !images.length) return;
  var ICONS = {
    copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    done: '<polyline points="4 12 10 18 20 6"/>',
    expand: '<polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><path d="M21 3l-7 7M3 21l7-7"/>',
    close: '<path d="M5 5l14 14M19 5L5 19"/>'
  };
  function setLook(btn, icon, label) {
    btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + ICONS[icon] + '</svg>';
    btn.title = label;
    btn.setAttribute('aria-label', label);
  }
  function button(icon, label, onClick) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'code-btn';
    setLook(btn, icon, label);
    btn.addEventListener('click', onClick);
    return btn;
  }
  // Every block gets a copy button, plus one more: expand on the page, close when expanded
  function addTools(block, second) {
    var timer;
    var copy = button('copy', 'Copy code', function () {
      navigator.clipboard.writeText(block.querySelector('pre').textContent.replace(/\n$/, '')).then(function () {
        setLook(copy, 'done', 'Copied');
        clearTimeout(timer);
        timer = setTimeout(setLook, 1600, copy, 'copy', 'Copy code');
      });
    });
    var tools = document.createElement('div');
    tools.className = 'code-tools';
    tools.appendChild(copy);
    tools.appendChild(second);
    block.appendChild(tools);
  }

  // One dialog, refilled each time; the browser handles Esc and gives focus back on close
  var modal = document.createElement('dialog');
  document.body.appendChild(modal);
  function openModal(className, label, content) {
    modal.className = 'modal ' + className;
    modal.setAttribute('aria-label', label);
    modal.replaceChildren.apply(modal, content);
    modal.showModal();
  }
  function closeButton() { return button('close', 'Close', function () { modal.close(); }); }
  // A click outside lands on the dialog itself. It must also start there, so
  // selecting code and letting go outside doesn't close it.
  var downOutside = false;
  modal.addEventListener('pointerdown', function (e) { downOutside = e.target === modal; });
  modal.addEventListener('click', function (e) { if (downOutside && e.target === modal) modal.close(); });

  blocks.forEach(function (block) {
    addTools(block, button('expand', 'Expand code', function () {
      var copy = block.parentNode.cloneNode(true); // the wrapper carries the language class
      copy.querySelector('.code-tools').remove();
      addTools(copy.querySelector('.highlight'), closeButton());
      openModal('modal--code prose', 'Expanded code', [copy]);
    }));
  });

  // Images: wheel or pinch to zoom, drag to move around, click to zoom in and back out
  var MAX_ZOOM = 6;
  function zoomable(img) {
    var scale = 1, x = 0, y = 0; // x, y: how far the image has moved from the centre
    var fingers = {}, moved = false;
    function apply(ease) {
      // Never drag an edge of the image past the edge of the screen
      var maxX = Math.max(0, (img.offsetWidth * scale - modal.clientWidth) / 2);
      var maxY = Math.max(0, (img.offsetHeight * scale - modal.clientHeight) / 2);
      x = Math.min(maxX, Math.max(-maxX, x));
      y = Math.min(maxY, Math.max(-maxY, y));
      img.classList.toggle('is-easing', !!ease);
      img.classList.toggle('is-zoomed', scale > 1);
      img.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + scale + ')';
    }
    // Zoom while keeping the point under the cursor (or between the fingers) in place
    function zoomTo(next, clientX, clientY, ease) {
      next = Math.min(MAX_ZOOM, Math.max(1, next));
      var px = clientX - modal.clientWidth / 2, py = clientY - modal.clientHeight / 2;
      x = px - (px - x) * next / scale;
      y = py - (py - y) * next / scale;
      scale = next;
      apply(ease);
    }
    function grip() { // middle of the fingers, and the distance between them
      var p = Object.keys(fingers).map(function (id) { return fingers[id]; });
      var q = p[1] || p[0];
      return { x: (p[0].x + q.x) / 2, y: (p[0].y + q.y) / 2, gap: Math.hypot(p[0].x - q.x, p[0].y - q.y) };
    }
    img.addEventListener('wheel', function (e) {
      e.preventDefault();
      var delta = e.deltaY * (e.deltaMode ? 30 : 1); // some browsers count lines, not px
      zoomTo(scale * Math.exp(-delta * (e.ctrlKey ? .01 : .002)), e.clientX, e.clientY); // ctrlKey: trackpad pinch
    }, { passive: false });
    img.addEventListener('pointerdown', function (e) {
      if (!Object.keys(fingers).length) moved = false;
      fingers[e.pointerId] = { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY };
      img.setPointerCapture(e.pointerId);
    });
    img.addEventListener('pointermove', function (e) {
      var f = fingers[e.pointerId];
      if (!f) return;
      if (Math.hypot(e.clientX - f.startX, e.clientY - f.startY) > 4) moved = true;
      var before = grip();
      f.x = e.clientX; f.y = e.clientY;
      var after = grip();
      x += after.x - before.x;
      y += after.y - before.y;
      if (before.gap) zoomTo(scale * after.gap / before.gap, after.x, after.y);
      else apply();
    });
    function lift(e) { delete fingers[e.pointerId]; }
    img.addEventListener('pointerup', lift);
    img.addEventListener('pointercancel', lift);
    img.addEventListener('click', function (e) {
      if (!moved) zoomTo(scale > 1 ? 1 : 2.5, e.clientX, e.clientY, true);
    });
  }

  images.forEach(function (img) {
    if (img.closest('a')) return; // a linked image keeps its link
    function expand() {
      var big = new Image();
      big.src = img.currentSrc || img.src;
      big.alt = img.alt;
      big.draggable = false;
      zoomable(big);
      var tools = document.createElement('div');
      tools.className = 'code-tools';
      tools.appendChild(closeButton());
      openModal('modal--image', img.alt || 'Expanded image', [big, tools]);
    }
    img.tabIndex = 0;
    img.setAttribute('role', 'button');
    img.setAttribute('aria-label', 'Expand image' + (img.alt ? ': ' + img.alt : ''));
    img.addEventListener('click', expand);
    img.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); expand(); }
    });
  });
})();

// ── Links inside post text open in a new tab ──
document.querySelectorAll('.prose a[href]').forEach(function (a) {
  if (a.getAttribute('href').charAt(0) === '#') return; // in-page anchors stay put
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
});
