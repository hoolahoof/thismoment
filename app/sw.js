// 앱 화면 파일을 저장해 두고(오프라인에서도 열림), 새 버전이 있으면 뒤에서 갱신한다.
// Supabase 데이터 요청은 저장하지 않는다.
const CACHE = 'thismoment-v101';
const SHELL = [
  './',
  'index.html',
  'styles.css',
  'tokens.css',
  'js/theme.js',
  'js/viewport.js',
  'js/alarmsync.js',
  'js/pullrefresh.js',
  'js/emoji.js',
  'js/push.js',
  'config.js',
  'manifest.webmanifest',
  'js/app.js',
  'js/auth.js',
  'js/store.js',
  'js/supabase.js',
  'js/util.js',
  'js/views.js',
  'js/lock.js',
  'js/holidays.js',
  'js/calendar.js',
  'js/home.js',
  'js/quotes.js',
  'data/quotes.json',
  'js/recur.js',
  'js/events.js',
  'js/colors.js',
  'js/timeline.js',
  'js/search.js',
  'js/day.js',
  'js/diary.js',
  'js/spell.js',
  'js/weather.js',
  'js/workout.js',
  'icons/icon-192.png',
  'icons/apple-touch-icon.png',
  'favicon.svg',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  const cdn = url.hostname === 'cdn.jsdelivr.net' || url.hostname.endsWith('fonts.googleapis.com') || url.hostname.endsWith('fonts.gstatic.com');
  if (!sameOrigin && !cdn) return; // Supabase 등은 그대로 네트워크로

  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(req, { ignoreSearch: sameOrigin });
      if (sameOrigin) {
        // 앱 파일: 인터넷이 되면 항상 최신 파일(서버에 새로 확인), 안 되면 저장해 둔 파일
        try {
          const res = await fetch(req, { cache: 'no-cache' });
          if (res.ok) cache.put(req, res.clone());
          return res;
        } catch {
          return cached || Response.error();
        }
      }
      // 외부 라이브러리·글꼴: 저장해 둔 것을 먼저 쓴다 (버전이 고정돼 있어 바뀌지 않음)
      if (cached) return cached;
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
      return res;
    })
  );
});

// ── 푸시 알림 (D-Day 3일 전·1일 전) ──
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { /* 글자만 온 경우 */ }
  e.waitUntil(
    self.registration.showNotification(d.title || 'ThisMoment', {
      body: d.body || '',
      tag: d.tag,
      icon: 'icons/icon-192.png',
      badge: 'icons/icon-192.png',
      data: { url: d.url || './#/dday' },
    })
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = e.notification.data?.url || './#/dday';
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ('focus' in c) {
          if ('navigate' in c) c.navigate(url).catch(() => {});
          return c.focus();
        }
      }
      return self.clients.openWindow(url);
    })
  );
});
