// Canta Comigo · roda de hora em hora e manda o lembrete para quem escolheu esta hora (no fuso de cada um).
import { getStore } from '@netlify/blobs';
import webpush from 'web-push';
import { deveEnviar, local } from './_lembrete-regras.mjs';

export default async () => {
  const pub = process.env.VAPID_PUBLIC, priv = process.env.VAPID_PRIVATE;
  if (!pub || !priv) return;
  webpush.setVapidDetails('https://canta-comigo-prototipo.netlify.app', pub, priv);
  const store = getStore('lembretes');
  const { blobs } = await store.list();
  const agora = Date.now();
  for (const { key } of blobs) {
    const r = await store.get(key, { type: 'json' });
    if (!r || !deveEnviar(r, agora)) continue;
    try {
      await webpush.sendNotification(r.sub, JSON.stringify({ titulo: 'Canta Comigo', corpo: 'Sua sessão de hoje está pronta: uns 10 minutos.' }), { TTL: 3600 });
      r.enviado = local(agora, r.fuso || 0).dia;
      await store.setJSON(key, r);
    } catch (e) {
      if (e && (e.statusCode === 404 || e.statusCode === 410)) await store.delete(key);
    }
  }
};

export const config = { schedule: '@hourly' };
