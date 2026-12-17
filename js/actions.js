// 돌보기 행동
import { G, now, save, addStat, addLove, mood, ensureDaily, growthTarget, scheduleIfNeededPoop, STAGE_NAMES } from './state.js';
import { $, say, beep, floatFx, burst, prop, petAnim, modal, esc, pick, sleep } from './ui.js';
import { line, letterForLevel, openLetter, petName } from './couple.js';
import { petSVG } from './pet.js';
import { W, BOWL_X, TUB_X, goTo, lock, interrupt, stop, toss, xPct } from './wander.js';

const SNACK_LIMIT = 5;
const PET_LOVE_LIMIT = 12;
const PLAY_PAY_LIMIT = 6; // 하루에 코인 주는 놀이 횟수
const FEED_ENERGY = 10; // 밥 먹으면 차는 에너지
const SNACK_ENERGY = 6; // 간식 먹으면 차는 에너지
const SNACKS = [['🦴', '개껌'], ['🍪', '강아지 쿠키'], ['🍓', '딸기'], ['🧀', '치즈'], ['🍠', '고구마']];
const R = (a, b) => a + Math.random() * (b - a);

// 잠깐 보여주는 표정 (기쁨, 냠냠)
export const temp = { mood: null, until: 0 };
export function showMood(m, ms = 2200) { temp.mood = m; temp.until = now() + ms; G.refresh(); }
export function currentMood() {
  const s = G.s;
  if (!s.sleeping && temp.mood && now() < temp.until) return temp.mood;
  const m = mood(s);
  if (W.face === 'back' && m === 'sulky') return 'back';
  if (W.face === 'blank' && m === 'normal') return 'blank';
  return m;
}

function done() { save(); G.refresh(); }

function blocked() {
  if (G.s.sleeping) { say(line('sleepTalk') || '쿨. (자는 중)'); beep('no'); return true; }
  return false;
}

/** 애정도 올리기 + 레벨업 연출 + 편지 */
export async function gainLove(n) {
  const before = G.s.level;
  const ups = addLove(n);
  floatFx('🐾', xPct() + (Math.random() - 0.5) * 14, 34, { size: 20 });
  if (!ups) return;
  save();
  G.refresh();
  beep('level');
  burst(['🐾', '✨', '⭐'], 10, xPct(), 38);
  for (let lv = before + 1; lv <= G.s.level; lv++) {
    G.s.coins += 30;
    const letter = letterForLevel(lv);
    const go = await modal({
      html: `<div class="pet-mini">${petSVG({ mood: 'happy', stage: G.s.stage, equip: G.s.equip })}</div>
        <h3>애정도 Lv.${lv}</h3><p>${esc(line('levelup') || '좋아진 거 아님. 원래 좋았음.')}</p><div class="reward">🪙 +30${letter ? ' · 💌 편지 도착' : ''}</div>`,
      buttons: letter ? [{ label: '나중에', value: false }, { label: '편지 읽기', value: true, primary: true }] : [{ label: '응', primary: true }],
    });
    if (letter && go) await openLetter(letter);
  }
  save();
  G.refresh();
  await checkGrowth();
}

export async function checkGrowth() {
  const s = G.s;
  const target = growthTarget(s);
  if (target <= s.stage) return;
  const from = s.stage;
  s.stage = target;
  save();
  G.refresh();
  beep('level');
  burst(['✨', '⭐'], 12, xPct(), 45);
  await modal({
    html: `<div class="pet-mini">${petSVG({ mood: 'happy', stage: target, equip: s.equip })}</div>
      <h3>${esc(petName())}, ${['아기', '어린이', '어른'][target]} 됨</h3>
      <p>${STAGE_NAMES[from]} 때보다 조금 커졌다.\n본인은 별로 신경 안 씀.</p>`,
    buttons: [{ label: '오 컸네', primary: true }],
  });
}

let feedN = 0;
export async function feed() {
  const s = G.s;
  if (blocked()) return;
  if (s.stats.hunger >= 92) { interrupt(); say(line('full')); beep('no'); petAnim('wiggle'); return; }
  addStat('hunger', 35);
  addStat('happy', 4);
  addStat('energy', FEED_ENERGY);
  s.coins += 3;
  scheduleIfNeededPoop(s);
  done();
  const release = lock();
  const my = ++feedN;
  const bowl = $('#bowl');
  bowl.textContent = '🍚';
  bowl.classList.add('full');
  await goTo(BOWL_X, { y: 0 });
  showMood('eat', 2300);
  say(line('feed'));
  beep('yum');
  await sleep(2300);
  if (my === feedN) { bowl.textContent = '🥣'; bowl.classList.remove('full'); }
  release();
  gainLove(2);
}

export async function snack() {
  const s = G.s;
  if (blocked()) return;
  ensureDaily(s);
  if (s.sick) { interrupt(); say(line('sickRefuse') || '입맛 없음. 진짜임.'); beep('no'); return; }
  if (s.daily.snacks >= SNACK_LIMIT) { interrupt(); say(line('snackLimit')); beep('no'); petAnim('wiggle'); return; }
  const [ico, name] = pick(SNACKS);
  s.daily.snacks++;
  addStat('hunger', 8);
  addStat('happy', 14);
  addStat('energy', SNACK_ENERGY);
  const wasSulky = s.sulk > 0;
  s.sulk = 0;
  done();
  const release = lock();
  const x = R(0.24, 0.76);
  const flying = toss(ico, x);
  await sleep(380);
  const run = goTo(x, { run: true, y: 0 });
  const el = await flying;
  await run;
  el.remove();
  showMood('eat', 1900);
  say(wasSulky ? line('snackSulk') : line('snack', { snack: name }));
  beep('yum');
  await sleep(1900);
  release();
  gainLove(3);
}

/** 놀아주기: 공 던지면 뛰어가서 물어 온다 */
export async function play() {
  const s = G.s;
  if (blocked()) return;
  if (s.sick) { interrupt(); say(line('sickRefuse') || '지금은 못 놂. 아픔.'); beep('no'); return; }
  if (s.stats.energy < 12) { interrupt(); say(line('tooTired')); beep('no'); return; }
  ensureDaily(s);
  s.daily.plays++;
  const paid = s.daily.plays <= PLAY_PAY_LIMIT;
  addStat('happy', 12);
  addStat('energy', -8);
  if (paid) s.coins += 4;
  if (s.sulk > 0) s.sulk--;
  done();
  const release = lock();
  const x = W.x < 0.5 ? R(0.6, 0.8) : R(0.2, 0.4);
  const flying = toss('🎾', x);
  await sleep(320);
  const run = goTo(x, { run: true, y: R(0, 0.5) });
  const ball = await flying;
  await run;
  ball.remove();
  showMood('happy', 2600);
  await goTo(0.5, { run: true, y: 0 });
  prop('🎾', xPct() + 9, 3, 1400, 26);
  petAnim('jump');
  say(line('play'));
  beep('good');
  await sleep(900);
  release();
  gainLove(paid ? 2 : 1);
}

export async function wash() {
  const s = G.s;
  if (blocked()) return;
  if (s.stats.clean >= 95) { interrupt(); say(line('alreadyClean')); beep('no'); return; }
  const meaningful = s.stats.clean < 80;
  s.stats.clean = 100;
  addStat('happy', 5);
  s.coins += 3;
  done();
  const release = lock();
  await goTo(TUB_X, { y: 0 });
  const x = xPct();
  prop('🛁', x, 1, 2300, 92);
  for (let i = 0; i < 14; i++) floatFx('🫧', x - 14 + Math.random() * 28, 50 + Math.random() * 40, { cls: 'bub', delay: i * 0.08, size: 18 + Math.random() * 18 });
  petAnim('shake');
  showMood('happy', 2300);
  say(line('wash'));
  beep('splash');
  await sleep(2300);
  release();
  if (meaningful) gainLove(2);
}

export function toggleSleep() {
  const s = G.s;
  if (!s.sleeping) {
    if (s.stats.energy >= 90) { interrupt(); say(line('notSleepy')); beep('no'); return; }
    s.sleeping = true;
    stop();
    say(line('sleep'));
    beep('night');
  } else {
    s.sleeping = false;
    stop();
    if (s.stats.energy < 60) { addStat('happy', -5); say(line('wakeGrumpy')); petAnim('wiggle'); }
    else { showMood('happy', 1800); say(line('wake')); petAnim('jump'); }
    beep('pop');
  }
  done();
}

export function cleanPoop() {
  const s = G.s;
  if (blocked()) return;
  if (!s.poops.length) { interrupt(); say(line('noPoop')); beep('no'); return; }
  const n = s.poops.length;
  document.querySelectorAll('.poop').forEach((el) => el.classList.add('gone'));
  setTimeout(() => {
    s.poops = [];
    addStat('clean', 10);
    addStat('happy', 6);
    s.coins += n * 2;
    showMood('happy', 1800);
    say(line('poop'));
    beep('good');
    done();
    gainLove(n);
  }, 450);
}

// ---------- 쓰다듬기 / 톡 치기 ----------
let rubCount = 0;
export function rub(xP, yP) {
  const s = G.s;
  if (s.sleeping) { if (Math.random() < 0.3) say('음냐. 쿨.'); return; }
  interrupt(2500);
  rubCount++;
  ensureDaily(s);
  floatFx(pick(['🐾', '✨', '💭']), xP, yP, { size: 20 });
  beep('pet');
  addStat('happy', 2);
  if (s.sulk > 0) {
    s.sulk--;
    if (s.sulk === 0) { showMood('happy', 2500); say(line('cheer')); petAnim('jump'); burst('✨', 6, xPct(), 40); }
    else if (rubCount % 2 === 0) say(line('sulkPet'));
  } else {
    showMood('happy', 1500);
    if (rubCount % 6 === 0) say(line('pet'));
  }
  if (rubCount % 4 === 0 && s.daily.petLove < PET_LOVE_LIMIT) { s.daily.petLove++; gainLove(1); }
  done();
}

export function tap() {
  const s = G.s;
  if (s.sleeping) { say(line('sleepTalk')); petAnim('wiggle'); return; }
  interrupt(3000);
  petAnim('jump');
  beep('pop');
  const m = mood(s);
  const moodLine = { hungry: 'hungry', dirty: 'dirty', sleepy: 'sleepy', sulky: 'sulky', sick: 'sick' }[m];
  if (moodLine && Math.random() < 0.75) say(line(moodLine));
  else say(Math.random() < 0.4 ? line('love') : line('tap'));
}

/** 행동 버튼 연결 */
export function bindActions() {
  const map = { feed, snack, play, wash, sleep: toggleSleep, poop: cleanPoop };
  document.querySelectorAll('.act').forEach((btn) => {
    btn.addEventListener('click', () => map[btn.dataset.act]());
  });

  // 가나디 터치: 짧게 톡 = 말하기, 문지르기 = 쓰다듬기
  const wrap = $('#pet-wrap');
  const room = $('#room');
  let down = null;
  let moved = 0;
  let acc = 0;
  wrap.addEventListener('pointerdown', (e) => {
    down = { x: e.clientX, y: e.clientY, t: performance.now() };
    moved = 0; acc = 0;
    wrap.setPointerCapture(e.pointerId);
    if (!G.s.sleeping) interrupt(2500);
  });
  wrap.addEventListener('pointermove', (e) => {
    if (!down) return;
    const d = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    moved += d; acc += d;
    down.x = e.clientX; down.y = e.clientY;
    if (acc > 55) {
      acc = 0;
      const r = room.getBoundingClientRect();
      rub(((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100);
    }
  });
  const up = () => {
    if (down && moved < 14 && performance.now() - down.t < 500) tap();
    down = null;
  };
  wrap.addEventListener('pointerup', up);
  wrap.addEventListener('pointercancel', () => { down = null; });
}

export { sleep };
