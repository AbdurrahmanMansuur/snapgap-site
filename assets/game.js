/* Snapgap web mini-game: a small, faithful copy of the app's rules (board 360x600, one 42-unit gap,
   true slingshot launch v = (anchor - disc) * K, aim assist, light friction). Plays vs a bot.
   Before the visitor starts, two bots play a demo match behind the overlay.
   The canvas is 420x690: the table art fills it and the 360x600 board sits inside its frame. */
(function () {
  'use strict';
  var MX = 30, MY = 45, CW = 420, CH = 690;
  var W = 360, H = 600, R = 15, WALL_Y = 300, WT = 14, GAP_L = 159, GAP_R = 201;
  var BAND = [522, 78], POST_L = 34, POST_R = 326;
  var K = 11.5, VMAX = 1150, VMIN = 60, STEP = 1 / 120, DAMP = 0.8, DECEL = 85, STOP = 6;
  var E_EDGE = 0.7, E_WALL = 0.6, E_DISC = 0.95, GRAB_R = 44, FOLLOW = 1700, MATCH = 90;
  var LEVELS = [
    { name: 'Easy', delay: 2.5, spread: 40, speed: 700, quick: false },
    { name: 'Normal', delay: 1.6, spread: 26, speed: 860, quick: false },
    { name: 'Hard', delay: 1.0, spread: 13, speed: 1000, quick: true }
  ];
  var DEMO = { delay: 1.3, spread: 22, speed: 880, quick: false };

  var cv = document.getElementById('game');
  if (!cv) return;
  var ctx = cv.getContext('2d');
  var ov = document.getElementById('ov'), ovK = document.getElementById('ovK'), ovT = document.getElementById('ovT'),
      ovP = document.getElementById('ovP'), ovB = document.getElementById('ovB'), ovG = document.getElementById('ovG'), muteB = document.getElementById('mute');
  var hYou = document.getElementById('hYou'), hThem = document.getElementById('hThem'), hClock = document.getElementById('hClock'),
      hPing = document.getElementById('hPing');
  var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- images ----------
  function img(src) { var i = new Image(); i.decoding = 'async'; i.src = src; return i; }
  var imYou = img('assets/art/disc-stock.webp'), imThem = img('assets/art/disc-rival.webp'), muted = false;
  var arenas = {}, arenaName = 'backyard';
  function arena(n) { if (!arenas[n]) arenas[n] = img('assets/arenas/' + n + '.webp'); return arenas[n]; }
  arena('backyard');

  // ---------- state ----------
  var discs, parts = [], mode = 'demo', level = 0, clock = MATCH, emptyT = [0, 0], shake = 0, flash = 0;
  var bots = [null, null], finger = null, held = null, last = 0, acc = 0, visible = true, ended = false;

  function reset() {
    discs = [];
    for (var i = 0; i < 5; i++) {
      discs.push(mk(70 + i * 55, H - 40));
      discs.push(mk(70 + i * 55, 40));
    }
    clock = MATCH; emptyT = [0, 0]; parts = []; held = null; finger = null; ended = false;
  }
  function mk(x, y) { return { x: x, y: y, vx: 0, vy: 0, held: -1, trail: [], side: y > WALL_Y ? 0 : 1 }; }
  function newBot(side, cfg) { return { side: side, cfg: cfg, t: 0.6 + Math.random() * 0.8, phase: 'wait', d: null }; }

  function start() {
    reset();
    mode = 'play';
    bots = [null, newBot(1, LEVELS[level])];
    bots[1].t = 1.6;
    hPing.textContent = 'Bot · ' + LEVELS[level].name;
    ov.className = 'overlay'; if (ovG) ovG.hidden = true;
    audio();
  }
  function demo() {
    reset(); mode = 'demo';
    bots = [newBot(0, DEMO), newBot(1, DEMO)];
  }

  // ---------- sound (made on the fly, starts only after a tap) ----------
  var ac = null;
  function audio() {
    if (ac) return;
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ac = null; }
  }
  function snapSound(power) {
    if (!ac || muted || mode !== 'play') return;
    var t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(180 + power * 220, t); o.frequency.exponentialRampToValueAtTime(60, t + 0.12);
    g.gain.setValueAtTime(0.22, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 0.15);
  }
  function tickSound(up) {
    if (!ac || muted || mode !== 'play') return;
    var t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(up ? 1250 : 700, t); o.frequency.exponentialRampToValueAtTime(up ? 1900 : 500, t + 0.08);
    g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 0.11);
  }
  function buzz(ms) { if (mode === 'play' && !muted && navigator.vibrate) try { navigator.vibrate(ms); } catch (e) {} }

  // ---------- launch ----------
  function launch(d, side, ax) {
    var by = BAND[side];
    var vx = (ax - d.x) * K, vy = (by - d.y) * K;
    var s = Math.hypot(vx, vy);
    d.held = -1;
    var toward = side === 0 ? vy < 0 : vy > 0;
    if (s < VMIN || !toward) { d.vx = d.vy = 0; return false; }
    if (s > VMAX) { vx *= VMAX / s; vy *= VMAX / s; s = VMAX; }
    // aim assist: a near miss at the gap gets pulled 70% of the way to centre
    var cross = d.x + vx * (WALL_Y - d.y) / vy;
    if (Math.abs(cross - 180) < 17) {
      var nc = 180 + (cross - 180) * 0.3;
      vx = (nc - d.x) * vy / (WALL_Y - d.y);
    }
    d.vx = vx; d.vy = vy;
    snapSound(s / VMAX); buzz(8);
    return true;
  }

  // ---------- bots ----------
  function botStep(b, dt) {
    var c = b.cfg, by = BAND[b.side], dir = b.side === 0 ? -1 : 1;
    if (b.phase === 'wait') {
      b.t -= dt;
      if (b.t > 0) return;
      var pick = null, best = 1e9;
      for (var i = 0; i < discs.length; i++) {
        var d = discs[i];
        if (d.held !== -1) continue;
        var mine = b.side === 0 ? d.y > WALL_Y + WT / 2 + R : d.y < WALL_Y - WT / 2 - R;
        var sp = Math.hypot(d.vx, d.vy);
        if (!mine || sp > (c.quick ? 200 : 25)) continue;
        var score = Math.abs(d.y - by) + Math.random() * 60;
        if (score < best) { best = score; pick = d; }
      }
      if (!pick) { b.t = 0.3; return; }
      pick.held = b.side; pick.vx = pick.vy = 0;
      var bx = 180 + (Math.random() * 2 - 1) * 80;
      var gx = 180 + (Math.random() * 2 - 1) * c.spread;
      var spd = c.speed * (0.9 + Math.random() * 0.2);
      var dx = gx - bx, dy = WALL_Y - by, L = Math.hypot(dx, dy);
      b.d = pick; b.ax = bx;
      b.pull = { x: bx - dx / L * spd / K, y: by - dy / L * spd / K };
      b.phase = 'move';
    } else if (b.phase === 'move' || b.phase === 'pull') {
      var d2 = b.d;
      if (!d2 || d2.held !== b.side) { b.phase = 'wait'; b.t = 0.4; return; }
      var tx = b.phase === 'move' ? b.ax : b.pull.x, ty = b.phase === 'move' ? by : b.pull.y;
      var vmax = b.phase === 'move' ? FOLLOW : 420;
      var ddx = tx - d2.x, ddy = ty - d2.y, dl = Math.hypot(ddx, ddy), st = vmax * dt;
      if (dl <= st) {
        d2.x = tx; d2.y = ty;
        if (b.phase === 'move') b.phase = 'pull';
        else {
          launch(d2, b.side, b.ax);
          b.phase = 'wait';
          b.t = c.delay * (0.75 + Math.random() * 0.5);
        }
      } else { d2.x += ddx / dl * st; d2.y += ddy / dl * st; }
    }
  }

  // ---------- physics ----------
  function wallHit(d, rx0, rx1) {
    var cx = Math.max(rx0, Math.min(d.x, rx1)), cy = Math.max(WALL_Y - WT / 2, Math.min(d.y, WALL_Y + WT / 2));
    var nx = d.x - cx, ny = d.y - cy, dist = Math.hypot(nx, ny);
    if (dist >= R) return;
    if (dist < 1e-6) { nx = 0; ny = d.vy > 0 ? -1 : 1; dist = 0; } else { nx /= dist; ny /= dist; }
    d.x += nx * (R - dist); d.y += ny * (R - dist);
    var vn = d.vx * nx + d.vy * ny;
    if (vn < 0) {
      d.vx -= (1 + E_WALL) * vn * nx; d.vy -= (1 + E_WALL) * vn * ny;
      if (-vn > 300) spark(cx, cy, 6, d.y > WALL_Y ? '#19E3FF' : '#FF4757');
    }
  }
  function step(dt) {
    var i, j, d;
    // held disc (player) follows the finger, never past the band toward the wall
    if (held && finger) {
      var by = BAND[0], tx, ty;
      if (finger.y <= by) { held.ax = clampX(finger.x); held.locked = false; tx = held.ax; ty = by; }
      else { if (!held.locked) { held.locked = true; } tx = clamp(finger.x, R, W - R); ty = Math.min(finger.y, H + 14); }
      var ddx = tx - held.x, ddy = ty - held.y, dl = Math.hypot(ddx, ddy), st = FOLLOW * dt;
      if (dl <= st) { held.x = tx; held.y = ty; } else { held.x += ddx / dl * st; held.y += ddy / dl * st; }
    }
    for (i = 0; i < 2; i++) if (bots[i]) botStep(bots[i], dt);
    for (i = 0; i < discs.length; i++) {
      d = discs[i];
      if (d.held !== -1) continue;
      var s = Math.hypot(d.vx, d.vy);
      if (s > 0) {
        var s2 = s * Math.exp(-DAMP * dt) - DECEL * dt;
        if (s2 < STOP) { d.vx = d.vy = 0; } else { d.vx *= s2 / s; d.vy *= s2 / s; }
      }
      d.x += d.vx * dt; d.y += d.vy * dt;
      if (d.x < R) { d.x = R; d.vx = -d.vx * E_EDGE; }
      if (d.x > W - R) { d.x = W - R; d.vx = -d.vx * E_EDGE; }
      if (d.y < R) { d.y = R; d.vy = -d.vy * E_EDGE; }
      if (d.y > H - R) { d.y = H - R; d.vy = -d.vy * E_EDGE; }
      wallHit(d, -50, GAP_L); wallHit(d, GAP_R, W + 50);
    }
    for (i = 0; i < discs.length; i++) for (j = i + 1; j < discs.length; j++) {
      var a = discs[i], b = discs[j];
      var nx = b.x - a.x, ny = b.y - a.y, dist = Math.hypot(nx, ny);
      if (dist >= 2 * R || dist < 1e-6) continue;
      nx /= dist; ny /= dist;
      var ov2 = 2 * R - dist, ah = a.held !== -1, bh = b.held !== -1;
      if (ah && bh) continue;
      if (ah) { b.x += nx * ov2; b.y += ny * ov2; }
      else if (bh) { a.x -= nx * ov2; a.y -= ny * ov2; }
      else { a.x -= nx * ov2 / 2; a.y -= ny * ov2 / 2; b.x += nx * ov2 / 2; b.y += ny * ov2 / 2; }
      var avx = ah ? 0 : a.vx, avy = ah ? 0 : a.vy, bvx = bh ? 0 : b.vx, bvy = bh ? 0 : b.vy;
      var vn = (bvx - avx) * nx + (bvy - avy) * ny;
      if (vn >= 0) continue;
      if (ah) { b.vx -= (1 + E_DISC) * vn * nx; b.vy -= (1 + E_DISC) * vn * ny; }
      else if (bh) { a.vx += (1 + E_DISC) * vn * nx; a.vy += (1 + E_DISC) * vn * ny; }
      else { var jj = -(1 + E_DISC) * vn / 2; a.vx -= jj * nx; a.vy -= jj * ny; b.vx += jj * nx; b.vy += jj * ny; }
      if (-vn > 350) spark((a.x + b.x) / 2, (a.y + b.y) / 2, 4, '#ffffff');
    }
    // side changes = a disc went through the gap
    var cnt = [0, 0];
    for (i = 0; i < discs.length; i++) {
      d = discs[i];
      var side = d.y > WALL_Y ? 0 : 1;
      if (side !== d.side) {
        d.side = side;
        spark(180, WALL_Y, 16, side === 1 ? '#C6FF3D' : '#FF4757');
        if (side === 1) { tickSound(true); buzz(12); flash = 1; } else tickSound(false);
      }
      cnt[side]++;
    }
    if (mode === 'play' && !ended) {
      clock -= dt;
      for (i = 0; i < 2; i++) { emptyT[i] = cnt[i] === 0 ? emptyT[i] + dt : 0; }
      if (emptyT[0] >= 0.6) finish('win', cnt);
      else if (emptyT[1] >= 0.6) finish('lose', cnt);
      else if (clock <= 0) { clock = 0; finish(cnt[0] < cnt[1] ? 'win' : cnt[0] > cnt[1] ? 'lose' : 'draw', cnt); }
    } else if (mode === 'demo') {
      if (cnt[0] === 0 || cnt[1] === 0) { emptyT[0] += dt; if (emptyT[0] > 1.5) demo(); }
    }
    hud(cnt);
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function clampX(x) { return clamp(x, POST_L + R, POST_R - R); }

  function finish(res, cnt) {
    ended = true;
    if (held) { held.held = -1; held = null; finger = null; }
    bots[1] = null;
    discs.forEach(function (d) { if (d.held !== -1) d.held = -1; });
    var used = Math.round(MATCH - clock);
    ov.className = 'overlay show ' + res; if (ovG) ovG.hidden = false;
    ovK.textContent = res === 'win' ? 'Victory in ' + used + ' seconds' : res === 'lose' ? 'Defeat' : 'Draw';
    ovT.textContent = res === 'win' ? 'Too clean.' : res === 'lose' ? 'Run it back?' : 'Dead even.';
    ovP.textContent = res === 'win'
      ? (level < 2 ? 'You cleared your side first. The next bot shoots faster and straighter.' : 'You beat the hard bot. The arenas are waiting for you.')
      : res === 'lose' ? 'The bot cleared first. Pull further back for more power, and aim for the glow.' : 'Same discs on both sides when the clock ran out.';
    ovB.textContent = res === 'win' && level < 2 ? 'Play the next bot' : 'Rematch';
    if (res === 'win') {
      if (level < 2) { ovB.dataset.next = '1'; } else ovB.dataset.next = '';
      shake = 14; if (window.SnapFX) window.SnapFX.confetti(cv);
      for (var i = 0; i < 6; i++) spark(60 + Math.random() * 240, 100 + Math.random() * 400, 18, ['#C6FF3D', '#19E3FF', '#FFC53D'][i % 3]);
      } else ovB.dataset.next = '';
  }

  var lastHud = '';
  function hud(cnt) {
    var m = Math.max(0, Math.ceil(mode === 'play' ? clock : MATCH)), s = Math.floor(m / 60) + ':' + ('0' + (m % 60)).slice(-2);
    if (mode !== 'play') cnt = [5, 5];
    var k = cnt[0] + '|' + cnt[1] + '|' + s;
    if (k === lastHud) return;
    lastHud = k;
    hYou.textContent = cnt[0]; hThem.textContent = cnt[1]; hClock.textContent = s;
    hClock.parentNode.classList.toggle('low', mode === 'play' && clock < 10);
  }

  // ---------- particles ----------
  function spark(x, y, n, col) {
    if (reduced) return;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, s = 60 + Math.random() * 260;
      parts.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.5 + Math.random() * 0.4, t: 0, col: col });
    }
    if (parts.length > 400) parts.splice(0, parts.length - 400);
  }

  // ---------- drawing ----------
  var scale = 1, dpr = 1;
  function size() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = cv.clientWidth || 360;
    var cw = Math.round(w * dpr), ch = Math.round(w * CH / CW * dpr);
    if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
    scale = cv.width / CW;
  }
  function drawBand(side, d) {
    var by = BAND[side], col = side === 0 ? '#19E3FF' : '#FF4757';
    ctx.save();
    ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.shadowColor = col; ctx.shadowBlur = 12; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(POST_L, by);
    var pulled = d && (side === 0 ? d.y > by + 1 : d.y < by - 1);
    if (pulled) {
      var e = side === 0 ? R : -R;
      ctx.lineTo(d.x - R * 0.7, d.y + e * 0.7); ctx.lineTo(d.x + R * 0.7, d.y + e * 0.7);
    }
    ctx.lineTo(POST_R, by); ctx.stroke();
    ctx.shadowBlur = 0;
    [POST_L, POST_R].forEach(function (px) {
      var g = ctx.createRadialGradient(px - 2, by - 2, 1, px, by, 7);
      g.addColorStop(0, '#fff'); g.addColorStop(0.5, '#AEB8C8'); g.addColorStop(1, '#3b4352');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, by, 6.5, 0, Math.PI * 2); ctx.fill();
    });
    ctx.restore();
  }
  function heldBy(side) {
    for (var i = 0; i < discs.length; i++) if (discs[i].held === side) return discs[i];
    return null;
  }
  function draw(dt) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    var sx = 0, sy = 0;
    if (shake > 0) { sx = (Math.random() - 0.5) * shake; sy = (Math.random() - 0.5) * shake; shake = Math.max(0, shake - dt * 40); }
    ctx.setTransform(scale, 0, 0, scale, sx * scale, sy * scale);
    // table art fills the canvas; the play surface sits inside its frame
    var im = arena(arenaName);
    if (im.complete && im.naturalWidth) ctx.drawImage(im, 0, 0, CW, CH);
    else { ctx.fillStyle = '#0b1220'; ctx.fillRect(0, 0, CW, CH); }
    ctx.translate(MX, MY);
    ctx.fillStyle = 'rgba(5,8,14,.74)'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 1.5; ctx.strokeRect(0, 0, W, H);
    // half tints
    var gt = ctx.createLinearGradient(0, 0, 0, H);
    gt.addColorStop(0, 'rgba(255,71,87,.10)'); gt.addColorStop(0.5, 'rgba(0,0,0,0)'); gt.addColorStop(1, 'rgba(25,227,255,.10)');
    ctx.fillStyle = gt; ctx.fillRect(0, 0, W, H);
    // gap glow
    var pulse = 0.55 + 0.25 * Math.sin(performance.now() / 300) + flash * 0.6;
    flash = Math.max(0, flash - dt * 2.5);
    var gg = ctx.createRadialGradient(180, WALL_Y, 2, 180, WALL_Y, 70);
    gg.addColorStop(0, 'rgba(198,255,61,' + (0.55 * pulse) + ')'); gg.addColorStop(1, 'rgba(198,255,61,0)');
    ctx.fillStyle = gg; ctx.fillRect(100, WALL_Y - 70, 160, 140);
    // wall
    [[0, GAP_L], [GAP_R, W]].forEach(function (r) {
      var g = ctx.createLinearGradient(0, WALL_Y - WT / 2, 0, WALL_Y + WT / 2);
      g.addColorStop(0, '#2a3346'); g.addColorStop(0.5, '#151b28'); g.addColorStop(1, '#0a0e16');
      ctx.fillStyle = g; ctx.fillRect(r[0], WALL_Y - WT / 2, r[1] - r[0], WT);
      ctx.fillStyle = '#FF4757'; ctx.fillRect(r[0], WALL_Y - WT / 2, r[1] - r[0], 1.5);
      ctx.fillStyle = '#19E3FF'; ctx.fillRect(r[0], WALL_Y + WT / 2 - 1.5, r[1] - r[0], 1.5);
    });
    ctx.save(); ctx.fillStyle = '#C6FF3D'; ctx.shadowColor = '#C6FF3D'; ctx.shadowBlur = 10;
    ctx.fillRect(GAP_L - 2, WALL_Y - WT / 2, 2, WT); ctx.fillRect(GAP_R, WALL_Y - WT / 2, 2, WT); ctx.restore();
    // bands
    drawBand(1, heldBy(1)); drawBand(0, heldBy(0));
    // aim line for the player's pull
    if (held && held.y > BAND[0] + 2) {
      var vx = (held.ax - held.x) * K, vy = (BAND[0] - held.y) * K, s = Math.hypot(vx, vy), p = Math.min(1, s / VMAX);
      if (vy < 0 && s > VMIN) {
        if (p <= 0.8) {
          var L = 120 + p * 260, ux = vx / s, uy = vy / s;
          ctx.save(); ctx.setLineDash([2, 9]); ctx.lineCap = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(242,245,250,.75)';
          ctx.beginPath(); ctx.moveTo(held.x + ux * 22, held.y + uy * 22); ctx.lineTo(held.x + ux * L, held.y + uy * L); ctx.stroke(); ctx.restore();
        }
        ctx.save(); ctx.font = '700 13px "Chakra Petch", sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = p > 0.8 ? '#FFC53D' : '#C6FF3D'; ctx.shadowColor = '#000'; ctx.shadowBlur = 6;
        ctx.fillText(Math.round(p * 100) + '%', held.x, Math.max(BAND[0] + 16, held.y - 26)); ctx.restore();
      }
    }
    // trails + discs
    for (var i = 0; i < discs.length; i++) {
      var d = discs[i], sp = Math.hypot(d.vx, d.vy), col = d.y > WALL_Y ? '25,227,255' : '255,71,87';
      if (sp > 220 && !reduced) d.trail.push(d.x, d.y); else if (d.trail.length) d.trail.splice(0, 2);
      if (d.trail.length > 24) d.trail.splice(0, 2);
      if (d.trail.length >= 4) {
        ctx.save(); ctx.lineCap = 'round';
        for (var t = 2; t < d.trail.length; t += 2) {
          var a = t / d.trail.length;
          ctx.strokeStyle = 'rgba(' + col + ',' + (a * 0.55) + ')'; ctx.lineWidth = R * 1.4 * a;
          ctx.beginPath(); ctx.moveTo(d.trail[t - 2], d.trail[t - 1]); ctx.lineTo(d.trail[t], d.trail[t + 1]); ctx.stroke();
        }
        ctx.restore();
      }
    }
    for (i = 0; i < discs.length; i++) {
      d = discs[i];
      var im2 = d.y > WALL_Y ? imYou : imThem, sz = R * 2.35 * (d.held === 0 ? 1.12 : 1);
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.beginPath(); ctx.ellipse(d.x + 2, d.y + 4, R, R * 0.9, 0, 0, Math.PI * 2); ctx.fill();
      if (im2.complete && im2.naturalWidth) ctx.drawImage(im2, d.x - sz / 2, d.y - sz / 2, sz, sz);
      else { ctx.fillStyle = d.y > WALL_Y ? '#19E3FF' : '#FF4757'; ctx.beginPath(); ctx.arc(d.x, d.y, R, 0, Math.PI * 2); ctx.fill(); }
      ctx.shadowColor = ctx.strokeStyle = d.y > WALL_Y ? '#19E3FF' : '#FF4757'; ctx.shadowBlur = d.held === 0 ? 18 : 10;
      ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(d.x, d.y, R + 0.5, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    // particles
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (i = parts.length - 1; i >= 0; i--) {
      var q = parts[i];
      q.t += dt; if (q.t >= q.life) { parts.splice(i, 1); continue; }
      q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.94; q.vy *= 0.94;
      ctx.globalAlpha = 1 - q.t / q.life; ctx.fillStyle = q.col;
      ctx.beginPath(); ctx.arc(q.x, q.y, 2.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (!visible) { last = now; return; }
    var dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    acc += dt;
    while (acc >= STEP) { step(STEP); acc -= STEP; }
    draw(dt);
  }

  // ---------- input ----------
  function toBoard(e) {
    var r = cv.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * CW - MX, y: (e.clientY - r.top) / r.height * CH - MY };
  }
  function grab(p) {
    if (mode !== 'play' || ended || held) return false;
    var best = null, bd = GRAB_R;
    for (var i = 0; i < discs.length; i++) {
      var d = discs[i];
      if (d.held !== -1 || d.y <= WALL_Y + WT / 2) continue;
      if (Math.hypot(d.vx, d.vy) > 400) continue;
      var dd = Math.hypot(d.x - p.x, d.y - p.y);
      if (dd < bd) { bd = dd; best = d; }
    }
    if (!best) return false;
    held = best; held.held = 0; held.vx = held.vy = 0; held.ax = clampX(best.x); held.locked = false; held.trail = [];
    finger = p; cv.classList.add('grab'); buzz(5);
    return true;
  }
  function up() {
    if (!held) return;
    launch(held, 0, held.ax);
    held = null; finger = null; touchId = null; cv.classList.remove('grab');
  }
  // Mouse and pen: pointer events with capture, so a pull can leave the canvas.
  cv.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'touch') return;
    if (grab(toBoard(e))) { e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (er) {} }
  });
  cv.addEventListener('pointermove', function (e) { if (held && e.pointerType !== 'touch') finger = toBoard(e); });
  cv.addEventListener('pointerup', function (e) { if (e.pointerType !== 'touch') up(); });
  cv.addEventListener('pointercancel', function (e) { if (e.pointerType !== 'touch') up(); });
  // Touch: the page still scrolls when a finger lands on empty table; only a grabbed disc blocks scrolling.
  var touchId = null;
  function findTouch(list) { for (var i = 0; i < list.length; i++) if (list[i].identifier === touchId) return list[i]; return null; }
  cv.addEventListener('touchstart', function (e) {
    if (held) { e.preventDefault(); return; }
    var t = e.changedTouches[0];
    if (grab(toBoard(t))) { touchId = t.identifier; e.preventDefault(); }
  }, { passive: false });
  cv.addEventListener('touchmove', function (e) {
    if (!held || touchId === null) return;
    var t = findTouch(e.touches);
    if (t) { finger = toBoard(t); e.preventDefault(); }
  }, { passive: false });
  function touchEnd(e) { if (touchId !== null && findTouch(e.changedTouches)) up(); }
  cv.addEventListener('touchend', touchEnd);
  cv.addEventListener('touchcancel', touchEnd);

  ovB.addEventListener('click', function () {
    if (ovB.dataset.next === '1') { level = Math.min(2, level + 1); syncLvl(); }
    start();
  });
  var lvlBtns = document.querySelectorAll('.lvl button');
  function syncLvl() { lvlBtns.forEach(function (b) { b.setAttribute('aria-pressed', +b.dataset.l === level); }); }
  lvlBtns.forEach(function (b) { b.addEventListener('click', function () { level = +b.dataset.l; syncLvl(); }); });
  if (muteB) muteB.addEventListener('click', function () {
    muted = !muted; muteB.setAttribute('aria-pressed', muted); muteB.textContent = muted ? 'Sound off' : 'Sound on';
  });

  // pause drawing when the board is off screen
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (en) { visible = en[0].isIntersecting; }).observe(cv);
  }
  window.addEventListener('resize', size);
  if ('ResizeObserver' in window) new ResizeObserver(size).observe(cv);
  size(); demo();
  requestAnimationFrame(frame);
  window.SnapGame = {
    start: start,
    setArena: function (n) { arenaName = n; arena(n); },
    setSkin: function (src) { imYou = img(src); }
  };
})();
