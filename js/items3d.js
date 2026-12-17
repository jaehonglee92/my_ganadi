// 3D 꾸미기 아이템: 상점에서 산 모자 · 목 아이템 · 방 색 · 가구를 3D로 만든다.
// wander3d.js가 three.js를 다 불러온 뒤 initItems3D()로 그림 재료를 넘겨주고, 낀 아이템이 바뀔 때마다 build*()를 부른다.
// 가나디 몸에 붙는 것과 인형은 2D 그림처럼 검정 테두리를 두르고, 나머지 가구는 방 소품처럼 부드럽게 둔다.
// 얼굴 · 눈썹 · 발 아이템은 wander3d.js가 따로 그린다.
import { INK } from './pet.js';
import { now } from './state.js';

let THREE, H, INKM;
const TAU = Math.PI * 2;

/** 가나디 머리 크기 (가운데 기준 반지름)와 둥근 정도. 몸통 크기도 같이 씀 */
export const HEAD_R = [0.9, 1.06, 0.82];
export const HEAD_P = 2.35;
export const TORSO_R = [0.8, 0.84, 0.72];
/** 머리 윗면 높이 (머리 가운데 기준, x · z 자리에서) */
const headTop = (x, z) =>
  HEAD_R[1] * Math.max(0, 1 - Math.abs(x / HEAD_R[0]) ** HEAD_P - Math.abs(z / HEAD_R[2]) ** HEAD_P) ** (1 / HEAD_P);
/** 몸통 앞면 깊이 (몸통 가운데 기준) */
const torsoZ = (x, y) => TORSO_R[2] * Math.sqrt(Math.max(0, 1 - (x / TORSO_R[0]) ** 2 - (y / TORSO_R[1]) ** 2));
const NY = 0.55; // 목 높이 (몸통 기준): 머리와 몸통이 만나는 곳

/** helpers = { mat, mesh, canvasTex, back(뒷벽 z) } */
export function initItems3D(three, helpers) {
  THREE = three;
  H = helpers;
  INKM = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
}

// =====================================================================
// 그림 재료
// =====================================================================
/** 검정 테두리용 껍데기: 같은 자리 꼭짓점의 면 방향을 합쳐서 바깥으로 t만큼 부풀린다 (모서리에 틈이 안 생김) */
function hullGeo(geo, t) {
  const g = geo.clone();
  const P = g.attributes.position, N = g.attributes.normal;
  const keys = [];
  const sum = new Map();
  for (let i = 0; i < P.count; i++) {
    const k = `${P.getX(i).toFixed(3)},${P.getY(i).toFixed(3)},${P.getZ(i).toFixed(3)}`;
    keys.push(k);
    const a = sum.get(k) || [0, 0, 0];
    a[0] += N.getX(i); a[1] += N.getY(i); a[2] += N.getZ(i);
    sum.set(k, a);
  }
  for (let i = 0; i < P.count; i++) {
    const a = sum.get(keys[i]);
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    P.setXYZ(i, P.getX(i) + (a[0] / l) * t, P.getY(i) + (a[1] / l) * t, P.getZ(i) + (a[2] / l) * t);
  }
  return g;
}
/** 검정 테두리 두른 조각 */
function inked(geo, material, t = 0.045) {
  const g = new THREE.Group();
  g.add(H.mesh(geo, material), new THREE.Mesh(hullGeo(geo, t), INKM));
  return g;
}
const sph = (rx, ry = rx, rz = rx, seg = 24) => new THREE.SphereGeometry(1, seg, Math.max(8, Math.round(seg * 0.66))).scale(rx, ry, rz);
const dome = (r, h) => new THREE.SphereGeometry(1, 32, 12, 0, TAU, 0, Math.PI / 2).scale(r, h, r);
const ring = (r, tube) => new THREE.TorusGeometry(r, tube, 12, 48).rotateX(Math.PI / 2);
const tube = (pts, r, seg = 24) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, 8);
const col = (c, o) => H.mat(c, { roughness: 0.8, ...o });
const at = (o, p, r) => { o.position.set(...p); if (r) o.rotation.set(...r); return o; };
const group = (...kids) => { const g = new THREE.Group(); kids.forEach((k) => g.add(k)); return g; };
const paint = (w, h, base, draw) => H.canvasTex(w, h, (g) => { g.fillStyle = base; g.fillRect(0, 0, w, h); draw(g, w, h); });
/** 가나디 쪽을 보게 돌릴 각도 (카메라는 대략 앞쪽 가운데 z 8.6) */
const faceCam = (x, z) => Math.atan2(-x, 8.6 - z);

function heartGeo(s) {
  const sh = new THREE.Shape();
  sh.moveTo(0, -0.9);
  sh.bezierCurveTo(-0.3, -0.6, -1, -0.25, -1, 0.25);
  sh.bezierCurveTo(-1, 0.75, -0.35, 1, 0, 0.55);
  sh.bezierCurveTo(0.35, 1, 1, 0.75, 1, 0.25);
  sh.bezierCurveTo(1, -0.25, 0.3, -0.6, 0, -0.9);
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.3, bevelEnabled: true, bevelThickness: 0.25, bevelSize: 0.2, bevelSegments: 4, curveSegments: 18 });
  g.center();
  return g.scale(s, s, s);
}
let glowT = null;
const glowTex = () => glowT || (glowT = H.canvasTex(64, 64, (g) => {
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
}));
function glow(color, s, o = {}) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, depthWrite: false, ...o }));
  sp.scale.set(s, s, 1);
  return sp;
}

// =====================================================================
// 모자 (머리 가운데 기준. 2D 그림과 같은 자리 · 색)
// =====================================================================
const HATS = {
  hat_ribbon() {
    const pink = col('#dba9ab'), deep = col('#c4878b');
    const g = group(inked(sph(0.075, 0.07, 0.065), deep));
    for (const s of [-1, 1]) {
      g.add(at(inked(sph(0.2, 0.13, 0.08), pink), [s * 0.17, 0.03, -0.01], [0, 0, s * 0.3]));
      g.add(at(inked(sph(0.045, 0.13, 0.03), deep), [s * 0.07, -0.15, 0], [0, 0, s * 0.4]));
    }
    return at(g, [0.5, headTop(0.5, 0.22) + 0.07, 0.22], [-0.5, -0.3, -0.25]);
  },
  hat_flower() {
    const g = group(at(inked(sph(0.065, 0.065, 0.05), col('#d9a95a'), 0.03), [0, 0, 0.025]));
    const petal = col('#f1e4b3');
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + 0.3;
      g.add(at(inked(sph(0.085, 0.085, 0.035), petal, 0.03), [Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0]));
    }
    g.scale.setScalar(1.6);
    return at(g, [-0.52, headTop(-0.52, 0.26) + 0.06, 0.26], [-0.65, 0.3, 0.2]);
  },
  hat_beanie() {
    const knit = paint(128, 64, '#b3c4a8', (g, w, h) => { g.fillStyle = '#a2b596'; for (let i = 0; i < 16; i++) g.fillRect(i * 8, 0, 3, h); });
    return at(group(
      inked(dome(0.5, 0.48), col('#ffffff', { map: knit })),
      at(inked(ring(0.5, 0.1), col('#98ab8c')), [0, 0.02, 0]),
      at(inked(sph(0.13), col('#fbfaf6')), [0, 0.53, 0]),
    ), [0, 0.9, 0.02]);
  },
  hat_cap() {
    const panels = paint(128, 64, '#7d8fa3', (g, w, h) => { g.fillStyle = '#66788c'; for (let i = 0; i < 6; i++) g.fillRect(i * (w / 6), 0, 2, h); });
    const deep = col('#66788c');
    const visor = at(inked(new THREE.CylinderGeometry(0.47, 0.47, 0.035, 32, 1, false, -Math.PI / 2, Math.PI).scale(1, 1, 1.75), deep, 0.03), [0, 0.03, 0], [0.12, 0, 0]);
    const turn = group(visor);
    turn.rotation.y = 0.85; // 2D 그림처럼 챙을 살짝 옆으로 돌려 씀
    return at(group(
      inked(dome(0.48, 0.44), col('#ffffff', { map: panels })),
      at(inked(sph(0.055, 0.04, 0.055), deep, 0.03), [0, 0.44, 0]),
      turn,
    ), [0, 0.9, 0.02]);
  },
  hat_strawberry() {
    const g = group(inked(dome(0.5, 0.52), col('#d47b72')));
    const seed = col('#f1dea2');
    [[0.55, 6, 0], [0.95, 8, 0.4], [1.3, 9, 0.1]].forEach(([phi, n, off]) => {
      for (let i = 0; i < n; i++) {
        const th = (i / n) * TAU + off;
        const p = new THREE.Vector3(0.5 * Math.sin(phi) * Math.sin(th), 0.52 * Math.cos(phi), 0.5 * Math.sin(phi) * Math.cos(th)).multiplyScalar(1.01);
        const nrm = new THREE.Vector3(p.x / 0.25, p.y / 0.27, p.z / 0.25).normalize();
        const s = H.mesh(sph(0.022, 0.032, 0.01, 10), seed, { cast: false });
        s.position.copy(p);
        s.lookAt(p.clone().add(nrm));
        g.add(s);
      }
    });
    const leaf = col('#93b282');
    for (let i = 0; i < 5; i++) {
      const piv = group(at(inked(sph(0.15, 0.03, 0.07), leaf, 0.025), [0.11, 0, 0], [0, 0, -0.3]));
      piv.rotation.y = (i / 5) * TAU + 0.2;
      g.add(at(piv, [0, 0.5, 0]));
    }
    g.add(inked(tube([[0, 0.5, 0], [0.01, 0.6, 0], [0.06, 0.69, 0]], 0.022, 12), col('#74946a'), 0.02));
    return at(g, [0, 0.9, 0.02]);
  },
  hat_crown() {
    const gold = col('#e3c574', { roughness: 0.45, metalness: 0.25 });
    const g = group(inked(new THREE.CylinderGeometry(0.38, 0.36, 0.2, 40), gold));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      const sx = Math.sin(a), cz = Math.cos(a);
      g.add(at(inked(new THREE.ConeGeometry(0.09, 0.26, 16), gold, 0.03), [sx * 0.34, 0.22, cz * 0.34], [cz * 0.15, 0, -sx * 0.15]));
      g.add(at(inked(sph(0.045), gold, 0.025), [sx * 0.37, 0.37, cz * 0.37]));
    }
    g.add(at(inked(sph(0.065, 0.065, 0.03), col('#c98a8a', { roughness: 0.3 }), 0.025), [0, 0, 0.38]));
    for (const s of [-1, 1]) {
      const a = s * 0.8;
      g.add(at(inked(sph(0.045, 0.045, 0.02), col('#8fa8c4', { roughness: 0.3 }), 0.025), [Math.sin(a) * 0.37, 0, Math.cos(a) * 0.37], [0, a, 0]));
    }
    return at(g, [0, 1.0, 0.02]);
  },
  hat_party() {
    const bands = paint(64, 128, '#bcb3d6', (g, w) => { g.fillStyle = '#efdba6'; [30, 62, 94].forEach((y) => g.fillRect(0, y, w, 9)); });
    return at(group(
      at(inked(new THREE.ConeGeometry(0.3, 0.8, 32), col('#ffffff', { map: bands })), [0, 0.4, 0]),
      at(inked(sph(0.1), col('#dba9ab')), [0, 0.82, 0]),
    ), [0.06, 0.95, 0.02], [0, 0, -0.18]);
  },
  hat_santa() {
    // 빨간 고깔을 오른쪽으로 축 늘어지게 휜다
    const geo = new THREE.ConeGeometry(0.46, 1, 28, 14).translate(0, 0.5, 0);
    const P = geo.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const u = P.getY(i);
      P.setXY(i, P.getX(i) + 0.7 * u * u, u - 0.42 * u * u * u);
    }
    geo.computeVertexNormals();
    const white = col('#fbfaf6');
    return at(group(
      inked(geo, col('#c9645d')),
      at(inked(ring(0.47, 0.12), white), [0, 0.02, 0]),
      at(inked(sph(0.14), white), [0.72, 0.56, 0]),
    ), [0, 0.9, 0.02]);
  },
  hat_heart() {
    const rose = col('#cf8f95');
    const z0 = 0.12;
    const pts = [];
    for (let i = 0; i <= 16; i++) { const x = -0.86 + (1.72 * i) / 16; pts.push([x, headTop(x, z0) + 0.03, z0]); }
    const g = group(inked(tube(pts, 0.05, 48), rose, 0.03));
    for (const s of [-1, 1]) {
      const x0 = s * 0.34, y0 = headTop(x0, z0) + 0.06;
      g.add(H.mesh(tube([[x0, y0, z0], [x0 + s * 0.03, y0 + 0.15, z0], [x0 + s * 0.09, y0 + 0.3, z0 + 0.02]], 0.016, 12), col(INK), { cast: false }));
      g.add(at(inked(heartGeo(0.12), rose, 0.03), [x0 + s * 0.11, y0 + 0.42, z0 + 0.03], [0, 0, -s * 0.25]));
    }
    return g;
  },
};

// =====================================================================
// 목 아이템 (몸통 가운데 기준. 머리와 몸통이 만나는 곳에 둠)
// =====================================================================
const collar = (tubeR, material) => at(inked(ring(0.62, tubeR).scale(1, 1, 0.94), material), [0, NY, 0.02]);

const NECKS = {
  neck_bow() {
    const blue = col('#9bb0c6');
    const wing = (s) => inked(new THREE.ConeGeometry(0.15, 0.26, 20).scale(1, 1, 0.5).rotateZ(s * Math.PI / 2).translate(s * 0.13, 0, 0), blue);
    return at(group(wing(-1), wing(1), inked(sph(0.07, 0.07, 0.06), col('#7d93a8'))), [0, NY - 0.03, torsoZ(0, NY) + 0.08], [-0.3, 0, 0]);
  },
  neck_scarf() {
    const red = '#b86e64';
    const knit = paint(256, 32, red, (g) => { g.fillStyle = '#f3ece4'; for (let i = 0; i < 16; i++) g.fillRect(i * 16 + 6, 6, 3, 20); });
    const flap = at(inked(new THREE.CapsuleGeometry(0.1, 0.32, 6, 12).scale(1, 1, 0.4), col(red)), [0.3, 0.22, torsoZ(0.3, 0.22) + 0.05], [-0.28, 0, 0.14]);
    for (const dx of [-0.05, 0, 0.05]) flap.add(at(H.mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.09, 6), col(INK)), [dx, -0.3, 0]));
    return group(collar(0.12, col('#ffffff', { map: knit })), flap);
  },
  neck_tie() {
    // 넥타이 몸통은 배에 딱 붙게 몸통 모양을 따라 휜다
    const geo = new THREE.BoxGeometry(1, 1, 1, 4, 14, 1);
    const P = geo.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const v = 0.5 - P.getY(i); // 0 위 ~ 1 아래 끝
      const half = v < 0.8 ? 0.045 + 0.05 * (v / 0.8) : 0.095 * (1 - (v - 0.8) / 0.2);
      const x = P.getX(i) * 2 * half, y = NY - 0.1 - v * 0.6;
      P.setXYZ(i, x, y, torsoZ(x, y) + 0.03 + P.getZ(i) * 0.03);
    }
    geo.computeVertexNormals();
    const stripes = paint(64, 128, '#6f8196', (g) => {
      g.strokeStyle = '#8c9db0'; g.lineWidth = 7;
      for (let y = 10; y < 200; y += 42) { g.beginPath(); g.moveTo(-4, y); g.lineTo(68, y - 30); g.stroke(); }
    });
    const knot = at(inked(new THREE.CylinderGeometry(0.085, 0.06, 0.11, 4).rotateY(Math.PI / 4), col('#5f7084'), 0.03), [0, NY - 0.04, torsoZ(0, NY - 0.04) + 0.05], [-0.35, 0, 0]);
    return group(inked(geo, col('#ffffff', { map: stripes }), 0.025), knot);
  },
  neck_bell() {
    const gold = col('#e3c574', { roughness: 0.4, metalness: 0.3 });
    const bell = at(group(inked(sph(0.1), gold, 0.03)), [0, NY - 0.1, torsoZ(0, NY - 0.1) + 0.1]);
    bell.add(H.mesh(ring(0.1, 0.011), col(INK), { cast: false }));
    bell.add(at(H.mesh(sph(0.022), col(INK), { cast: false }), [0, -0.05, 0.085]));
    return group(collar(0.045, col('#c4878b')), bell);
  },
};

// =====================================================================
// 방 색 · 벽지 (style.css의 .room.bg-* 색과 같게)
// =====================================================================
export const THEMES = {
  bg_basic: { wall: '#f6f1e8', dot: '#ebe2d4', floor: '#d8c5ab', plank: '#cbb697', trim: '#c3ab8b', paper: 'dot' },
  bg_sage: { wall: '#e5eadd', dot: '#d6dfcb', floor: '#b9a78d', plank: '#ab997f', trim: '#9e8c73', paper: 'dot' },
  bg_dawn: { wall: '#e3e8ee', dot: '#d3dbe4', floor: '#c3c9d0', plank: '#b5bcc4', trim: '#a7afb8', paper: 'dot' },
  bg_studio: { wall: '#ebe9e5', dot: '#d6d2ca', floor: '#bdb4a8', plank: '#b0a79b', trim: '#a2998d', paper: 'speckle' },
  bg_library: { wall: '#efe5d4', dot: '#e7dac5', floor: '#9d8064', plank: '#8e7257', trim: '#7e634a', paper: 'stripe' },
  bg_night: { wall: '#2f3447', dot: '#f1e7c0', floor: '#474c61', plank: '#404559', trim: '#565c74', paper: 'stars' },
};
/** 벽지 한 칸 (128 x 128, 반복해서 붙임) */
export function paintWall(g, w, h, th) {
  g.fillStyle = th.wall;
  g.fillRect(0, 0, w, h);
  g.fillStyle = th.dot;
  const dots = (list) => list.forEach(([x, y, r, c]) => { if (c) g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); });
  if (th.paper === 'stripe') { g.fillRect(0, 0, 8, h); g.fillRect(w / 2, 0, 8, h); }
  else if (th.paper === 'speckle') dots([[20, 24, 3], [84, 14, 2.4], [52, 60, 3.2], [108, 72, 2.6], [30, 100, 2.8], [76, 112, 2.2], [118, 36, 2], [8, 64, 2.2]]);
  else if (th.paper === 'stars') dots([[18, 22, 2.6], [70, 40, 1.8, '#ffffff'], [104, 14, 2.2, th.dot], [44, 84, 2, '#ffffff'], [96, 96, 2.8, th.dot], [12, 112, 1.6, '#ffffff']]);
  else dots([[w / 2, h / 2, 6]]);
}
/** 나무 마루 (512 x 512) */
export function paintFloor(g, w, h, th) {
  g.fillStyle = th.floor;
  g.fillRect(0, 0, w, h);
  const n = 4, pw = w / n;
  for (let i = 0; i < n; i++) {
    g.fillStyle = `rgba(255,250,240,${(0.02 + Math.random() * 0.07).toFixed(3)})`;
    g.fillRect(i * pw, 0, pw, h);
    g.strokeStyle = 'rgba(120,90,60,0.07)';
    g.lineWidth = 1.5;
    for (let k = 0; k < 6; k++) {
      const x = i * pw + 10 + Math.random() * (pw - 20);
      g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 7, h * 0.3, x - 7, h * 0.7, x, h); g.stroke();
    }
    g.fillStyle = th.plank;
    g.fillRect(i * pw, 0, 5, h);
    g.fillRect(i * pw, ((i * 0.37) % 1) * h + 30, pw, 4);
  }
}

// =====================================================================
// 가구 (방 좌표 그대로. 움직이는 건 userData.tick(초))
// =====================================================================
export const FURN_SLOTS = ['ceil', 'wallL', 'wallR', 'floorL', 'floorR'];
const SPOT = {
  ceil: [1.55, 8, -1.5], // 천장에 매다는 곳 (줄 위 끝)
  wallL: [-2.2, 4.8], // 원래 있던 가나디 사진 위
  wallR: [2.55, 3.85], // 창문 오른쪽
  floorL: [-2.95, -2.7], // 방석 뒤 왼쪽 구석
  floorR: [2.05, -2.75], // 창문 아래 오른쪽, 화분 옆
};
const PLANT_SOIL = [2.85, 0.6, -2.45]; // 원래 있던 화분 흙 (풍선 줄을 여기 묶음)

/** 천장에 매달린 것: 줄 + 물건, 살랑살랑 흔들림 */
function hang(len, thing, sway = 0.025) {
  const [x, top, z] = SPOT.ceil;
  const cord = H.mesh(new THREE.CylinderGeometry(0.014, 0.014, len, 6), col('#8d7f72'), { cast: false });
  cord.position.y = -len / 2;
  const pivot = at(group(cord, thing), [x, top, z]);
  const root = group(pivot);
  root.userData.tick = (t) => { pivot.rotation.z = Math.sin(t * 1.1) * sway; pivot.rotation.x = Math.sin(t * 0.8) * sway * 0.6; };
  return root;
}

const FURN = {
  f_lamp() {
    const shade = H.mesh(new THREE.LatheGeometry([[0.03, 0.34], [0.08, 0.33], [0.2, 0.24], [0.34, 0.08], [0.4, 0]].map(([a, b]) => new THREE.Vector2(a, b)), 32),
      col('#efe3cf', { side: THREE.DoubleSide, roughness: 0.7 }));
    const bulb = at(H.mesh(sph(0.11), new THREE.MeshStandardMaterial({ color: '#fff6dc', emissive: '#ffd98a', emissiveIntensity: 1.4 }), { cast: false }), [0, 0.02, 0]);
    const len = 2.55;
    return hang(len, at(group(shade, bulb, glow('#ffd7a0', 1.7, { blending: THREE.AdditiveBlending, opacity: 0.55 })), [0, -len - 0.34, 0]));
  },
  f_disco() {
    const tiles = paint(288, 192, '#8e98a3', (g) => {
      for (let i = 0; i < 12; i++) for (let j = 0; j < 18; j++) { g.fillStyle = (i * 7 + j * 3) % 5 ? '#e9edf1' : '#f8f1fb'; g.fillRect(j * 16 + 1.5, i * 16 + 1.5, 13, 13); }
    });
    const ball = H.mesh(new THREE.SphereGeometry(0.34, 18, 12), new THREE.MeshStandardMaterial({ map: tiles, metalness: 0.5, roughness: 0.2, flatShading: true, emissive: '#3a3f47' }));
    const cap = at(H.mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.07, 12), col('#b9b2a8', { metalness: 0.4, roughness: 0.4 })), [0, 0.35, 0]);
    const len = 2.4;
    const root = hang(len, at(group(ball, cap), [0, -len - 0.38, 0]), 0.012);
    // 벽에 비치는 반짝이 점들 (천천히 옆으로 흘러감)
    const colors = ['#ffd6e4', '#d4e6ff', '#fff1b8', '#e7d9ff'];
    const dots = [];
    for (let i = 0; i < 18; i++) {
      const sp = glow(colors[i % 4], 0.14 + (i % 3) * 0.05, { opacity: 0.9 });
      root.add(sp);
      dots.push({ sp, u: i / 18, h: ((i * 5) % 9) / 9, w: (i % 4) * 0.7 });
    }
    const swing = root.userData.tick;
    root.userData.tick = (t) => {
      swing(t);
      ball.rotation.y = t * 0.6;
      for (const d of dots) {
        const f = (d.u + t * 0.035) % 1;
        d.sp.position.set(-3.3 + f * 6.6, 1.1 + d.h * 4.6 + Math.sin(t * 0.7 + d.w) * 0.12, H.back + 0.06);
        d.sp.material.opacity = 0.9 * Math.sin(f * Math.PI);
      }
    };
    return root;
  },
  f_frame() {
    const [x, y] = SPOT.wallL;
    const pic = H.canvasTex(256, 192, (g, w, h) => {
      const sky = g.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#cfe0e6'); sky.addColorStop(1, '#f4ead9');
      g.fillStyle = sky; g.fillRect(0, 0, w, h);
      g.fillStyle = '#f1d58a'; g.beginPath(); g.arc(w * 0.74, h * 0.3, 20, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.roundRect(w * 0.12, h * 0.2, 70, 18, 9); g.fill();
      g.fillStyle = '#b8caa8'; g.beginPath(); g.moveTo(0, h * 0.75); g.quadraticCurveTo(w * 0.35, h * 0.4, w * 0.7, h * 0.72); g.lineTo(w * 0.7, h); g.lineTo(0, h); g.fill();
      g.fillStyle = '#93ab84'; g.beginPath(); g.moveTo(w * 0.25, h); g.quadraticCurveTo(w * 0.65, h * 0.45, w, h * 0.66); g.lineTo(w, h); g.fill();
    });
    const frame = H.mesh(new THREE.BoxGeometry(1.0, 0.8, 0.06), col('#b8987a'), { cast: false });
    const mat = at(new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.66), col('#f7f2ea')), [0, 0, 0.031]);
    const img = at(new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.52), col('#ffffff', { map: pic })), [0, 0, 0.033]);
    return group(at(group(frame, mat, img), [x, y, H.back + 0.04], [0, 0, -0.035]));
  },
  f_clock() {
    const [x, y] = SPOT.wallR;
    const face = at(H.mesh(new THREE.CircleGeometry(0.37, 40), col('#ffffff', { map: paint(256, 256, '#fbf7ef', (g, w) => {
      g.fillStyle = '#6f625a';
      for (let i = 0; i < 12; i++) { g.save(); g.translate(w / 2, w / 2); g.rotate((i / 12) * TAU); g.fillRect(-3, -w / 2 + 14, 6, i % 3 ? 14 : 26); g.restore(); }
    }) }), { cast: false }), [0, 0, 0.047]);
    const hand = (len, wd, z) => at(H.mesh(new THREE.BoxGeometry(wd, len, 0.02).translate(0, len / 2 - 0.04, 0), col('#4a403b'), { cast: false }), [0, 0, z]);
    const hh = hand(0.2, 0.042, 0.062), mh = hand(0.3, 0.028, 0.076);
    const c = at(group(
      H.mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.09, 40).rotateX(Math.PI / 2), col('#c7a184')),
      face, hh, mh,
      at(H.mesh(sph(0.03), col('#c7a184'), { cast: false }), [0, 0, 0.09]),
    ), [x, y, H.back + 0.05]);
    const root = group(c);
    root.userData.tick = () => {
      const d = new Date(now());
      const m = d.getMinutes() + d.getSeconds() / 60;
      hh.rotation.z = -(((d.getHours() % 12) + m / 60) / 12) * TAU;
      mh.rotation.z = -(m / 60) * TAU;
    };
    return root;
  },
  f_balloon() {
    const x = 2.45, y = 3.6, z = H.back + 0.65;
    const heart = H.mesh(heartGeo(0.34), col('#e39a9c', { roughness: 0.28 }));
    const knot = at(H.mesh(new THREE.ConeGeometry(0.05, 0.08, 10), col('#d98f92')), [0, -0.34, 0], [Math.PI, 0, 0]);
    const end = [PLANT_SOIL[0] - x, PLANT_SOIL[1] - y, PLANT_SOIL[2] - z];
    const string = H.mesh(tube([[0, -0.37, 0], [0.06, -1.1, 0.02], [end[0] * 0.6, end[1] * 0.65, end[2] * 0.6], end], 0.008, 40), col('#9b8f86'), { cast: false });
    const top = group(heart, knot);
    const b = at(group(top, string), [x, y, z]);
    const root = group(b);
    root.userData.tick = (t) => { b.position.y = y + Math.sin(t * 1.3) * 0.04; top.rotation.z = Math.sin(t * 0.9) * 0.08; };
    return root;
  },
  f_plant() {
    // 원래 있던 화분과 다르게: 길쭉한 잎이 쭉쭉 뻗은 화분
    const [x, z] = SPOT.floorL;
    const g = at(group(
      at(H.mesh(new THREE.CylinderGeometry(0.3, 0.25, 0.52, 28), col('#ece6dc', { roughness: 0.6 })), [0, 0.26, 0]),
      at(H.mesh(new THREE.TorusGeometry(0.3, 0.03, 8, 28).rotateX(Math.PI / 2), col('#ece6dc', { roughness: 0.6 })), [0, 0.52, 0]),
      at(H.mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.03, 24), col('#6f5a48')), [0, 0.5, 0]),
    ), [x, 0, z]);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU + 0.4;
      const h = 0.75 + (((i * 37) % 10) / 10) * 0.45;
      const leaf = H.mesh(new THREE.ConeGeometry(0.075, h, 10).scale(1, 1, 0.35).translate(0, h / 2, 0), col(i % 2 ? '#7f9773' : '#6f8a66'));
      leaf.rotation.order = 'YXZ';
      leaf.rotation.set(0.12 + (i % 3) * 0.06, Math.PI / 2 - a, 0);
      leaf.position.set(Math.cos(a) * 0.08, 0.5, Math.sin(a) * 0.08);
      g.add(leaf);
    }
    return group(g);
  },
  f_flowers() {
    const [x, z] = SPOT.floorL;
    const vase = H.mesh(new THREE.LatheGeometry([[0.001, 0], [0.16, 0], [0.24, 0.1], [0.26, 0.24], [0.2, 0.4], [0.12, 0.5], [0.13, 0.56], [0.11, 0.57]].map(([a, b]) => new THREE.Vector2(a, b)), 32),
      col('#a9bccb', { roughness: 0.35, side: THREE.DoubleSide }));
    const g = at(group(vase), [x, 0, z]);
    const stem = col('#7f9773'), mid = col('#d9a95a');
    [[[-0.18, 1.0, 0.05], '#e8a9a6'], [[0.0, 1.12, 0.0], '#f1dea2'], [[0.17, 1.02, 0.03], '#fbf7ef'], [[-0.08, 0.92, 0.16], '#e8a9a6'], [[0.1, 0.9, -0.1], '#d9c3e3']].forEach(([p, c]) => {
      g.add(H.mesh(tube([[0, 0.45, 0], [p[0] * 0.4, 0.7, p[2] * 0.4], p], 0.012, 12), stem, { cast: false }));
      const bloom = group(H.mesh(sph(0.04), mid));
      const petal = col(c);
      for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; bloom.add(at(H.mesh(sph(0.07, 0.07, 0.035, 14), petal), [Math.cos(a) * 0.065, Math.sin(a) * 0.065, -0.01])); }
      at(bloom, p);
      bloom.lookAt(p[0] * 3, 3.5, 6); // 꽃이 위 · 앞쪽을 보게 (아직 화병에 안 꽂아서 화병 기준 자리)
      g.add(bloom);
    });
    for (const s of [-1, 1]) g.add(at(H.mesh(sph(0.16, 0.035, 0.06, 14), col('#8aa07c')), [s * 0.14, 0.62, 0.02], [0, 0, s * 0.5]));
    return group(g);
  },
  f_bear() {
    const [x, z] = SPOT.floorR;
    const fur = col('#c9a27e', { roughness: 0.95 }), light = col('#ecd9c0', { roughness: 0.95 }), dot = col(INK, { roughness: 0.4 });
    const t = 0.03;
    const head = at(group(
      inked(sph(0.27, 0.25, 0.24), fur, t),
      at(inked(sph(0.11, 0.08, 0.08), light, t), [0, -0.06, 0.2]),
      at(H.mesh(sph(0.036, 0.026, 0.022), dot), [0, -0.025, 0.28]),
      at(H.mesh(sph(0.026), dot), [-0.1, 0.05, 0.21]),
      at(H.mesh(sph(0.026), dot), [0.1, 0.05, 0.21]),
    ), [0, 0.82, 0], [0, 0, 0.1]);
    for (const s of [-1, 1]) {
      head.add(at(inked(sph(0.09, 0.09, 0.05), fur, t), [s * 0.2, 0.2, -0.02]));
      head.add(at(H.mesh(sph(0.05, 0.05, 0.02), light), [s * 0.2, 0.2, 0.03]));
    }
    const g = at(group(
      at(inked(sph(0.3, 0.33, 0.27), fur, t), [0, 0.33, 0]),
      at(H.mesh(sph(0.18, 0.2, 0.08), light), [0, 0.3, 0.21]),
      head,
    ), [x, 0, z], [0, faceCam(x, z), 0]);
    for (const s of [-1, 1]) {
      g.add(at(inked(sph(0.13, 0.11, 0.17), fur, t), [s * 0.17, 0.1, 0.16]));
      g.add(at(H.mesh(sph(0.075, 0.075, 0.02), light), [s * 0.17, 0.1, 0.33]));
      g.add(at(inked(sph(0.09, 0.17, 0.1), fur, t), [s * 0.29, 0.4, 0.06], [0, 0, s * 0.5]));
    }
    return group(g);
  },
  f_gift() {
    const [x, z] = SPOT.floorR;
    const pink = col('#dba9ab'), lid = col('#cf9a9d'), rib = col('#f3e3b4', { roughness: 0.5 });
    const box = (w, h, d, m, y) => at(H.mesh(new THREE.BoxGeometry(w, h, d), m), [0, y, 0]);
    const g = at(group(
      box(0.62, 0.46, 0.62, pink, 0.23), box(0.68, 0.13, 0.68, lid, 0.52),
      box(0.12, 0.47, 0.635, rib, 0.235), box(0.635, 0.47, 0.12, rib, 0.235),
      box(0.12, 0.135, 0.69, rib, 0.52), box(0.69, 0.135, 0.12, rib, 0.52),
      at(H.mesh(sph(0.055), rib), [0, 0.61, 0]),
    ), [x, 0, z], [0, -0.35, 0]);
    for (const s of [-1, 1]) g.add(at(H.mesh(new THREE.TorusGeometry(0.1, 0.035, 8, 20), rib), [s * 0.1, 0.66, 0], [0, s * 0.4, s * -0.5]));
    return group(g);
  },
  // 꼬똥 드 툴레아 인형: 솜뭉치처럼 동글동글 복슬복슬한 네 발 강아지.
  // 크고 동그란 머리, 베이지색 늘어진 귀, 반짝이는 까만 눈, 발그레한 볼, 위로 올라간 꼬리
  f_coton() {
    // 키가 작아서 방석 뒤 구석이면 가려진다 → 방석 오른쪽 뒤, 창문 아래 왼쪽에 세움
    const [x, z] = [-1.2, -2.72];
    const t = 0.022;
    // 솜털 결: 짧게 꼬불거리는 털 자국
    const furTex = (base, a, b, rep) => H.canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = base; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) {
        const sx = Math.random() * w, sy = Math.random() * h, a0 = Math.random() * TAU;
        g.strokeStyle = Math.random() < 0.35 ? '#ffffff' : Math.random() < 0.5 ? a : b;
        g.globalAlpha = 0.35 + Math.random() * 0.4;
        g.lineWidth = 0.8 + Math.random() * 1.2;
        g.beginPath(); g.arc(sx, sy, 2 + Math.random() * 4, a0, a0 + 1.2 + Math.random() * 1.5); g.stroke();
      }
    }, rep);
    const fur = H.mat('#ffffff', { map: furTex('#fffaf2', '#ebdfcd', '#f3e9db', [3, 2]), roughness: 1 });
    const ear = H.mat('#ffffff', { map: furTex('#ecd6b2', '#d6bb92', '#e2c9a2', [2, 2]), roughness: 1 });
    // 같은 자리 꼭짓점(공 이음매 · 극점)의 면 방향을 합쳐서 이음매 줄이 안 보이게
    const smooth = (geo) => {
      const P = geo.attributes.position, N = geo.attributes.normal, sum = new Map(), keys = [];
      for (let i = 0; i < P.count; i++) {
        const k = `${P.getX(i).toFixed(4)},${P.getY(i).toFixed(4)},${P.getZ(i).toFixed(4)}`;
        keys.push(k);
        const a = sum.get(k) || [0, 0, 0];
        a[0] += N.getX(i); a[1] += N.getY(i); a[2] += N.getZ(i);
        sum.set(k, a);
      }
      keys.forEach((k, i) => { const a = sum.get(k), l = Math.hypot(a[0], a[1], a[2]) || 1; N.setXYZ(i, a[0] / l, a[1] / l, a[2] / l); });
      return geo;
    };
    /** 솜뭉치: 공 겉면을 작은 봉우리로 몽글몽글하게 (자리로만 정해서 이음매가 안 벌어짐) */
    const puff = (rx, ry, rz, amp, f = 9, seg = 48) => {
      const geo = sph(rx, ry, rz, seg);
      const P = geo.attributes.position;
      for (let i = 0; i < P.count; i++) {
        const ux = P.getX(i) / rx, uy = P.getY(i) / ry, uz = P.getZ(i) / rz;
        const n = Math.sin(ux * f + 1.3) * Math.sin(uy * f * 1.1 + 0.4) * Math.sin(uz * f * 0.9 + 2.1) +
          0.5 * Math.sin(ux * f * 2.3 + 0.7) * Math.sin(uy * f * 2.1 + 1.9) * Math.sin(uz * f * 2.5 + 0.2);
        P.setXYZ(i, P.getX(i) + ux * amp * n, P.getY(i) + uy * amp * n, P.getZ(i) + uz * amp * n);
      }
      geo.computeVertexNormals();
      return smooth(geo);
    };
    // 살짝 옆으로 돌려 세워서 뒤쪽 꼬리가 보이게
    const g = at(new THREE.Group(), [x, 0, z], [0, faceCam(x, z) - 0.32, 0]);
    // 몸: 통통한 솜뭉치
    g.add(at(inked(puff(0.5, 0.4, 0.55, 0.022), fur, t), [0, 0.5, -0.02]));
    // 짧은 네 다리 + 동그란 발
    for (const [lx, lz] of [[-0.22, 0.3], [0.22, 0.3], [-0.26, -0.3], [0.26, -0.3]]) {
      g.add(at(inked(sph(0.1, 0.15, 0.1), fur, t), [lx, 0.17, lz]));
      g.add(at(inked(puff(0.115, 0.07, 0.13, 0.006, 12, 24), fur, t), [lx, 0.076, lz + 0.02]));
    }
    // 꼬리: 엉덩이 위에서 복슬하게 올라감
    g.add(at(inked(puff(0.125, 0.2, 0.125, 0.014, 11, 32), fur, t), [0.1, 0.95, -0.46], [-0.5, 0, -0.35]));
    g.add(at(inked(puff(0.11, 0.1, 0.11, 0.01, 12, 24), fur, t), [0.15, 1.12, -0.5]));
    // 머리: 크고 동그란 솜털 머리, 고개를 살짝 갸우뚱
    const head = at(new THREE.Group(), [0, 1.0, 0.24], [0.05, 0, 0.06]);
    g.add(head);
    head.add(inked(puff(0.42, 0.37, 0.37, 0.02), fur, t));
    // 볼 · 주둥이 털: 아래쪽이 도톰하게
    for (const s of [-1, 1]) head.add(at(H.mesh(puff(0.17, 0.14, 0.13, 0.01, 12, 32), fur), [s * 0.13, -0.13, 0.24]));
    head.add(at(H.mesh(puff(0.12, 0.09, 0.09, 0.006, 14, 32), fur), [0, -0.1, 0.33]));
    // 귀: 머리 옆에 축 늘어진 베이지색 귀 (끝이 살짝 바깥으로)
    for (const s of [-1, 1]) head.add(at(inked(puff(0.13, 0.25, 0.075, 0.012, 10, 32), ear, t * 0.9), [s * 0.38, -0.04, 0.02], [0.1, s * 0.35, s * 0.22]));
    // 반짝이는 까만 눈 · 작은 코 · 웃는 입 · 발그레한 볼
    const black = col('#2f2522', { roughness: 0.2 }), shine = col('#ffffff', { roughness: 0.3 });
    const blush = col('#f4a7a3', { transparent: true, opacity: 0.55 });
    for (const s of [-1, 1]) {
      head.add(at(H.mesh(sph(0.058, 0.064, 0.04), black), [s * 0.155, 0.03, 0.36], [0, s * 0.4, 0]));
      head.add(at(H.mesh(sph(0.018), shine), [s * 0.155 + 0.018, 0.055, 0.395]));
      head.add(at(H.mesh(sph(0.065, 0.04, 0.02), blush, { cast: false }), [s * 0.24, -0.06, 0.325], [0, s * 0.55, 0]));
      head.add(H.mesh(tube([[s * 0.046, -0.113, 0.408], [s * 0.022, -0.134, 0.418], [0, -0.113, 0.424]], 0.0075, 12), black));
    }
    head.add(H.mesh(tube([[0, -0.085, 0.428], [0, -0.113, 0.425]], 0.0075, 4), black));
    head.add(at(H.mesh(sph(0.048, 0.036, 0.035), black), [0, -0.062, 0.42]));
    head.add(at(H.mesh(sph(0.014, 0.008, 0.006), shine), [-0.015, -0.047, 0.452]));
    g.scale.setScalar(0.8);
    return group(g);
  },
};

// =====================================================================
// 내보내기: 아이템 id로 만들기 (없는 id면 null)
// =====================================================================
const make = (table, id) => (table[id] ? table[id]() : null);
export const buildHat = (id) => make(HATS, id);
export const buildNeck = (id) => make(NECKS, id);
export const buildFurn = (id) => make(FURN, id);
