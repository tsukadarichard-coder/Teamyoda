// Regras puras do lembrete (testáveis sem servidor).
export const HOSTS_PUSH = ['web.push.apple.com', 'fcm.googleapis.com', 'updates.push.services.mozilla.com', 'push.services.mozilla.com', 'wns2-par02p.notify.windows.com', 'notify.windows.com'];
export function endpointValido(ep) {
  if (typeof ep !== 'string' || ep.length > 1200) return false;
  let u; try { u = new URL(ep); } catch { return false; }
  if (u.protocol !== 'https:') return false;
  return HOSTS_PUSH.some((h) => u.hostname === h || u.hostname.endsWith('.' + h) || u.hostname.endsWith('.notify.windows.com'));
}
export function chavesValidas(k) {
  return !!k && typeof k.p256dh === 'string' && typeof k.auth === 'string' && k.p256dh.length < 200 && k.auth.length < 100 && /^[A-Za-z0-9_-]+$/.test(k.p256dh) && /^[A-Za-z0-9_-]+$/.test(k.auth);
}
export const inteiro = (x, a, b, padrao) => { const n = Math.round(Number(x)); return Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : padrao; };
// Hora e dia locais da pessoa a partir do fuso (minutos a leste de UTC).
export function local(agoraMs, fuso) { const d = new Date(agoraMs + fuso * 60000); return { hora: d.getUTCHours(), dia: d.toISOString().slice(0, 10) }; }
// Envia se: é a hora escolhida, ainda não enviou hoje e a sessão de hoje não foi feita.
export function deveEnviar(r, agoraMs) { const l = local(agoraMs, r.fuso || 0); return l.hora === r.hora && r.enviado !== l.dia && r.feita !== l.dia; }
