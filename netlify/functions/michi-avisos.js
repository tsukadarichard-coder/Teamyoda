/* Percebi by Alvor: lembretes no celular, a cada 15 minutos (netlify.toml). Regras em _michi.js (avisosDevidos): check-in do dia no
   horário escolhido (só se o dia ainda não foi registrado), revisão da semana no domingo às 18h e o teste da semana (próximo passo
   no 2º dia, "como foi?" a partir do 7º, às 12h30). Horário de São Paulo. Cada aviso sai uma vez só (michi/{uid}.avisosEnviados).
   Só para quem ativou os lembretes no Perfil do Percebi (pushInscricoes com app "michi").
   Sem conta (12/12/2026): inscrições anônimas (app "michi-anon") recebem um aviso por dia no horário escolhido; o texto com a frase é montado no celular (sw.js). */
const { admin, app } = require("./_firebase-admin");
const P = require("./_push");
const M = require("./_michi");

async function rodar(ctx) {
  const db = ctx.db, agora = M.agoraSP(ctx.agoraMs), iso = new Date(ctx.agoraMs).toISOString();
  const snap = await db.collection(P.COLECAO).where("app", "==", "michi").get(), uids = {};
  snap.forEach((d) => { const x = d.data(); if (x.uid) uids[x.uid] = 1; });
  let enviados = 0;
  for (const uid of Object.keys(uids)) {
    try {
      const raiz = db.collection("michi").doc(uid), [meta, docs] = await Promise.all([raiz.get(), raiz.collection("docs").get()]);
      const dias = {}; let perfil = {}, exp = null, rev = null;
      docs.forEach((d) => { if (M.ID_DIA.test(d.id)) dias[d.id] = d.data(); else if (d.id === "perfil") perfil = d.data() || {}; else if (d.id === "experimentos") exp = d.data(); else if (d.id === "revisoes") rev = d.data(); });
      const ja = (meta.exists && meta.data().avisosEnviados) || {};
      const devidos = M.avisosDevidos({ perfil, dias, exp, rev, agora, enviados: ja });
      if (!devidos.length) continue;
      for (const x of devidos) { await ctx.avisar(uid, x.aviso); enviados++; }
      await raiz.set({ avisosEnviados: M.marcarEnviados(ja, devidos.map((x) => x.chave), iso) }, { merge: true });
    } catch (e) { console.error("michi-avisos:", uid, e && e.message); }
  }
  /* lembrete sem conta (12/12/2026): uma inscrição anônima por aparelho (app "michi-anon"), um aviso por dia no horário dela */
  const anon = await db.collection(P.COLECAO).where("app", "==", "michi-anon").get(), lista = [];
  anon.forEach((d) => lista.push({ id: d.id, ...d.data() }));
  let semConta = 0;
  for (const x of lista) {
    const aviso = M.lembreteDevido(x, agora); if (!aviso) continue;
    try {
      const r = await ctx.enviarAnon(x, aviso), ref = db.collection(P.COLECAO).doc(x.id);
      if (r && (r.status === 404 || r.status === 410)) { await ref.delete(); continue; }
      await ref.set({ ultimoEnvio: agora.data, atualizadoEm: iso }, { merge: true }); semConta++;
    } catch (e) { console.error("michi-avisos anon:", e && e.message); }
  }
  return { pessoas: Object.keys(uids).length, enviados, semConta };
}

exports.handler = async () => {
  try {
    app();
    const r = await rodar({ db: admin.firestore(), agoraMs: Date.now(), avisar: (uid, aviso) => P.avisar(admin, { app: "michi", uid }, aviso),
      enviarAnon: async (insc, aviso) => { const k = await P.chaves(admin); try { return await P.enviarUma(insc, aviso, k); } catch (e) { return { status: 0 }; } } });
    return { statusCode: 200, body: JSON.stringify(r) };
  } catch (e) { console.error("michi-avisos:", e); return { statusCode: 500, body: "erro" }; }
};
exports._rodar = rodar;
