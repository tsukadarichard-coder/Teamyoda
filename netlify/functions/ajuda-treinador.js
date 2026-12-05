/* Ajuda do treinador — chamados (5/12/2026, "chamados só para mim"). Professor da academia (token com orgId):
   POST { acao: "chamadoCriar", texto, automatico?, contexto, print? } → { chamado }   (avisa o Richard na Central)
        { acao: "meusChamados" } → { chamados }
        { acao: "chamadoComentar", id, texto } → { chamado }   |   { acao: "chamadoVisto", id } → { chamado }
   O Richard lê e responde pela Central (central.js: chamadosVer, chamadoPrint, chamadoResponder). Regras em _ajuda-motor.js. */
const { admin, app } = require("./_firebase-admin");
const AM = require("./_ajuda-motor");
const P = require("./_push");

const resp = (st, corpo) => ({ statusCode: st, headers: { "content-type": "application/json", "cache-control": "no-store" }, body: JSON.stringify(corpo) });

exports.handler = async function (event) {
  if (event.httpMethod !== "POST") return resp(405, { erro: "Método não permitido." });
  const cab = event.headers.authorization || event.headers.Authorization || "";
  const token = cab.startsWith("Bearer ") ? cab.slice(7) : null;
  if (!token) return resp(401, { erro: "Entre com sua conta para falar com a Ajuda." });
  let claims;
  try { app(); claims = await admin.auth().verifyIdToken(token); } catch (e) { return resp(401, { erro: "Login vencido. Entre de novo." }); }
  if (!claims.orgId) return resp(403, { erro: "Esta conta ainda não está ligada a uma academia." });
  if (event.body && event.body.length > 600000) return resp(413, { erro: "O print ficou grande demais. Mande sem a imagem." });
  let b; try { b = JSON.parse(event.body || "{}"); } catch (e) { return resp(400, { erro: "Pedido inválido." }); }
  const ctx = { db: admin.firestore(), agoraMs: Date.now(), enviar: (filtro, aviso) => P.avisar(admin, filtro, aviso) };
  const quem = { uid: claims.uid, nome: claims.name || String(claims.email || "").split("@")[0], email: claims.email || "", orgId: String(claims.orgId), papel: String(claims.role || "treinador") };
  try {
    let r;
    if (b.acao === "chamadoCriar") r = await AM.criarChamado(ctx, quem, b);
    else if (b.acao === "meusChamados") r = { chamados: await AM.meusChamados(ctx, quem.uid) };
    else if (b.acao === "chamadoComentar" || b.acao === "chamadoVisto") r = await AM.comentarChamado(ctx, quem, b.id, b.texto, b.acao === "chamadoVisto");
    else return resp(400, { erro: "Ação desconhecida." });
    return r.erro ? resp(400, r) : resp(200, r);
  } catch (e) {
    console.error("ajuda-treinador:", e && e.message);
    return resp(500, { erro: "Não deu para enviar agora. Tente de novo em instantes." });
  }
};
