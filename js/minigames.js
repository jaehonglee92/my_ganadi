// 미니게임 3종: 간식 받아먹기 · 공 던지기 · 기억력 카드
import { G, save, addStat, ensureDaily } from './state.js';
import { $, openSheet, closeSheet, beep, esc, pick, toast } from './ui.js';
import { petImage } from './pet.js';
import { gainLove, showMood } from './actions.js';
import { line } from './couple.js';

const GAMES = [
  { id: 'catch', ico: '🍪', name: '간식 받아먹기', desc: '떨어지는 간식을 받아먹어요', rule: '화면을 좌우로 문질러서 가나디를 움직여요.\n🦴🍪🍓🍖 는 냠냠!\n🧅 양파, 🍫 초콜릿은 강아지한테 위험해요!\n\n30초 동안 받은 점수만큼 코인을 받아요.' },
  { id: 'fetch', ico: '🎾', name: '공 던지기', desc: '공을 던져서 가나디가 받게 해요', rule: '공을 위로 휙 밀어서 던져요.\n좌우로 움직이는 가나디 입에 맞추면 성공!\n가운데로 맞추면 퍼펙트 ✨\n\n공은 10개예요.' },
  { id: 'memory', ico: '🃏', name: '기억력 카드', desc: '같은 그림 두 장을 찾아요', rule: '처음에 잠깐 카드를 보여줘요.\n같은 그림 두 장을 찾아서 뒤집어요.\n적게 뒤집을수록 코인을 많이 받아요!' },
];

let current = null; // 실행 중인 게임 정리 함수

export function openGameMenu() {
  openSheet('🎾 같이 놀기', (body) => {
    body.innerHTML = `<p class="muted">놀면 행복이 오르고 에너지가 조금 줄어요. (하루 3번까지 애정도도 올라요)</p>
      <div class="list">${GAMES.map((g) => `<button class="row" data-id="${g.id}"><span class="ico">${g.ico}</span><span class="txt"><b>${g.name}</b><small>${g.desc}</small></span><span>▶</span></button>`).join('')}</div>`;
    body.querySelectorAll('.row').forEach((r) => {
      r.onclick = () => { beep('pop'); closeSheet(); startGame(r.dataset.id); };
    });
  });
}

function startGame(id) {
  const g = GAMES.find((x) => x.id === id);
  const el = $('#game');
  const stage = $('#game-stage');
  const hud = $('#game-hud');
  el.hidden = false;
  $('#game-title').textContent = `${g.ico} ${g.name}`;
  stage.innerHTML = '';
  hud.innerHTML = '';
  card(stage, `<div class="big-ico">${g.ico}</div><h3>${g.name}</h3><p>${esc(g.rule)}</p><button class="btn btn-primary btn-big" data-go>시작!</button>`, (c) => {
    c.querySelector('[data-go]').onclick = () => {
      beep('pop');
      c.remove();
      const run = { catch: catchGame, fetch: fetchGame, memory: memoryGame }[id];
      current = run(stage, hud, (coins, summary) => finish(g, coins, summary));
    };
  });
  $('#game-close').onclick = () => quitGame();
}

function card(stage, html, onMount) {
  const c = document.createElement('div');
  c.className = 'game-card';
  c.innerHTML = html;
  stage.appendChild(c);
  onMount && onMount(c);
  return c;
}

function quitGame() {
  if (current) { current(); current = null; }
  $('#game').hidden = true;
  $('#game-stage').innerHTML = '';
  G.refresh();
}

function finish(g, coins, summary) {
  if (current) { current(); current = null; }
  const s = G.s;
  ensureDaily(s);
  s.daily.games++;
  s.coins += coins;
  addStat('happy', 14);
  addStat('energy', -12);
  save();
  beep('coin');
  const stage = $('#game-stage');
  card(stage, `<div class="big-ico">🏆</div><h3>${esc(summary)}</h3><div class="reward">🪙 +${coins}</div>
    <p>${esc(line('gameEnd'))}</p>
    <div class="modal-btns" style="width:100%;max-width:300px"><button class="btn" data-out>그만할래</button><button class="btn btn-primary" data-again>한 번 더!</button></div>`, (c) => {
    c.querySelector('[data-out]').onclick = () => { quitGame(); showMood('happy', 2500); };
    c.querySelector('[data-again]').onclick = () => {
      if (G.s.stats.energy < 12) { toast('가나디가 너무 졸려해요 😪'); return; }
      startGame(g.id);
    };
  });
  if (s.daily.games <= 3) gainLove(4);
}

function hudChips(hud, items) {
  hud.innerHTML = items.map(([k, v]) => `<span class="chip" data-k="${k}">${v}</span>`).join('');
  return (k, v) => { const c = hud.querySelector(`[data-k="${k}"]`); if (c) c.textContent = v; };
}

function setupCanvas(stage) {
  const cv = document.createElement('canvas');
  stage.appendChild(cv);
  const ctx = cv.getContext('2d');
  const size = { W: 0, H: 0 };
  const resize = () => {
    const r = stage.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    size.W = r.width; size.H = r.height;
    cv.width = r.width * dpr; cv.height = r.height * dpr;
    cv.style.width = r.width + 'px'; cv.style.height = r.height + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener('resize', resize);
  return { cv, ctx, size, off: () => window.removeEventListener('resize', resize) };
}

function emoji(ctx, e, x, y, px) {
  ctx.font = `${px}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(e, x, y);
}
function popText(list, text, x, y, color) { list.push({ text, x, y, life: 0.8, color }); }
function drawPops(ctx, list, dt) {
  for (const p of list) {
    p.life -= dt; p.y -= 40 * dt;
    ctx.globalAlpha = Math.max(0, p.life / 0.8);
    ctx.font = '22px Jua, sans-serif';
    ctx.fillStyle = p.color;
    ctx.textAlign = 'center';
    ctx.fillText(p.text, p.x, p.y);
  }
  ctx.globalAlpha = 1;
  return list.filter((p) => p.life > 0);
}

const PET_RATIO = 520 / 348;
function petImgs() {
  const o = { stage: G.s.stage, equip: G.s.equip };
  return { normal: petImage({ ...o, mood: 'normal' }), happy: petImage({ ...o, mood: 'eat' }), joy: petImage({ ...o, mood: 'happy' }), ouch: petImage({ ...o, mood: 'sulky' }), want: petImage({ ...o, mood: 'hungry' }) };
}

// ---------- 1. 간식 받아먹기 ----------
function catchGame(stage, hud, end) {
  const { cv, ctx, size, off } = setupCanvas(stage);
  const imgs = petImgs();
  const set = hudChips(hud, [['t', '⏱ 30'], ['s', '⭐ 0']]);
  const GOOD = [['🦴', 1, 5], ['🍪', 1, 5], ['🍓', 2, 3], ['🍖', 3, 1]];
  const BAD = [['🧅', -2], ['🍫', -2]];
  const DUR = 30;
  const pet = { x: size.W / 2, tx: size.W / 2 };
  let items = [], pops = [], score = 0, t = 0, spawn = 0.4, face = 'normal', faceT = 0, last = performance.now(), raf, alive = true;

  const move = (e) => { const r = cv.getBoundingClientRect(); pet.tx = e.clientX - r.left; };
  cv.addEventListener('pointerdown', move);
  cv.addEventListener('pointermove', move);

  const weighted = () => {
    const total = GOOD.reduce((a, g) => a + g[2], 0);
    let r = Math.random() * total;
    for (const g of GOOD) { r -= g[2]; if (r <= 0) return g; }
    return GOOD[0];
  };

  function loop(ts) {
    if (!alive) return;
    const dt = Math.min(0.05, (ts - last) / 1000); last = ts; t += dt;
    const { W, H } = size;
    const pw = Math.min(120, W * 0.3), ph = pw * PET_RATIO;
    const top = H - ph - 6;
    spawn -= dt;
    if (spawn <= 0) {
      spawn = Math.max(0.32, 0.85 - t * 0.017);
      const bad = Math.random() < 0.2 + t * 0.004;
      const [e, p] = bad ? pick(BAD) : weighted();
      items.push({ e, p, x: 24 + Math.random() * (W - 48), y: -24, v: 150 + t * 7 + Math.random() * 70 });
    }
    pet.tx = Math.max(pw / 2, Math.min(W - pw / 2, pet.tx));
    pet.x += (pet.tx - pet.x) * Math.min(1, dt * 14);
    for (const it of items) {
      it.y += it.v * dt;
      if (!it.hit && it.y > top + ph * 0.12 && it.y < top + ph * 0.5 && Math.abs(it.x - pet.x) < pw * 0.42) {
        it.hit = true;
        score = Math.max(0, score + it.p);
        face = it.p > 0 ? 'happy' : 'ouch'; faceT = 0.45;
        popText(pops, it.p > 0 ? `+${it.p}` : `${it.p}`, it.x, top, it.p > 0 ? '#ff6b8f' : '#7a8cff');
        beep(it.p > 0 ? 'good' : 'bad');
      }
    }
    items = items.filter((it) => !it.hit && it.y < H + 30);
    faceT -= dt; if (faceT <= 0) face = 'normal';

    ctx.clearRect(0, 0, W, H);
    for (const it of items) emoji(ctx, it.e, it.x, it.y, 34);
    const img = imgs[face] || imgs.normal;
    if (img.complete) ctx.drawImage(img, pet.x - pw / 2, top, pw, ph);
    pops = drawPops(ctx, pops, dt);
    set('t', `⏱ ${Math.max(0, Math.ceil(DUR - t))}`);
    set('s', `⭐ ${score}`);
    if (t >= DUR) { alive = false; end(Math.min(60, score), `${score}점!`); return; }
    raf = requestAnimationFrame(loop);
  }
  raf = requestAnimationFrame(loop);
  return () => { alive = false; cancelAnimationFrame(raf); off(); };
}

// ---------- 2. 공 던지기 ----------
function fetchGame(stage, hud, end) {
  const { cv, ctx, size, off } = setupCanvas(stage);
  const imgs = petImgs();
  const TOTAL = 10;
  const set = hudChips(hud, [['b', `🎾 ${TOTAL}`], ['s', '⭐ 0']]);
  let left = TOTAL, score = 0, t = 0, last = performance.now(), raf, alive = true, pops = [];
  let ball = null, start = null, face = 'want', faceT = 0, resetT = 0, combo = 0;
  const petState = { x: size.W / 2, phase: Math.random() * 6 };

  const home = () => ({ x: size.W / 2, y: size.H - 64, vx: 0, vy: 0, fly: false, r: 1, done: false });
  ball = home();

  cv.addEventListener('pointerdown', (e) => {
    if (ball.fly || resetT > 0 || left <= 0) return;
    const r = cv.getBoundingClientRect();
    start = { x: e.clientX - r.left, y: e.clientY - r.top, t: performance.now() };
  });
  cv.addEventListener('pointerup', (e) => {
    if (!start || ball.fly) { start = null; return; }
    const r = cv.getBoundingClientRect();
    let dx = e.clientX - r.left - start.x, dy = e.clientY - r.top - start.y;
    start = null;
    if (dy > -20) { dx = 0; dy = -1; } // 톡 치면 똑바로
    const len = Math.hypot(dx, dy);
    const sp = size.H * 1.25;
    ball.vx = (dx / len) * sp; ball.vy = (dy / len) * sp; ball.fly = true;
    left--; beep('pop');
  });

  function loop(ts) {
    if (!alive) return;
    const dt = Math.min(0.05, (ts - last) / 1000); last = ts; t += dt;
    const { W, H } = size;
    const pw = Math.min(110, W * 0.28), ph = pw * PET_RATIO;
    const petY = H * 0.06;
    const round = TOTAL - left;
    const speed = 1.1 + round * 0.16;
    petState.phase += dt * speed;
    petState.x = W / 2 + Math.sin(petState.phase) * (W / 2 - pw / 2 - 8);
    const mouthY = petY + ph * 0.42;

    if (ball.fly && !ball.done) {
      ball.x += ball.vx * dt; ball.y += ball.vy * dt;
      if (ball.x < 16 || ball.x > W - 16) { ball.vx *= -1; ball.x = Math.max(16, Math.min(W - 16, ball.x)); }
      const startY = H - 64;
      ball.r = 1 - Math.min(1, (startY - ball.y) / (startY - mouthY)) * 0.45;
      if (ball.y <= mouthY) {
        const d = Math.abs(ball.x - petState.x);
        ball.done = true; resetT = 0.8;
        if (d < pw * 0.16) { score += 3; combo++; face = 'joy'; faceT = 0.8; popText(pops, '퍼펙트 +3', petState.x, mouthY + 40, '#ff6b8f'); beep('good'); ball.caught = true; }
        else if (d < pw * 0.46) { score += 1; combo++; face = 'happy'; faceT = 0.8; popText(pops, '캐치 +1', petState.x, mouthY + 40, '#ff8f6b'); beep('good'); ball.caught = true; }
        else { combo = 0; face = 'ouch'; faceT = 0.8; popText(pops, '앗...', ball.x, mouthY + 40, '#7a8cff'); beep('bad'); }
      }
    } else if (ball.done) {
      if (!ball.caught) { ball.y += ball.vy * dt; ball.x += ball.vx * dt; }
      else { ball.x = petState.x; ball.y = mouthY + 6; }
    }
    if (resetT > 0) {
      resetT -= dt;
      if (resetT <= 0) {
        if (left <= 0) { alive = false; end(score * 2, `${score}점!`); return; }
        ball = home();
      }
    }
    faceT -= dt; if (faceT <= 0) face = 'want';

    ctx.clearRect(0, 0, W, H);
    // 바닥 표시
    ctx.fillStyle = 'rgba(255,143,171,.15)';
    ctx.beginPath(); ctx.ellipse(W / 2, H - 64, 46, 16, 0, 0, Math.PI * 2); ctx.fill();
    const img = imgs[face] || imgs.normal;
    if (img.complete) ctx.drawImage(img, petState.x - pw / 2, petY, pw, ph);
    if (!(ball.done && !ball.caught && ball.y < -30)) emoji(ctx, '🎾', ball.x, ball.y, 40 * ball.r);
    if (!ball.fly && resetT <= 0 && left > 0) {
      ctx.font = '16px Jua, sans-serif'; ctx.fillStyle = '#b07a86'; ctx.textAlign = 'center';
      ctx.fillText('↑ 위로 휙!', W / 2, H - 18);
    }
    pops = drawPops(ctx, pops, dt);
    set('b', `🎾 ${left}`);
    set('s', `⭐ ${score}`);
    raf = requestAnimationFrame(loop);
  }
  raf = requestAnimationFrame(loop);
  return () => { alive = false; cancelAnimationFrame(raf); off(); };
}

// ---------- 3. 기억력 카드 ----------
function memoryGame(stage, hud, end) {
  const set = hudChips(hud, [['m', '👆 0번']]);
  const faces = ['🦴', '🍪', '🎀', '🧸', '🍓', '🎾', '🌷', '🐾'].sort(() => Math.random() - 0.5).slice(0, 6);
  const deck = [...faces, ...faces].sort(() => Math.random() - 0.5);
  const grid = document.createElement('div');
  grid.className = 'mem-grid';
  grid.innerHTML = deck.map((e, i) => `<button class="mem-card open" data-i="${i}"><span class="in"><span class="f">🐾</span><span class="b">${e}</span></span></button>`).join('');
  stage.appendChild(grid);
  let first = null, lock = true, moves = 0, matched = 0, alive = true;
  const timers = [];
  timers.push(setTimeout(() => { grid.querySelectorAll('.mem-card').forEach((c) => c.classList.remove('open')); lock = false; }, 1600));

  grid.addEventListener('click', (e) => {
    const c = e.target.closest('.mem-card');
    if (!c || lock || c.classList.contains('open') || c.classList.contains('done')) return;
    c.classList.add('open');
    beep('pop');
    if (!first) { first = c; return; }
    moves++;
    set('m', `👆 ${moves}번`);
    const a = first, b = c;
    first = null;
    if (deck[a.dataset.i] === deck[b.dataset.i]) {
      a.classList.add('done'); b.classList.add('done');
      matched++;
      beep('good');
      if (matched === faces.length) {
        lock = true;
        const coins = Math.max(10, Math.min(45, 45 - (moves - 6) * 3));
        timers.push(setTimeout(() => alive && end(coins, `${moves}번 만에 다 찾았어!`), 700));
      }
    } else {
      lock = true;
      timers.push(setTimeout(() => { a.classList.remove('open'); b.classList.remove('open'); lock = false; }, 750));
    }
  });
  return () => { alive = false; timers.forEach(clearTimeout); };
}
