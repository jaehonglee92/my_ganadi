// 가나디가 방을 혼자 돌아다니게 하기
// 위치: x = 방 너비 비율 (가나디 가운데, 0~1), y = 깊이 (0 = 맨 앞, 1 = 조금 뒤)
import { G, mood } from './state.js';
import { $, say } from './ui.js';
import { line } from './couple.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const R = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pickW = (list) => {
  let r = Math.random() * list.reduce((a, [, w]) => a + w, 0);
  for (const [k, w] of list) if ((r -= w) < 0) return k;
  return list[0][0];
};

/** 지금 상태. face: 표정 덮어쓰기 ('back' 뒤돌기, 'blank' 멍때리기) */
export const W = { x: 0.42, y: 0.2, dir: 1, face: null, busy: 0 };
export const BOWL_X = 0.66;
export const TUB_X = 0.32;

let room, wrap, svgBox, bubble;
let size = { rw: 360, rh: 400 };
let pose = '';
let target = null; // { x, y, speed, until, resolve }
let nextAt = 0; // 다음 행동을 고를 시각 (performance.now 기준)
let last = 0;
let lastDir = 0;
let token = 0;

export function initWander() {
  room = $('#room');
  wrap = $('#pet-wrap');
  svgBox = $('#pet-svg');
  bubble = $('#bubble');
  const measure = () => { size = { rw: room.clientWidth || 360, rh: room.clientHeight || 400 }; apply(); };
  new ResizeObserver(measure).observe(room);
  measure();
  nextAt = performance.now() + 1500;
  requestAnimationFrame(frame);
}

function petW() { return size.rh * 0.48 * (348 / 520); }
function bounds() {
  const m = (petW() * 0.42) / size.rw;
  return [m, 1 - m];
}

function setPose(p) {
  if (p === pose) return;
  if (pose) wrap.classList.remove(pose);
  if (p) wrap.classList.add(p);
  pose = p;
}
function setFace(f) {
  if (W.face === f) return;
  W.face = f;
  G.refresh();
}

/** 위치를 화면에 반영 (transform만 사용) */
function apply() {
  const { rw, rh } = size;
  const pw = petW();
  const [lo, hi] = bounds();
  W.x = clamp(W.x, lo, hi);
  const sc = 1 - W.y * 0.12;
  const px = W.x * rw - pw / 2;
  const py = -W.y * rh * 0.08;
  wrap.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) scale(${sc.toFixed(3)})`;
  if (W.dir !== lastDir) { svgBox.style.transform = `scaleX(${W.dir})`; lastDir = W.dir; }
  // 말풍선이 방 밖으로 잘리지 않게
  if (bubble.classList.contains('show')) {
    const bw = bubble.offsetWidth * sc;
    const cx = W.x * rw;
    let bx = 0;
    if (cx - bw / 2 < 8) bx = 8 - (cx - bw / 2);
    else if (cx + bw / 2 > rw - 8) bx = rw - 8 - (cx + bw / 2);
    bubble.style.setProperty('--bx', (bx / sc).toFixed(1) + 'px');
  }
}

function frame(t) {
  const dt = Math.min(0.05, (t - (last || t)) / 1000);
  last = t;
  if (G.s) update(dt, t);
  requestAnimationFrame(frame);
}

function update(dt, t) {
  if (target) {
    const dx = target.x - W.x;
    const dy = target.y - W.y;
    const d = Math.hypot(dx, dy * 0.4);
    const v = target.speed * dt;
    if (d <= v || t > target.until) {
      W.x = target.x; W.y = target.y;
      const done = target.resolve;
      target = null;
      setPose('');
      done();
    } else {
      const f = v / d;
      W.x += dx * f;
      W.y += dy * f;
    }
    apply();
    return;
  }
  if (bubble.classList.contains('show')) apply();
  if (W.busy || t < nextAt) return;
  decide(t);
}

/** x 위치까지 걸어가기 (run이면 뛰어가기). 도착하면 끝나는 Promise */
export function goTo(x, { run = false, y = W.y, speed } = {}) {
  const [lo, hi] = bounds();
  x = clamp(x, lo, hi);
  y = clamp(y, 0, 1);
  if (target) { const old = target.resolve; target = null; old(); }
  return new Promise((resolve) => {
    if (calm.matches || (Math.abs(x - W.x) < 0.01 && Math.abs(y - W.y) < 0.03)) {
      W.x = x; W.y = y; setPose(''); apply(); resolve();
      return;
    }
    if (Math.abs(x - W.x) > 0.005) W.dir = x > W.x ? 1 : -1;
    const sp = speed || (run ? 0.42 : 0.14);
    const d = Math.hypot(x - W.x, (y - W.y) * 0.4);
    target = { x, y, speed: sp, until: performance.now() + (d / sp) * 1000 + 1500, resolve };
    setPose(run ? 'running' : 'walking');
    apply();
  });
}

/** 밥·씻기 같은 행동 동안 혼자 돌아다니기를 멈춘다. 돌려받은 함수로 다시 풀기 */
export function lock() {
  const my = ++token;
  W.busy = my;
  setFace(null);
  setPose('');
  return () => {
    if (W.busy !== my) return;
    W.busy = 0;
    nextAt = performance.now() + R(1500, 3000);
  };
}

/** 톡 치거나 쓰다듬으면 멈춰서 쳐다보기 */
export function interrupt(ms = 2500) {
  if (W.busy) return;
  if (target) target = null;
  setPose('');
  setFace(null);
  nextAt = performance.now() + ms;
}

/** 잠들 때 등: 그 자리에 바로 멈춤 (걷던 중이면 그 걸음은 끝난 걸로 쳐서, 밥 먹으러 가던 중에 재워도 안 멈춰 버림) */
export function stop() {
  if (target) { const r = target.resolve; target = null; r(); }
  setPose('');
  setFace(null);
  nextAt = performance.now() + 1500;
}

/** 방 안의 x 위치(0~1)를 % 로 */
export const xPct = () => W.x * 100;

/** 던지기: 가운데 아래에서 포물선을 그리며 x 위치 바닥에 떨어진다. 떨어진 요소를 돌려준다. */
export function toss(emoji, x) {
  const fx = $('#fx');
  const el = document.createElement('span');
  el.className = 'ball';
  el.textContent = emoji;
  el.style.left = (x * 100).toFixed(1) + '%';
  el.style.top = '91%';
  fx.appendChild(el);
  const { rw, rh } = size;
  const sx = (0.5 - x) * rw;
  const base = 'translate(-50%, -50%)';
  if (calm.matches) return Promise.resolve(el);
  const a = el.animate(
    [
      { transform: `${base} translate(${sx.toFixed(0)}px, ${(rh * 0.2).toFixed(0)}px) rotate(0deg)` },
      { transform: `${base} translate(${(sx * 0.5).toFixed(0)}px, ${(-rh * 0.42).toFixed(0)}px) rotate(200deg)`, offset: 0.5 },
      { transform: `${base} translate(0px, 0px) rotate(360deg)`, offset: 0.85 },
      { transform: `${base} translate(0px, -14px) rotate(380deg)`, offset: 0.93 },
      { transform: `${base} translate(0px, 0px) rotate(390deg)` },
    ],
    { duration: 820, easing: 'linear', fill: 'forwards' },
  );
  return a.finished.then(() => el, () => el);
}

/** 혼자 있을 때 다음에 할 일 고르기 */
function decide(t) {
  const s = G.s;
  if (s.sleeping) { setPose(''); setFace(null); nextAt = t + 4000; return; }
  const m = mood(s);
  const [lo, hi] = bounds();
  const wait = (a, b) => { nextAt = t + R(a, b); };
  const talk = (key, p) => { if (G.ready && Math.random() < p && !bubble.classList.contains('show')) say(line(key)); };
  const walkTo = (x, o = {}, after = [1200, 3200]) => {
    setFace(null);
    if (calm.matches) { setPose(''); wait(3000, 6000); return; }
    nextAt = Infinity;
    goTo(x, { y: R(0, 1), ...o }).then(() => { nextAt = performance.now() + R(after[0], after[1]); });
  };
  const farX = (min = 0.15) => {
    let x = R(lo, hi);
    for (let i = 0; i < 6 && Math.abs(x - W.x) < min; i++) x = R(lo, hi);
    return x;
  };

  if (m === 'sick') {
    setFace(null);
    setPose(Math.random() < 0.7 ? 'flop' : 'sit');
    wait(6000, 10000);
    talk('sick', 0.12);
    return;
  }
  if (m === 'sulky') {
    // 구석으로 가서 등 돌리고 앉기
    const corner = W.x < 0.5 ? lo : hi;
    if (Math.abs(W.x - corner) > 0.03) { walkTo(corner, { y: 0.9 }, [200, 500]); return; }
    setPose('sit');
    setFace('back');
    wait(6000, 12000);
    return;
  }
  if (m === 'hungry') {
    // 밥그릇 근처를 서성
    const k = pickW([['pace', 55], ['sniff', 25], ['look', 20]]);
    if (k === 'pace') { walkTo(R(BOWL_X - 0.16, BOWL_X + 0.12), {}, [600, 1600]); return; }
    setFace(null);
    setPose(k === 'sniff' ? 'sniff' : '');
    wait(1800, 3200);
    talk('hungry', 0.15);
    return;
  }
  if (m === 'sleepy') {
    const k = pickW([['walk', 40], ['sit', 35], ['flop', 25]]);
    if (k === 'walk') { walkTo(R(Math.max(lo, W.x - 0.2), Math.min(hi, W.x + 0.2)), { speed: 0.065 }, [2000, 4000]); return; }
    setFace(null);
    setPose(k);
    wait(3500, 6500);
    talk('sleepy', 0.08);
    return;
  }

  // 보통 / 꼬질꼬질
  const list = [['walk', 34], ['look', 14], ['sit', 12], ['flop', 7], ['sniff', m === 'dirty' ? 18 : 12]];
  if (m === 'normal') list.push(['blank', 9]);
  if (s.stats.energy > 50) list.push(['run', 4]);
  const k = pickW(list);
  setFace(null);
  switch (k) {
    case 'walk': walkTo(farX()); break;
    case 'run': walkTo(farX(0.35), { run: true }, [800, 1800]); break;
    case 'look': setPose(''); wait(2000, 4500); talk('idle', 0.1); break;
    case 'sit': setPose('sit'); wait(3000, 6000); talk('idle', 0.06); break;
    case 'flop': setPose('flop'); wait(4000, 8000); break;
    case 'sniff': setPose('sniff'); wait(1600, 3000); talk('sniff', 0.2); break;
    case 'blank': setPose('sit'); setFace('blank'); wait(3000, 5500); talk('blank', 0.25); break;
  }
}
