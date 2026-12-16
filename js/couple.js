// 우리 커플 전용 기능: 대사, D-day, 기념일 이벤트, 편지함
import { G, now, dateKey, dayDiff, save } from './state.js';
import { $, esc, pick, modal, openSheet, closeSheet, rain, burst, beep } from './ui.js';
import { petSVG } from './pet.js';

const FALLBACK = {
  settings: { herName: '지나', nickname: '나지', petName: '가나디', startDate: '2025-03-09', birthday: '02-07', from: '' },
  lines: { tap: ['멍!'] }, events: {}, letters: [],
};

export async function loadMessages() {
  try {
    const res = await fetch('messages.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(res.status);
    const m = await res.json();
    m.settings = { ...FALLBACK.settings, ...(m.settings || {}) };
    m.lines = m.lines || {};
    m.events = m.events || {};
    m.letters = (m.letters || []).slice().sort((a, b) => a.level - b.level);
    return m;
  } catch (e) {
    console.warn('messages.json 을 읽지 못했어요', e);
    return FALLBACK;
  }
}

export const cfg = () => G.msg.settings;
export const petName = () => (G.s && G.s.petName) || cfg().petName || '가나디';

/** {name} {nick} {pet} {days} 바꿔 넣기 */
export function fill(t, extra = {}) {
  const map = { name: cfg().herName, nick: cfg().nickname, pet: petName(), days: ddayNum(), ...extra };
  return String(t).replace(/\{(\w+)\}/g, (m, k) => (k in map ? map[k] : m));
}

const lastLine = {};
export function line(key, extra) {
  const arr = G.msg.lines[key];
  if (!arr || !arr.length) return '';
  let t = pick(arr);
  if (arr.length > 1 && t === lastLine[key]) t = pick(arr);
  lastLine[key] = t;
  return fill(t, extra);
}

export function greetingKey(t = now()) {
  const h = new Date(t).getHours();
  if (h >= 5 && h < 11) return 'morning';
  if (h >= 11 && h < 17) return 'afternoon';
  if (h >= 17 && h < 22) return 'evening';
  return 'night';
}

// ---------- D-day ----------
/** 사귄 날 = 1일 (한국식) */
export function ddayNum(t = now()) { return dayDiff(cfg().startDate, dateKey(t)) + 1; }

function addDays(key, n) {
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}
function nextYearly(mmdd, today) {
  const y = Number(today.slice(0, 4));
  let k = `${y}-${mmdd}`;
  if (dayDiff(today, k) < 0) k = `${y + 1}-${mmdd}`;
  return k;
}
const pretty = (k) => k.replace(/-/g, '.');

export function upcoming() {
  const today = dateKey();
  const n = ddayNum();
  const list = [];
  const base = Math.max(100, Math.ceil(n / 100) * 100);
  for (const h of [base, base + 100]) {
    const k = addDays(cfg().startDate, h - 1);
    list.push({ label: `💗 ${h}일`, date: k, left: dayDiff(today, k) });
  }
  const startMD = cfg().startDate.slice(5);
  const annK = nextYearly(startMD, today);
  const years = Number(annK.slice(0, 4)) - Number(cfg().startDate.slice(0, 4));
  if (years > 0) list.push({ label: `💍 ${years}주년`, date: annK, left: dayDiff(today, annK) });
  const bK = nextYearly(cfg().birthday, today);
  list.push({ label: `🎂 ${cfg().herName} 생일`, date: bK, left: dayDiff(today, bK) });
  const xK = nextYearly('12-25', today);
  list.push({ label: '🎄 크리스마스', date: xK, left: dayDiff(today, xK) });
  return list.sort((a, b) => a.left - b.left);
}

export function showDday() {
  const n = ddayNum();
  const rows = upcoming()
    .map((u) => `<div><span>${u.label} <small class="muted">${pretty(u.date)}</small></span><b>${u.left === 0 ? '오늘!' : 'D-' + u.left}</b></div>`)
    .join('');
  modal({
    html: `<div class="big-ico">💑</div><h3>우리가 함께한 지 <span style="color:var(--accent-d)">${n}일</span></h3>
      <p class="muted">${pretty(cfg().startDate)}부터 쭉</p><div class="dday-list">${rows}</div>`,
    buttons: [{ label: '닫기', primary: true }],
  });
}

// ---------- 오늘의 이벤트 ----------
export function todayEvents(t = now()) {
  const today = dateKey(t);
  const md = today.slice(5);
  const y = today.slice(0, 4);
  const n = ddayNum(t);
  const ev = [];
  const E = G.msg.events || {};
  if (md === cfg().birthday) ev.push({ id: `birthday-${y}`, kind: 'birthday', item: 'hat_party', ico: '🎂', fx: ['🎉', '🎂', '🎈', '✨'], ...E.birthday });
  if (md === '12-24' || md === '12-25') ev.push({ id: `xmas-${y}`, kind: 'christmas', item: 'hat_santa', ico: '🎄', fx: ['❄️', '❄️', '⛄', '✨'], ...E.christmas });
  if (n > 1 && n % 100 === 0) ev.push({ id: `d${n}`, kind: 'hundred', item: 'hat_heart', ico: '💗', fx: ['💗', '💕', '✨', '🌸'], ...E.hundred });
  const years = Number(y) - Number(cfg().startDate.slice(0, 4));
  if (years > 0 && md === cfg().startDate.slice(5)) ev.push({ id: `year-${y}`, kind: 'anniversary', item: 'hat_crown', ico: '💍', fx: ['💍', '💗', '✨', '🌹'], years, ...E.anniversary });
  return ev.map((e) => ({
    ...e,
    title: fill(e.title || '오늘은 특별한 날!', { years: e.years ?? '' }),
    body: fill(e.body || '', { years: e.years ?? '' }),
    banner: fill(e.banner || e.title || '', { years: e.years ?? '' }),
  }));
}

/** 이벤트 날 계속 보이는 연출 */
export function ambientEvent() {
  const ev = todayEvents();
  const banner = $('#event-banner');
  if (!ev.length) { banner.hidden = true; return; }
  banner.hidden = false;
  banner.textContent = ev.map((e) => `${e.ico} ${e.banner}`).join('  ·  ');
}
export function eventRain() {
  const ev = todayEvents();
  if (ev.length) rain(ev[0].fx, ev[0].kind === 'christmas' ? 30 : 22, 5);
}

/** 처음 보는 이벤트면 축하 팝업 + 선물 */
export async function celebrateEvents() {
  for (const e of todayEvents()) {
    if (G.s.seenEvents.includes(e.id)) continue;
    G.s.seenEvents.push(e.id);
    const gift = e.item && !G.s.owned.includes(e.item);
    if (gift) G.s.owned.push(e.item);
    if (e.item) G.s.equip.head = e.item;
    G.s.coins += 100;
    save();
    G.refresh();
    rain(e.fx, 36, 5);
    beep('level');
    await modal({
      html: `<div class="pet-mini">${petSVG({ mood: 'happy', stage: G.s.stage, equip: G.s.equip })}</div>
        <h3>${esc(e.title)}</h3><p>${esc(e.body)}</p>
        <div class="reward">🪙 +100${gift ? ` · ${esc(itemName(e.item))} 선물` : ''}</div>`,
      buttons: [{ label: '고마워 ♡', primary: true }],
    });
  }
}
const ITEM_NAMES = { hat_party: '생일 고깔', hat_santa: '산타 모자', hat_heart: '하트 머리띠', hat_crown: '왕관' };
const itemName = (id) => ITEM_NAMES[id] || '선물';

// ---------- 편지함 ----------
export function unlockedLetters() { return G.msg.letters.filter((l) => l.level <= G.s.level); }
export function unreadCount() {
  return unlockedLetters().filter((l) => !G.s.readLetters.includes(letterId(l))).length;
}
const letterId = (l) => `${l.level}:${l.title}`;

export function letterForLevel(level) { return G.msg.letters.find((l) => l.level === level); }

export function openLetter(l) {
  if (!G.s.readLetters.includes(letterId(l))) { G.s.readLetters.push(letterId(l)); save(); G.refresh(); }
  const from = l.from || cfg().from;
  return modal({
    html: `<div class="big-ico">💌</div><h3>${esc(fill(l.title))}</h3>
      <div class="letter">${esc(fill(l.body))}${from ? `<span class="from">${esc(fill(from))}</span>` : ''}</div>`,
    buttons: [{ label: '꼭 간직할게 ♡', primary: true }],
  });
}

export function openLetters() {
  openSheet('💌 편지함', (body) => {
    const render = () => {
      const all = G.msg.letters;
      if (!all.length) { body.innerHTML = '<p class="muted">아직 편지가 없어요.</p>'; return; }
      body.innerHTML = `<p class="muted">애정도 레벨이 오를 때마다 편지가 하나씩 열려요.</p><div class="list">${all
        .map((l, i) => {
          const open = l.level <= G.s.level;
          const isNew = open && !G.s.readLetters.includes(letterId(l));
          return `<button class="row ${open ? '' : 'locked'}" data-i="${i}">
            <span class="ico">${open ? (isNew ? '💌' : '📨') : '🔒'}</span>
            <span class="txt"><b>${open ? esc(fill(l.title)) : '아직 비밀이에요'}</b><small>${open ? `Lv.${l.level} 편지` : `애정도 Lv.${l.level}에 열려요`}</small></span>
            ${isNew ? '<span class="new">NEW</span>' : ''}</button>`;
        })
        .join('')}</div>`;
      body.querySelectorAll('.row').forEach((r) => {
        r.onclick = async () => {
          const l = all[Number(r.dataset.i)];
          if (l.level > G.s.level) { beep('no'); return; }
          beep('pop');
          closeSheet();
          await openLetter(l);
          openLetters();
        };
      });
    };
    render();
  });
}

export function celebrateSmall(emojis) { burst(emojis, 8, 50, 40); }
