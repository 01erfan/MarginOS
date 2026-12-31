// Network-only navigation: never persist tenant data, API responses or credentials.
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'GET' || event.request.mode !== 'navigate' || url.origin !== self.location.origin || url.pathname !== '/') return
  event.respondWith(fetch(event.request).catch(() => new Response(
    '<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>حاشیه‌بان</title><h1>اتصال به حاشیه‌بان برقرار نیست</h1><p>اتصال شبکه و روشن بودن سرور را بررسی کنید.</p><a href="/">تلاش دوباره</a></html>',
    {status: 503, headers: {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control':'no-store'}}
  )))
})
