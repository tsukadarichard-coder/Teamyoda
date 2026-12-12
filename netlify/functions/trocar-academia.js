/* Trocar de academia (12/12/2026, pedido do Richard: "Como faço para que o Adm tenha acesso a tudo, da plataforma Team Yoda e 39...
   acompanhar os professores" → "Construa o botão").
   Cada login do app é de UMA academia (claim orgId), e é ela que as regras do Firestore usam para liberar orgs/{org}/**. Esta function
   deixa o Richard (dono do Financeiro) e o administrativo (Financeiro › Acesso administrativo) trocarem a academia do PRÓPRIO login entre
   o Team Yoda e o 39 Ranch, com o mesmo e-mail e senha. O papel (role) fica como estava; a academia de origem fica guardada em orgCasa.
   Ninguém mais pode trocar (professores, coordenação e Head Trainer seguem presos à academia deles). Cada troca fica anotada em
   acessoTrocas (fora de orgs/, fechado para o navegador).
     GET              → { orgAtual, orgCasa, pode, academias: [{ org, nome }] }
     POST { org }     → { ok, org }   (o app renova o token e recarrega) */
const { admin, app } = require("./_firebase-admin");

const ACADEMIAS = [{ org: "team-yoda", nome: "Team Yoda" }, { org: "39-ranch", nome: "39 Ranch" }];

/* claims novas: só troca orgId; guarda a academia de origem; mantém o resto (role) */
function novasClaims(atuais, org) {
  const c = Object.assign({}, atuais || {});
  const casa = c.orgCasa || c.orgId || org;
  c.orgId = org;
  c.orgCasa = casa;
  if (!c.role) c.role = "treinador";
  return c;
}

function resposta(status, corpo) {
  return { statusCode: status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }, body: JSON.stringify(corpo) };
}

exports.handler = async function (event) {
  if (event.httpMethod !== "GET" && event.httpMethod !== "POST") return resposta(405, { erro: "Método não permitido." });
  const cab = (event.headers || {}).authorization || (event.headers || {}).Authorization || "";
  const token = cab.startsWith("Bearer ") ? cab.slice(7) : null;
  if (!token) return resposta(401, { erro: "Faltou o login." });
  let claims;
  try { app(); claims = await admin.auth().verifyIdToken(token); } catch (e) { return resposta(401, { erro: "Login inválido ou expirado." }); }

  let papel = null;
  try { papel = await require("./financeiro")._papelDe(claims); } catch (e) { papel = null; }
  const pode = papel === "dono" || papel === "admin";

  if (event.httpMethod === "GET") {
    return resposta(200, { orgAtual: claims.orgId || null, orgCasa: claims.orgCasa || claims.orgId || null, pode, academias: pode ? ACADEMIAS : [] });
  }

  if (!pode) return resposta(403, { erro: "Trocar de academia é só do Richard e do administrativo." });
  let corpo;
  try { corpo = JSON.parse(event.body || "{}"); } catch (e) { return resposta(400, { erro: "Corpo da requisição inválido." }); }
  const org = String(corpo.org || "");
  if (!ACADEMIAS.some((a) => a.org === org)) return resposta(400, { erro: "Academia desconhecida." });
  try {
    const usuario = await admin.auth().getUser(claims.uid);
    const atuais = usuario.customClaims || {};
    if (atuais.orgId === org) return resposta(200, { ok: true, org, igual: true });
    await admin.auth().setCustomUserClaims(claims.uid, novasClaims(atuais, org));
    await admin.firestore().collection("acessoTrocas").add({ uid: claims.uid, email: claims.email || "", papel, de: atuais.orgId || null, para: org, em: new Date().toISOString() }).catch(() => {});
    return resposta(200, { ok: true, org });
  } catch (e) {
    return resposta(500, { erro: "Não foi possível trocar agora. Tente de novo." });
  }
};

exports._novasClaims = novasClaims;
exports._ACADEMIAS = ACADEMIAS;
