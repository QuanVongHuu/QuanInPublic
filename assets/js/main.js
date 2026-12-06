// ── Theme switch: light (default) / dark / auto (follows the device) ──
(function () {
  var root = document.documentElement;
  var mq = window.matchMedia('(prefers-color-scheme: dark)');
  var buttons = document.querySelectorAll('[data-theme-option]');

  function apply(pref, animate) {
    var theme = pref === 'dark' || (pref === 'auto' && mq.matches) ? 'dark' : 'light';
    if (animate && theme !== root.getAttribute('data-theme')) {
      root.classList.add('theme-changing');
      setTimeout(function () { root.classList.remove('theme-changing'); }, 400);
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
