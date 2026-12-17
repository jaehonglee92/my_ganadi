// 오프라인에서도 열리게 해 주는 서비스 워커.
// 인터넷이 되면 항상 최신 파일을 먼저 받고(network-first), 안 되면 저장해 둔 걸 씁니다.
// 파일을 많이 바꿨는데 아이폰에 반영이 안 되면 아래 VERSION 숫자를 올려 주세요.
const VERSION = 'ganadi-v5';

const ASSETS = [
  './',
  'index.html',
  '3d.html',
  'css/style.css',
  'js/main.js',
  'js/state.js',
  'js/ui.js',
  'js/pet.js',
  'js/actions.js',
  'js/couple.js',
  'js/wander.js',
  'js/wander3d.js',
  'js/items3d.js',
  'js/shop.js',
  'messages.json',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // 구글 웹폰트, 3D 그리는 도구(three.js): 한 번 받으면 저장해 두고 계속 씀
  if (url.hostname.endsWith('fonts.googleapis.com') || url.hostname.endsWith('fonts.gstatic.com') || url.hostname === 'cdn.jsdelivr.net') {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(req, copy));
        return res;
      }))
    );
    return;
  }

  if (url.origin !== location.origin) return;

  // 우리 파일: 최신 먼저, 실패하면 캐시
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('index.html')))
  );
});
