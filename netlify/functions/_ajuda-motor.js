/* Ajuda do treinador (5/12/2026, "Pode fazer, com IA, chamados só para mim"): o que roda no servidor, com o Firestore e a IA
   injetáveis (os testes passam os de mentira). Regras puras e guias em _ajuda-treinador.js (cópia de mty/ajuda-treinador.js).

   Dados (fora de orgs/, então fechados ao navegador; só pelas functions):
   · ajudaUso/{uid}            { dia, perguntas, chamados }     limite por dia
   · ajudaConfig/gasto         { meses: { "AAAA-MM": US$ } }     teto mensal da IA (AJUDA_TETO_USD, padrão US$ 10)
   · ajudaPerguntas/{id}       pergunta, resposta, guias, quem    (o Richard vê as últimas na Central)
   · ajudaChamados/{id}        chamado (texto, contexto, status, respostas)
   · ajudaChamadosPrint/{id}   { print } (a imagem, à parte, para a lista não pesar)
   Aviso no celular só para o Richard (tipo "chamados" da Central); a resposta dele avisa o professor (app "treinador"). */
const crypto = require("crypto");
const AJ = require("./_ajuda-treinador");
const AG = require("./_central-agentes");
const AV = require("./_central-avisos");
const EQ = require("./_central-equipe"); // Head Trainer e pausa do Richard (5/12/2026)

const LIMITE_DIA = { perguntas: 40, chamados: 15 };
const tetoUSD = () => { const t = Number(process.env.AJUDA_TETO_USD); return isFinite(t) && t >= 0 ? t : 10; };
const novoId = (pref) => pref + Date.now().toString(36) + crypto.randomBytes(3).toString("hex");

/* conta o uso do dia (transação): false quando passou do limite */
async function usar(db, uid, tipo, hoje) {
  const ref = db.collection("ajudaUso").doc(uid);
  return db.runTransaction(async (tx) => {
    const d = await tx.get(ref), x = d.exists ? d.data() : {};
    const u = x.dia === hoje ? { dia: hoje, perguntas: x.perguntas || 0, chamados: x.chamados || 0 } : { dia: hoje, perguntas: 0, chamados: 0 };
    if (u[tipo] >= LIMITE_DIA[tipo]) return false;
    u[tipo] += 1; tx.set(ref, u); return true;
  });
}

/* o app manda as novidades que ele mostra (sem as do Financeiro); só texto curto */
function limparNovidades(l) {
  return (Array.isArray(l) ? l : []).slice(0, 25).filter((n) => n && typeof n === "object" && n.t)
    .map((n) => ({ t: String(n.t).slice(0, 120), d: String(n.d || "").slice(0, 500), onde: String(n.onde || "").slice(0, 120) }));
}

async function iaAjuda(sistema, msg) {
  const mod = require("@anthropic-ai/sdk"), Anthropic = mod.default || mod.Anthropic || mod;
  const client = new Anthropic();
  const r = await client.beta.messages.create({
    model: AG.MODELO, max_tokens: 2000, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
    output_config: { effort: "low", format: { type: "json_schema", schema: AJ.SCHEMA } },
    system: [{ type: "text", text: sistema, cache_control: { type: "ephemeral" } }], messages: [{ role: "user", content: msg }],
  });
  if (r.stop_reason === "refusal") return { recusa: true, usage: r.usage };
  return { texto: r.content.filter((b) => b.type === "text").map((b) => b.text).join("\n").trim(), usage: r.usage, cortado: r.stop_reason === "max_tokens" };
}
function iaPadrao() { return process.env.ANTHROPIC_API_KEY ? iaAjuda : null; }

/* ctx: { db, agoraMs, ia? }; quem: { uid, nome, orgId }; corpo: { pergunta, tela, novidades } */
async function perguntar(ctx, quem, corpo) {
  const pergunta = String(corpo.pergunta || "").replace(/\s+/g, " ").trim().slice(0, AJ.LIMITE_PERGUNTA);
  if (pergunta.length < 3) return AJ.semIA("", "Escreva a dúvida com um pouco mais de detalhe.");
  const hoje = AV.sp(ctx.agoraMs).data, mes = hoje.slice(0, 7);
  if (!(await usar(ctx.db, quem.uid, "perguntas", hoje))) return AJ.semIA(pergunta, "Você já fez " + LIMITE_DIA.perguntas + " perguntas hoje.");
  const gastoRef = ctx.db.collection("ajudaConfig").doc("gasto"), gd = await gastoRef.get(), meses = (gd.exists && gd.data().meses) || {};
  const ia = ctx.ia === undefined ? iaPadrao() : ctx.ia;
  let r = null, motivo = "", custo = 0;
  if (!ia) motivo = "A IA não está ligada agora.";
  else if ((meses[mes] || 0) >= tetoUSD()) motivo = "A IA da Ajuda chegou ao limite do mês.";
  else {
    try {
      const x = await ia(AJ.sistema(limparNovidades(corpo.novidades)), AJ.mensagem(pergunta, corpo.tela));
      custo = AG.custoUSD(x.usage);
      r = x.recusa || !x.texto || x.cortado ? null : AJ.lerResposta(x.texto);
      if (!r) motivo = "A IA não respondeu agora.";
    } catch (e) { motivo = "A IA falhou agora."; console.error("ajuda IA:", e && e.message); }
  }
  if (custo) await ctx.db.runTransaction(async (tx) => { const d = await tx.get(gastoRef), m = (d.exists && d.data().meses) || {}; m[mes] = Math.round(((m[mes] || 0) + custo) * 1e6) / 1e6; tx.set(gastoRef, { meses: m }); });
  if (!r) r = AJ.semIA(pergunta, motivo);
  await ctx.db.collection("ajudaPerguntas").doc(novoId("p")).set({ uid: quem.uid, nome: quem.nome || "", orgId: quem.orgId || "", pergunta, tela: String(corpo.tela || "").slice(0, 60),
    resposta: r.resposta, guias: r.guias, problema: !!r.problema, semIA: !!r.semIA, custoUSD: custo, criadoEm: new Date(ctx.agoraMs).toISOString() }).catch(() => {});
  return r;
}

/* ── chamados ── */
function publico(id, c, paraRichard) {
  const x = { id, texto: c.texto, automatico: !!c.automatico, status: c.status, criadoEm: c.criadoEm, atualizadoEm: c.atualizadoEm || c.criadoEm,
    respostas: (c.respostas || []).map((r) => ({ por: r.por, texto: r.texto, em: r.em })), tela: (c.contexto || {}).tela || "", temPrint: !!c.temPrint,
    novaResposta: !!c.novaResposta };
  if (paraRichard) Object.assign(x, { nome: c.nome, email: c.email, orgId: c.orgId, papel: c.papel, contexto: c.contexto || {}, novoParaRichard: !!c.novoParaRichard,
    encaminhado: !!c.encaminhado, encaminhadoEm: c.encaminhadoEm || "", encaminhadoPor: c.encaminhadoPor || "", notaEncaminhar: c.notaEncaminhar || "" });
  return x;
}
/* aviso no celular do Richard, pelas preferências da Central (tipo "chamados") */
/* destino: "richard" ou "head" (o Head Trainer escolhido na Central, 5/12/2026); só o aparelho da conta dele, se ainda for ele */
async function avisarCentral(ctx, aviso, destino) {
  try {
    const papel = destino === "head" ? "head" : "richard";
    const eq = papel === "head" ? await EQ.ler(ctx.db, AV.sp(ctx.agoraMs).data) : null;
    if (papel === "head" && !EQ.temHead(eq)) return avisarCentral(ctx, aviso, "richard");
    const snap = await ctx.db.collection("pushInscricoes").where("app", "==", "central").get(), uids = {};
    snap.forEach((d) => { const x = d.data(); if (x.uid && x.papel === papel && (papel !== "head" || !eq.head.uid || x.uid === eq.head.uid)) uids[x.uid] = 1; });
    for (const uid of Object.keys(uids)) {
      const pd = await ctx.db.collection("centralAvisos").doc(uid).get(), prefs = AV.prefsDe(pd.exists ? pd.data() : null, papel);
      if (!prefs.tipos.chamados || AV.emSilencio(prefs, ctx.agoraMs)) continue;
      await ctx.enviar({ app: "central", uid }, aviso);
    }
  } catch (e) { console.error("aviso do chamado:", e && e.message); }
}
const avisarRichard = (ctx, aviso) => avisarCentral(ctx, aviso, "richard");
async function destinoDe(ctx, chamado) { return EQ.destinoChamado(await EQ.ler(ctx.db, AV.sp(ctx.agoraMs).data), chamado); }
const resumo = (t, n) => { const s = String(t || "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1) + "…" : s; };

/* quem: { uid, nome, email, orgId, papel } */
async function criarChamado(ctx, quem, corpo) {
  const c = AJ.limparChamado(corpo);
  if (!c) return { erro: "Conte o que aconteceu." };
  const hoje = AV.sp(ctx.agoraMs).data;
  if (!(await usar(ctx.db, quem.uid, "chamados", hoje))) return { erro: "Você já mandou " + LIMITE_DIA.chamados + " chamados hoje. Fale pelo WhatsApp com o Head Trainer." };
  const id = novoId("c"), agora = new Date(ctx.agoraMs).toISOString();
  const doc = { uid: quem.uid, nome: quem.nome || "", email: quem.email || "", orgId: quem.orgId || "", papel: quem.papel || "",
    texto: c.texto, automatico: c.automatico, contexto: c.contexto, temPrint: !!c.print, status: "aberto", respostas: [], criadoEm: agora, atualizadoEm: agora,
    novoParaRichard: true, novaResposta: false };
  await ctx.db.collection("ajudaChamados").doc(id).set(doc);
  if (c.print) await ctx.db.collection("ajudaChamadosPrint").doc(id).set({ print: c.print });
  await avisarCentral(ctx, { titulo: (c.automatico ? "Erro no app · " : "Chamado · ") + (quem.nome || "professor"), corpo: resumo(c.texto, 160), url: "/#chamados", tag: "central-chamado-" + id }, await destinoDe(ctx, null));
  return { chamado: publico(id, doc) };
}
async function meusChamados(ctx, uid) {
  const s = await ctx.db.collection("ajudaChamados").where("uid", "==", uid).get(), l = [];
  s.forEach((d) => l.push(publico(d.id, d.data())));
  return l.sort((a, b) => String(b.atualizadoEm).localeCompare(String(a.atualizadoEm))).slice(0, 30);
}
/* o professor comenta (volta a "aberto" e avisa o Richard) ou só marca que viu a resposta */
async function comentarChamado(ctx, quem, id, texto, soVisto) {
  const ref = ctx.db.collection("ajudaChamados").doc(String(id || "")), d = await ref.get();
  if (!d.exists || d.data().uid !== quem.uid) return { erro: "Chamado não encontrado." };
  const c = d.data();
  if (soVisto) { if (c.novaResposta) await ref.set({ ...c, novaResposta: false }); return { chamado: publico(d.id, { ...c, novaResposta: false }) }; }
  const t = String(texto || "").replace(/\r/g, "").trim().slice(0, AJ.LIMITE_TEXTO);
  if (!t) return { erro: "Escreva a mensagem." };
  const agora = new Date(ctx.agoraMs).toISOString();
  const novo = { ...c, respostas: [...(c.respostas || []), { por: "professor", texto: t, em: agora }].slice(-30), status: "aberto", atualizadoEm: agora, novaResposta: false, novoParaRichard: true };
  await ref.set(novo);
  await avisarCentral(ctx, { titulo: "Chamado · " + (c.nome || "professor") + " respondeu", corpo: resumo(t, 160), url: "/#chamados", tag: "central-chamado-" + d.id }, await destinoDe(ctx, c));
  return { chamado: publico(d.id, novo) };
}

/* ── lado da Central (o Richard e, desde 5/12/2026, o Head Trainer, que encaminha ao Richard o que for dele) ── */
async function chamadosDoRichard(ctx) {
  const s = await ctx.db.collection("ajudaChamados").orderBy("atualizadoEm", "desc").limit(80).get(), chamados = [];
  s.forEach((d) => chamados.push(publico(d.id, d.data(), true)));
  const p = await ctx.db.collection("ajudaPerguntas").orderBy("criadoEm", "desc").limit(30).get(), perguntas = [];
  p.forEach((d) => { const x = d.data(); perguntas.push({ id: d.id, nome: x.nome, pergunta: x.pergunta, resposta: x.resposta, problema: !!x.problema, semIA: !!x.semIA, criadoEm: x.criadoEm }); });
  const g = await ctx.db.collection("ajudaConfig").doc("gasto").get(), mes = AV.sp(ctx.agoraMs).data.slice(0, 7);
  return { chamados, perguntas, gastoMes: Math.round((((g.exists && g.data().meses) || {})[mes] || 0) * 100) / 100, tetoUSD: tetoUSD(),
    abertos: chamados.filter((c) => c.status === "aberto").length };
}
async function printDoChamado(ctx, id) {
  const d = await ctx.db.collection("ajudaChamadosPrint").doc(String(id || "")).get();
  return d.exists ? d.data().print || "" : "";
}
/* resposta de quem cuida (texto opcional) e/ou status; com texto, o professor recebe o aviso. por: "Richard" ou o nome do Head Trainer */
async function responderChamado(ctx, id, texto, status, por) {
  const quem = String(por || "Richard").slice(0, 60);
  const ref = ctx.db.collection("ajudaChamados").doc(String(id || "")), d = await ref.get();
  if (!d.exists) return { erro: "Chamado não encontrado." };
  const c = d.data(), t = String(texto || "").replace(/\r/g, "").trim().slice(0, AJ.LIMITE_TEXTO);
  const st = AJ.STATUS.indexOf(status) >= 0 ? status : t ? "respondido" : c.status;
  if (!t && st === c.status) return { erro: "Escreva a resposta ou mude a situação." };
  const agora = new Date(ctx.agoraMs).toISOString();
  const novo = { ...c, status: st, atualizadoEm: agora, novoParaRichard: false,
    respostas: t ? [...(c.respostas || []), { por: quem, texto: t, em: agora }].slice(-30) : c.respostas || [], novaResposta: t ? true : !!c.novaResposta };
  await ref.set(novo);
  if (t) { try { await ctx.enviar({ app: "treinador", uid: c.uid }, { titulo: (quem === "Richard" ? "O Richard" : quem) + " respondeu seu chamado", corpo: resumo(t, 160), url: "@app", tag: "chamado-" + d.id }); } catch (e) { /* sem aviso, segue */ } }
  return { chamado: publico(d.id, novo, true) };
}
/* o Head Trainer passa ao Richard o que é erro do app ou decisão dele (com uma nota); o Richard recebe o aviso */
async function encaminharChamado(ctx, id, nota, por) {
  const ref = ctx.db.collection("ajudaChamados").doc(String(id || "")), d = await ref.get();
  if (!d.exists) return { erro: "Chamado não encontrado." };
  const c = d.data(); if (c.encaminhado) return { erro: "Esse chamado já está com o Richard." };
  const agora = new Date(ctx.agoraMs).toISOString(), n = String(nota || "").replace(/\r/g, "").trim().slice(0, 600);
  const novo = { ...c, encaminhado: true, encaminhadoEm: agora, encaminhadoPor: String(por || "Head Trainer").slice(0, 60), notaEncaminhar: n, status: "aberto", atualizadoEm: agora, novoParaRichard: true };
  await ref.set(novo);
  await avisarCentral(ctx, { titulo: "Chamado encaminhado por " + novo.encaminhadoPor, corpo: resumo(n || c.texto, 160), url: "/#chamados", tag: "central-chamado-" + d.id }, "richard");
  return { chamado: publico(d.id, novo, true) };
}
async function vistoPeloRichard(ctx, id) {
  const ref = ctx.db.collection("ajudaChamados").doc(String(id || "")), d = await ref.get();
  if (d.exists && d.data().novoParaRichard) await ref.set({ ...d.data(), novoParaRichard: false });
  return { ok: true };
}

module.exports = { LIMITE_DIA, tetoUSD, usar, limparNovidades, iaAjuda, perguntar, publico, criarChamado, meusChamados, comentarChamado,
  chamadosDoRichard, printDoChamado, responderChamado, encaminharChamado, vistoPeloRichard, avisarRichard, avisarCentral };
