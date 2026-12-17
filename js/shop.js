// 꾸미기 상점: 모자 · 목 · 얼굴(+눈썹) · 발 · 방 · 가구
import { G, save } from './state.js';
import { openSheet, beep, toast, confirmBox, esc } from './ui.js';
import { petSVG, COTON_ICO } from './pet.js';

export const ITEMS = [
  { id: 'hat_ribbon', slot: 'head', name: '리본', price: 40, ico: '🎀' },
  { id: 'hat_flower', slot: 'head', name: '들꽃 핀', price: 40, ico: '🌼' },
  { id: 'hat_beanie', slot: 'head', name: '털모자', price: 80, ico: '🧶' },
  { id: 'hat_cap', slot: 'head', name: '야구모자', price: 90, ico: '🧢' },
  { id: 'hat_strawberry', slot: 'head', name: '딸기 모자', price: 120, ico: '🍓' },
  { id: 'hat_crown', slot: 'head', name: '왕관', price: 220, ico: '👑' },
  { id: 'hat_party', slot: 'head', name: '생일 고깔', price: 0, ico: '🥳', special: '생일 선물' },
  { id: 'hat_santa', slot: 'head', name: '산타 모자', price: 0, ico: '🎅', special: '크리스마스 선물' },
  { id: 'hat_heart', slot: 'head', name: '하트 머리띠', price: 0, ico: '💗', special: '100일 단위 기념일 선물' },

  { id: 'neck_bow', slot: 'neck', name: '나비넥타이', price: 50, ico: '🦋' },
  { id: 'neck_scarf', slot: 'neck', name: '목도리', price: 60, ico: '🧣' },
  { id: 'neck_tie', slot: 'neck', name: '넥타이', price: 70, ico: '👔' },
  { id: 'neck_bell', slot: 'neck', name: '방울 목걸이', price: 70, ico: '🔔' },

  { id: 'face_blush', slot: 'face', name: '볼터치', price: 30, ico: '☺️' },
  { id: 'face_glasses', slot: 'face', name: '동글 안경', price: 60, ico: '👓' },
  { id: 'face_sunglasses', slot: 'face', name: '선글라스', price: 90, ico: '🕶️' },
  { id: 'face_mustache', slot: 'face', name: '콧수염', price: 80, ico: '🥸' },
  { id: 'brow_straight', slot: 'brow', name: '찐눈썹 (일자)', price: 50, ico: '🤨' },
  { id: 'brow_up', slot: 'brow', name: '찐눈썹 (당당)', price: 50, ico: '😤' },

  { id: 'feet_sleepsocks', slot: 'feet', name: '수면 양말', price: 70, ico: '🧦' },

  { id: 'bg_basic', slot: 'bg', name: '오트밀 방', price: 0, ico: '🏠' },
  { id: 'bg_sage', slot: 'bg', name: '세이지 방', price: 100, ico: '🌿' },
  { id: 'bg_dawn', slot: 'bg', name: '새벽 방', price: 120, ico: '🌫️' },
  { id: 'bg_studio', slot: 'bg', name: '작업실', price: 150, ico: '🎨' },
  { id: 'bg_library', slot: 'bg', name: '서재', price: 180, ico: '📚' },
  { id: 'bg_night', slot: 'bg', name: '별빛 방', price: 200, ico: '🌌' },

  { id: 'f_plant', slot: 'floorL', name: '화분', price: 40, ico: '🪴' },
  { id: 'f_flowers', slot: 'floorL', name: '꽃병', price: 60, ico: '💐' },
  { id: 'f_coton', slot: 'floorL', name: '꼬똥 드 툴레아 인형', price: 90, ico: COTON_ICO },
  { id: 'f_bear', slot: 'floorR', name: '곰인형', price: 80, ico: '🧸' },
  { id: 'f_gift', slot: 'floorR', name: '선물상자', price: 50, ico: '🎁' },
  { id: 'f_frame', slot: 'wallL', name: '액자', price: 50, ico: '🖼️' },
  { id: 'f_clock', slot: 'wallR', name: '벽시계', price: 50, ico: '🕰️' },
  { id: 'f_balloon', slot: 'wallR', name: '하트 풍선', price: 40, ico: '🎈' },
  { id: 'f_lamp', slot: 'ceil', name: '조명', price: 70, ico: '💡' },
  { id: 'f_disco', slot: 'ceil', name: '미러볼', price: 150, ico: '🪩' },
];
export const itemById = (id) => ITEMS.find((i) => i.id === id);

const TABS = [
  { key: 'head', name: '모자', slots: ['head'] },
  { key: 'neck', name: '목', slots: ['neck'] },
  { key: 'face', name: '얼굴', slots: ['face', 'brow'] },
  { key: 'feet', name: '발', slots: ['feet'] },
  { key: 'bg', name: '방', slots: ['bg'] },
  { key: 'furn', name: '가구', slots: ['ceil', 'wallL', 'wallR', 'floorL', 'floorR'] },
];

export function openShop(startTab = 'head') {
  let tab = startTab;
  openSheet('🛍️ 꾸미기', (body) => {
    const render = () => {
      const s = G.s;
      const t = TABS.find((x) => x.key === tab);
      const list = ITEMS.filter((i) => t.slots.includes(i.slot) && (!i.special || s.owned.includes(i.id)));
      body.innerHTML = `
        <div class="shop-preview">${petSVG({ mood: 'happy', stage: s.stage, equip: s.equip })}</div>
        <div class="tabs">${TABS.map((x) => `<button class="tab ${x.key === tab ? 'on' : ''}" data-tab="${x.key}">${x.name}</button>`).join('')}
          <span class="chip" style="margin-left:auto">🪙 ${s.coins}</span></div>
        <div class="grid">${list.map((i) => {
          const owned = s.owned.includes(i.id);
          const on = s.equip[i.slot] === i.id;
          const label = on ? '착용 중' : owned ? '보유' : `🪙 ${i.price}`;
          return `<button class="item ${on ? 'on' : ''}" data-id="${i.id}"><span class="ico">${i.ico}</span><span>${esc(i.name)}</span><span class="price ${owned ? 'owned' : ''}">${label}</span></button>`;
        }).join('')}</div>
        <p class="muted" style="margin-top:14px">착용 중인 걸 한 번 더 누르면 벗어요. 특별한 날엔 한정 아이템을 선물로 받아요 🎁</p>`;
      body.querySelectorAll('.tab[data-tab]').forEach((b) => (b.onclick = () => { tab = b.dataset.tab; beep('pop'); render(); }));
      body.querySelectorAll('.item').forEach((b) => (b.onclick = () => choose(b.dataset.id, render)));
    };
    render();
  });
}

async function choose(id, render) {
  const s = G.s;
  const it = itemById(id);
  if (s.owned.includes(id)) {
    if (s.equip[it.slot] === id) { if (it.slot !== 'bg') s.equip[it.slot] = null; }
    else s.equip[it.slot] = id;
    beep('pop');
  } else {
    if (s.coins < it.price) { beep('no'); toast(`코인이 ${it.price - s.coins}개 부족해요 🥲`); return; }
    const ok = await confirmBox(`<div class="big-ico">${it.ico}</div><h3>${esc(it.name)}</h3><p>🪙 ${it.price} 코인으로 살까요?</p>`, '살래!', '다음에');
    if (!ok) return;
    s.coins -= it.price;
    s.owned.push(id);
    s.equip[it.slot] = id;
    beep('coin');
    toast(`${it.name} 획득! ✨`);
  }
  save();
  G.refresh();
  render();
}
