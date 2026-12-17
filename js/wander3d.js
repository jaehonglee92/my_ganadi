// 3D 시험판 — 방과 가나디를 three.js로 그린다.
// wander.js와 이름이 같은 함수들을 내보내서, 밥·놀이·씻기 같은 나머지 게임 코드는 2D와 똑같이 쓴다.
// (3d.html의 import map이 wander.js 대신 이 파일을 불러오게 한다)
import { G, mood, now } from './state.js';
import { $, say, hooks } from './ui.js';
import { line } from './couple.js';
import { faceSVG, petSVG, EXTRAS, INK } from './pet.js';
import { currentMood } from './actions.js';
import { initItems3D, buildHat, buildNeck, buildFurn, FURN_SLOTS, THEMES, paintWall, paintFloor, HEAD_R, HEAD_P, TORSO_R } from './items3d.js';

let THREE = null; // 처음에 화면이 빨리 뜨도록 three.js는 나중에 불러온다

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const R = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const TAU = Math.PI * 2;
const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const pickW = (list) => {
  let r = Math.random() * list.reduce((a, [, w]) => a + w, 0);
  for (const [k, w] of list) if ((r -= w) < 0) return k;
  return list[0][0];
};

/** 지금 상태 (2D와 같은 뜻). x = 방 너비 비율, y = 깊이 (0 앞 ~ 1 뒤) */
export const W = { x: 0.42, y: 0.2, dir: 1, face: null, busy: 0 };
export const BOWL_X = 0.66;
export const TUB_X = 0.32;

// ---------- 방 크기 (1 = 대략 30cm) ----------
const ROOM = { w: 7.4, h: 8, back: -3.2, front: 10 };
const WALK = { zf: 1.6, zb: -1.5, hwf: 1.4, hwb: 2.25 }; // 돌아다니는 바닥 (앞쪽은 화면이 좁아서 조금 좁게)
const toZ = (y) => lerp(WALK.zf, WALK.zb, y);
const halfW = (z) => lerp(WALK.hwf, WALK.hwb, (WALK.zf - z) / (WALK.zf - WALK.zb));
const toX = (x, z) => (x - 0.5) * 2 * halfW(z);
const BED = { x: 0.03, y: 1 };
const DOG_SCALE = 0.74;
const STAGE_SCALE = [0.8, 0.9, 1];
const K = 0.0078; // 2D 그림 1칸 → 3D 길이

let room, wrap, bubble, canvas, bowlEl;
let size = { w: 360, h: 400 };
let pose = '';
let target = null; // { x, y, run, speed, until, resolve }
let nextAt = 0;
let last = 0;
let token = 0;
let pendingCatch = null; // 던진 물건이 떨어질 곳 (가나디가 그리로 달려감)
let sleepWalk = false;
let carrying = false;
const pos = { x: 0, z: toZ(W.y) };
pos.x = toX(W.x, pos.z);
const A = {
  yaw: 0, yawT: 0, facing: 'cam', lookOff: 0, walk: 0, run: 0, sit: 0, flop: 0, sleep: 0, sniff: 0, phase: 0,
  jump: -1, wiggle: -1, shake: -1, blinkAt: 2, blinkEnd: 0, scale: DOG_SCALE,
};
const overlay = { cx: 180 };

// three.js 물건들 (불러온 뒤에 채움)
let renderer, scene, camera, dog, glass, skies, hemi, key, moon, lamp, food, maxAniso = 4;
const CAM = { yaw: 0, pitch: 0, yawT: 0, pitchT: 0, dist: 9.6 };
const LOOK = { x: 0, y: 1.5, z: -0.5 };
const L = { dim: 0, night: 0, sky: '', skyAt: -9 };
const flying = []; // 던진 물건
const effects = []; // 잠깐 나오는 소품 (욕조, 공)
const curtains = []; // 잘 때 닫히는 커튼 주름
const poopMeshes = new Map();
let drag = null;
let shown = false;
let curMood = 'normal';

// =====================================================================
// 내보내는 함수들 (wander.js와 똑같은 모양)
// =====================================================================
export function initWander() {
  room = $('#room');
  wrap = $('#pet-wrap');
  bubble = $('#bubble');
  canvas = $('#three');
  bowlEl = $('#bowl');
  hooks.petAnim = startAnim;
  hooks.prop = onProp;
  const measure = () => { size = { w: room.clientWidth || 360, h: room.clientHeight || 400 }; if (renderer) resize(); };
  new ResizeObserver(measure).observe(room);
  measure();
  nextAt = performance.now() + 1500;
  if (G.s && G.s.sleeping) { // 자고 있던 중이면 처음부터 방석 위에서
    pos.z = toZ(BED.y); pos.x = toX(BED.x, pos.z); syncW();
    L.dim = 1; A.sleep = A.flop = 1;
  }
  requestAnimationFrame(frame);
  import('three')
    .then((mod) => { THREE = mod; setup(); measure(); })
    .catch((e) => {
      console.error('3D 준비 실패', e);
      const el = $('#loading3d');
      if (el) el.textContent = '3D를 못 불러왔어요. 인터넷을 확인하거나 2D로 봐 주세요.';
    });
}

function bounds() { return [0.02, 0.98]; }

function setPose(p) { pose = p; }
function setFace(f) {
  if (W.face === f) return;
  W.face = f;
  G.refresh();
}

/** x 위치까지 걸어가기 (run이면 뛰어가기). 도착하면 끝나는 Promise */
export function goTo(x, { run = false, y = W.y, speed } = {}) {
  if (pendingCatch && pendingCatch.x === x) { y = pendingCatch.y; pendingCatch = null; }
  const [lo, hi] = bounds();
  x = clamp(x, lo, hi);
  y = clamp(y, 0, 1);
  if (target) { const old = target.resolve; target = null; old(); }
  return new Promise((resolve) => {
    const tz = toZ(y);
    const tx = toX(x, tz);
    const d = Math.hypot(tx - pos.x, tz - pos.z);
    if (calm.matches || d < 0.04) {
      pos.x = tx; pos.z = tz; W.x = x; W.y = y; setPose(''); resolve();
      return;
    }
    if (Math.abs(tx - pos.x) > 0.02) W.dir = tx > pos.x ? 1 : -1;
    const sp = speed || (run ? 0.5 : 0.24);
    target = { x, y, run, speed: sp, until: performance.now() + (d / (sp * 2 * WALK.hwf)) * 1000 + 2500, resolve };
    setPose(run ? 'running' : 'walking');
  });
}

/** 밥·씻기 같은 행동 동안 혼자 돌아다니기를 멈춘다. 돌려받은 함수로 다시 풀기 */
export function lock() {
  const my = ++token;
  W.busy = my;
  carrying = false;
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
  A.facing = 'cam';
  A.lookOff = 0;
  nextAt = performance.now() + ms;
}

/** 잠들 때 등: 그 자리에 바로 멈춤 (걷던 중이면 그 걸음은 끝난 걸로 친다) */
export function stop() {
  if (target) { const r = target.resolve; target = null; r(); }
  carrying = false;
  setPose('');
  setFace(null);
  A.facing = 'cam';
  nextAt = performance.now() + 1500;
}

/** 가나디가 화면에서 가로 몇 % 에 있는지 */
export const xPct = () => (renderer ? (overlay.cx / size.w) * 100 : W.x * 100);

/** 던지기: 앞에서 포물선을 그리며 날아가 바닥에 떨어진다. 떨어지면 remove()가 있는 물건을 돌려준다 */
export function toss(emoji, x) {
  const isBall = emoji === '🎾';
  const y = isBall ? R(0.15, 0.6) : R(0.05, 0.35);
  pendingCatch = { x, y };
  const handle = { obj: null, remove() { if (handle.obj) handle.obj.removeFromParent(); if (isBall) carrying = true; } };
  if (!scene || calm.matches) return Promise.resolve(handle);
  const obj = isBall ? makeBall() : emojiSprite(emoji, 0.55);
  handle.obj = obj;
  const [lo, hi] = bounds();
  const tz = toZ(y);
  const to = new THREE.Vector3(toX(clamp(x, lo, hi), tz), isBall ? 0.16 : 0.24, tz);
  const from = new THREE.Vector3(0, 0.9, 4.4);
  obj.position.copy(from);
  scene.add(obj);
  return new Promise((resolve) => {
    flying.push({ obj, from, to, t: 0, dur: 0.85, spin: isBall, done: () => resolve(handle) });
  });
}

// =====================================================================
// 움직임 (2D와 같은 규칙)
// =====================================================================
function frame(t) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (t - (last || t)) / 1000);
  last = t;
  if (!G.s) return;
  update(dt, t);
  if (!renderer) return;
  const active = target || A.jump >= 0 || A.wiggle >= 0 || A.shake >= 0 || flying.length || effects.length || drag ||
    A.walk > 0.02 || Math.abs(angDiff(A.yaw, A.yawT)) > 0.03 || Math.abs(CAM.yaw - CAM.yawT) > 0.002;
  if (!active && t - lastDraw < 32) return; // 가만히 있을 땐 초당 30번만 그림 (배터리 아끼기)
  const rdt = Math.min(0.1, (t - (lastDraw || t)) / 1000);
  lastDraw = t;
  draw(rdt, t / 1000);
}
let lastDraw = 0;

function syncW() {
  W.y = clamp((pos.z - WALK.zf) / (WALK.zb - WALK.zf), 0, 1);
  W.x = clamp(pos.x / (2 * halfW(pos.z)) + 0.5, 0, 1);
}
const atBed = () => Math.abs(W.x - BED.x) < 0.04 && Math.abs(W.y - BED.y) < 0.06;

function update(dt, t) {
  const s = G.s;
  if (target) {
    const tz = toZ(target.y);
    const tx = toX(target.x, tz);
    const dx = tx - pos.x;
    const dz = tz - pos.z;
    const d = Math.hypot(dx, dz);
    const want = Math.atan2(dx, dz);
    if (d > 0.03) A.yawT = want;
    const turn = clamp(1 - Math.abs(angDiff(A.yaw, want)) / 1.8, 0.25, 1); // 돌면서 천천히 출발
    const v = target.speed * 2 * WALK.hwf * dt * turn;
    if (d <= v || t > target.until) {
      pos.x = tx; pos.z = tz;
      syncW();
      const done = target.resolve;
      target = null;
      setPose('');
      A.facing = 'cam';
      A.lookOff = R(-0.25, 0.25);
      done();
    } else {
      pos.x += (dx / d) * v;
      pos.z += (dz / d) * v;
      syncW();
    }
    return;
  }
  if (s.sleeping) {
    // 졸리면 자기 방석으로 가서 잔다
    if (!W.busy && !sleepWalk && !calm.matches && !atBed()) {
      sleepWalk = true;
      goTo(BED.x, { y: BED.y, speed: 0.16 }).then(() => { sleepWalk = false; });
    }
    return;
  }
  if (W.busy || t < nextAt) return;
  decide(t);
}

/** 혼자 있을 때 다음에 할 일 고르기 (2D와 같은 규칙, 보는 방향만 3D용) */
function decide(t) {
  const s = G.s;
  const m = mood(s);
  const [lo, hi] = bounds();
  const wait = (a, b) => { nextAt = t + R(a, b); };
  const talk = (key, p) => { if (G.ready && Math.random() < p && !bubble.classList.contains('show')) say(line(key)); };
  const look = (off = R(-0.35, 0.35)) => { A.facing = 'cam'; A.lookOff = off; };
  const walkTo = (x, o = {}, after = [1200, 3200]) => {
    setFace(null);
    if (calm.matches) { setPose(''); wait(3000, 6000); return; }
    nextAt = Infinity;
    goTo(x, { y: R(0, 1), ...o }).then(() => {
      if (Math.random() < 0.4) A.facing = 'free';
      nextAt = performance.now() + R(after[0], after[1]);
    });
  };
  const farX = (min = 0.15) => {
    let x = R(lo, hi);
    for (let i = 0; i < 6 && Math.abs(x - W.x) < min; i++) x = R(lo, hi);
    return x;
  };

  if (m === 'sick') {
    setFace(null);
    setPose(Math.random() < 0.7 ? 'flop' : 'sit');
    look(R(-0.2, 0.2));
    wait(6000, 10000);
    talk('sick', 0.12);
    return;
  }
  if (m === 'sulky') {
    // 구석으로 가서 등 돌리고 앉기
    const corner = hi; // 왼쪽 구석엔 방석이 있으니 오른쪽 구석으로
    if (Math.abs(W.x - corner) > 0.03 || W.y < 0.8) { walkTo(corner, { y: 0.9, speed: 0.15 }, [200, 500]); return; }
    setPose('sit');
    setFace('back');
    A.facing = 'back';
    wait(6000, 12000);
    return;
  }
  if (m === 'hungry') {
    // 밥그릇 근처를 서성
    const k = pickW([['pace', 55], ['sniff', 25], ['look', 20]]);
    if (k === 'pace') { walkTo(R(BOWL_X - 0.16, BOWL_X + 0.12), { y: R(0, 0.3), speed: 0.15 }, [600, 1600]); return; }
    setFace(null);
    setPose(k === 'sniff' ? 'sniff' : '');
    if (k === 'sniff') { A.facing = 'free'; A.yawT += R(-1, 1); } else look();
    wait(1800, 3200);
    talk('hungry', 0.15);
    return;
  }
  if (m === 'sleepy') {
    const k = pickW([['walk', 40], ['sit', 35], ['flop', 25]]);
    if (k === 'walk') { walkTo(R(Math.max(lo, W.x - 0.2), Math.min(hi, W.x + 0.2)), { speed: 0.065 }, [2000, 4000]); return; }
    setFace(null);
    setPose(k);
    look();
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
    case 'walk': walkTo(farX(), { speed: 0.15 }); break;
    case 'run': walkTo(farX(0.35), { run: true, speed: 0.42 }, [800, 1800]); break;
    case 'look': setPose(''); look(); wait(2000, 4500); talk('idle', 0.1); break;
    case 'sit': setPose('sit'); look(); wait(3000, 6000); talk('idle', 0.06); break;
    case 'flop': setPose('flop'); look(R(-0.2, 0.2)); wait(4000, 8000); break;
    case 'sniff': setPose('sniff'); A.facing = 'free'; A.yawT += R(-1.2, 1.2); wait(1600, 3000); talk('sniff', 0.2); break;
    case 'blank': setPose('sit'); setFace('blank'); look(R(-0.1, 0.1)); wait(3000, 5500); talk('blank', 0.25); break;
  }
}

function startAnim(name) {
  if (name === 'jump' || name === 'wiggle' || name === 'shake') A[name] = 0;
}

/** ui.prop() 대신: 공·욕조를 3D로 */
function onProp(emoji, ms) {
  if (emoji !== '🎾' && emoji !== '🛁') return false;
  if (!scene) return true;
  if (emoji === '🎾') {
    carrying = false;
    const b = makeBall();
    b.position.set(pos.x + Math.sin(A.yaw) * 0.62, 0.16, pos.z + Math.cos(A.yaw) * 0.62);
    addEffect(b, ms / 1000);
  } else {
    const tub = makeTub();
    tub.position.set(pos.x, 0, pos.z);
    addEffect(tub, ms / 1000);
  }
  return true;
}
function addEffect(obj, dur) {
  obj.scale.setScalar(0.001);
  scene.add(obj);
  effects.push({ obj, t: 0, dur });
}

// =====================================================================
// 3D 준비
// =====================================================================
function setup() {
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  } catch (e) {
    console.error(e);
    $('#loading3d').textContent = '이 기기에서는 3D가 안 돼요. 2D로 봐 주세요.';
    return;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.12;
  maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  scene = new THREE.Scene();
  scene.background = new THREE.Color(cssVar('--wall', '#f6f1e8'));
  camera = new THREE.PerspectiveCamera(44, 0.75, 0.1, 80);

  // 빛: 하늘빛 + 앞쪽 위에서 비추는 해 + 밤에 창으로 들어오는 달빛
  hemi = new THREE.HemisphereLight('#fffcf6', '#e3d5c2', 1.35);
  scene.add(hemi);
  key = new THREE.DirectionalLight('#fff3df', 2.3);
  key.position.set(-3.6, 9, 6.5);
  key.target.position.set(0, 0, -0.6);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 26 });
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.03;
  scene.add(key, key.target);
  moon = new THREE.DirectionalLight('#aab8e0', 0);
  moon.position.set(0.5, 5, -3);
  scene.add(moon);
  // 잘 때 방석 옆에 켜지는 작은 무드등 (따뜻한 빛)
  lamp = new THREE.PointLight('#ffc27a', 0, 5, 1.4);
  lamp.position.set(toX(BED.x, toZ(BED.y)) + 0.6, 1.3, toZ(BED.y) + 0.7);
  scene.add(lamp);

  initItems3D(THREE, { mat, mesh, canvasTex, back: ROOM.back });
  buildRoom();
  dog = buildDog();
  if (location.search.includes('debug')) window.__g3d = { renderer, scene, camera, draw, update };
  scene.add(dog.root);
  preloadFaces();
  bindDrag();
}

function cssVar(name, fb) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fb;
}

function resize() {
  renderer.setSize(size.w, size.h, false);
  const a = size.w / size.h;
  camera.aspect = a;
  // 세로로 긴 화면에서도 방 가로가 다 보이게
  const hmin = (36 * Math.PI) / 180;
  const v = Math.max((40 * Math.PI) / 180, 2 * Math.atan(Math.tan(hmin / 2) / a));
  camera.fov = Math.min(64, (v * 180) / Math.PI);
  camera.updateProjectionMatrix();
  lastDraw = 0;
}

function placeCamera(dt) {
  CAM.yaw = damp(CAM.yaw, CAM.yawT, 6, dt);
  CAM.pitch = damp(CAM.pitch, CAM.pitchT, 6, dt);
  const p = 0.32 + CAM.pitch;
  const y = CAM.yaw;
  const D = CAM.dist;
  camera.position.set(LOOK.x + Math.sin(y) * Math.cos(p) * D, LOOK.y + Math.sin(p) * D, LOOK.z + Math.cos(y) * Math.cos(p) * D);
  camera.lookAt(LOOK.x, LOOK.y, LOOK.z);
}

/** 빈 바닥을 끌면 방을 살짝 돌려 볼 수 있다 */
function bindDrag() {
  canvas.addEventListener('pointerdown', (e) => {
    drag = { x: e.clientX, y: e.clientY, yaw: CAM.yawT, pitch: CAM.pitchT };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    CAM.yawT = clamp(drag.yaw - ((e.clientX - drag.x) / size.w) * 0.9, -0.3, 0.3);
    CAM.pitchT = clamp(drag.pitch + ((e.clientY - drag.y) / size.h) * 0.4, -0.12, 0.16);
  });
  const end = () => { drag = null; };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
}

// ---------- 그림 재료 ----------
function canvasTex(w, h, paint, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}
/** SVG 글자를 그림으로. 다 그려지면 onReady(texture) */
function svgTex(svg, w, h, { bg = null, onReady = null } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  const img = new Image();
  img.onload = () => {
    const g = c.getContext('2d');
    g.clearRect(0, 0, w, h);
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
    g.drawImage(img, 0, 0, w, h);
    t.needsUpdate = true;
    if (onReady) onReady(t);
  };
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  return t;
}
function emojiTex(emoji) {
  return canvasTex(128, 128, (g) => {
    g.font = '100px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(emoji, 64, 70);
  });
}
function emojiSprite(emoji, s) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTex(emoji), transparent: true, depthWrite: false }));
  sp.scale.set(s, s, 1);
  return sp;
}
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...o });
function mesh(geo, m, { cast = true, receive = true } = {}) {
  const x = new THREE.Mesh(geo, m);
  x.castShadow = cast;
  x.receiveShadow = receive;
  return x;
}

/** 둥근 네모 공 (베개 같은 머리). 가운데 기준 반지름 rx, ry, rz. half면 앞쪽 반만 */
function superGeo(rx, ry, rz, p, half = false) {
  const g = new THREE.SphereGeometry(1, 56, 40, 0, half ? Math.PI : TAU);
  const P = g.attributes.position;
  const N = g.attributes.normal;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    const s = Math.pow(Math.abs(x) ** p + Math.abs(y) ** p + Math.abs(z) ** p, -1 / p);
    const X = x * s, Y = y * s, Z = z * s;
    P.setXYZ(i, X * rx, Y * ry, Z * rz);
    // 면이 향하는 방향은 식에서 바로 계산 (이음매에 줄이 안 생기게)
    const nx = (Math.sign(X) * Math.abs(X) ** (p - 1)) / rx;
    const ny = (Math.sign(Y) * Math.abs(Y) ** (p - 1)) / ry;
    const nz = (Math.sign(Z) * Math.abs(Z) ** (p - 1)) / rz;
    const l = Math.hypot(nx, ny, nz) || 1;
    N.setXYZ(i, nx / l, ny / l, nz / l);
  }
  return g;
}

// =====================================================================
// 꾸미기: 방 색(벽지·마루)과 쓰고 있는 아이템 (모자·목·가구)
// =====================================================================
let skin = null; // { id, floor, back, sides, trims }
function paintRoom(id) {
  const th = THEMES[id] || THEMES.bg_basic;
  const depth = ROOM.front - ROOM.back;
  const setMap = (m, tex) => { m.material.map?.dispose(); m.material.map = tex; m.material.needsUpdate = true; };
  setMap(skin.floor, canvasTex(512, 512, (g, w, h) => paintFloor(g, w, h, th), [ROOM.w / 2.3, depth / 4.6]));
  setMap(skin.back, canvasTex(128, 128, (g, w, h) => paintWall(g, w, h, th), [ROOM.w / 0.75, ROOM.h / 0.75]));
  for (const w of skin.sides) setMap(w, canvasTex(128, 128, (g, cw, ch) => paintWall(g, cw, ch, th), [depth / 0.75, ROOM.h / 0.75]));
  for (const t of skin.trims) t.material.color.set(th.trim);
  scene.background.set(th.wall);
  skin.id = id || null;
  lastDraw = 0;
}

const worn = {}; // 자리 → { id, o: 지금 보이는 물건 }
const made = new Map(); // 아이템 id → 한 번 만든 물건 (다시 쓰면 그대로 꺼내 씀)
/** 자리(slot)에 아이템 id를 보이게. 없으면 숨김. 보이는 물건을 돌려줌 */
function wearOn(slot, id, parent, build) {
  id = id || null;
  const cur = worn[slot];
  if (cur && cur.id === id) return cur.o;
  if (cur?.o) cur.o.visible = false;
  let o = null;
  if (id) {
    o = made.get(id);
    if (o === undefined) {
      try { o = build(id); } catch (e) { console.warn('3D 아이템', id, e); o = null; }
      if (o) parent.add(o);
      made.set(id, o);
    }
    if (o) o.visible = true;
  }
  worn[slot] = { id, o };
  lastDraw = 0;
  return o;
}

// =====================================================================
// 방
// =====================================================================
function buildRoom() {
  const C = {
    wall: cssVar('--wall', '#f6f1e8'), dot: cssVar('--wall-dot', '#ebe2d4'), floor: cssVar('--floor', '#d8c5ab'),
    plank: cssVar('--plank', '#cbb697'), trim: cssVar('--trim', '#c3ab8b'), card: cssVar('--card', '#fcfaf6'),
    accent: cssVar('--accent', '#8fa382'), soft: cssVar('--accent-soft', '#e5ebdd'),
  };
  const depth = ROOM.front - ROOM.back;
  const zMid = (ROOM.front + ROOM.back) / 2;

  // 바닥(나무 마루) · 벽(벽지) · 걸레받이: 색과 무늬는 꾸미기 '방'에 따라 paintRoom()이 칠한다
  const floor = mesh(new THREE.PlaneGeometry(ROOM.w, depth), mat('#ffffff', { roughness: 0.8 }), { cast: false });
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, zMid);
  scene.add(floor);
  const back = mesh(new THREE.PlaneGeometry(ROOM.w, ROOM.h), mat('#ffffff', { roughness: 1 }), { cast: false });
  back.position.set(0, ROOM.h / 2, ROOM.back);
  scene.add(back);
  skin = { id: null, floor, back, sides: [], trims: [] };
  for (const side of [-1, 1]) {
    const w = mesh(new THREE.PlaneGeometry(depth, ROOM.h), mat('#f4eee5', { roughness: 1 }), { cast: false });
    w.rotation.y = -side * Math.PI / 2;
    w.position.set(side * ROOM.w / 2, ROOM.h / 2, zMid);
    scene.add(w);
    const trim = mesh(new THREE.BoxGeometry(0.08, 0.3, depth), mat(C.trim), { cast: false });
    trim.position.set(side * (ROOM.w / 2 - 0.04), 0.15, zMid);
    scene.add(trim);
    skin.sides.push(w);
    skin.trims.push(trim);
  }
  const trim = mesh(new THREE.BoxGeometry(ROOM.w, 0.3, 0.08), mat(C.trim), { cast: false });
  trim.position.set(0, 0.15, ROOM.back + 0.04);
  scene.add(trim);
  skin.trims.push(trim);
  paintRoom(G.s?.equip?.bg);

  buildWindow(C);

  // 러그
  const rug = mesh(new THREE.CylinderGeometry(1.85, 1.85, 0.035, 64), mat(C.soft, { roughness: 1 }), { cast: false });
  rug.scale.z = 0.62;
  rug.position.set(0.15, 0.018, -0.2);
  scene.add(rug);
  const ring = mesh(new THREE.TorusGeometry(1.5, 0.05, 6, 64), mat('#d5dfca', { roughness: 1 }), { cast: false });
  ring.rotation.x = -Math.PI / 2;
  ring.scale.y = 0.62;
  ring.position.set(0.15, 0.04, -0.2);
  scene.add(ring);

  // 방석 (잠자리)
  const bz = toZ(BED.y), bx = toX(BED.x, bz);
  const bed = new THREE.Group();
  const rim = mesh(new THREE.TorusGeometry(0.66, 0.27, 16, 40), mat('#b3c4a8', { roughness: 1 }));
  rim.rotation.x = -Math.PI / 2;
  rim.position.y = 0.2;
  rim.scale.z = 0.75;
  const pad = mesh(new THREE.CylinderGeometry(0.68, 0.7, 0.16, 40), mat('#f1ebe0', { roughness: 1 }));
  pad.position.y = 0.1;
  bed.add(rim, pad);
  bed.position.set(bx, 0, bz);
  scene.add(bed);

  // 화분
  const plant = new THREE.Group();
  const pot = mesh(new THREE.CylinderGeometry(0.36, 0.28, 0.66, 28), mat('#c7a184'));
  pot.position.y = 0.33;
  const soil = mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.04, 24), mat('#6f5a48'));
  soil.position.y = 0.64;
  plant.add(pot, soil);
  const leaf = new THREE.SphereGeometry(1, 16, 12);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + R(-0.2, 0.2);
    const l = mesh(leaf, mat(i % 2 ? '#93a886' : '#7f9773'));
    const lean = R(0.35, 0.75);
    const out = 0.1 + Math.sin(lean) * 0.42;
    l.scale.set(0.13, R(0.45, 0.62), 0.05);
    l.rotation.set(lean, a, 0, 'YXZ');
    l.position.set(Math.sin(a) * out, 0.66 + Math.cos(lean) * 0.42, Math.cos(a) * out);
    plant.add(l);
  }
  plant.position.set(2.95, 0, -2.5);
  scene.add(plant);

  // 벽에 걸린 가나디 사진
  const frame = new THREE.Group();
  const fr = mesh(new THREE.BoxGeometry(1.06, 1.36, 0.07), mat(C.trim), { cast: false });
  const pic = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.2), new THREE.MeshStandardMaterial({ roughness: 0.9,
    map: svgTex(petSVG({ mood: 'happy', stage: G.s?.stage ?? 2 }), 270, 360, { bg: '#f7f2ea' }) }));
  pic.position.z = 0.04;
  frame.add(fr, pic);
  frame.position.set(-2.15, 3.35, ROOM.back + 0.04);
  frame.rotation.z = 0.03;
  scene.add(frame);

  // 밥그릇
  const bowlZ = toZ(0) + 0.95;
  const bowl = new THREE.Group();
  const prof = [[0.0, 0.0], [0.28, 0.0], [0.36, 0.04], [0.42, 0.2], [0.45, 0.25], [0.41, 0.26], [0.36, 0.11], [0.0, 0.1]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  const bw = mesh(new THREE.LatheGeometry(prof, 40), mat(C.accent, { roughness: 0.55, side: THREE.DoubleSide }));
  bowl.add(bw);
  food = new THREE.Group();
  const heap = mesh(new THREE.SphereGeometry(0.33, 20, 12), mat('#cfa77a'));
  heap.scale.y = 0.32;
  heap.position.y = 0.15;
  food.add(heap);
  for (let i = 0; i < 9; i++) {
    const kb = mesh(new THREE.SphereGeometry(0.055, 8, 6), mat(i % 3 ? '#a97e55' : '#8e6744'));
    const a = R(0, TAU), r = R(0, 0.24);
    kb.position.set(Math.cos(a) * r, 0.2 + (0.24 - r) * 0.25, Math.sin(a) * r);
    food.add(kb);
  }
  food.scale.setScalar(0.001);
  bowl.add(food);
  bowl.position.set(toX(BOWL_X, toZ(0)), 0, bowlZ);
  scene.add(bowl);
}

function buildWindow(C) {
  const W0 = 2.1, H0 = 2.5, B = 0.16; // 바깥 너비, 높이, 틀 두께
  const bottom = 2.15;
  const arch = (w, h, x0 = 0, y0 = 0, P = THREE.Shape) => {
    const s = new P();
    const hw = w / 2;
    s.moveTo(x0 - hw, y0);
    s.lineTo(x0 + hw, y0);
    s.lineTo(x0 + hw, y0 + h - hw);
    s.absarc(x0, y0 + h - hw, hw, 0, Math.PI, false);
    s.lineTo(x0 - hw, y0);
    return s;
  };
  const outer = arch(W0, H0);
  const iw = W0 - B * 2, ih = H0 - B * 2;
  outer.holes.push(arch(iw, ih, 0, B, THREE.Path));
  const frameGeo = new THREE.ExtrudeGeometry(outer, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2, curveSegments: 28 });
  const fr = mesh(frameGeo, mat(C.card, { roughness: 0.7 }), { cast: false });
  fr.position.set(0, bottom, ROOM.back + 0.01);
  scene.add(fr);

  // 하늘 (낮·저녁·밤)
  const sky = (kind) => canvasTex(256, 300, (g, w, h) => {
    const [a, b] = kind === 'night' ? ['#2c3550', '#4a5672'] : kind === 'evening' ? ['#e3b596', '#f1dcc8'] : ['#b8d0dc', '#e4edf0'];
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, a); gr.addColorStop(1, b);
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    if (kind === 'night') {
      g.fillStyle = '#ffffff';
      for (let i = 0; i < 34; i++) { g.globalAlpha = R(0.4, 0.9); g.beginPath(); g.arc(R(0, w), R(0, h * 0.8), R(0.8, 1.8), 0, TAU); g.fill(); }
      g.globalAlpha = 1;
      g.fillStyle = '#f1e7c0'; g.beginPath(); g.arc(w * 0.7, h * 0.26, 26, 0, TAU); g.fill();
      g.fillStyle = a; g.beginPath(); g.arc(w * 0.7 - 13, h * 0.26 - 6, 24, 0, TAU); g.fill();
    } else {
      g.shadowColor = kind === 'evening' ? '#e8b399' : '#f3e3b0'; g.shadowBlur = 18;
      g.fillStyle = kind === 'evening' ? '#d9906f' : '#efd78e';
      g.beginPath(); g.arc(w * 0.7, h * (kind === 'evening' ? 0.5 : 0.24), 28, 0, TAU); g.fill();
      g.shadowBlur = 0;
      g.fillStyle = 'rgba(255,255,255,.85)';
      const cx = w * 0.14, cy = h * 0.72;
      g.beginPath(); g.roundRect(cx, cy, w * 0.42, h * 0.11, 20); g.fill();
      g.beginPath(); g.arc(cx + w * 0.16, cy + 2, 20, 0, TAU); g.fill();
    }
  });
  skies = { day: sky('day'), evening: sky('evening'), night: sky('night') };
  const gg = new THREE.ShapeGeometry(arch(iw, ih, 0, B), 28);
  const uv = gg.attributes.uv, P = gg.attributes.position;
  for (let i = 0; i < P.count; i++) uv.setXY(i, (P.getX(i) + iw / 2) / iw, (P.getY(i) - B) / ih);
  glass = new THREE.Mesh(gg, new THREE.MeshBasicMaterial({ map: skies.day, toneMapped: false }));
  glass.position.set(0, bottom, ROOM.back + 0.005);
  scene.add(glass);
  // 창살
  const m = mat(C.card, { roughness: 0.7 });
  const v = mesh(new THREE.BoxGeometry(0.07, ih, 0.06), m, { cast: false });
  v.position.set(0, bottom + B + ih / 2, ROOM.back + 0.06);
  const h = mesh(new THREE.BoxGeometry(iw, 0.07, 0.06), m, { cast: false });
  h.position.set(0, bottom + B + ih * 0.45, ROOM.back + 0.06);
  const sill = mesh(new THREE.BoxGeometry(W0 + 0.36, 0.1, 0.34), m);
  sill.position.set(0, bottom - 0.02, ROOM.back + 0.17);
  scene.add(v, h, sill);

  // 커튼
  const fold = new THREE.CylinderGeometry(0.1, 0.12, 2.7, 12);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const c = mesh(fold, mat(i % 2 ? '#c6d2bb' : '#b9c7ad', { roughness: 1 }));
      c.position.set(side * (W0 / 2 + 0.12 + i * 0.17), bottom + H0 - 1.35 + 0.05, ROOM.back + 0.2 + (i % 2) * 0.05);
      scene.add(c);
      curtains.push({ m: c, open: c.position.x, shut: side * (0.13 + i * 0.27) });
    }
  }
  const rod = mesh(new THREE.CylinderGeometry(0.04, 0.04, W0 + 1.9, 10), mat(C.trim));
  rod.rotation.z = Math.PI / 2;
  rod.position.set(0, bottom + H0 + 0.08, ROOM.back + 0.2);
  scene.add(rod);
}

// ---------- 소품 ----------
function makeBall() {
  const g = new THREE.Group();
  const b = mesh(new THREE.SphereGeometry(0.16, 20, 14), mat('#d6d98a', { roughness: 0.95 }));
  const seam = mesh(new THREE.TorusGeometry(0.16, 0.012, 6, 32), mat('#fbfbf4'), { cast: false });
  seam.rotation.set(0.6, 0.3, 0);
  g.add(b, seam);
  return g;
}
function makeTub() {
  const g = new THREE.Group();
  const white = mat('#fbfaf7', { roughness: 0.35 });
  const body = mesh(new THREE.CylinderGeometry(0.95, 0.8, 0.7, 40, 1, true), white);
  body.material.side = THREE.DoubleSide;
  body.position.y = 0.42;
  const rim = mesh(new THREE.TorusGeometry(0.95, 0.07, 10, 48), white);
  rim.rotation.x = -Math.PI / 2;
  rim.position.y = 0.77;
  const water = new THREE.Mesh(new THREE.CircleGeometry(0.92, 40), new THREE.MeshStandardMaterial({ color: '#bcd8e4', roughness: 0.2, transparent: true, opacity: 0.85 }));
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.62;
  g.add(body, rim, water);
  const bub = new THREE.SphereGeometry(1, 12, 8);
  const bm = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3, transparent: true, opacity: 0.9 });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    const s = R(0.1, 0.19);
    const b = new THREE.Mesh(bub, bm);
    b.scale.setScalar(s);
    b.position.set(Math.cos(a) * R(0.6, 0.85), 0.68 + R(0, 0.12), Math.sin(a) * R(0.6, 0.85));
    g.add(b);
  }
  for (const [x, z] of [[-0.6, -0.4], [0.6, -0.4], [-0.6, 0.4], [0.6, 0.4]]) {
    const f = mesh(new THREE.SphereGeometry(0.1, 10, 8), mat('#c3ab8b'));
    f.position.set(x, 0.07, z);
    g.add(f);
  }
  return g;
}
function makePoop() {
  const g = new THREE.Group();
  const m = mat('#a88262', { roughness: 0.6 });
  const s = new THREE.SphereGeometry(1, 16, 10);
  [[0.2, 0.1, 0.07], [0.15, 0.085, 0.19], [0.095, 0.075, 0.29]].forEach(([r, h, y]) => {
    const p = mesh(s, m);
    p.scale.set(r, h, r);
    p.position.y = y;
    g.add(p);
  });
  const tip = mesh(new THREE.ConeGeometry(0.05, 0.1, 10), m);
  tip.position.y = 0.38;
  g.add(tip);
  return g;
}

// =====================================================================
// 가나디 (2D 그림과 같은 비율로 만든 인형)
// =====================================================================
let FUR, INKM, faceMat, blankTex;
const T = 0.065; // 검정 테두리 두께

function buildDog() {
  FUR = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.92, sheen: 0.8, sheenRoughness: 0.7, sheenColor: new THREE.Color('#ffffff') });
  INKM = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
  const SPH = new THREE.SphereGeometry(1, 36, 24);
  const d = { parts: [] };
  const group = (parent, p = [0, 0, 0]) => { const g = new THREE.Group(); g.position.set(...p); parent.add(g); return g; };
  const blob = (parent, r, p, rot = [0, 0, 0], hit = true) => {
    const g = group(parent, p);
    g.rotation.set(...rot);
    const m = mesh(SPH, FUR);
    m.scale.set(...r);
    const o = new THREE.Mesh(SPH, INKM);
    o.scale.set(r[0] + T, r[1] + T, r[2] + T);
    g.add(m, o);
    if (hit) d.parts.push(g);
    return g;
  };

  d.root = new THREE.Group();
  d.bob = group(d.root);
  // 몸통 (팔·발·꼬리가 같이 움직임)
  d.torso = group(d.bob, [0, 0.92, 0]);
  blob(d.torso, TORSO_R, [0, 0, 0]);
  d.armL = group(d.torso, [-0.6, 0.3, 0.12]);
  blob(d.armL, [0.17, 0.31, 0.19], [-0.08, -0.27, 0.05], [0, 0, -0.3], false);
  d.armR = group(d.torso, [0.6, 0.3, 0.12]);
  blob(d.armR, [0.17, 0.31, 0.19], [0.08, -0.27, 0.05], [0, 0, 0.3], false);
  d.footL = blob(d.torso, [0.22, 0.14, 0.28], [-0.3, -0.79, 0.3]);
  d.footR = blob(d.torso, [0.22, 0.14, 0.28], [0.3, -0.79, 0.3]);
  // 수면 양말 (신었을 때만): 발을 점무늬 양말로 바꾸고 발목에 도톰한 밴드
  d.feetMesh = [d.footL.children[0], d.footR.children[0]];
  d.sockMat = new THREE.MeshStandardMaterial({ roughness: 0.95, map: canvasTex(128, 64, (g, w, h) => {
    g.fillStyle = '#e9c3bd'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff8f4';
    for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) { g.beginPath(); g.arc(x * 16 + (y % 2) * 8 + 4, y * 16 + 8, 3.4, 0, 7); g.fill(); }
  }) });
  const cuffMat = new THREE.MeshStandardMaterial({ color: '#f7f0e6', roughness: 1 });
  d.cuffs = [d.footL, d.footR].map((f) => {
    const c = group(f, [0, 0.085, -0.01]);
    const r = [0.232, 0.072, 0.2];
    const m = mesh(SPH, cuffMat);
    m.scale.set(...r);
    const o = new THREE.Mesh(SPH, INKM);
    o.scale.set(r[0] + T * 0.7, r[1] + T * 0.7, r[2] + T * 0.7);
    c.add(m, o);
    c.visible = false;
    return c;
  });
  d.tail = group(d.torso, [-0.28, -0.42, -0.6]);
  blob(d.tail, [0.21, 0.16, 0.23], [-0.1, 0.05, -0.12], [0, 0.5, 0], false);

  // 머리
  d.neck = group(d.bob, [0, 1.5, 0]);
  d.head = group(d.neck, [0, 0.89, 0.04]);
  const HR = HEAD_R, HP = HEAD_P;
  const head = mesh(superGeo(...HR, HP), FUR);
  const headLine = new THREE.Mesh(superGeo(HR[0] + T, HR[1] + T, HR[2] + T, HP), INKM);
  d.head.add(head, headLine);
  d.parts.push(head);
  // 얼굴: 2D 얼굴 그림을 머리 앞면에 붙인다 (정면에서 보면 2D 그림과 같음)
  const fg = superGeo(HR[0] * 1.004, HR[1] * 1.004, HR[2] * 1.004, HP, true);
  const half = 140 * K;
  const uv = fg.attributes.uv, P = fg.attributes.position;
  for (let i = 0; i < P.count; i++) uv.setXY(i, P.getX(i) / (2 * half) + 0.5, P.getY(i) / (2 * half) + 0.5);
  blankTex = canvasTex(4, 4, () => {});
  faceMat = new THREE.MeshStandardMaterial({ map: blankTex, transparent: true, roughness: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const face = new THREE.Mesh(fg, faceMat);
  face.renderOrder = 1;
  d.head.add(face);
  // 코 (살짝 튀어나온 반짝이는 코)
  const ny = (140 - 207) * K;
  const nz = HR[2] * Math.pow(1 - Math.abs(ny / HR[1]) ** HP, 1 / HP);
  const nose = mesh(SPH, new THREE.MeshStandardMaterial({ color: INK, roughness: 0.32 }));
  nose.scale.set(0.078, 0.047, 0.05);
  nose.position.set(0, ny, nz - 0.012);
  nose.rotation.z = -0.1;
  d.head.add(nose);
  // 귀 (축 처진 큰 귀)
  d.earL = group(d.head, [-0.46, 0.84, 0.02]);
  blob(d.earL, [0.44, 0.35, 0.13], [-0.42, -0.36, 0], [0, 0.25, 0.78]);
  d.earR = group(d.head, [0.46, 0.84, 0.02]);
  blob(d.earR, [0.44, 0.35, 0.13], [0.42, -0.36, 0], [0, -0.25, -0.78]);
  // 입에 문 공
  d.carry = makeBall();
  d.carry.position.set(0.12, -0.68, 0.74);
  d.carry.scale.setScalar(1.6);
  d.carry.visible = false;
  d.head.add(d.carry);
  // 머리 위 표시 (삐짐·땀·졸림·Zzz·파리)
  buildExtras(d);
  // 바닥에 닿는 부드러운 그림자
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2), new THREE.MeshBasicMaterial({
    map: canvasTex(128, 128, (g) => {
      const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(60,45,30,.36)'); gr.addColorStop(1, 'rgba(60,45,30,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    }), transparent: true, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.02;
  d.root.add(sh);
  d.shadow = sh;
  return d;
}

function buildExtras(d) {
  const ex = {};
  const spr = (tex, s) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    sp.scale.set(s, s, 1);
    sp.visible = false;
    d.head.add(sp);
    return sp;
  };
  const svg = (inner, vb) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="128" height="128">${inner}</svg>`;
  ex.anger = spr(svgTex(svg(EXTRAS.sulky, '244 10 36 36'), 128, 128), 0.5);
  ex.anger.position.set(0.95, 1.05, 0.3);
  ex.sweat = spr(svgTex(svg(EXTRAS.sick, '246 46 36 36'), 128, 128), 0.42);
  ex.sweat.position.set(1.0, 0.55, 0.4);
  const text = (t, color, px) => canvasTex(128, 128, (g) => {
    g.font = `${px}px Jua, sans-serif`; g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 64, 70);
  });
  ex.dots = spr(text('...', '#8c97ad', 70), 0.55);
  ex.dots.position.set(0.95, 1.1, 0.3);
  ex.z = [0, 1, 2].map(() => { const s = spr(text('Z', '#8c97ad', 92), 0.45); s.position.set(0.9, 1.0, 0.3); return s; });
  const fly = svg(`<path d="M2,8 q5,-9 9,0 M11,8 q5,-9 9,0" fill="none" stroke="#9a9a9a" stroke-width="2.5" stroke-linecap="round"/><circle cx="11" cy="11" r="4.5" fill="${INK}"/>`, '0 -2 22 22');
  ex.flies = [0, 1].map(() => spr(svgTex(fly, 128, 128), 0.32));
  d.ex = ex;
  // 글꼴이 늦게 오면 글자 다시 그리기
  if (document.fonts && document.fonts.load) {
    document.fonts.load('40px Jua').then(() => {
      ex.dots.material.map = text('...', '#8c97ad', 70);
      ex.z.forEach((s) => { s.material.map = text('Z', '#8c97ad', 92); });
    }).catch(() => {});
  }
}

// ---------- 얼굴 그림 ----------
const faceCache = new Map();
let faceKey = '';
let faceWant = '';
function faceTex(mood, acc, brow, blink, chew) {
  const k = `${mood}|${acc || ''}|${brow || ''}|${blink ? 1 : 0}|${chew ? 1 : 0}`;
  let e = faceCache.get(k);
  if (!e) {
    e = { tex: null, ready: false };
    e.tex = svgTex(faceSVG(mood, { acc, brow, blink, chew }), 512, 512, { onReady: () => {
      e.ready = true;
      if (faceWant === k) { faceMat.map = e.tex; faceKey = k; lastDraw = 0; }
    } });
    faceCache.set(k, e);
  }
  return [k, e];
}
function setFaceTex(mood, acc, brow, blink, chew) {
  const [k, e] = faceTex(mood, acc, brow, blink, chew);
  faceWant = k;
  if (k === faceKey || !e.ready) return; // 준비 안 됐으면 전 얼굴 유지
  faceMat.map = e.tex;
  faceKey = k;
}
function preloadFaces() {
  const acc = G.s?.equip?.face || null;
  const brow = G.s?.equip?.brow || null;
  for (const m of ['normal', 'happy', 'eat', 'hungry', 'sleepy', 'sleep', 'dirty', 'sulky', 'sick', 'blank']) faceTex(m, acc, brow, false, false);
  faceTex('normal', acc, brow, true, false);
  faceTex('eat', acc, brow, false, true);
}

// =====================================================================
// 매 장면
// =====================================================================
function draw(dt, time) {
  placeCamera(dt);
  animateDog(dt, time);
  animateWorld(dt, time);
  renderer.render(scene, camera);
  placeOverlay();
  if (!shown) {
    shown = true;
    const el = $('#loading3d');
    if (el) el.classList.add('done');
  }
}

function animateDog(dt, time) {
  const d = dog;
  const s = G.s;
  const moving = !!target;
  const sleeping = s.sleeping && !moving;
  const p = moving ? '' : pose;
  const m = currentMood();
  curMood = m;
  const onBed = sleeping && atBed();

  A.walk = damp(A.walk, moving ? 1 : 0, 12, dt);
  A.run = damp(A.run, moving && target.run ? 1 : 0, 8, dt);
  A.sit = damp(A.sit, p === 'sit' && !sleeping ? 1 : 0, 7, dt);
  A.flop = damp(A.flop, p === 'flop' || sleeping ? 1 : 0, 4.5, dt);
  A.sleep = damp(A.sleep, sleeping ? 1 : 0, 3, dt);
  A.sniff = damp(A.sniff, p === 'sniff' ? 1 : 0, 6, dt);
  if (moving) A.phase += dt * (target.run ? 20 : 12);

  // 보는 방향
  const camYaw = Math.atan2(camera.position.x - pos.x, camera.position.z - pos.z);
  if (!moving) {
    if (onBed) A.yawT = camYaw + 0.45;
    else if (A.facing === 'cam') A.yawT = camYaw + A.lookOff;
    else if (A.facing === 'back') A.yawT = camYaw + Math.PI;
  }
  const turnRate = moving && target.run ? 9 : 5;
  A.yaw += clamp(angDiff(A.yaw, A.yawT), -turnRate * dt, turnRate * dt);

  d.root.position.set(pos.x, 0, pos.z);
  let yawExtra = 0;
  if (A.wiggle >= 0) {
    A.wiggle += dt;
    const u = A.wiggle / 0.5;
    if (u >= 1) A.wiggle = -1; else yawExtra = Math.sin(u * TAU * 2) * 0.22 * (1 - u);
  }
  d.root.rotation.y = A.yaw + yawExtra;
  A.scale = damp(A.scale, DOG_SCALE * (STAGE_SCALE[s.stage] ?? 1), 3, dt);
  d.root.scale.setScalar(A.scale);

  // 뒤뚱뒤뚱 + 점프
  const w = A.walk, sw = Math.sin(A.phase);
  let by = Math.abs(sw) * (0.06 + 0.05 * A.run) * w;
  let sqY = 1, sqXZ = 1;
  if (A.jump >= 0) {
    A.jump += dt;
    const u = A.jump / 0.5;
    if (u >= 1) A.jump = -1;
    else if (u < 0.18) { const k = Math.sin((u / 0.18) * Math.PI); sqY = 1 - 0.1 * k; sqXZ = 1 + 0.06 * k; }
    else if (u < 0.85) { const k = Math.sin(((u - 0.18) / 0.67) * Math.PI); by += k * 0.75; sqY = 1 + 0.05 * k; sqXZ = 1 - 0.03 * k; }
    else { const k = Math.sin(((u - 0.85) / 0.15) * Math.PI); sqY = 1 - 0.07 * k; sqXZ = 1 + 0.04 * k; }
  }
  d.bob.position.y = by + (onBed ? A.sleep * 0.29 : 0);
  d.bob.scale.set(sqXZ, sqY, sqXZ);
  let roll = sw * 0.075 * w;
  let flap = Math.sin(A.phase * 2) * 0.1 * w;
  if (A.shake >= 0) {
    A.shake += dt;
    const u = A.shake / 0.6;
    if (u >= 1) A.shake = -1; else { const k = Math.sin(u * Math.PI * 10) * (1 - u); roll += k * 0.16; flap += k * 0.5; }
  }
  d.bob.rotation.z = roll;

  // 몸통: 앉기·엎드리기·킁킁
  const f = A.flop, si = A.sit, sn = A.sniff;
  const br = Math.sin(time * (sleeping ? 1.4 : 2.2)) * (0.012 + 0.012 * A.sleep);
  d.torso.position.set(0, lerp(lerp(0.92, 0.84, si), 0.74, f), lerp(0, -0.55, f));
  d.torso.rotation.set(f * 1.35 + sn * 0.1, 0, 0);
  d.torso.scale.set(1 + 0.05 * si - br * 0.5, 1 - 0.08 * si + br, 1 + 0.05 * si - br * 0.5);
  const step = 0.16 * w, lift = 0.09 * w;
  d.footL.position.set(-0.3, -0.79 + Math.max(0, sw) * lift + 0.05 * si, 0.3 + sw * step + 0.16 * si);
  d.footR.position.set(0.3, -0.79 + Math.max(0, -sw) * lift + 0.05 * si, 0.3 - sw * step + 0.16 * si);
  d.armL.rotation.set(-sw * 0.35 * w - f * 1.25, 0, -0.08 * si);
  d.armR.rotation.set(sw * 0.35 * w - f * 1.25, 0, 0.08 * si);
  const happy = m === 'happy' || m === 'eat';
  const still = m === 'sleep' || m === 'sick' || m === 'sulky' || m === 'sleepy' || m === 'back';
  d.tail.rotation.set(0.2, Math.sin(time * (happy ? 16 : 5)) * (still ? 0.05 : happy ? 0.6 : 0.3), 0);

  // 머리
  const tilt = m === 'sulky' ? -0.1 : m === 'sick' || m === 'sleep' ? 0.07 : 0;
  const glance = moving ? clamp(angDiff(A.yaw, camYaw), -0.7, 0.7) * 0.4 : 0;
  const eat = m === 'eat' ? 0.1 + Math.abs(Math.sin(time * 9)) * 0.06 : 0;
  d.neck.position.set(0, lerp(lerp(1.5, 1.4, si), 0.26, f), lerp(0.12 * sn, 0.28, f));
  d.neck.rotation.set(sn * (0.32 + Math.sin(time * 13) * 0.05) + eat + f * 0.06, glance, tilt + A.sleep * 0.24 - roll * 0.5);
  const droop = still ? 0.24 : m === 'happy' ? -0.12 : 0;
  const sway = Math.sin(time * 1.7) * 0.03;
  d.earL.rotation.z = droop + flap + sway;
  d.earR.rotation.z = -(droop + flap + sway);
  const socks = s.equip.feet === 'feet_sleepsocks';
  if (d.socksOn !== socks) {
    d.socksOn = socks;
    d.feetMesh.forEach((x) => (x.material = socks ? d.sockMat : FUR));
    d.cuffs.forEach((x) => (x.visible = socks));
  }
  wearOn('head', s.equip.head, d.head, buildHat);
  wearOn('neck', s.equip.neck, d.torso, buildNeck);
  d.carry.visible = carrying;
  d.shadow.scale.set(1 + f * 0.15, 1 + f * 0.6, 1);
  d.shadow.position.z = -f * 0.35;

  // 표정
  const fm = m === 'back' ? 'sulky' : m;
  let blink = false;
  if (fm === 'normal' || fm === 'dirty') {
    if (time > A.blinkAt) { A.blinkEnd = time + 0.13; A.blinkAt = time + R(2.6, 5.5); }
    blink = time < A.blinkEnd;
  }
  const chew = fm === 'eat' && Math.floor(time / 0.17) % 2 === 1;
  setFaceTex(fm, s.equip.face, s.equip.brow, blink, chew);

  // 머리 위 표시
  const ex = d.ex;
  const pulse = 1 + Math.sin(time * 6) * 0.08;
  ex.anger.visible = m === 'sulky' || m === 'back';
  ex.anger.scale.set(0.5 * pulse, 0.5 * pulse, 1);
  ex.sweat.visible = m === 'sick';
  ex.sweat.position.y = 0.55 - ((time * 0.3) % 0.25);
  ex.dots.visible = m === 'sleepy';
  ex.z.forEach((z, i) => {
    z.visible = m === 'sleep';
    const u = (time / 2.4 + i / 3) % 1;
    z.position.set(0.85 + u * 0.5, 1.0 + u * 0.9, 0.3);
    z.material.opacity = Math.sin(u * Math.PI);
    const k = 0.3 + u * 0.3;
    z.scale.set(k, k, 1);
  });
  ex.flies.forEach((fl, i) => {
    fl.visible = m === 'dirty';
    const a = time * 2.2 + i * Math.PI;
    fl.position.set(Math.cos(a) * 1.25, 0.2 + Math.sin(time * 3 + i) * 0.25, Math.sin(a) * 0.9 + 0.3);
  });
}

function animateWorld(dt, time) {
  const s = G.s;
  // 창밖 하늘 (실제 시간대)
  if (time - L.skyAt > 1) {
    L.skyAt = time;
    const h = new Date(now()).getHours();
    const k = h >= 19 || h < 6 || s.equip.bg === 'bg_night' ? 'night' : h >= 16 ? 'evening' : 'day';
    if (k !== L.sky) { L.sky = k; glass.material.map = skies[k]; }
  }
  // 꾸미기: 방 색 · 가구
  if ((s.equip.bg || null) !== skin.id) { paintRoom(s.equip.bg); L.skyAt = -9; }
  for (const slot of FURN_SLOTS) {
    const o = wearOn(slot, s.equip[slot], scene, buildFurn);
    if (o?.userData.tick) o.userData.tick(time);
  }
  L.dim = damp(L.dim, s.sleeping ? 1 : 0, 1.6, dt);
  L.night = damp(L.night, L.sky === 'night' ? 1 : 0, 1.6, dt);
  hemi.intensity = lerp(lerp(1.35, 1.0, L.night), 0.62, L.dim);
  L.warm = L.warm || new THREE.Color('#fffcf6');
  L.blue = L.blue || new THREE.Color('#c9c6e0');
  hemi.color.copy(L.warm).lerp(L.blue, L.dim);
  key.intensity = lerp(lerp(2.3, 1.5, L.night), 0.15, L.dim);
  moon.intensity = Math.max(L.dim, L.night * 0.4) * 0.9;
  lamp.intensity = L.dim * 7;
  for (const c of curtains) { c.m.position.x = lerp(c.open, c.shut, L.dim); c.m.scale.x = c.m.scale.z = lerp(1, 1.45, L.dim); }
  glass.material.color.setScalar(lerp(1, 0.7, L.dim));

  // 밥그릇
  const full = bowlEl.classList.contains('full');
  food.scale.setScalar(Math.max(0.001, damp(food.scale.x, full ? 1 : 0.001, full ? 14 : 5, dt)));

  // 응가
  const ids = new Set(s.poops.map((p) => p.id));
  for (const p of s.poops) {
    if (poopMeshes.has(p.id)) continue;
    const m = makePoop();
    const z = toZ(0) + 0.3 + (parseInt(p.id, 36) % 50) / 100;
    let px = toX(p.x / 100, toZ(0));
    const bx = toX(BOWL_X, toZ(0));
    if (Math.abs(px - bx) < 0.8) px = bx + (px < bx ? -0.8 : 0.8); // 밥그릇 위에는 안 눔
    m.position.set(px, 0, z);
    m.rotation.y = R(0, TAU);
    m.scale.setScalar(0.001);
    scene.add(m);
    poopMeshes.set(p.id, { m, k: 0, gone: false });
  }
  for (const [id, e] of poopMeshes) {
    if (!ids.has(id)) e.gone = true;
    e.k = damp(e.k, e.gone ? 0 : 1, e.gone ? 9 : 12, dt);
    e.m.scale.setScalar(Math.max(0.001, e.k) * 1.25);
    if (e.gone) e.m.rotation.y += dt * 9;
    if (e.gone && e.k < 0.02) { e.m.removeFromParent(); poopMeshes.delete(id); }
  }

  // 던진 물건
  for (let i = flying.length - 1; i >= 0; i--) {
    const f = flying[i];
    f.t += dt;
    const u = Math.min(1, f.t / f.dur);
    const v = Math.min(1, u / 0.85);
    f.obj.position.lerpVectors(f.from, f.to, v);
    f.obj.position.y += Math.sin(v * Math.PI) * 2.4 + (u > 0.85 ? Math.sin(((u - 0.85) / 0.15) * Math.PI) * 0.25 : 0);
    if (f.spin) f.obj.rotation.x += dt * 14;
    if (u >= 1) { flying.splice(i, 1); f.done(); }
  }
  // 잠깐 나오는 소품 (팝 하고 나왔다가 쏙 들어감)
  for (let i = effects.length - 1; i >= 0; i--) {
    const e = effects[i];
    e.t += dt;
    const k = e.t < 0.3 ? 1 + Math.sin((e.t / 0.3) * Math.PI) * 0.15 * (e.t / 0.3) : e.t > e.dur - 0.3 ? Math.max(0.001, (e.dur - e.t) / 0.3) : 1;
    e.obj.scale.setScalar(Math.max(0.001, e.t < 0.3 ? (e.t / 0.3) * k : k));
    if (e.t >= e.dur) { e.obj.removeFromParent(); effects.splice(i, 1); }
  }
}

// 가나디 위에 투명한 터치 영역(+말풍선 자리)을 겹친다
let box, corner;
function placeOverlay() {
  box = box || new THREE.Box3();
  corner = corner || new THREE.Vector3();
  box.makeEmpty();
  for (const p of dog.parts) box.expandByObject(p);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < 8; i++) {
    corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(camera);
    const sx = ((corner.x + 1) / 2) * size.w;
    const sy = ((1 - corner.y) / 2) * size.h;
    x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
  }
  // 상자 모서리라 실제보다 조금 크다 → 살짝 줄이기
  const padX = (x1 - x0) * 0.08, padY = (y1 - y0) * 0.04;
  x0 += padX; x1 -= padX; y0 += padY; y1 -= padY;
  overlay.cx = (x0 + x1) / 2;
  wrap.style.transform = `translate3d(${x0.toFixed(1)}px, ${y0.toFixed(1)}px, 0)`;
  wrap.style.width = Math.max(30, x1 - x0).toFixed(1) + 'px';
  wrap.style.height = Math.max(30, y1 - y0).toFixed(1) + 'px';
  if (bubble.classList.contains('show')) {
    const bw = bubble.offsetWidth;
    const cx = overlay.cx;
    let bx = 0;
    if (cx - bw / 2 < 8) bx = 8 - (cx - bw / 2);
    else if (cx + bw / 2 > size.w - 8) bx = size.w - 8 - (cx + bw / 2);
    bubble.style.setProperty('--bx', bx.toFixed(1) + 'px');
  }
}
