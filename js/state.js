// 게임 상태 · 시간 흐름 · 저장
const KEY = 'ganadi-save-v2';
const OFFSET_KEY = 'ganadi-debug-offset';

export const DEBUG = new URLSearchParams(location.search).has('debug');
export const clock = { offset: DEBUG ? Number(localStorage.getItem(OFFSET_KEY) || 0) : 0 };
export const now = () => Date.now() + clock.offset;
export function warp(hours) {
  clock.offset += hours * 3600000;
  localStorage.setItem(OFFSET_KEY, String(clock.offset));
}
export function resetWarp() {
  clock.offset = 0;
  localStorage.removeItem(OFFSET_KEY);
}

/** 공유 객체: 상태(s), 메시지(msg), 화면 갱신 함수 */
export const G = { s: null, msg: null, refresh: () => {}, ready: false };

// 시간당 줄어드는 양 — 하루 2~3번(8시간 간격) 들러도 충분하도록
export const RATE = { hunger: 5, happy: 4, clean: 3, energy: 4.5 };
export const SLEEP_RECOVER = 14; // 잠잘 때 시간당 에너지 회복
export const LOVE_PER_LEVEL = 100;
export const COMEBACK_HOURS = 16; // 이만큼 안 오면 삐짐

export function dateKey(t = now()) {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
/** a → b 까지 며칠 (YYYY-MM-DD) */
export function dayDiff(a, b) {
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86400000);
}

export function newState(t = now()) {
  return {
    v: 1,
    petName: '',
    createdAt: t,
    lastTick: t,
    stats: { hunger: 75, happy: 80, clean: 90, energy: 85 },
    love: 0,
    level: 1,
    stage: 0,
    sleeping: false,
    sick: false,
    sickTimer: 0,
    poops: [],
    nextPoopIn: null,
    sulk: 0,
    coins: 50,
    owned: ['bg_basic'],
    // 새 칸은 여기에 null로만 추가 → 옛 저장을 불러오면 merge가 빈 칸만 채움
    equip: { head: null, neck: null, face: null, brow: null, feet: null, bg: 'bg_basic', ceil: null, wallL: null, wallR: null, floorL: null, floorR: null },
    daily: { date: '', snacks: 0, petLove: 0, plays: 0 },
    attend: { last: '', streak: 0, total: 0 },
    readLetters: [],
    seenEvents: [],
    sound: true,
  };
}

function isObj(v) { return v && typeof v === 'object' && !Array.isArray(v); }
function merge(base, saved) {
  for (const k of Object.keys(saved)) {
    if (isObj(base[k]) && isObj(saved[k])) merge(base[k], saved[k]);
    else base[k] = saved[k];
  }
  return base;
}

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      return merge(newState(saved.createdAt), saved);
    }
  } catch (e) { console.warn('save load failed', e); }
  return null;
}
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(G.s)); } catch (e) { console.warn('save failed', e); }
}
export function wipe() { localStorage.removeItem(KEY); }
export function exportSave() { return btoa(unescape(encodeURIComponent(JSON.stringify(G.s)))); }
export function importSave(code) {
  const saved = JSON.parse(decodeURIComponent(escape(atob(code.trim()))));
  if (!saved || !saved.stats) throw new Error('bad save');
  G.s = merge(newState(saved.createdAt), saved);
  save();
}

const clamp = (v) => Math.max(0, Math.min(100, v));

function addPoop(s) {
  if (s.poops.length >= 3) return false;
  const left = Math.random() < 0.5;
  const x = left ? 9 + Math.random() * 15 : 76 + Math.random() * 15;
  s.poops.push({ id: Math.random().toString(36).slice(2, 7), x: Math.round(x) });
  return true;
}

/** 시간 경과 시뮬레이션 (오프라인 포함). 일어난 일 목록을 돌려준다. */
export function simulate(s, hours) {
  const events = [];
  let left = Math.min(hours, 24 * 30);
  while (left > 1e-6) {
    const dt = Math.min(left, 1 / 6);
    step(s, dt, events);
    left -= dt;
  }
  return events;
}

function step(s, dt, ev) {
  const st = s.stats;
  const k = s.sleeping ? 0.45 : 1;
  st.hunger = clamp(st.hunger - RATE.hunger * dt * k);
  st.happy = clamp(st.happy - RATE.happy * dt * k * (s.poops.length ? 1.3 : 1));
  st.clean = clamp(st.clean - (RATE.clean + s.poops.length * 1.5) * dt * k);

  if (s.sleeping) {
    st.energy = clamp(st.energy + SLEEP_RECOVER * dt);
    if (st.energy >= 100) { s.sleeping = false; ev.push('wake'); }
  } else {
    st.energy = clamp(st.energy - RATE.energy * dt);
    if (st.energy <= 0) { s.sleeping = true; ev.push('fallAsleep'); }
  }

  if (s.nextPoopIn != null) {
    s.nextPoopIn -= dt;
    if (s.nextPoopIn <= 0) {
      s.nextPoopIn = null;
      if (addPoop(s)) ev.push('poop');
    }
  }

  // 아픔: 배고프거나 너무 더러운 상태가 6시간 넘게 지속되면(하루 넘게 방치). 밥 먹고 씻으면 저절로 나음.
  const bad = st.hunger < 10 || st.clean < 10;
  s.sickTimer = bad ? s.sickTimer + dt : Math.max(0, s.sickTimer - dt);
  if (!s.sick && s.sickTimer >= 6) { s.sick = true; ev.push('sick'); }
  if (s.sick && st.hunger >= 50 && st.clean >= 50) { s.sick = false; s.sickTimer = 0; ev.push('recover'); }

  // 너무 오래 방치하면 애정도 진행도가 아주 조금 줄어듦 (레벨은 안 내려감)
  if (st.hunger <= 0 && st.happy <= 0) s.love = Math.max(0, s.love - 1 * dt);

  s.lastTick += dt * 3600000;
}

/** 지금 표정 */
export function mood(s) {
  if (s.sleeping) return 'sleep';
  if (s.sick) return 'sick';
  if (s.sulk > 0) return 'sulky';
  const st = s.stats;
  if (st.hunger < 25) return 'hungry';
  if (st.clean < 25 || s.poops.length >= 2) return 'dirty';
  if (st.energy < 25) return 'sleepy';
  if (st.happy < 25) return 'sulky';
  return 'normal';
}

export function addStat(key, n) { G.s.stats[key] = clamp(G.s.stats[key] + n); }

/** 애정도 추가. 레벨업 횟수를 돌려준다. */
export function addLove(n) {
  const s = G.s;
  s.love += n;
  let ups = 0;
  while (s.love >= LOVE_PER_LEVEL) { s.love -= LOVE_PER_LEVEL; s.level += 1; ups++; }
  return ups;
}

export function daysTogether(s = G.s) { return dayDiff(dateKey(s.createdAt), dateKey()) + 1; }

/** 성장 단계 목표: 아기(0) → 어린이(1) → 어른(2) */
export function growthTarget(s = G.s) {
  const days = daysTogether(s);
  if (s.level >= 7 && days >= 7) return 2;
  if (s.level >= 3 && days >= 2) return 1;
  return 0;
}
export const STAGE_NAMES = ['아기', '어린이', '어른'];

export function ensureDaily(s = G.s) {
  const today = dateKey();
  if (s.daily.date !== today) { s.daily = { date: today, snacks: 0, petLove: 0, plays: 0 }; return true; }
  return false;
}

export function scheduleIfNeededPoop(s = G.s) {
  if (s.nextPoopIn == null) s.nextPoopIn = 2 + Math.random() * 2.5;
}
