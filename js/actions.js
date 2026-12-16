// 돌보기 행동
import { G, now, save, addStat, addLove, mood, ensureDaily, growthTarget, scheduleIfNeededPoop, STAGE_NAMES } from './state.js';
import { $, say, toast, beep, floatFx, burst, prop, petAnim, modal, esc, pick, sleep } from './ui.js';
import { line, letterForLevel, openLetter, petName } from './couple.js';
import { petSVG } from './pet.js';
import { openGameMenu } from './minigames.js';

const SNACK_LIMIT = 5;
const PET_LOVE_LIMIT = 12;
const SNACKS = [['🦴', '개껌'], ['🍪', '강아지 쿠키'], ['🍓', '딸기'], ['🧀', '치즈'], ['🍠', '고구마']];

// 잠깐 보여주는 표정 (기쁨, 냠냠)
export const temp = { mood: null, until: 0 };
export function showMood(m, ms = 2200) { temp.mood = m; temp.until = now() + ms; G.refresh(); }
export function currentMood() {
  const s = G.s;
  if (!s.sleeping && temp.mood && now() < temp.until) return temp.mood;
  return mood(s);
}

function done() { save(); G.refresh(); }

function blocked() {
  if (G.s.sleeping) { say(line('sleepTalk') || '쿨쿨...'); beep('no'); return true; }
  return false;
}

/** 애정도 올리기 + 레벨업 연출 + 편지 */
export async function gainLove(n) {
  const before = G.s.level;
  const ups = addLove(n);
  floatFx('💕', 50 + (Math.random() - 0.5) * 20, 30, { size: 22 });
  if (!ups) return;
  save();
  G.refresh();
  beep('level');
  burst(['💗', '💕', '✨'], 10, 50, 38);
  for (let lv = before + 1; lv <= G.s.level; lv++) {
    G.s.coins += 30;
    const letter = letterForLevel(lv);
    const go = await modal({
      html: `<div class="pet-mini">${petSVG({ mood: 'happy', stage: G.s.stage, equip: G.s.equip })}</div>
        <h3>애정도 Lv.${lv}!</h3><p>${esc(line('levelup') || '더 좋아졌어!')}</p><div class="reward">🪙 +30${letter ? ' · 💌 편지 도착' : ''}</div>`,
      buttons: letter ? [{ label: '나중에', value: false }, { label: '편지 읽기', value: true, primary: true }] : [{ label: '좋아!', primary: true }],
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
  burst(['✨', '⭐', '💫'], 12, 50, 45);
  await modal({
    html: `<div class="pet-mini">${petSVG({ mood: 'happy', stage: target, equip: s.equip })}</div>
      <h3>${esc(petName())}가 ${['아기로', '어린이로', '어른으로'][target]} 자랐어요!</h3>
      <p>${STAGE_NAMES[from]} 시절도 귀여웠지만\n지금도 정말 귀여워요 ✨</p>`,
    buttons: [{ label: '와아!', primary: true }],
  });
}

export function feed() {
  const s = G.s;
  if (blocked()) return;
  if (s.stats.hunger >= 92) { say(line('full')); beep('no'); petAnim('wiggle'); return; }
  addStat('hunger', 35);
  addStat('happy', 4);
  s.coins += 2;
  scheduleIfNeededPoop(s);
  prop('🍚', 66, 6, 2300);
  showMood('eat', 2300);
  say(line('feed'));
  beep('yum');
  done();
  gainLove(2);
}

export function snack() {
  const s = G.s;
  if (blocked()) return;
  ensureDaily(s);
  if (s.sick) { say(line('sickRefuse') || '입맛이 없어...'); beep('no'); return; }
  if (s.daily.snacks >= SNACK_LIMIT) { say(line('snackLimit')); beep('no'); petAnim('wiggle'); return; }
  const [ico, name] = pick(SNACKS);
  s.daily.snacks++;
  addStat('hunger', 8);
  addStat('happy', 14);
  const wasSulky = s.sulk > 0;
  s.sulk = 0;
  prop(ico, 64, 8, 1900);
  showMood('eat', 1900);
  say(wasSulky ? line('snackSulk') : line('snack', { snack: name }));
  beep('yum');
  done();
  gainLove(3);
}

export function play() {
  const s = G.s;
  if (blocked()) return;
  if (s.sick) { say(line('sickRefuse') || '아파서 못 놀겠어...'); beep('no'); return; }
  if (s.stats.energy < 12) { say(line('tooTired')); beep('no'); return; }
  openGameMenu();
}

export function wash() {
  const s = G.s;
  if (blocked()) return;
  if (s.stats.clean >= 95) { say(line('alreadyClean')); beep('no'); return; }
  const meaningful = s.stats.clean < 80;
  s.stats.clean = 100;
  addStat('happy', 5);
  s.coins += 2;
  for (let i = 0; i < 14; i++) floatFx('🫧', 30 + Math.random() * 40, 50 + Math.random() * 40, { cls: 'bub', delay: i * 0.08, size: 18 + Math.random() * 18 });
  prop('🛁', 30, 4, 2000);
  petAnim('shake');
  showMood('happy', 2200);
  say(line('wash'));
  beep('splash');
  done();
  if (meaningful) gainLove(2);
}

export function toggleSleep() {
  const s = G.s;
  if (!s.sleeping) {
    if (s.stats.energy >= 90) { say(line('notSleepy')); beep('no'); return; }
    s.sleeping = true;
    say(line('sleep'));
    beep('night');
  } else {
    s.sleeping = false;
    if (s.stats.energy < 60) { addStat('happy', -5); say(line('wakeGrumpy')); petAnim('wiggle'); }
    else { showMood('happy', 1800); say(line('wake')); petAnim('jump'); }
    beep('pop');
  }
  done();
}

export function cleanPoop() {
  const s = G.s;
  if (blocked()) return;
  if (!s.poops.length) { say(line('noPoop')); beep('no'); return; }
  const n = s.poops.length;
  document.querySelectorAll('.poop').forEach((el) => el.classList.add('gone'));
  setTimeout(() => {
    s.poops = [];
    addStat('clean', 10);
    addStat('happy', 6);
    s.coins += n;
    showMood('happy', 1800);
    say(line('poop'));
    beep('good');
    done();
    gainLove(n);
  }, 450);
}

// ---------- 쓰다듬기 / 톡 치기 ----------
let rubCount = 0;
export function rub(xPct, yPct) {
  const s = G.s;
  if (s.sleeping) { if (Math.random() < 0.3) say('음냐... 쿨...'); return; }
  rubCount++;
  ensureDaily(s);
  floatFx(pick(['💗', '💕', '💖']), xPct, yPct, { size: 22 });
  beep('pet');
  addStat('happy', 2);
  if (s.sulk > 0) {
    s.sulk--;
    if (s.sulk === 0) { showMood('happy', 2500); say(line('cheer')); petAnim('jump'); burst('💗', 6, 50, 40); }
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
  petAnim('jump');
  beep('pop');
  const m = mood(s);
  const moodLine = { hungry: 'hungry', dirty: 'dirty', sleepy: 'sleepy', sulky: 'sulky', sick: 'sick' }[m];
  if (moodLine && Math.random() < 0.75) say(line(moodLine));
  else say(Math.random() < 0.45 ? line('love') : line('tap'));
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
