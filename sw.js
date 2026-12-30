// 앱 껍데기(시작 화면·아이콘)만 저장해 두어 앱이 바로 열리게 한다.
// 지표와 메모는 Apps Script 웹 앱이 매번 가져오므로 여기서 저장하지 않는다.
const PREFIX = 'signal-shell-';
const CACHE = PREFIX + 'v1';
const SHELL = ['./', 'index.html', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/favicon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

// 같은 주소(github.io)를 쓰는 다른 가족 앱의 저장분은 건드리지 않고, 이 앱의 옛 저장분만 지운다
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// 같은 주소의 파일만.
// - 아이콘: 저장해 둔 것을 바로 쓰고 뒤에서 새로 받아 둔다 (연결이 느려도 아이콘이 깨지지 않게)
// - 그 밖의 파일: 네트워크를 먼저 쓰되 4초 안에 안 오거나 오류(404 등)면 저장해 둔 것으로
const timeout = (ms) => new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms));
function save(req, res) {
  if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
  return res;
}
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.indexOf('/icons/') !== -1) {
    e.respondWith(caches.match(e.request).then((hit) => {
      const net = fetch(e.request).then((res) => save(e.request, res));
      if (hit) { net.catch(() => {}); return hit; }
      return net;
    }));
    return;
  }
  e.respondWith(
    Promise.race([fetch(e.request), timeout(4000)])
      .then((res) => { if (!res.ok) throw new Error('bad ' + res.status); return save(e.request, res); })
      .catch(() => caches.match(e.request, { ignoreSearch: true })
        .then((r) => r || caches.match('index.html'))
        .then((r) => r || fetch(e.request)))
  );
});
