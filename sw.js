/* OEE Tracker · Service Worker
 * - เก็บไฟล์แอปไว้ในเครื่อง เปิดได้แม้ไม่มีเน็ต
 * - index.html: ดึงจากเน็ตก่อน (ได้เวอร์ชันใหม่เสมอเมื่อออนไลน์) ถ้าไม่มีเน็ตใช้ตัวที่เก็บไว้
 * - ไอคอนและฟอนต์: ใช้ตัวที่เก็บไว้ก่อน แล้วอัปเดตเบื้องหลัง
 * - คำขอไป Google Apps Script (ข้อมูล) ไม่เก็บ ส่งตรงเสมอ
 * เปลี่ยน VERSION ทุกครั้งที่อัปโหลดไฟล์ชุดใหม่ */
const VERSION = 'oee-abs-v10';
const SHELL = ['./', './index.html', './manifest.json', './icons/icon-192.png', './icons/icon-512.png',
  './icons/icon-maskable-512.png', './icons/apple-touch-icon.png', './icons/favicon-32.png'];

self.addEventListener('install', e => {
  // cache:'reload' = ดึงจากเซิร์ฟเวอร์จริง ไม่ใช้สำเนาเก่าในเบราว์เซอร์
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('message', e => {
  if (e.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (/script\.google(usercontent)?\.com$/.test(url.hostname)) return;   // ข้อมูลจริง ไม่ผ่าน cache

  // หน้าแอปและ manifest: เน็ตก่อน แล้วค่อย cache (ตอนติดตั้งจะได้ manifest ล่าสุดเสมอ)
  const isManifest = url.origin === location.origin && /manifest\.json$/.test(url.pathname);
  if (isManifest) {
    e.respondWith(fetch(req, { cache: 'no-cache' }).then(res => {
      const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); return res;
    }).catch(() => caches.match(req)));
    return;
  }
  if (req.mode === 'navigate' || (url.origin === location.origin && /\/(index\.html)?$/.test(url.pathname))) {
    e.respondWith(fetch(req).then(res => {
      const copy = res.clone();
      caches.open(VERSION).then(c => c.put('./index.html', copy));
      return res;
    }).catch(() => caches.match('./index.html')));
    return;
  }

  // ไฟล์อื่นของแอป และฟอนต์ Google: cache ก่อน อัปเดตเบื้องหลัง
  if (url.origin === location.origin || /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(caches.match(req).then(hit => {
      const net = fetch(req).then(res => {
        if (res && (res.ok || res.type === 'opaque')) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
        return res;
      }).catch(() => hit);
      return hit || net;
    }));
  }
});
