/* Consultoria com Richard Tsukada: webhook da Eduzz para a Comunidade (6/12/2026, liberação automática aprovada pelo Richard).
   Regras em _consultoria-venda.js. Fica no site do Team Yoda porque a consultoria usa o Firebase do Team Yoda; o webhook do
   QuadraLab (autonomo/netlify/functions/webhook-eduzz.js) não foi mexido.

   Como configurar na Eduzz (console.eduzz.com → Developer Hub → Webhooks → Criar configuração):
     URL: https://teamyoda.com.br/.netlify/functions/consultoria-eduzz?chave=<CONSULTORIA_EDUZZ_SECRET>
     Eventos: Fatura paga, Fatura cancelada, Fatura reembolsada e Chargeback de Faturas.
   A chave e os códigos do produto ficam em consultoriaConfig/venda: a chave é gerada pela consultoria.js na primeira vez que o
   Richard abre a aba Comunidade (o endereço completo aparece lá para copiar) e os códigos ele digita na mesma tela. As variáveis
   CONSULTORIA_EDUZZ_SECRET e CONSULTORIA_EDUZZ_PRODUTOS do Netlify, se existirem, também valem.
   Eventos de outros produtos (o QuadraLab usa a mesma conta da Eduzz) são ignorados: sem o código na lista, nada acontece.

   Fatura paga: a conta do Team Yoda com o e-mail da compra é usada (ou criada, com senha aleatória: a pessoa cria a senha pelo
   "Primeiro acesso" da página); o cliente entra liberado, com o cadastro do atleta para completar, no plano "comunidade".
   Cancelada, reembolsada ou chargeback: tira o período daquela fatura (sem apagar nada). Cada fatura+evento é aplicado uma vez só. */
const crypto = require("crypto");
const { admin, app } = require("./_firebase-admin");
const V = require("./_consultoria-venda");
const P = require("./_push");

const resposta = (statusCode, corpo) => ({ statusCode, headers: { "content-type": "application/json", "cache-control": "no-store" }, body: JSON.stringify(corpo) });
const primeiro = (n) => String(n || "").split(" ")[0];

async function processar(db, ev, agora) {
  const clientes = db.collection("consultoriaClientes");
  let u = null;
  try { u = await admin.auth().getUserByEmail(ev.email); } catch (e) { if (e && e.code && e.code !== "auth/user-not-found") throw e; u = null; }
  if (!u) {
    if (!ev.aprovado) return { efeito: "sem-conta" };
    u = await admin.auth().createUser({ email: ev.email, password: crypto.randomBytes(24).toString("base64url"), displayName: ev.nome || undefined });
  }
  const s = await clientes.doc(u.uid).get(), atual = s.exists ? s.data() : null;
  if (!atual && !ev.aprovado) return { efeito: "sem-cliente" };
  const r = V.aplicarEvento(atual && atual.assinatura, ev, agora);
  if (r.efeito === "repetida" || r.efeito === "ignorada") {
    if (atual && r.efeito === "ignorada") await clientes.doc(u.uid).set({ ...atual, assinatura: r.assinatura });
    return { efeito: r.efeito, uid: u.uid };
  }
  const novo = atual ? { ...atual } : { uid: u.uid, nome: ev.nome || ev.email.split("@")[0], email: ev.email, criadoEm: agora, cadastroPendente: true };
  novo.plano = V.PLANO.id; novo.origem = novo.origem || "eduzz"; novo.assinatura = r.assinatura; novo.atualizadoEm = agora;
  if (ev.aprovado && (!novo.estado || novo.estado === "pendente")) { novo.estado = "ativo"; novo.liberadoEm = novo.liberadoEm || agora; }
  await clientes.doc(u.uid).set(novo);
  const nome = novo.nome || ev.email;
  if (r.efeito === "paga") {
    await P.avisar(admin, { app: "consultoria", papel: "richard" }, { titulo: "Nova assinatura da Team Yoda Academy", corpo: nome + " assinou pela Eduzz.", url: "/richard/#/clientes", tag: "consultoria-venda" });
    await P.avisar(admin, { app: "consultoria", uid: u.uid }, { titulo: "Bem-vindo à Team Yoda Academy", corpo: "Pagamento confirmado, " + primeiro(nome) + ". Entre e conte quem é o atleta.", url: "/richard/", tag: "consultoria" });
  } else if (r.efeito === "renovada") {
    await P.avisar(admin, { app: "consultoria", uid: u.uid }, { titulo: "Assinatura renovada", corpo: "Pagamento confirmado. A comunidade segue liberada até " + V.dataBR(r.assinatura.ate) + ".", url: "/richard/", tag: "consultoria" });
  } else if (r.efeito === "revogada") {
    await P.avisar(admin, { app: "consultoria", papel: "richard" }, { titulo: "Assinatura cancelada", corpo: nome + ": a Eduzz avisou cancelamento, reembolso ou chargeback.", url: "/richard/#/clientes", tag: "consultoria-venda" });
  }
  return { efeito: r.efeito, uid: u.uid };
}

exports.handler = async function (event) {
  if (event.httpMethod !== "POST") return resposta(405, { erro: "Método não permitido." });
  let cfg = {};
  try { app(); const c = await admin.firestore().collection("consultoriaConfig").doc("venda").get(); cfg = c.exists ? c.data() : {}; } catch (e) { cfg = {}; }
  const esperado = V.segredoDe(cfg), recebido = (event.queryStringParameters || {}).chave;
  if (!esperado) return resposta(500, { erro: "A chave do webhook ainda não existe: abra a aba Comunidade da consultoria uma vez." });
  const a = Buffer.from(String(recebido || "")), b = Buffer.from(esperado);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return resposta(401, { erro: "Chave de webhook ausente ou incorreta." });
  let corpo;
  try { corpo = JSON.parse(event.body || "{}"); } catch (e) { return resposta(200, { ok: false, ignorado: "corpo não é um JSON válido." }); }
  const ev = V.interpretarEvento(corpo);
  if (ev.ehTeste) return resposta(200, { ok: true, teste: true });
  if (!V.ehDaComunidade(ev, V.produtosDe(cfg))) return resposta(200, { ok: true, ignorado: "produto que não é da comunidade" });
  if (!ev.faturaId || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(ev.email)) return resposta(200, { ok: false, ignorado: "sem fatura ou e-mail reconhecível" });
  if (!ev.aprovado && !ev.revogar) return resposta(200, { ok: true, ignorado: "evento " + ev.eventoBruto });
  try {
    app();
    const db = admin.firestore(), agora = new Date().toISOString();
    const ref = db.collection("consultoriaEduzzEventos").doc((ev.faturaId + "_" + ev.eventoBruto).replace(/[^A-Za-z0-9_.-]/g, "_").slice(0, 300));
    if ((await ref.get()).exists) return resposta(200, { ok: true, jaProcessado: true });
    const r = await processar(db, ev, agora);
    await ref.set({ evento: ev.eventoBruto, faturaId: ev.faturaId, email: ev.email, efeito: r.efeito, uid: r.uid || null, processadoEm: agora });
    return resposta(200, { ok: true, efeito: r.efeito });
  } catch (e) {
    console.error("consultoria-eduzz:", e && e.message);
    return resposta(500, { erro: "Falha ao processar." });
  }
};
exports.processar = processar;
