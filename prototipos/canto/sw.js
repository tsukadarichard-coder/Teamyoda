// Canta Comigo: só recebe o lembrete diário e abre a sessão. Não guarda páginas em cache.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = {}; }
  const titulo = typeof d.titulo === 'string' ? d.titulo.slice(0, 80) : 'Canta Comigo';
  const corpo = typeof d.corpo === 'string' ? d.corpo.slice(0, 200) : 'Sua sessão de hoje está pronta.';
  e.waitUntil(self.registration.showNotification(titulo, { body: corpo, icon: 'icon-192.png', badge: 'icon-192.png', tag: 'sessao-do-dia', data: { url: '/?abrir=sessao' } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL('/?abrir=sessao', self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ls) => {
    for (const c of ls) { if ('focus' in c) { c.navigate(url).catch(() => {}); return c.focus(); } }
    return self.clients.openWindow(url);
  }));
});
