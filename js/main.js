// 시작 · 시간 흐름 · 화면 그리기
import {
  G, DEBUG, now, warp, resetWarp, clock, load, save, wipe, newState, simulate, ensureDaily, dateKey, dayDiff,
  LOVE_PER_LEVEL, COMEBACK_HOURS, STAGE_NAMES, exportSave, importSave,
} from './state.js';
import { $, $$, say, toast, modal, confirmBox, openSheet, closeSheet, initAudio, beep, burst, esc } from './ui.js';
import { mountPet, petSVG } from './pet.js';
import {
  loadMessages, line, ddayNum, showDday, ambientEvent, eventRain, celebrateEvents, openLetters, unreadCount,
  greetingKey, cfg, petName, fill,
} from './couple.js';
import { bindActions, currentMood, gainLove, checkGrowth } from './actions.js';
import { openShop, itemById } from './shop.js';
import { initWander } from './wander.js';

const FURN_SLOTS = ['ceil', 'wallL', 'wallR', 'floorL', 'floorR'];
const ATTEND_REWARD = [20, 25, 30, 35, 40, 45, 100];
let started = false;
let lastDate = '';
let ticks = 0;

async function boot() {
  G.msg = await loadMessages();
  let s = load();
  const first = !s;
  if (!s) { s = newState(); s.petName = cfg().petName; }
  G.s = s;
  const awayH = Math.max(0, (now() - s.lastTick) / 3600000);
  simulate(s, awayH);
  if (!first && awayH >= COMEBACK_HOURS) s.sulk = Math.max(s.sulk, 4);
  G.pending = { first, awayH };
  ensureDaily(s);
  save();

  G.refresh = render;
  bindUI();
  bindActions();
  render();
  initWander();
  splash();
  setInterval(tick, 1000);
  document.addEventListener('visibilitychange', () => (document.hidden ? save() : tick()));
  window.addEventListener('pagehide', save);
  registerSW();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}

// ---------- 시간 흐름 ----------
function tick() {
  const s = G.s;
  const gapH = (now() - s.lastTick) / 3600000;
  if (gapH > 0) {
    const ev = simulate(s, gapH);
    if (gapH >= COMEBACK_HOURS) {
      s.sulk = Math.max(s.sulk, 4);
      if (started) comeback(gapH);
    } else if (started) {
      handleEvents(ev);
    }
  }
  if (started && dateKey() !== lastDate) newDay();
  render();
  if (++ticks % 10 === 0) save();
}

function handleEvents(ev) {
  if (ev.includes('poop')) { say(line('poopMade')); beep('bad'); }
  if (ev.includes('fallAsleep')) say(line('fallAsleep'));
  if (ev.includes('wake')) { say(line('wake')); beep('pop'); }
  if (ev.includes('sick')) say(line('sick'));
  if (ev.includes('recover')) { say(line('recover')); burst('✨', 6, 50, 40); }
}

function comeback(h) {
  say(line('comeback'), 3500);
  const hours = Math.round(h);
  toast(hours >= 24 ? `${Math.floor(hours / 24)}일 만에 왔음. (세고 있었음)` : `${hours}시간 만에 왔음. (세고 있었음)`, 2600);
}

async function newDay() {
  lastDate = dateKey();
  ensureDaily(G.s);
  await attendance();
  await celebrateEvents();
  ambientEvent();
  eventRain();
  await checkGrowth();
}

// ---------- 화면 그리기 ----------
function render() {
  const s = G.s;
  if (!s) return;
  const m = currentMood();
  mountPet($('#pet-svg'), { mood: m, stage: s.stage, equip: s.equip });
  const wrap = $('#pet-wrap');
  for (let i = 0; i < 3; i++) wrap.classList.toggle(`stage-${i}`, i === s.stage);

  for (const k of ['hunger', 'happy', 'clean', 'energy']) {
    const el = $(`.stat[data-k="${k}"]`);
    el.querySelector('i').style.width = s.stats[k].toFixed(1) + '%';
    el.classList.toggle('low', s.stats[k] < 25);
  }
  $('.bar-love i').style.width = ((s.love / LOVE_PER_LEVEL) * 100).toFixed(1) + '%';
  $('#level-label').textContent = `Lv.${s.level}`;
  $('#love-next').textContent = `다음까지 ${Math.ceil(LOVE_PER_LEVEL - s.love)}`;
  $('#coin-label').textContent = s.coins;
  $('#dday-label').textContent = `♥ ${ddayNum()}일`;
  $('#nick-label').textContent = `${cfg().nickname} 전용`;
  const unread = unreadCount();
  $('#letter-badge').hidden = !unread;
  $('#letter-badge').textContent = unread;

  const room = $('#room');
  room.className = `room ${s.equip.bg.replace('_', '-')}${s.sleeping ? ' sleeping' : ''}`;
  for (const slot of FURN_SLOTS) {
    const el = $(`.furn[data-slot="${slot}"]`);
    // 아이콘은 이모지 또는 SVG (꼬똥 인형) → 바뀔 때만 다시 넣음
    const id = s.equip[slot] || '';
    if (el.dataset.id !== id) {
      el.dataset.id = id;
      const it = id && itemById(id);
      el.innerHTML = it ? it.ico : '';
    }
  }
  renderPoops(s);

  const h = new Date(now()).getHours();
  $('#window').className = `window ${h >= 19 || h < 6 || s.equip.bg === 'bg_night' ? 'night' : h >= 16 ? 'evening' : ''}`;

  $('#sleep-ico').textContent = s.sleeping ? '☀️' : '🌙';
  $('#sleep-label').textContent = s.sleeping ? '깨우기' : '재우기';
  $$('.act').forEach((b) => {
    const a = b.dataset.act;
    b.classList.toggle('off', s.sleeping && a !== 'sleep');
    const glow = !s.sleeping && (
      (a === 'feed' && s.stats.hunger < 25) || (a === 'wash' && s.stats.clean < 25) ||
      (a === 'poop' && s.poops.length > 0) || (a === 'sleep' && s.stats.energy < 25) ||
      (a === 'snack' && s.sulk > 0));
    b.classList.toggle('glow', glow);
  });
  $('#stage-label').textContent = `${STAGE_NAMES[s.stage]} ${petName()}${s.sick ? ' · 아파요 🤒' : ''}`;
}

function renderPoops(s) {
  const box = $('#poops');
  const ids = new Set(s.poops.map((p) => p.id));
  box.querySelectorAll('.poop').forEach((el) => { if (!ids.has(el.dataset.id) && !el.classList.contains('gone')) el.remove(); });
  box.querySelectorAll('.poop.gone').forEach((el) => { if (!ids.has(el.dataset.id)) setTimeout(() => el.remove(), 500); });
  for (const p of s.poops) {
    if (box.querySelector(`[data-id="${p.id}"]`)) continue;
    const el = document.createElement('div');
    el.className = 'poop';
    el.dataset.id = p.id;
    el.style.left = p.x + '%';
    el.textContent = '💩';
    box.appendChild(el);
  }
}

// ---------- 시작 화면 ----------
function splash() {
  const c = cfg();
  $('#splash-badge').textContent = `${c.nickname} 전용`;
  $('#splash-title').textContent = `${petName()} 키우기`;
  $('#splash-dday').textContent = `우리가 함께한 지 ${ddayNum()}일째`;
  $('#splash-pet').innerHTML = petSVG({ mood: 'happy', stage: G.s.stage, equip: G.s.equip });
  document.title = `${petName()} 키우기`;
  $('#start-btn').onclick = async () => {
    initAudio();
    beep('yum');
    $('#splash').classList.add('hide');
    setTimeout(() => ($('#splash').hidden = true), 520);
    started = true;
    G.ready = true;
    await startSequence();
  };
}

async function startSequence() {
  const p = G.pending;
  lastDate = dateKey();
  if (p.first) await intro();
  await attendance();
  await celebrateEvents();
  ambientEvent();
  eventRain();
  if (!p.first && p.awayH >= COMEBACK_HOURS) comeback(p.awayH);
  else say(line(greetingKey()), 3200);
  await checkGrowth();
}

async function intro() {
  await modal({
    html: `<div class="pet-mini">${petSVG({ mood: 'happy', stage: 0 })}</div>
      <h3>${esc(petName())}. 왔다.</h3>
      <p>${esc(fill(G.msg.lines.intro?.[0] || '오늘부터 {name}가 키움.\n밥 주면 됨. 간단함.'))}</p>
      <p class="muted">톡 치면 말하고, 문지르면 쓰다듬어져요.\n혼자 방을 돌아다니니까 가끔 들여다봐 주세요.\n하루 2~3번이면 충분해요.</p>`,
    buttons: [{ label: '잘 부탁해', primary: true }],
  });
  if (unreadCount()) toast('💌 편지함에 첫 편지가 와 있어요', 2600);
}

async function attendance() {
  const s = G.s;
  const today = dateKey();
  if (s.attend.last === today) return;
  const cont = s.attend.last && dayDiff(s.attend.last, today) === 1;
  s.attend.streak = cont ? s.attend.streak + 1 : 1;
  s.attend.last = today;
  s.attend.total++;
  const idx = (s.attend.streak - 1) % 7;
  const coins = ATTEND_REWARD[idx];
  s.coins += coins;
  save();
  render();
  await modal({
    html: `<div class="big-ico">📅</div><h3>출석 ${s.attend.streak}일째!</h3>
      <div class="stamps">${ATTEND_REWARD.map((r, i) => `<div class="stamp ${i <= idx ? 'got' : ''} ${i === idx ? 'today' : ''}">${i <= idx ? '' : i === 6 ? '🎁' : r}</div>`).join('')}</div>
      <div class="reward">🪙 +${coins}</div><p>${esc(line('attend'))}</p>`,
    buttons: [{ label: '받기!', primary: true }],
  });
  beep('coin');
  gainLove(5);
}

// ---------- 버튼들 ----------
function bindUI() {
  $('#dday-btn').onclick = () => { beep('pop'); showDday(); };
  $('#letter-btn').onclick = () => { beep('pop'); openLetters(); };
  $('#shop-btn').onclick = () => { beep('pop'); openShop(); };
  $('#settings-btn').onclick = () => { beep('pop'); openSettings(); };
}

function openSettings() {
  openSheet('⚙️ 설정', (body) => {
    const s = G.s;
    body.innerHTML = `
      <div class="field"><label>가나디 이름</label>
        <div class="inline"><input id="set-name" maxlength="10" value="${esc(petName())}"><button class="btn btn-small btn-primary" id="set-name-ok">바꾸기</button></div></div>
      <div class="field"><label>소리</label>
        <div class="inline"><button class="btn btn-small" id="set-sound">${s.sound ? '🔔 켜짐' : '🔕 꺼짐'}</button></div></div>
      <div class="field"><label>백업 (폰을 바꾸거나 데이터가 지워질 때를 대비해요)</label>
        <div class="inline"><button class="btn btn-small" id="set-export">📋 백업 코드 복사</button></div>
        <textarea id="set-code" placeholder="백업 코드를 여기에 붙여넣고 불러오기"></textarea>
        <div class="inline"><button class="btn btn-small" id="set-import">📥 불러오기</button></div></div>
      <div class="field"><label>처음부터 다시</label>
        <div class="inline"><button class="btn btn-small" id="set-reset">🔄 처음부터 키우기</button></div></div>
      <p class="muted">함께한 지 ${ddayNum()}일 · 키운 지 ${dayDiff(dateKey(s.createdAt), dateKey()) + 1}일 · 출석 ${s.attend.total}번<br>${esc(cfg().herName)} 전용으로 만듦</p>
      ${DEBUG ? `<div class="debug"><b>🛠 디버그</b> <span class="muted">${new Date(now()).toLocaleString('ko-KR')}</span>
        <div class="inline" style="margin-top:8px">
          <button class="btn btn-small" data-warp="1">+1시간</button><button class="btn btn-small" data-warp="8">+8시간</button>
          <button class="btn btn-small" data-warp="24">+1일</button><button class="btn btn-small" id="dbg-coin">🪙+500</button>
          <button class="btn btn-small" id="dbg-love">💕+50</button><button class="btn btn-small" id="dbg-reset">시간 원래대로</button></div>
        <div class="inline" style="margin-top:8px"><input id="dbg-date" placeholder="날짜로 이동 2027-02-07"><button class="btn btn-small" id="dbg-go">이동</button></div></div>` : ''}`;

    $('#set-name-ok').onclick = () => {
      const v = $('#set-name').value.trim();
      if (!v) return;
      s.petName = v; save(); render(); beep('good'); toast(`이제 이름은 ${v}!`);
    };
    $('#set-sound').onclick = (e) => { s.sound = !s.sound; save(); e.target.textContent = s.sound ? '🔔 켜짐' : '🔕 꺼짐'; beep('pop'); };
    $('#set-export').onclick = async () => {
      const code = exportSave();
      $('#set-code').value = code;
      try { await navigator.clipboard.writeText(code); toast('복사했어요! 메모장에 보관해 두세요'); }
      catch { toast('아래 코드를 길게 눌러 복사해 주세요'); }
    };
    $('#set-import').onclick = async () => {
      const code = $('#set-code').value;
      if (!code.trim()) return;
      if (!(await confirmBox('<h3>불러올까요?</h3><p>지금 키우던 정보는 백업 코드 내용으로 바뀌어요.</p>', '불러오기', '취소'))) return;
      try { importSave(code); location.reload(); } catch { toast('백업 코드가 올바르지 않아요 🥲'); }
    };
    $('#set-reset').onclick = async () => {
      if (!(await confirmBox('<div class="big-ico">🥺</div><h3>정말 처음부터?</h3><p>코인, 아이템, 애정도가 모두 사라져요.\n(편지는 다시 처음부터 열려요)</p>', '처음부터', '아니'))) return;
      if (!(await confirmBox('<h3>진짜 진짜?</h3><p>되돌릴 수 없어요!</p>', '응, 처음부터', '취소'))) return;
      wipe();
      location.reload();
    };
    if (DEBUG) {
      body.querySelectorAll('[data-warp]').forEach((b) => (b.onclick = () => { warp(Number(b.dataset.warp)); tick(); closeSheet(); }));
      $('#dbg-coin').onclick = () => { s.coins += 500; save(); render(); toast('🪙 +500'); };
      $('#dbg-love').onclick = () => { closeSheet(); gainLove(50); };
      $('#dbg-reset').onclick = () => { resetWarp(); s.lastTick = Math.min(s.lastTick, now()); save(); location.reload(); };
      $('#dbg-go').onclick = () => {
        const v = $('#dbg-date').value.trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return toast('YYYY-MM-DD 형식으로');
        const [y, mo, d] = v.split('-').map(Number);
        const cur = new Date(now());
        const target = new Date(y, mo - 1, d, cur.getHours(), cur.getMinutes());
        if (target.getTime() < now()) { clock.offset += target.getTime() - now(); s.lastTick = now(); localStorage.setItem('ganadi-debug-offset', String(clock.offset)); }
        else warp((target.getTime() - now()) / 3600000);
        closeSheet(); tick();
      };
    }
  });
}

function registerSW() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:' || DEBUG) return;
  navigator.serviceWorker.register('sw.js').catch((e) => console.warn('sw', e));
}

boot();
