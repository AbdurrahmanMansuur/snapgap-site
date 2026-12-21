(function () {
  'use strict';
  var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fine = window.matchMedia && matchMedia('(pointer: fine)').matches;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var game = window.SnapGame || { setArena: function () {}, setSkin: function () {} };
  function go(el) { if (el) el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' }); }
  // In-page links scroll by script, so they work wherever the page is shown.
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a) return;
    var t = document.getElementById(a.getAttribute('href').slice(1));
    if (t) { e.preventDefault(); t.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: t.id === 'board' ? 'center' : 'start' }); }
  });
  var tableBtns = $$('.tables button[data-a]');
  function setTable(name) { game.setArena(name); tableBtns.forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.a === name); }); }
  tableBtns.forEach(function (b) { b.addEventListener('click', function () { setTable(b.dataset.a); }); });
  $$('[data-play]').forEach(function (b) { b.addEventListener('click', function () { setTable(b.dataset.play); go($('#board')); }); });
  function equip(slug) { game.setSkin('assets/discs/' + slug + '.webp'); go($('#board')); }

  // ---------- intro ----------
  var intro = $('#intro');
  if (intro) {
    var seen = false;
    try { seen = !!sessionStorage.getItem('sg-intro'); sessionStorage.setItem('sg-intro', '1'); } catch (e) {}
    if (reduced || seen) intro.classList.add('gone');
    else {
      setTimeout(function () { intro.classList.add('go'); }, 650);
      setTimeout(function () { intro.classList.add('open'); burst(innerWidth / 2, innerHeight / 2, 60); }, 950);
      setTimeout(function () { intro.classList.add('gone'); }, 2000);
    }
  }

  // ---------- fx layer: pointer trail, bursts, confetti ----------
  var fx = $('#fx'), g = fx.getContext('2d'), P = [], dpr = Math.min(devicePixelRatio || 1, 2), running = false;
  function fsize() { fx.width = innerWidth * dpr; fx.height = innerHeight * dpr; }
  fsize(); addEventListener('resize', fsize);
  function add(p) { P.push(p); if (P.length > 600) P.shift(); if (!running) { running = true; requestAnimationFrame(loop); } }
  var COLS = ['#19E3FF', '#C6FF3D', '#FF4757', '#FFC53D', '#B58CFF'];
  function burst(x, y, n, cols) {
    if (reduced) return;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 9;
      add({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: 0.12, life: 50 + Math.random() * 40, t: 0, r: 1.5 + Math.random() * 2.5, c: (cols || COLS)[i % (cols || COLS).length], k: 'dot' });
    }
  }
  function confetti(el) {
    if (reduced) return;
    var r = el.getBoundingClientRect();
    for (var i = 0; i < 140; i++) {
      add({ x: r.left + Math.random() * r.width, y: r.top - 10, vx: (Math.random() - 0.5) * 6, vy: -4 - Math.random() * 6, g: 0.18, life: 120 + Math.random() * 60, t: 0,
        r: 4 + Math.random() * 5, c: COLS[i % 5], k: 'rect', rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4 });
    }
  }
  window.SnapFX = { confetti: confetti, burst: burst };
  var lx = 0, ly = 0;
  if (fine && !reduced) {
    addEventListener('pointermove', function (e) {
      var dx = e.clientX - lx, dy = e.clientY - ly, d = Math.hypot(dx, dy);
      lx = e.clientX; ly = e.clientY;
      if (d > 4) add({ x: lx, y: ly, vx: 0, vy: 0, g: 0, life: 22, t: 0, r: Math.min(7, 2 + d / 8), c: '#19E3FF', k: 'trail' });
    }, { passive: true });
  }
  function loop() {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, innerWidth, innerHeight);
    g.globalCompositeOperation = 'lighter';
    for (var i = P.length - 1; i >= 0; i--) {
      var p = P[i];
      p.t++; if (p.t > p.life) { P.splice(i, 1); continue; }
      p.vy += p.g; p.x += p.vx; p.y += p.vy; p.vx *= 0.985;
      var a = 1 - p.t / p.life;
      g.globalAlpha = a; g.fillStyle = p.c;
      if (p.k === 'rect') {
        g.globalCompositeOperation = 'source-over';
        p.rot += p.vr; g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); g.restore();
        g.globalCompositeOperation = 'lighter';
      } else { g.beginPath(); g.arc(p.x, p.y, p.k === 'trail' ? p.r * a : p.r, 0, 6.283); g.fill(); }
    }
    g.globalAlpha = 1;
    if (P.length) requestAnimationFrame(loop); else { running = false; g.clearRect(0, 0, innerWidth, innerHeight); }
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('.btn, .store');
    if (b) burst(e.clientX, e.clientY, 22);
  });

  // ---------- header hides on scroll down ----------
  var bar = $('.bar'), lastY = 0;
  addEventListener('scroll', function () {
    var y = scrollY;
    bar.classList.toggle('hide', y > lastY && y > 300);
    lastY = y;
  }, { passive: true });

  // ---------- reveal on scroll ----------
  $$('.sec-head, .card, .strip div, .box-copy, .extras figure, .get h2, .stores, .support > div').forEach(function (el) { el.classList.add('reveal-up'); });
  var io = new IntersectionObserver(function (en) {
    en.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); } });
  }, { threshold: 0.15 });
  $$('.reveal-up').forEach(function (el) { io.observe(el); });

  // ---------- number count-up ----------
  var cio = new IntersectionObserver(function (en) {
    en.forEach(function (x) {
      if (!x.isIntersecting) return;
      cio.unobserve(x.target);
      var el = x.target, n = +el.dataset.n, t0 = performance.now();
      (function tick(now) {
        var k = Math.min(1, (now - t0) / 1200), e = 1 - Math.pow(1 - k, 3);
        el.textContent = Math.round(n * e);
        if (k < 1) requestAnimationFrame(tick);
      })(t0);
    });
  }, { threshold: 0.6 });
  $$('[data-n]').forEach(function (el) { cio.observe(el); });

  // ---------- how it works: phone swaps with the step in view ----------
  var shots = $$('#howPhone img'), steps = $$('.step');
  var sio = new IntersectionObserver(function (en) {
    en.forEach(function (x) {
      if (!x.isIntersecting) return;
      var i = +x.target.dataset.i;
      steps.forEach(function (s) { s.classList.toggle('on', s === x.target); });
      shots.forEach(function (s, j) { s.classList.toggle('on', j === i); });
    });
  }, { rootMargin: '-45% 0px -45% 0px' });
  steps.forEach(function (s) { sio.observe(s); });

  // ---------- arenas: vertical scroll drives a horizontal track ----------
  var arenasSec = $('#arenas'), track = $('#track'), bar2 = $('#trackBar');
  function arenaScroll() {
    var r = arenasSec.getBoundingClientRect(), total = arenasSec.offsetHeight - innerHeight;
    var k = Math.max(0, Math.min(1, -r.top / total));
    var max = track.scrollWidth - innerWidth;
    track.style.transform = 'translateX(' + (-k * Math.max(0, max)) + 'px)';
    bar2.style.width = (k * 100) + '%';
  }
  addEventListener('scroll', arenaScroll, { passive: true });
  addEventListener('resize', arenaScroll);
  arenaScroll();

  // ---------- locker: 3D ring of discs ----------
  var DISCS = [
    ['inferno', 'Inferno', 'LEGENDARY'], ['storm', 'Storm', 'EPIC'], ['nebula', 'Nebula', 'EPIC'], ['aurora', 'Aurora', 'EPIC'],
    ['meteor', 'Meteor', 'LEGENDARY'], ['frost', 'Frostbite', 'EPIC'], ['circuit', 'Circuit', 'RARE'], ['venom', 'Venom', 'EPIC'],
    ['grid', 'Laser Grid', 'RARE'], ['tiger', 'Tiger', 'RARE'], ['coral', 'Coral Reef', 'RARE'], ['honey', 'Honeycomb', 'RARE'],
    ['obsidian', 'Obsidian', 'EPIC'], ['dune', 'Sand Dune', 'RARE'], ['chrome', 'Chrome', 'RARE'], ['carbon', 'Carbon', 'RARE'], ['star', 'Shooting Star', 'LEGENDARY']
  ];
  var ring = $('#ring'), stage = $('#ringStage'), pick = $('#ringPick'), pname = $('#ringName');
  var N = DISCS.length, rad = Math.min(420, innerWidth * 0.62), ang = 0, vel = reduced ? 0 : 0.12, drag = null;
  DISCS.forEach(function (d, i) {
    var im = new Image(); im.src = 'assets/discs/' + d[0] + '.webp'; im.alt = d[1] + ' disc'; im.loading = 'lazy'; im.width = 150; im.height = 150;
    im.dataset.i = i; ring.appendChild(im);
  });
  var items = $$('img', ring);
  function layout() {
    rad = innerWidth < 600 ? innerWidth * 0.42 : Math.min(420, innerWidth * 0.6);
    var front = 0, fz = -1e9;
    items.forEach(function (im, i) {
      var a = (i / N) * 360 + ang, rr = a * Math.PI / 180, z = Math.cos(rr);
      im.style.transform = 'rotateX(-8deg) rotateY(' + a + 'deg) translateZ(' + rad + 'px)';
      im.style.opacity = (0.25 + 0.75 * (z + 1) / 2).toFixed(2);
      if (z > fz) { fz = z; front = i; }
    });
    return front;
  }
  var lastFront = -1;
  function ringTick() {
    if (!drag) { ang += vel; vel += ((reduced ? 0 : 0.12) - vel) * 0.02; }
    var f = layout();
    if (f !== lastFront) { lastFront = f; pick.src = 'assets/discs/' + DISCS[f][0] + '.webp'; pname.textContent = DISCS[f][1].toUpperCase(); }
    requestAnimationFrame(ringTick);
  }
  $('#pickB').addEventListener('click', function () { equip(DISCS[lastFront < 0 ? 0 : lastFront][0]); });
  $('#pickB').addEventListener('pointerdown', function (e) { e.stopPropagation(); });
  stage.addEventListener('pointerdown', function (e) { drag = { x: e.clientX, a: ang, t: performance.now() }; stage.setPointerCapture(e.pointerId); });
  stage.addEventListener('pointermove', function (e) {
    if (!drag) return;
    var na = drag.a + (e.clientX - drag.x) * 0.3;
    vel = na - ang; ang = na;
  });
  function rel() { drag = null; vel = Math.max(-8, Math.min(8, vel)); }
  stage.addEventListener('pointerup', rel); stage.addEventListener('pointercancel', rel);
  ringTick();

  // ---------- prize box ----------
  var box = $('#box'), boxImg = $('#boxImg'), reveal = $('#reveal'), revImg = $('#revImg'), revR = $('#revR'), revN = $('#revN'),
      bstage = $('.box-stage'), kind = 'epic', busy = false, won = null;
  var RC = { RARE: '#19E3FF', EPIC: '#B58CFF', LEGENDARY: '#FFC53D' };
  var POOL = { silver: ['RARE', 'RARE', 'RARE', 'EPIC'], gold: ['RARE', 'EPIC', 'EPIC', 'LEGENDARY'], epic: ['EPIC', 'EPIC', 'LEGENDARY'] };
  bstage.dataset.b = kind;
  function setKind(k) {
    kind = k; bstage.dataset.b = k; boxImg.src = 'assets/art/box-' + k + '.webp';
    reveal.classList.remove('show'); box.style.visibility = ''; box.className = 'box';
    $$('.box-row button').forEach(function (b) { b.classList.toggle('on', b.dataset.b === k); });
  }
  $$('.box-row button').forEach(function (b) { b.addEventListener('click', function () { if (!busy) setKind(b.dataset.b); }); });
  box.addEventListener('click', function () {
    if (busy) return; busy = true;
    box.classList.add('shake');
    if (navigator.vibrate) try { navigator.vibrate([10, 40, 10, 40, 20]); } catch (e) {}
    setTimeout(function () {
      box.classList.remove('shake'); box.classList.add('pop');
      boxImg.src = 'assets/art/box-' + kind + '-open.webp';
      var r = box.getBoundingClientRect();
      var tier = POOL[kind][Math.floor(Math.random() * POOL[kind].length)];
      var pickD = DISCS.filter(function (d) { return d[2] === tier; });
      var d = pickD[Math.floor(Math.random() * pickD.length)]; won = d;
      burst(r.left + r.width / 2, r.top + r.height / 2, 90, [RC[tier], '#ffffff', RC[tier], '#C6FF3D']);
      setTimeout(function () {
        box.style.visibility = 'hidden';
        revImg.src = 'assets/discs/' + d[0] + '.webp'; revImg.alt = d[1] + ' disc';
        revImg.style.filter = 'drop-shadow(0 0 40px ' + RC[tier] + ')';
        revR.textContent = tier; revR.style.color = RC[tier]; revN.textContent = d[1].toUpperCase();
        reveal.classList.add('show'); busy = false;
      }, 450);
    }, 900);
  });
  $('#again').addEventListener('click', function () { setKind(kind); });
  $('#gotPlay').addEventListener('click', function () { if (won) equip(won[0]); });

  // ---------- tilt + magnetic buttons (mouse only) ----------
  if (fine && !reduced) {
    $$('.tilt').forEach(function (el) {
      el.addEventListener('pointermove', function (e) {
        var r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        el.style.transform = 'perspective(900px) rotateY(' + (x * 12) + 'deg) rotateX(' + (-y * 12) + 'deg)';
      });
      el.addEventListener('pointerleave', function () { el.style.transform = ''; });
    });
    $$('.magnet').forEach(function (el) {
      el.addEventListener('pointermove', function (e) {
        var r = el.getBoundingClientRect();
        el.style.transform = 'translate(' + ((e.clientX - r.left - r.width / 2) * 0.25) + 'px,' + ((e.clientY - r.top - r.height / 2) * 0.35) + 'px)';
      });
      el.addEventListener('pointerleave', function () { el.style.transform = ''; });
    });
  }

})();
