/* Page interactions. Each block stands alone, so one failing never stops the others. */
(function () {
  'use strict';
  var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function safe(fn) { try { fn(); } catch (e) { if (window.console) console.error(e); } }
  function go(el) { if (el) el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' }); }
  function press(group, btn) { group.forEach(function (b) { b.setAttribute('aria-pressed', b === btn); }); }
  var game = window.SnapGame || { setArena: function () {}, setSkin: function () {}, start: function () {} };

  // In-page links scroll by script, so they also work where the address bar's # is not ours to change.
  safe(function () {
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href^="#"]');
      if (!a) return;
      var t = document.getElementById(a.getAttribute('href').slice(1));
      if (t) { e.preventDefault(); go(t); }
    });
  });

  // A disc shoots through each wall the first time it scrolls into view.
  safe(function () {
    if (reduced || !('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (en) {
      en.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); } });
    }, { rootMargin: '0px 0px -35% 0px' });
    $$('.wall').forEach(function (w) { io.observe(w); });
  });

  // Table picker under the board, and "Play on this table" in the arena rail.
  var tableBtns = $$('.tables button');
  function setTable(name) {
    game.setArena(name);
    tableBtns.forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.a === name); });
  }
  safe(function () {
    tableBtns.forEach(function (b) { b.addEventListener('click', function () { setTable(b.dataset.a); }); });
    $$('[data-play]').forEach(function (b) {
      b.addEventListener('click', function () { setTable(b.dataset.play); go($('#board')); });
    });
    var rail = $('#rail');
    function step(dir) {
      var card = $('.arena', rail);
      rail.scrollBy({ left: dir * (card.offsetWidth + 24), behavior: reduced ? 'auto' : 'smooth' });
    }
    $('#arPrev').addEventListener('click', function () { step(-1); });
    $('#arNext').addEventListener('click', function () { step(1); });
    rail.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { step(1); e.preventDefault(); }
      if (e.key === 'ArrowLeft') { step(-1); e.preventDefault(); }
    });
  });

  // Locker: pick a disc look, then play with it on the board.
  var DISCS = [
    ['inferno', 'Inferno', 'Legendary'], ['storm', 'Storm', 'Epic'], ['nebula', 'Nebula', 'Epic'], ['aurora', 'Aurora', 'Epic'],
    ['meteor', 'Meteor', 'Legendary'], ['frost', 'Frostbite', 'Epic'], ['circuit', 'Circuit', 'Rare'], ['venom', 'Venom', 'Epic'],
    ['grid', 'Laser Grid', 'Rare'], ['tiger', 'Tiger', 'Rare'], ['coral', 'Coral Reef', 'Rare'], ['honey', 'Honeycomb', 'Rare'],
    ['obsidian', 'Obsidian', 'Epic'], ['dune', 'Sand Dune', 'Rare'], ['chrome', 'Chrome', 'Rare'], ['carbon', 'Carbon', 'Rare'],
    ['star', 'Shooting Star', 'Legendary']
  ];
  var src = function (d) { return 'assets/discs/' + d[0] + '.webp'; };
  var picked = DISCS[0];
  function equip(d) { game.setSkin(src(d)); go($('#board')); }
  safe(function () {
    var grid = $('#grid'), pickImg = $('#pickImg'), pickN = $('#pickN'), pickR = $('#pickR'), btns = [];
    function show(d, btn) {
      picked = d;
      pickImg.src = src(d); pickImg.alt = d[1] + ' disc'; pickN.textContent = d[1];
      pickR.textContent = d[2]; pickR.dataset.r = d[2];
      press(btns, btn);
    }
    DISCS.forEach(function (d) {
      var b = document.createElement('button'), im = new Image();
      im.src = src(d); im.alt = d[1]; im.loading = 'lazy'; im.width = 120; im.height = 120;
      b.appendChild(im); b.setAttribute('aria-pressed', 'false'); b.title = d[1];
      b.addEventListener('click', function () { show(d, b); });
      grid.appendChild(b); btns.push(b);
    });
    show(DISCS[0], btns[0]);
    $('#pickB').addEventListener('click', function () { equip(picked); });
  });

  // Prize box: tap to open, get a random disc from that box's odds.
  safe(function () {
    var sec = $('#boxes'), stage = $('#stage'), box = $('#box'), boxImg = $('#boxImg'), got = $('#got'),
        gotImg = $('#gotImg'), gotR = $('#gotR'), gotN = $('#gotN'), kinds = $$('.kinds button'), kind = 'epic', busy = false, won = null;
    var POOL = { silver: ['Rare', 'Rare', 'Rare', 'Epic'], gold: ['Rare', 'Epic', 'Epic', 'Legendary'], epic: ['Epic', 'Epic', 'Legendary'] };
    var COL = { Rare: '#19E3FF', Epic: '#B58CFF', Legendary: '#FFC53D' };
    function setKind(k) {
      kind = k; sec.dataset.b = k;
      boxImg.src = 'assets/art/box-' + k + '.webp'; boxImg.alt = k.charAt(0).toUpperCase() + k.slice(1) + ' prize box';
      got.hidden = true; box.hidden = false; box.className = 'box';
      kinds.forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.b === k); });
    }
    function sparks(col) {
      if (reduced) return;
      var made = [];
      for (var i = 0; i < 26; i++) {
        var s = document.createElement('i'), a = Math.random() * 6.283, r = 120 + Math.random() * 160;
        s.className = 'spark'; s.style.background = i % 3 ? col : '#fff';
        s.style.setProperty('--x', Math.cos(a) * r + 'px'); s.style.setProperty('--y', Math.sin(a) * r + 'px');
        stage.appendChild(s); made.push(s);
      }
      setTimeout(function () { made.forEach(function (n) { stage.removeChild(n); }); }, 750);
    }
    kinds.forEach(function (b) { b.addEventListener('click', function () { if (!busy) setKind(b.dataset.b); }); });
    box.addEventListener('click', function () {
      if (busy) return;
      busy = true; box.classList.add('shake');
      setTimeout(function () {
        var tier = POOL[kind][Math.floor(Math.random() * POOL[kind].length)];
        var pool = DISCS.filter(function (d) { return d[2] === tier; });
        won = pool[Math.floor(Math.random() * pool.length)];
        box.classList.remove('shake'); boxImg.src = 'assets/art/box-' + kind + '-open.webp';
        sparks(COL[tier]);
        setTimeout(function () {
          box.hidden = true;
          gotImg.src = src(won); gotImg.alt = won[1] + ' disc'; gotR.textContent = tier; gotR.dataset.r = tier; gotN.textContent = won[1];
          got.hidden = false; busy = false;
        }, 550);
      }, reduced ? 0 : 800);
    });
    $('#gotAgain').addEventListener('click', function () { setKind(kind); });
    $('#gotPlay').addEventListener('click', function () { if (won) equip(won); });
    // warm the open-box images so the swap is instant
    ['silver', 'gold', 'epic'].forEach(function (k) { new Image().src = 'assets/art/box-' + k + '-open.webp'; });
  });
})();
