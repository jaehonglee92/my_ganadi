// 화면 공통 도구: 토스트, 말풍선, 바텀시트, 모달, 효과, 소리
import { G } from './state.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let toastTimer;
export function toast(msg, ms = 1900) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

let bubbleTimer;
export function say(msg, ms = 2800) {
  if (!msg) return;
  const b = $('#bubble');
  b.textContent = msg;
  b.classList.remove('show');
  void b.offsetWidth;
  b.classList.add('show');
  clearTimeout(bubbleTimer);
  bubbleTimer = setTimeout(() => b.classList.remove('show'), ms);
}

/** 3D 화면이 끼어드는 곳 (2D에서는 비어 있음) */
export const hooks = { petAnim: null, prop: null };

export function petAnim(name) {
  if (hooks.petAnim) { hooks.petAnim(name); return; }
  const p = $('#pet');
  p.classList.remove('jump', 'wiggle', 'shake');
  void p.offsetWidth;
  p.classList.add(name);
}

// ---------- 바텀시트 ----------
let sheetClose = null;
export function openSheet(title, render) {
  const sh = $('#sheet');
  $('#sheet-title').textContent = title;
  const body = $('#sheet-body');
  body.innerHTML = '';
  body.scrollTop = 0;
  sh.hidden = false;
  sheetClose = render(body) || null;
}
export function closeSheet() {
  const sh = $('#sheet');
  if (sh.hidden) return;
  sh.hidden = true;
  if (typeof sheetClose === 'function') sheetClose();
  sheetClose = null;
}
document.addEventListener('click', (e) => {
  if (e.target.closest('.sheet-close') || e.target.classList.contains('sheet-backdrop')) closeSheet();
});

// ---------- 모달 (순서대로 하나씩) ----------
let queue = Promise.resolve();
/**
 * @param {{html:string, buttons?:{label:string, value?:any, primary?:boolean}[], onMount?:(card:HTMLElement)=>void}} o
 * @returns {Promise<any>} 누른 버튼의 value
 */
export function modal(o) {
  const p = queue.then(() => showModal(o));
  queue = p.catch(() => {});
  return p;
}
function showModal({ html, buttons = [{ label: '좋아!', value: true, primary: true }], onMount }) {
  return new Promise((resolve) => {
    const m = $('#modal');
    const card = $('#modal-card');
    card.innerHTML = html +
      `<div class="modal-btns">${buttons.map((b, i) => `<button class="btn ${b.primary ? 'btn-primary' : ''}" data-i="${i}">${b.label}</button>`).join('')}</div>`;
    m.hidden = false;
    card.style.animation = 'none'; void card.offsetWidth; card.style.animation = '';
    onMount && onMount(card);
    card.querySelectorAll('.modal-btns .btn').forEach((btn) => {
      btn.onclick = () => {
        beep('pop');
        m.hidden = true;
        resolve(buttons[Number(btn.dataset.i)].value);
      };
    });
  });
}
export const confirmBox = (html, yes = '응!', no = '아니') =>
  modal({ html, buttons: [{ label: no, value: false }, { label: yes, value: true, primary: true }] });

// ---------- 효과 ----------
function fxLayer() { return $('#fx'); }
export function floatFx(emoji, xPct, yPct, opts = {}) {
  const el = document.createElement('span');
  el.textContent = emoji;
  el.style.left = xPct + '%';
  el.style.top = yPct + '%';
  if (opts.size) el.style.fontSize = opts.size + 'px';
  if (opts.cls) el.className = opts.cls;
  if (opts.delay) el.style.animationDelay = opts.delay + 's';
  fxLayer().appendChild(el);
  setTimeout(() => el.remove(), (opts.life || 1700) + (opts.delay || 0) * 1000);
  return el;
}
export function burst(emoji, n = 6, x = 50, y = 45) {
  for (let i = 0; i < n; i++) {
    const e = Array.isArray(emoji) ? pick(emoji) : emoji;
    floatFx(e, x + (Math.random() - 0.5) * 34, y + (Math.random() - 0.5) * 18, { delay: i * 0.08, size: 20 + Math.random() * 14 });
  }
}
export function rain(emojis, n = 24, dur = 4) {
  for (let i = 0; i < n; i++) {
    const el = floatFx(pick(emojis), Math.random() * 100, 0, { cls: 'fall', life: dur * 1000 + 1500, delay: Math.random() * dur * 0.7, size: 14 + Math.random() * 16 });
    el.style.animationDuration = (dur * (0.7 + Math.random() * 0.6)).toFixed(2) + 's';
    el.style.setProperty('--rot', Math.round(Math.random() * 360 - 180) + 'deg');
  }
}
/** 방 바닥에 잠깐 나타나는 소품 (밥그릇 등) */
export function prop(emoji, xPct = 64, bottomPct = 6, ms = 2200, size = 44) {
  if (hooks.prop && hooks.prop(emoji, ms)) return;
  const el = document.createElement('span');
  el.className = 'prop';
  el.textContent = emoji;
  el.style.left = xPct + '%';
  el.style.bottom = bottomPct + '%';
  el.style.fontSize = size + 'px';
  fxLayer().appendChild(el);
  setTimeout(() => el.remove(), ms);
}

// ---------- 소리 (아주 작은 효과음) ----------
let ac = null;
export function initAudio() {
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
  } catch (e) { ac = null; }
}
const SOUNDS = {
  pop: [[880, 0.06]],
  yum: [[523, 0.07], [659, 0.07], [784, 0.09]],
  coin: [[988, 0.06], [1319, 0.12]],
  no: [[330, 0.09], [262, 0.12]],
  pet: [[1046, 0.05]],
  level: [[523, 0.1], [659, 0.1], [784, 0.1], [1047, 0.22]],
  splash: [[740, 0.05], [988, 0.05], [740, 0.05]],
  night: [[392, 0.16], [330, 0.22]],
  good: [[784, 0.06], [1175, 0.1]],
  bad: [[220, 0.14]],
};
export function beep(name) {
  if (!ac || !G.s || !G.s.sound) return;
  let t = ac.currentTime;
  for (const [f, d] of SOUNDS[name] || SOUNDS.pop) {
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = 'triangle';
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.09, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(ac.destination);
    o.start(t);
    o.stop(t + d + 0.02);
    t += d * 0.9;
  }
}
