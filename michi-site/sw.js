/* Percebi by Alvor — service worker só para os lembretes no celular (com conta e, desde 12/12/2026, sem conta). Não guarda páginas em cache: o Percebi sempre abre a versão
   do servidor. O aviso chega como { titulo, corpo, url, tag } (o mesmo formato de _push.js do Team Yoda). */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

/* lembrete sem conta (12/12/2026, tag "michi-lembrete"): o servidor manda um texto neutro e o aviso com a frase é montado aqui,
   com a última frase que o app guardou no IndexedDB do aparelho ("percebi" › "kv" › "ultima"). A frase não passa pelo servidor. */
function lerUltima() {
  return new Promise((ok) => {
    try {
      const r = indexedDB.open("percebi", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("kv");
      r.onsuccess = () => { try { const g = r.result.transaction("kv").objectStore("kv").get("ultima"); g.onsuccess = () => ok(g.result || null); g.onerror = () => ok(null); } catch (x) { ok(null); } };
      r.onerror = () => ok(null);
    } catch (x) { ok(null); }
  });
}
const dia = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const curta = (t, n) => { t = String(t || "").replace(/\s+/g, " ").trim().replace(/[.!]+$/, ""); return t.length > n ? t.slice(0, n).replace(/\s+\S*$/, "") + "…" : t; };
async function textoLembrete(padrao) {
  const u = await lerUltima(); if (!u || !u.texto) return padrao;
  const hoje = new Date(), ontem = new Date(hoje.getTime() - 864e5);
  if (u.data === dia(hoje)) return "Você já percebeu hoje. Quer registrar outro momento?";
  return (u.data === dia(ontem) ? "Ontem" : "Da última vez") + " você percebeu: “" + curta(u.texto, 70) + "”. E hoje?";
}
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { titulo: "Percebi", corpo: e.data ? e.data.text() : "" }; }
  e.waitUntil((d.tag === "michi-lembrete" ? textoLembrete(d.corpo || "") : Promise.resolve(d.corpo || "")).then((corpo) => self.registration.showNotification(d.titulo || "Percebi", {
    body: corpo, tag: d.tag || undefined, icon: "/icone-192.png", badge: "/icone-192.png", data: { url: d.url || "/" },
  })));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const alvo = new URL((e.notification.data && e.notification.data.url) || "/", self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((abertas) => {
    for (const c of abertas) if (c.url.startsWith(self.location.origin)) { if ("navigate" in c) c.navigate(alvo).catch(() => {}); return c.focus(); }
    return self.clients.openWindow(alvo);
  }));
});
