// 가나디 SVG 그리기 — 굵은 검정 선 + 흰 몸 + 큰 귀 + 점 눈 (처음 버전 그림)
const INK = '#352c2c';
const ROSE = '#e8a19d';
const st = (w = 7, color = INK) =>
  `fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;
const ink = `fill="${INK}"`;
const outline = (w = 4) => `stroke="${INK}" stroke-width="${w}" stroke-linejoin="round"`;

// ---------- 몸통 모양 (300 x 450 기준) ----------
const HEAD_FILL =
  'M92,15 C70,7 38,12 20,30 C5,46 -1,66 2,78 C4,92 15,98 30,97 C37,97 41,99 44,104 ' +
  'C39,140 38,172 42,190 C47,210 58,224 74,236 C100,252 200,253 226,239 C242,228 250,218 254,206 ' +
  'C262,176 262,140 258,107 C272,108 288,102 294,90 C303,68 296,42 280,26 C262,9 238,4 218,12 ' +
  'C211,15 206,16 200,14 C172,3 128,3 100,13 Z';

const HEAD_LINES = [
  'M90,17 C76,10 56,9 42,14 C20,22 5,42 2,66 C0,84 9,96 28,97 C44,98 59,90 70,80', // 왼쪽 귀
  'M101,13 C130,3 170,3 199,14 C205,17 211,16 218,12 C245,3 275,15 290,42 C300,62 302,85 290,96 C281,104 268,107 258,106', // 머리 위 + 오른쪽 귀
  'M238,89 C246,93 252,99 258,105', // 오른쪽 귀 안쪽
  'M44,104 C39,135 38,165 41,185 C45,207 56,222 70,233', // 왼쪽 볼
  'M258,107 C262,140 261,178 253,206 C249,218 244,225 234,233', // 오른쪽 볼
  'M77,238 C98,248 122,252 150,252 C180,252 205,248 225,241', // 턱
];

const BODY_FILL =
  'M70,236 C55,256 43,290 45,330 C46,346 55,351 66,346 L74,346 C74,370 80,392 112,409 ' +
  'C120,413 121,425 124,436 C127,446 140,450 148,442 L152,442 C160,450 173,446 176,436 ' +
  'C179,425 180,413 188,409 C220,392 226,370 226,346 L234,346 C245,351 254,346 255,330 ' +
  'C257,290 245,256 230,236 Z';

const BODY_LINES = [
  'M70,240 C60,252 52,265 47,283 C43,301 43,322 46,336 C48,346 54,350 60,348 C64,346 67,343 69,340',
  'M69,310 C72,318 72,330 68,339',
  'M230,240 C240,252 248,265 253,283 C257,301 257,322 254,336 C252,346 246,350 240,348 C236,346 233,343 231,340',
  'M231,310 C228,318 228,330 232,339',
  'M74,331 C72,352 74,370 80,384 C86,398 98,404 112,409 C118,411 121,414 122,420 C123,430 126,442 135,446 ' +
    'C142,449 148,446 148,438 L147,425 C148,419 152,419 153,425 L152,438 C152,446 158,449 165,446 ' +
    'C174,442 177,430 178,420 C179,414 182,411 188,409 C202,404 214,398 220,384 C226,370 228,352 226,331',
];

const TAIL_FILL =
  'M77,385 C62,382 48,376 38,371 C30,367 24,372 25,381 C26,391 32,398 41,399 C47,399 50,396 55,399 C59,402 63,406 70,403 C74,401 77,398 79,395 Z';
const TAIL_LINE =
  'M77,385 C62,382 48,376 38,371 C30,367 24,372 25,381 C26,391 32,398 41,399 C47,399 50,396 55,399 C59,402 63,406 70,403 C73,401 75,399 77,397';
// 뒤돌았을 때 보이는 꼬리
const BACK_TAIL =
  `<g class="tail-back"><path d="M150,392 C152,376 166,362 182,364 C194,366 196,380 186,386 C176,392 162,394 150,392 Z" fill="#fff" ${outline(7)}/></g>`;

// ---------- 얼굴 ----------
const NOSE = `<ellipse cx="150" cy="207" rx="9.5" ry="5.5" transform="rotate(-6 150 207)" ${ink}/>`;
// 삐진 눈 위의 가는 사선 (찐눈썹을 끼면 눈썹이 대신함)
const SIDE_LINES = `<path d="M74,84 L104,92" ${st(6)}/><path d="M194,92 L224,84" ${st(6)}/>`;
const EYES = {
  open: `<ellipse class="blink" cx="93" cy="98" rx="11" ry="12" ${ink}/><ellipse class="blink" cx="209" cy="98" rx="11" ry="12" ${ink}/>`,
  tiny: `<circle cx="95" cy="100" r="5" ${ink}/><circle cx="207" cy="100" r="5" ${ink}/>`,
  sparkle: `<ellipse cx="93" cy="98" rx="12.5" ry="13.5" ${ink}/><ellipse cx="209" cy="98" rx="12.5" ry="13.5" ${ink}/>` +
    `<circle cx="97.5" cy="92.5" r="4.2" fill="#fff"/><circle cx="213.5" cy="92.5" r="4.2" fill="#fff"/><circle cx="89" cy="104" r="2" fill="#fff"/><circle cx="205" cy="104" r="2" fill="#fff"/>`,
  happy: `<path d="M80,103 Q93,84 106,103" ${st(7)}/><path d="M196,103 Q209,84 222,103" ${st(7)}/>`,
  closed: `<path d="M80,96 Q93,108 106,96" ${st(6)}/><path d="M196,96 Q209,108 222,96" ${st(6)}/>`,
  half: `<path d="M80,96 L106,96" ${st(6)}/><path d="M82,96 A11,10 0 0 0 104,96 Z" ${ink}/>` +
    `<path d="M196,96 L222,96" ${st(6)}/><path d="M198,96 A11,10 0 0 0 220,96 Z" ${ink}/>`,
  side: `<ellipse cx="86" cy="101" rx="10" ry="10.5" ${ink}/><ellipse cx="202" cy="101" rx="10" ry="10.5" ${ink}/>` + SIDE_LINES,
  x: `<path d="M83,89 L103,98 L83,107" ${st(6)}/><path d="M219,89 L199,98 L219,107" ${st(6)}/>`,
};
const MOUTH = {
  normal: `<path d="M128,223 C132,230 140,231 145,226 C147,223 148,220 150,219 C151,223 153,227 157,228 C162,230 167,228 170,223" ${st(5)}/>`,
  smile: `<path d="M131,220 Q150,248 169,220 Q150,226 131,220 Z" fill="${ROSE}" ${outline(5)}/>`,
  chew: `<g class="chew"><path d="M134,220 Q150,240 166,220 Q150,224 134,220 Z" fill="${ROSE}" ${outline(5)}/></g>`,
  open: `<ellipse cx="150" cy="230" rx="8" ry="9.5" fill="${ROSE}" ${outline(5)}/>` +
    `<path d="M164,228 C168,236 169,243 165,247 C161,243 161,236 164,228 Z" fill="#d6e6ee" stroke="#9bb8c6" stroke-width="2"/>`,
  yawn: `<ellipse cx="150" cy="229" rx="5" ry="6" fill="${ROSE}" ${outline(4)}/>`,
  sleep: `<path d="M142,226 Q150,231 158,226" ${st(5)}/>`,
  frown: `<path d="M136,231 Q150,219 164,231" ${st(5)}/>`,
  wavy: `<path d="M132,227 Q138,221 144,227 Q150,233 156,227 Q162,221 168,227" ${st(5)}/>`,
};
const BLUSH = (o = 0.8, c = '#efbcb4') =>
  `<ellipse cx="72" cy="134" rx="16" ry="9.5" fill="${c}" opacity="${o}"/><ellipse cx="230" cy="134" rx="16" ry="9.5" fill="${c}" opacity="${o}"/>`;

const FACES = {
  normal: () => EYES.open + NOSE + MOUTH.normal,
  blank: () => EYES.tiny + NOSE + MOUTH.normal, // 멍때리기
  happy: () => EYES.happy + NOSE + MOUTH.smile + BLUSH(),
  eat: () => EYES.happy + NOSE + MOUTH.chew + BLUSH(0.55),
  hungry: () => EYES.sparkle + NOSE + MOUTH.open,
  sleepy: () => EYES.half + NOSE + MOUTH.yawn,
  sleep: () => EYES.closed + NOSE + MOUTH.sleep +
    `<circle class="snot" cx="167" cy="210" r="9" fill="#e3eef3" stroke="#a9c3cf" stroke-width="2.5" opacity=".9"/>`,
  dirty: () => EYES.open + NOSE + MOUTH.wavy +
    `<ellipse cx="214" cy="172" rx="13" ry="8" fill="#b89a7c" opacity=".5"/><ellipse cx="70" cy="60" rx="10" ry="7" fill="#b89a7c" opacity=".45"/>`,
  sulky: () => EYES.side + NOSE + MOUTH.frown + BLUSH(0.85, '#eab2aa'),
  sick: () => EYES.x + NOSE + MOUTH.wavy +
    `<g stroke="#a9b6cf" stroke-width="4" stroke-linecap="round"><path d="M112,30 L112,56"/><path d="M130,25 L130,60"/><path d="M148,24 L148,56"/><path d="M166,25 L166,60"/><path d="M184,30 L184,54"/></g>` +
    `<path d="M162,226 L196,242" stroke="#b9bfc3" stroke-width="7" stroke-linecap="round"/><circle cx="199" cy="243" r="5.5" fill="#c9625c"/>`,
  back: () => '', // 뒤돌아 앉기 (삐졌을 때)
};

const EXTRAS = {
  sleep: `<g class="zzz" font-family="Jua, sans-serif" fill="#8c97ad"><text class="z1" x="236" y="40" font-size="38">Z</text><text class="z2" x="266" y="6" font-size="28">z</text><text class="z3" x="290" y="-22" font-size="21">z</text></g>`,
  dirty: `<g class="flies"><g class="fly f1"><path d="M30,140 q5,-9 9,0 M39,140 q5,-9 9,0" ${st(2.5, '#9a9a9a')}/><circle cx="39" cy="143" r="4.5" ${ink}/></g>` +
    `<g class="fly f2"><path d="M262,170 q5,-9 9,0 M271,170 q5,-9 9,0" ${st(2.5, '#9a9a9a')}/><circle cx="271" cy="173" r="4.5" ${ink}/></g></g>` +
    `<ellipse cx="104" cy="300" rx="13" ry="8" fill="#b89a7c" opacity=".45"/><ellipse cx="196" cy="372" rx="11" ry="7" fill="#b89a7c" opacity=".45"/>`,
  sulky: `<g transform="translate(262 28)" ${st(5, '#c9625c')}><path d="M-13,-4 Q-4,-4 -4,-13"/><path d="M4,-13 Q4,-4 13,-4"/><path d="M13,4 Q4,4 4,13"/><path d="M-4,13 Q-4,4 -13,4"/></g>`,
  back: `<g transform="translate(250 22)" ${st(5, '#c9625c')}><path d="M-13,-4 Q-4,-4 -4,-13"/><path d="M4,-13 Q4,-4 13,-4"/><path d="M13,4 Q4,4 4,13"/><path d="M-4,13 Q-4,4 -13,4"/></g>`,
  sick: `<path d="M262,52 C270,64 272,72 266,78 C260,82 254,76 256,68 C257,62 260,58 262,52 Z" fill="#d6e6ee" stroke="#9bb8c6" stroke-width="2.5"/>`,
  sleepy: `<g fill="#8c97ad" font-family="Jua, sans-serif"><text x="244" y="34" font-size="26" opacity=".8">...</text></g>`,
};

// ---------- 착용 아이템 (차분한 색) ----------
const heart = (x, y, s, fill) =>
  `<path transform="translate(${x} ${y}) scale(${s})" d="M0,3 C0,-1.5 -6,-2 -6,2.5 C-6,5.5 -2.5,7.5 0,10 C2.5,7.5 6,5.5 6,2.5 C6,-2 0,-1.5 0,3 Z" fill="${fill}" ${outline(4 / s)}/>`;

export const WEARABLES = {
  // 머리
  hat_ribbon: `<g transform="translate(228 20) rotate(14)"><path d="M0,0 C-14,-20 -34,-10 -30,6 C-27,18 -10,12 0,0 Z" fill="#dba9ab" ${outline()}/><path d="M0,0 C14,-20 34,-10 30,6 C27,18 10,12 0,0 Z" fill="#dba9ab" ${outline()}/><path d="M-4,4 L-12,24 M4,4 L12,24" ${st(5, '#c4878b')}/><circle r="8" fill="#c4878b" ${outline()}/></g>`,
  hat_flower: `<g transform="translate(66 30)">${[0, 72, 144, 216, 288].map((a) => `<circle cx="${(Math.cos((a * Math.PI) / 180) * 12).toFixed(1)}" cy="${(Math.sin((a * Math.PI) / 180) * 12).toFixed(1)}" r="10" fill="#f1e4b3" ${outline(3.5)}/>`).join('')}<circle r="8" fill="#d9a95a" ${outline(3.5)}/></g>`,
  hat_beanie: `<g><path d="M92,22 C88,-34 212,-34 208,22 Z" fill="#b3c4a8" ${outline()}/><path d="M118,-10 L118,16 M150,-20 L150,16 M182,-10 L182,16" ${st(3, '#98ab8c')}/><rect x="84" y="6" width="132" height="24" rx="12" fill="#98ab8c" ${outline()}/><circle cx="150" cy="-34" r="15" fill="#fff" ${outline()}/></g>`,
  hat_cap: `<g><path d="M96,24 C92,-30 208,-30 204,24 Z" fill="#7d8fa3" ${outline()}/><path d="M150,-26 L150,22" ${st(3, '#66788c')}/><circle cx="150" cy="-27" r="6" fill="#66788c" ${outline(3)}/><path d="M196,20 C222,14 252,18 262,28 C246,34 214,32 194,30 Z" fill="#66788c" ${outline()}/></g>`,
  hat_strawberry: `<g><path d="M96,22 C92,-30 208,-30 204,22 Z" fill="#d47b72" ${outline()}/>${[[118, -4], [140, -14], [164, -12], [186, -2], [130, 10], [156, 4], [178, 12], [108, 12]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="3" ry="4.5" fill="#f1dea2"/>`).join('')}<path d="M150,-22 L134,-34 L146,-30 L150,-44 L154,-30 L166,-34 Z" fill="#93b282" ${outline(3.5)}/><path d="M150,-40 C152,-50 158,-54 162,-54" ${st(4, '#74946a')}/></g>`,
  hat_crown: `<g><path d="M110,18 L104,-26 L128,-6 L150,-38 L172,-6 L196,-26 L190,18 Z" fill="#e3c574" ${outline()}/><circle cx="150" cy="2" r="7" fill="#c98a8a" ${outline(3)}/><circle cx="124" cy="8" r="5" fill="#8fa8c4" ${outline(3)}/><circle cx="176" cy="8" r="5" fill="#8fa8c4" ${outline(3)}/><circle cx="104" cy="-28" r="5" fill="#e3c574" ${outline(3)}/><circle cx="150" cy="-40" r="5" fill="#e3c574" ${outline(3)}/><circle cx="196" cy="-28" r="5" fill="#e3c574" ${outline(3)}/></g>`,
  hat_party: `<g transform="rotate(10 150 10)"><path d="M118,18 L150,-58 L182,18 Z" fill="#bcb3d6" ${outline()}/><path d="M131,-12 L169,-12 M124,4 L176,4 M140,-34 L160,-34" ${st(6, '#efdba6')}/><circle cx="150" cy="-60" r="10" fill="#dba9ab" ${outline()}/></g>`,
  hat_santa: `<g><path d="M96,18 C100,-34 160,-54 212,-36 C230,-28 244,-10 246,10 L232,12 C228,-4 220,-12 204,-12 C206,0 208,10 208,18 Z" fill="#c9645d" ${outline()}/><rect x="86" y="4" width="132" height="24" rx="12" fill="#fff" ${outline()}/><circle cx="242" cy="16" r="13" fill="#fff" ${outline()}/></g>`,
  hat_heart: `<g><path d="M52,52 C74,-8 226,-8 248,52" ${st(9, '#cf8f95')}/><path d="M112,6 C108,-6 104,-14 100,-22 M188,6 C192,-6 196,-14 200,-22" ${st(3.5)}/>${heart(100, -38, 2.4, '#cf8f95')}${heart(200, -38, 2.4, '#cf8f95')}</g>`,
  // 목
  neck_scarf: `<g><path d="M72,234 C100,256 200,256 228,234 L234,252 C202,278 98,278 66,252 Z" fill="#b86e64" ${outline()}/><path d="M86,250 L92,262 M110,256 L114,268 M136,259 L138,271 M164,259 L162,271 M190,256 L186,268 M214,250 L208,262" ${st(4, '#f3ece4')}/><path d="M184,262 L192,314 L216,310 L206,258 Z" fill="#b86e64" ${outline()}/><path d="M192,314 L190,322 M200,313 L199,322 M208,312 L209,320" ${st(4)}/></g>`,
  neck_bow: `<g transform="translate(150 260)"><path d="M0,0 L-30,-16 L-30,16 Z" fill="#9bb0c6" ${outline()}/><path d="M0,0 L30,-16 L30,16 Z" fill="#9bb0c6" ${outline()}/><circle r="8" fill="#7d93a8" ${outline()}/></g>`,
  neck_tie: `<g><path d="M140,252 L160,252 L156,266 L144,266 Z" fill="#5f7084" ${outline()}/><path d="M144,266 L156,266 L166,328 L150,344 L134,328 Z" fill="#6f8196" ${outline()}/><path d="M142,290 L158,282 M139,312 L161,302" ${st(3, '#8c9db0')}/></g>`,
  neck_bell: `<g><path d="M76,242 C110,262 190,262 224,242" ${st(10, '#c4878b')}/><circle cx="150" cy="268" r="13" fill="#e3c574" ${outline()}/><path d="M138,268 L162,268" ${st(3)}/><circle cx="150" cy="274" r="3" ${ink}/></g>`,
  // 얼굴
  face_blush: BLUSH(0.9, '#e8b0a6'),
  face_glasses: `<g ${st(4.5)}><circle cx="93" cy="98" r="23" fill="#ffffff" fill-opacity=".25"/><circle cx="209" cy="98" r="23" fill="#ffffff" fill-opacity=".25"/><path d="M116,96 Q151,84 186,96"/><path d="M70,94 L46,88 M232,94 L256,88"/></g>`,
  face_sunglasses: `<g><rect x="62" y="80" width="62" height="38" rx="16" fill="#2f2c2a" ${outline()}/><rect x="178" y="80" width="62" height="38" rx="16" fill="#2f2c2a" ${outline()}/><path d="M124,94 Q151,84 178,94" ${st(5)}/><path d="M74,90 L88,90 M190,90 L204,90" ${st(4, '#ffffff')} opacity=".6"/></g>`,
  face_mustache: `<path d="M150,215 C141,208 127,209 119,219 C127,217 135,219 141,223 C146,224 149,220 150,217 C151,220 154,224 159,223 C165,219 173,217 181,219 C173,209 159,208 150,215 Z" ${ink} ${outline(3)}/>`,
  // 눈썹 (매직으로 쓱 그은 듯 굵고 짧게)
  brow_straight: `<path d="M78,66 Q93,61 108,65" ${st(16)}/><path d="M194,65 Q209,61 224,66" ${st(16)}/>`,
  brow_up: `<path d="M78,58 Q94,61 107,70" ${st(16)}/><path d="M195,70 Q208,61 224,58" ${st(16)}/>`,
  // 발
  feet_sleepsocks: (() => {
    const one = `<path d="M121,419 C123,431 126,442 135,446 C142,449 148,446 148,438 L147.5,419 Z" fill="#e9c3bd"/>` +
      `<circle cx="129" cy="432" r="3.2" fill="#fff8f4"/><circle cx="140.5" cy="438" r="3.2" fill="#fff8f4"/><circle cx="138.5" cy="427" r="3.2" fill="#fff8f4"/>` +
      `<path d="M121,419 C123,431 126,442 135,446 C142,449 148,446 148,438 L147.5,425" ${st(7)}/>` +
      `<rect x="115" y="407" width="35" height="16" rx="8" fill="#f7f0e6" ${outline(4)}/>` +
      `<path d="M123.5,411 L123.5,419 M132.5,411 L132.5,419 M141.5,411 L141.5,419" ${st(2.5, '#d8cdbf')}/>`;
    return `<g class="socks">${one}<g transform="translate(300 0) scale(-1 1)">${one}</g></g>`;
  })(),
};

/** 찐눈썹: 뒤돌면 안 보이고, 삐진 눈(옆으로 흘김)에선 눈 따라 살짝 옮김 */
function browFor(mood, id) {
  if (!id || !id.startsWith('brow_') || !WEARABLES[id] || mood === 'back') return '';
  return mood === 'sulky' ? `<g transform="translate(-7 4)">${WEARABLES[id]}</g>` : WEARABLES[id];
}
/** 얼굴 그림. 찐눈썹을 끼고 삐졌으면 가는 사선 대신 눈썹이 보이게 */
function faceFor(mood, brow) {
  const f = (FACES[mood] || FACES.normal)();
  return mood === 'sulky' && browFor(mood, brow) ? f.replace(SIDE_LINES, '') : f;
}

const TUFT = `<path d="M140,12 C136,-6 154,-10 152,2 C151,8 160,8 163,-2" ${st(6)}/>`;
const STAGE_SCALE = [0.8, 0.9, 1];

/**
 * 가나디 SVG 문자열을 만든다.
 * @param {{mood?:string, stage?:number, equip?:object, cls?:string}} o
 */
export function petSVG({ mood = 'normal', stage = 2, equip = {}, cls = '' } = {}) {
  const k = STAGE_SCALE[stage] ?? 1;
  const isBack = mood === 'back';
  const tilt = mood === 'sulky' ? 'rotate(-5 150 245)' : mood === 'sleep' || mood === 'sick' ? 'rotate(3 150 245)' : '';
  const headTint = mood === 'sick' ? '#eef0f4' : '#ffffff';
  const head = equip.head && WEARABLES[equip.head] ? WEARABLES[equip.head] : stage === 0 ? TUFT : '';
  const neck = !isBack && equip.neck ? WEARABLES[equip.neck] || '' : '';
  const faceAcc = !isBack && equip.face && !(mood === 'happy' && equip.face === 'face_blush') ? WEARABLES[equip.face] || '' : '';
  const brow = browFor(mood, equip.brow);
  const feet = equip.feet && equip.feet.startsWith('feet_') ? WEARABLES[equip.feet] || '' : '';

  return `<svg class="ganadi mood-${mood} ${cls}" viewBox="-24 -66 348 520" xmlns="http://www.w3.org/2000/svg">
<g transform="translate(150 450) scale(${k}) translate(-150 -450)">
<g class="breath">
${isBack ? '' : `<g class="tail"><path d="${TAIL_FILL}" fill="#fff"/><path d="${TAIL_LINE}" ${st(7)}/></g>`}
<g class="body"><path d="${BODY_FILL}" fill="#fff"/>${BODY_LINES.map((d) => `<path d="${d}" ${st(7)}/>`).join('')}</g>
${feet}
${isBack ? BACK_TAIL : ''}
<g class="headgrp" transform="${tilt}">
<path d="${HEAD_FILL}" fill="${headTint}"/>
${HEAD_LINES.map((d) => `<path d="${d}" ${st(7.5)}/>`).join('')}
<g class="face">${faceFor(mood, equip.brow)}</g>
${brow}${faceAcc}${head}
</g>
${neck}
</g>
${EXTRAS[mood] || ''}
</g>
</svg>`;
}

/**
 * 3D용: 얼굴만 (코 빼고) 그린 SVG. 머리 앞면에 붙이는 그림이라 (150,140)을 가운데로 280칸만 쓴다.
 * blink: 눈 감은 순간, chew: 씹는 중 입 다문 순간
 */
export function faceSVG(mood = 'normal', { acc = null, brow = null, blink = false, chew = false } = {}) {
  let f = faceFor(mood, brow).replace(NOSE, '');
  if (blink) f = f.replace(EYES.open, EYES.closed);
  if (chew) f = f.replace(MOUTH.chew, MOUTH.sleep);
  const extra = mood !== 'back' && acc && !(mood === 'happy' && acc === 'face_blush') ? WEARABLES[acc] || '' : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="10 0 280 280" width="512" height="512">${f}${browFor(mood, brow)}${extra}</svg>`;
}
export { EXTRAS, INK };

// ---------- 꼬똥 드 툴레아 인형 아이콘 (상점 · 2D 방) ----------
// 동글동글 복슬복슬한 네 발 강아지: 솜뭉치 같은 몸, 베이지색 늘어진 귀, 까만 눈, 발그레한 볼, 위로 말린 꼬리
export const COTON_ICO = (() => {
  const LINE = '#8a6a58', fur = '#fffdf8', ear = '#ecd8b6', earHair = '#cfb38a', dark = '#2f2522';
  const n2 = (v) => +v.toFixed(1);
  // 솜털 테두리: 타원 둘레를 따라 작은 봉우리를 이어 그린다 (봉우리 크기는 번갈아 조금씩 다르게)
  const fluff = (cx, cy, rx, ry, n, b) => {
    const pt = (a, k) => `${n2(cx + (rx + k) * Math.cos(a))},${n2(cy + (ry + k) * Math.sin(a))}`;
    let d = `M${pt(0, 0)}`;
    for (let i = 1; i <= n; i++) d += `Q${pt(((i - 0.5) / n) * Math.PI * 2, b * (i % 2 ? 1 : 0.7))} ${pt((i / n) * Math.PI * 2, 0)}`;
    return d + 'Z';
  };
  const line = (w = 1.7) => `stroke="${LINE}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
  const blob = (d, fill = fur) => `<path d="${d}" fill="${fill}" ${line()}/>`;
  const hair = (d, c = LINE, o = 0.45, w = 1.1) => `<path d="${d}" fill="none" stroke="${c}" stroke-opacity="${o}" stroke-width="${w}" stroke-linecap="round"/>`;
  const mirror = (d) => d.replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, x, y) => `${n2(64 - x)},${y}`);
  const earL = 'M19.5,12.5 C14.5,13 10.5,18 9,24 C8,28.5 8.6,32.5 10.4,35.6 Q11.8,37.6 13.3,36 Q14.8,37.8 16.3,35.8 Q18,36.2 18.6,33.8 C19.6,27.5 20.6,19 19.5,12.5 Z';
  const earLine = 'M14,19.5 C12.2,24 11.8,29 12.8,33.2';
  const legL = 'M21.5,51 L21.5,59.8 C21.5,64 28.9,64 28.9,59.8 L28.9,51 Z';
  const backL = 'M13.4,51 L13.4,58.6 C13.4,62.4 20.4,62.4 20.4,58.6 L20.4,51 Z';
  return `<svg viewBox="0 0 64 64" width="1.15em" height="1.15em" style="vertical-align:-0.15em" aria-hidden="true">` +
    // 꼬리: 몸 뒤에서 오른쪽 위로 복슬하게 올라감
    `<g transform="rotate(35 54 37)">${blob(fluff(54, 37, 4.4, 7.4, 10, 2.2))}</g>` +
    // 뒷다리 · 앞다리 (윗부분은 몸 털에 덮임)
    blob(backL) + blob(mirror(backL)) + blob(legL) + blob(mirror(legL)) +
    hair('M25.2,60.6 L25.2,62.4') + hair(mirror('M25.2,60.6 L25.2,62.4')) +
    // 몸: 솜뭉치처럼 동그랗고 통통하게
    blob(fluff(32, 45.5, 19.5, 13.6, 16, 2.2)) +
    hair('M23.5,48 q1.6,1.8 3.2,0') + hair('M37.3,50 q1.6,1.8 3.2,0') + hair('M30.4,54 q1.6,1.8 3.2,0') + hair('M18.2,44 q1,1.6 2.6,0.6') + hair('M43.2,43.4 q1.4,1.4 2.6,-0.2') +
    // 머리: 크고 동그란 솜털 머리
    blob(fluff(32, 24.5, 17.5, 14.8, 18, 2.2)) +
    hair('M26.8,13.8 q2,-1.6 4,-0.2') + hair('M33.4,13.4 q2,-1.2 3.8,0.4') +
    // 귀: 머리 옆에 축 늘어진 베이지색 귀
    blob(earL, ear) + blob(mirror(earL), ear) +
    hair(earLine, earHair, 0.9) + hair(mirror(earLine), earHair, 0.9) +
    // 얼굴: 볼록한 주둥이 털 · 발그레한 볼 · 반짝이는 까만 눈 · 작은 코 · 웃는 입
    `<ellipse cx="32" cy="32.2" rx="6.6" ry="4.5" fill="#fbf4ea"/>` +
    hair('M28,37.2 q4,2 8,0', LINE, 0.3) +
    `<ellipse cx="21.3" cy="30.4" rx="3.4" ry="2" fill="#f6b0aa" fill-opacity=".6"/><ellipse cx="42.7" cy="30.4" rx="3.4" ry="2" fill="#f6b0aa" fill-opacity=".6"/>` +
    `<circle cx="25.6" cy="25.6" r="2.7" fill="${dark}"/><circle cx="38.4" cy="25.6" r="2.7" fill="${dark}"/>` +
    `<circle cx="26.5" cy="24.6" r="0.95" fill="#fff"/><circle cx="39.3" cy="24.6" r="0.95" fill="#fff"/>` +
    `<ellipse cx="32" cy="30.4" rx="2.5" ry="1.9" fill="${dark}"/><ellipse cx="31.3" cy="29.8" rx="0.8" ry="0.45" fill="#fff" fill-opacity=".6"/>` +
    `<path d="M32,32.2 L32,33.3 M29.5,33.2 q1.25,1.4 2.5,0.1 q1.25,1.3 2.5,-0.1" fill="none" ${line(1.1)}/>` +
    `</svg>`;
})();

/** 바뀐 경우에만 다시 그리기 (애니메이션 끊김 방지) */
export function mountPet(el, opts) {
  const key = JSON.stringify(opts);
  if (el.dataset.key === key) return;
  el.dataset.key = key;
  el.innerHTML = petSVG(opts);
}
