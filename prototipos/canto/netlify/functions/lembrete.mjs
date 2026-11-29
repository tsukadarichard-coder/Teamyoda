// Canta Comigo · lembrete diário: GET devolve a chave pública; POST assina, cancela ou marca a sessão do dia como feita.
// Guarda só o endereço de entrega do aparelho, a hora escolhida e o fuso. Nada de nome, e-mail ou progresso.
import { getStore } from '@netlify/blobs';
import { endpointValido, chavesValidas, inteiro } from './_lembrete-regras.mjs';

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
async function idDe(ep) { const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ep)); return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join(''); }

export default async (req) => {
  if (req.method === 'GET') return json({ chave: process.env.VAPID_PUBLIC || '' });
  if (req.method !== 'POST') return json({ erro: 'método' }, 405);
  let b; try { b = await req.json(); } catch { return json({ erro: 'json' }, 400); }
  const ep = (b && b.sub && b.sub.endpoint) || (b && b.endpoint);
  if (!endpointValido(ep)) return json({ erro: 'endpoint' }, 400);
  const store = getStore('lembretes');
  const id = await idDe(ep);
  if (b.acao === 'assinar') {
    const keys = b.sub && b.sub.keys;
    if (!chavesValidas(keys)) return json({ erro: 'chaves' }, 400);
    await store.setJSON(id, { sub: { endpoint: ep, keys: { p256dh: keys.p256dh, auth: keys.auth } }, hora: inteiro(b.hora, 0, 23, 19), fuso: inteiro(b.fuso, -720, 840, -180), feita: null, enviado: null, criado: Date.now() });
    return json({ ok: true });
  }
  if (b.acao === 'cancelar') { await store.delete(id); return json({ ok: true }); }
  if (b.acao === 'feita') {
    const r = await store.get(id, { type: 'json' });
    if (r) { r.feita = /^\d{4}-\d{2}-\d{2}$/.test(String(b.dia)) ? String(b.dia) : null; await store.setJSON(id, r); }
    return json({ ok: true });
  }
  return json({ erro: 'ação' }, 400);
};
