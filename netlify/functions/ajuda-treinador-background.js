/* Ajuda do treinador — pergunta com IA, em segundo plano (5/12/2026). O app manda { jobId, pergunta, tela, novidades } com o token
   da conta (professor da academia); a resposta vai para orgs/{org}/iaJobs/{jobId} no mesmo formato do gerar-ia-background
   ({ status: "pronto", texto }), com o texto em JSON { resposta, guias, problema, semIA? }. Teto mensal e limite por dia no
   _ajuda-motor.js; sem IA, a resposta são os guias da busca. */
const { admin, app } = require("./_firebase-admin");
const AM = require("./_ajuda-motor");

exports.handler = async function (event) {
  if (event.httpMethod !== "POST") return { statusCode: 405, body: "Método não permitido." };
  const cab = event.headers.authorization || event.headers.Authorization || "";
  const token = cab.startsWith("Bearer ") ? cab.slice(7) : null;
  if (!token) return { statusCode: 401, body: "Faltou o login." };
  let claims;
  try { app(); claims = await admin.auth().verifyIdToken(token); } catch (e) { return { statusCode: 401, body: "Login inválido ou expirado." }; }
  if (!claims.orgId) return { statusCode: 403, body: "Esta conta ainda não está ligada a uma academia." };
  let b; try { b = JSON.parse(event.body || "{}"); } catch (e) { return { statusCode: 400, body: "Corpo inválido." }; }
  const jobId = String(b.jobId || "");
  if (!/^[\w-]{4,80}$/.test(jobId)) return { statusCode: 400, body: "Faltou o jobId." };
  const db = admin.firestore(), ref = db.collection("orgs").doc(String(claims.orgId)).collection("iaJobs").doc(jobId);
  try {
    const r = await AM.perguntar({ db, agoraMs: Date.now() }, { uid: claims.uid, nome: claims.name || String(claims.email || "").split("@")[0], orgId: String(claims.orgId) },
      { pergunta: b.pergunta, tela: b.tela, novidades: b.novidades });
    await ref.set({ status: "pronto", texto: JSON.stringify(r), criadoEm: new Date().toISOString() });
  } catch (e) {
    await ref.set({ status: "erro", erro: "A Ajuda não conseguiu responder agora.", criadoEm: new Date().toISOString() }).catch(() => {});
  }
  return { statusCode: 202, body: "" };
};
