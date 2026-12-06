/* Consultoria: IA do Richard em segundo plano (6/12/2026). O app manda { jobId, tipo, ... } com o token da conta do Richard; o
   resultado vai para consultoriaIA/{jobId} e o app acompanha pela ação "iaVer" da consultoria.js. Regras em _consultoria-ia.js. */
const { admin, app } = require("./_firebase-admin");
const C = require("./_consultoria");
const IA = require("./_consultoria-ia");

exports.handler = async function (event) {
  if (event.httpMethod !== "POST") return { statusCode: 405, body: "Método não permitido." };
  const cab = event.headers.authorization || event.headers.Authorization || "";
  const token = cab.startsWith("Bearer ") ? cab.slice(7) : null;
  if (!token) return { statusCode: 401, body: "Faltou o login." };
  let claims;
  try { app(); claims = await admin.auth().verifyIdToken(token); } catch (e) { return { statusCode: 401, body: "Login inválido ou expirado." }; }
  if (!C.ehDono(claims)) return { statusCode: 403, body: "Só o Richard usa a IA da consultoria." };
  if (String(event.body || "").length > 60000) return { statusCode: 413, body: "Pedido grande demais." };
  let b; try { b = JSON.parse(event.body || "{}"); } catch (e) { return { statusCode: 400, body: "Corpo inválido." }; }
  const jobId = String(b.jobId || "");
  if (!/^[\w-]{6,80}$/.test(jobId)) return { statusCode: 400, body: "Faltou o jobId." };
  const db = admin.firestore(), ref = db.collection("consultoriaIA").doc(jobId), agora = () => new Date().toISOString();
  await ref.set({ status: "gerando", tipo: String(b.tipo || ""), criadoEm: agora() });
  try {
    const r = await IA.gerar({ db: () => db, agora }, b);
    await ref.set({ status: "pronto", tipo: b.tipo, resultado: r, criadoEm: agora() });
  } catch (e) {
    await ref.set({ status: "erro", tipo: String(b.tipo || ""), erro: e instanceof C.Erro ? e.message : "A IA não conseguiu agora.", criadoEm: agora() }).catch(() => {});
  }
  return { statusCode: 202, body: "" };
};
