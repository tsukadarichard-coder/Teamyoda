/* Central Tsukada — motor dos agentes (usado por central.js, central-agentes.js e central-agentes-background.js).
   · lerFontes: lê o Team Yoda (alunos, turmas, aulas) e monta o painel do Padrão de Atendimento, faltas, marcos e conquistas.
   · gerar: transforma um rascunho "gerando" em "novo" (com IA dentro do teto do mês, ou sem IA), soma o gasto e avisa o Richard.
   · disparar: chama a function em segundo plano (que pode passar dos 30 s das functions agendadas) com o segredo interno
     guardado em central/agentesConfig (nunca vai para o navegador).
   Coleções (só pelas functions): centralAgentes/{id} e central/agentesConfig. */
const crypto = require("crypto");
const AV = require("./_central-avisos");
const AG = require("./_central-agentes");
const R = require("./_central-rotina");
const AT = require("./_atendimento");
const QA = require("./_aulas-mes");
const P = require("./_push");
const ADM = require("./_central-adm");
const F = require("./_financeiro-calc");
const RP = require("./_central-reposicoes");
const EQ = require("./_central-equipe"); // Head Trainer e pausa do Richard (5/12/2026)

const col = (db, c) => db.collection(c);
const agoraISO = (ms) => new Date(ms).toISOString();

async function lerConfig(db) {
  const ref = col(db, "central").doc("agentesConfig"), d = await ref.get(), c = AG.limparConfig(d.exists ? d.data() : null);
  if (!c.segredo) { c.segredo = crypto.randomBytes(24).toString("hex"); await ref.set(c); }
  return c;
}
async function lerRotinaAdm(db) { const d = await col(db, "central").doc("rotinaAdm").get(); return ADM.limpar(d.exists ? d.data() : null); }
async function lerRotina(db) { const d = await col(db, "central").doc("rotina").get(); return d.exists ? R.limparRotina(d.data()) : null; }

/* faltas como o painel do Padrão de Atendimento (3 em 30 dias), com a presença de _aulas-mes.js */
function faltasDe(aulas, alunos, turmas, hoje) {
  const desde = AT.somaDias(hoje, -(AT.LIMITES.diasFaltas - 1)), cont = new Map();
  (aulas || []).forEach((au) => { if (!au || au.data < desde || au.data > hoje) return; (au.membros || []).forEach((id) => { if (QA.presencaNaAula(au, id) === "falta") cont.set(id, (cont.get(id) || 0) + 1); }); });
  const out = [];
  cont.forEach((n, id) => { const a = alunos.find((x) => x.id === id); if (a && n >= AT.LIMITES.faltas) out.push({ nome: a.nome || "Sem nome", faltas: n, professor: AT.professorDoAluno(a, turmas).nome }); });
  return out.sort((x, y) => y.faltas - x.faltas);
}
/* do dia a dia (3/12/2026): pedidos dos alunos, eventos sem pagamento, tarefas do administrativo e a agenda do Richard */
function pedidosDosAlunos(alunos) {
  const out = [];
  alunos.forEach((a) => {
    (a.pedidosReposicao || []).filter((p) => p && p.status === "pendente").forEach((p) => out.push({ aluno: a.nome || "Sem nome", tipo: "pedido de reposição", texto: String(p.texto || p.obs || "").slice(0, 120), em: String(p.em || p.criadoEm || "") }));
    (a.pedidosConteudo || []).filter((p) => p && p.status === "pendente").forEach((p) => out.push({ aluno: a.nome || "Sem nome", tipo: "pedido de conteúdo", texto: String(p.texto || "").slice(0, 120), em: String(p.em || p.criadoEm || "") }));
  });
  return out.sort((x, y) => x.em.localeCompare(y.em)).map(({ em, ...x }) => x);
}
function eventosSemPagamento(eventos, hoje) {
  const desde = AV.somaDias(hoje, -30);
  return (eventos || []).filter((ev) => ev && String(ev.dataFim || ev.data || "") >= desde).map((ev) => {
    const abertos = (ev.convidados || []).filter((c) => c && c.status === "confirmado" && ["pago", "isento"].indexOf(((c.pagamento) || {}).status) < 0);
    return { evento: ev.nome || "Evento", data: ev.data || "", emAberto: abertos.length, nomes: abertos.slice(0, 5).map((c) => c.criancaNome || c.nomeContato || "Sem nome") };
  }).filter((x) => x.emAberto > 0).sort((x, y) => x.data.localeCompare(y.data));
}
function tarefasDoAdm(doc, hoje) {
  const l = (doc && Array.isArray(doc.tarefas) ? doc.tarefas : []).filter(Boolean), ontem = AV.somaDias(hoje, -1);
  return { atrasadas: l.filter((t) => t.status !== "concluida" && t.prazo && t.prazo < hoje).map((t) => t.titulo).slice(0, 8),
    concluidasDesdeOntem: l.filter((t) => t.status === "concluida" && String(t.concluidaEm || "").slice(0, 10) >= ontem).map((t) => t.titulo).slice(0, 8) };
}
function agendaDoDono(doc, hoje) {
  const d = (doc && doc.dados) || {}, w = new Date(hoje + "T12:00:00Z").getUTCDay(), dw = (x) => new Date(x + "T12:00:00Z").getUTCDay();
  const agenda = (d.agenda || []).filter((x) => x && x.data && (x.data === hoje || (x.semanal && x.data <= hoje && dw(x.data) === w)))
    .map((x) => ({ titulo: String(x.titulo || "").slice(0, 120), inicio: x.inicio || "" })).sort((a, b) => a.inicio.localeCompare(b.inicio));
  const tarefas = (d.tarefas || []).filter((t) => t && !t.feita && t.prazo && t.prazo <= hoje).map((t) => ({ titulo: String(t.titulo || "").slice(0, 120), prazo: t.prazo })).sort((a, b) => a.prazo.localeCompare(b.prazo));
  return { agenda, tarefas };
}
async function lerFontes(ctx, agente) {
  const hoje = AV.sp(ctx.agoraMs).data;
  const ler = ctx.lerAcademia || require("./financeiro")._lerAcademia;
  const { dados, config } = await ler("team-yoda");
  const alunos = dados.alunos || [], turmas = dados.turmas || [];
  QA.definirMarco(QA.marcoVigente("team-yoda", hoje)); /* marco zero (26/11/2026): faltas, aulas sem registro e reposições contam a partir dele */
  const desde = AT.somaDias(hoje, -(AT.LIMITES.janelaDias - 1));
  let aulas = [];
  try { aulas = QA.aulasDoPeriodo({ ocorrencias: dados.ocorrencias || [], alunos, turmas, inicio: desde, fim: hoje, hoje, extras: [] }); } catch (e) { aulas = []; }
  const painel = AT.painel({ alunos, turmas, aulas, hoje, agora: ctx.agoraMs });
  const semanaAtras = AT.somaDias(hoje, -6), mes = hoje.slice(0, 7), marcosSemana = [], conquistasMes = [];
  alunos.forEach((a) => (a.registros || []).forEach((r) => {
    const d = String(r && r.data || "").slice(0, 10), c = r && r.conquista;
    if (!c || !c.texto || d > hoje) return;
    if (c.marco && d >= semanaAtras) marcosSemana.push({ nome: a.nome || "Sem nome", texto: String(c.texto).slice(0, 200), data: d, professor: AT.professorDoRegistro(r, a).nome });
    if (d.slice(0, 7) === mes) conquistasMes.push({ nome: a.nome || "Sem nome", texto: String(c.texto).slice(0, 200), marco: !!c.marco });
  }));
  const rot = await lerRotina(ctx.db), adm = await lerRotinaAdm(ctx.db);
  /* administrativo (Etapa 3): pagamentos do mês, alunos novos e saídas da semana anterior, reposições, torneios e viagens */
  const seg = AV.segundaDe(hoje), segAnt = AV.somaDias(seg, -7), domAnt = AV.somaDias(seg, -1);
  let pagamentos = null;
  try {
    const c = F.calcularMes(dados, config || {}, hoje.slice(0, 7), hoje).controle;
    pagamentos = { recebido: c.recebido, emAberto: c.emAberto.length, valorEmAberto: Math.round(c.emAberto.reduce((s2, l) => s2 + l.valor, 0) * 100) / 100, atrasados: c.atrasados,
      atrasadosNomes: c.emAberto.filter((l) => F.atrasado(l.venc, hoje.slice(0, 7), hoje)).map((l) => l.nome).slice(0, 12) };
  } catch (e) { pagamentos = null; }
  const alunosNovos = alunos.filter((a) => { const c = String(QA.criadoEmISO(a) || "").slice(0, 10); return c >= segAnt && c <= domAnt; }).map((a) => a.nome || "Sem nome");
  let reposicoes = null;
  try { const l = QA.todasPendentes({ ocorrencias: dados.ocorrencias || [], alunos, turmas, hoje }); reposicoes = { total: l.length, lista: l.slice(0, 8).map((x) => x.entNome + " (" + x.data.split("-").reverse().slice(0, 2).join("/") + ")") }; } catch (e) { reposicoes = null; }
  const ate30 = AV.somaDias(hoje, 30), torneiosProximos = [];
  alunos.forEach((a) => (a.competicoes || []).forEach((c) => { if (c && c.data && c.data >= hoje && c.data <= ate30) torneiosProximos.push({ atleta: a.nome || "Sem nome", torneio: c.nome || "Torneio", data: c.data, fim: c.fim || "" }); }));
  torneiosProximos.sort((x, y) => x.data.localeCompare(y.data));
  const extra = {};
  if (agente === "reposicoes") {
    try {
      const pend = QA.todasPendentes({ ocorrencias: dados.ocorrencias || [], alunos, turmas, hoje });
      extra.sugestoesReposicao = RP.sugerir({ pendentes: pend, ocorrencias: dados.ocorrencias || [], alunos, turmas, quadras: dados.quadras || [], hoje });
    } catch (e) { console.error("central-agentes: reposições", e && e.message); extra.sugestoesReposicao = null; }
  }
  if (agente === "resumoManha") {
    extra.pedidos = pedidosDosAlunos(alunos);
    extra.eventosSemPagamento = eventosSemPagamento(dados.eventos, hoje);
    const [tf, dono, novos] = await Promise.all([
      col(ctx.db, "central").doc("tarefasAdm").get().catch(() => null), col(ctx.db, "central").doc("dono").get().catch(() => null),
      col(ctx.db, "centralAgentes").where("estado", "==", "novo").get().catch(() => null)]);
    extra.tarefasAdm = tarefasDoAdm(tf && tf.exists ? tf.data() : null, hoje);
    const ag = agendaDoDono(dono && dono.exists ? dono.data() : null, hoje); extra.agendaHoje = ag.agenda; extra.tarefasVencidas = ag.tarefas;
    let n = 0; if (novos) novos.forEach((d) => { const x = d.data(); if (x.agente !== "resumoManha" && x.agente !== "caixaEntrada") n++; }); extra.rascunhosNovos = n;
  }
  const eq = await EQ.ler(ctx.db, hoje); extra.headTrainer = EQ.nomeHead(eq); /* 5/12/2026: quem conduz as conversas e assina a mensagem do ciclo */
  return { ...extra, hoje, painel, faltas: faltasDe(aulas, alunos, turmas, hoje), marcosSemana, conquistasMes,
    rotina: rot ? R.semana(rot, AV.segundaDe(hoje)) : null, professores: rot ? rot.professores : [],
    alunos, semanaAnterior: { de: segAnt, ate: domAnt }, pagamentos, alunosNovos, saidas: ADM.saidas(adm), reposicoes, torneiosProximos, viagens: adm.viagens };
}

/* IA de verdade: SDK oficial, claude-opus-5-5, fallback do servidor em caso de recusa */
async function iaClaude(sistema, msg) {
  const mod = require("@anthropic-ai/sdk"), Anthropic = mod.default || mod.Anthropic || mod;
  const client = new Anthropic();
  const r = await client.beta.messages.create({
    model: AG.MODELO, max_tokens: 16000, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
    output_config: { effort: "medium" }, system: sistema, messages: [{ role: "user", content: msg }],
  });
  if (r.stop_reason === "refusal") return { recusa: true, usage: r.usage };
  return { texto: r.content.filter((b) => b.type === "text").map((b) => b.text).join("\n").trim(), usage: r.usage, cortado: r.stop_reason === "max_tokens" };
}
function iaPadrao() { return process.env.ANTHROPIC_API_KEY ? iaClaude : null; }

/* avisa os aparelhos de um perfil (Richard: tipo "agentes"; administrativo: tipo "rotinaAdm"), respeitando o que a pessoa ligou e o silêncio */
async function avisarPapel(ctx, papel, aviso, tipoAviso) {
  const tipo = tipoAviso || (papel === "administrativo" ? "rotinaAdm" : "agentes");
  /* Head Trainer: só o aparelho da conta de quem está no papel agora (quem saiu do papel não recebe mais) */
  const eq = papel === "head" ? await EQ.ler(ctx.db, AV.sp(ctx.agoraMs).data) : null;
  if (papel === "head" && !EQ.temHead(eq)) return;
  const snap = await col(ctx.db, P.COLECAO).where("app", "==", "central").get(), uids = {};
  snap.forEach((d) => { const x = d.data(); if (x.uid && x.papel === papel && (papel !== "head" || !eq.head.uid || x.uid === eq.head.uid)) uids[x.uid] = 1; });
  for (const uid of Object.keys(uids)) {
    const pd = await col(ctx.db, "centralAvisos").doc(uid).get(), prefs = AV.prefsDe(pd.exists ? pd.data() : null, papel);
    if (!prefs.tipos[tipo] || AV.emSilencio(prefs, ctx.agoraMs)) continue;
    await ctx.enviar({ app: "central", uid }, aviso);
  }
}
const avisarRichard = (ctx, aviso) => avisarPapel(ctx, "richard", aviso);

async function gerar(ctx, id) {
  const ref = col(ctx.db, "centralAgentes").doc(id), d = await ref.get();
  if (!d.exists) return { ok: false, motivo: "não existe" };
  const item = d.data(); if (item.estado !== "gerando") return { ok: false, motivo: "já gerado" };
  const cfg = await lerConfig(ctx.db), hoje = AV.sp(ctx.agoraMs).data, mes = hoje.slice(0, 7);
  let fontes;
  try { fontes = item.agente === "caixaEntrada" ? { hoje } : await lerFontes(ctx, item.agente); }
  catch (e) { console.error("central-agentes: não leu o Team Yoda", e && e.message); fontes = { hoje, painel: null, faltas: [], marcosSemana: [], conquistasMes: [], rotina: null, professores: [] }; }
  if (item.agente === "resumoAdm" && fontes.alunos) {
    /* a foto semanal dos alunos (para contar as saídas) anda junto com o resumo de segunda */
    const adm = await lerRotinaAdm(ctx.db);
    if (ADM.atualizarFoto(adm, fontes.alunos, AV.segundaDe(hoje))) { await col(ctx.db, "central").doc("rotinaAdm").set(adm); fontes.saidas = ADM.saidas(adm); }
  }
  const contexto = AG.contexto(item.agente, fontes, { texto: item.entrada });
  let texto = "", semIA = false, motivo = "", custo = 0;
  const ia = ctx.ia === undefined ? iaPadrao() : ctx.ia;
  if (AG.vazio(item.agente, contexto)) { semIA = true; motivo = "Nada para preparar agora."; }
  else if ((AG.AGENTES[item.agente] || {}).semIA) { texto = AG.semIA(item.agente, contexto); } /* montado por regra (os horários vêm da Agenda): sem IA e sem custo */
  else if (!ia) { semIA = true; motivo = "A IA não está configurada no servidor."; }
  else if (!AG.dentroDoTeto(cfg, hoje)) { semIA = true; motivo = "O teto de US$ " + cfg.tetoUSD.toFixed(2).replace(".", ",") + " do mês foi atingido."; }
  else {
    try {
      const r = await ia(AG.SISTEMA, AG.mensagem(item.agente, contexto));
      custo = AG.custoUSD(r.usage);
      if (r.recusa || !r.texto) { semIA = true; motivo = "A IA não respondeu este pedido."; } else texto = r.texto;
    } catch (e) { semIA = true; motivo = "A IA falhou agora (" + String(e && e.message || e).slice(0, 80) + ")."; }
  }
  if (semIA || !texto) texto = AG.semIA(item.agente, contexto);
  const novo = { ...item, estado: AG.vazio(item.agente, contexto) ? "descartado" : "novo", texto, semIA, motivoSemIA: motivo, custoUSD: custo, atualizadoEm: agoraISO(ctx.agoraMs) };
  if (item.agente === "reposicoes" && contexto.sugestoes) novo.dados = { jogadores: contexto.sugestoes.jogadores, de: contexto.sugestoes.de, ate: contexto.sugestoes.ate, total: contexto.sugestoes.total };
  if (item.agente === "caixaEntrada") {
    const p = AG.lerPropostas(texto) || AG.lerPropostas(AG.semIA("caixaEntrada", contexto));
    novo.propostas = p; novo.texto = AG.textoDasPropostas(p);
  }
  await ref.set(novo);
  /* os do dia a dia: o rascunho novo substitui o de ontem que ninguém abriu */
  if ((AG.AGENTES[item.agente] || {}).substitui) {
    const velhos = await col(ctx.db, "centralAgentes").where("agente", "==", item.agente).get().catch(() => null), lista = [];
    if (velhos) velhos.forEach((d) => { const x = d.data(); if (d.id !== id && x.estado === "novo") lista.push({ id: d.id, x }); });
    for (const v of lista) await col(ctx.db, "centralAgentes").doc(v.id).set({ ...v.x, estado: "descartado", substituido: true, atualizadoEm: agoraISO(ctx.agoraMs) });
  }
  if (custo) { cfg.gasto[mes] = (cfg.gasto[mes] || 0) + custo; await col(ctx.db, "central").doc("agentesConfig").set(cfg); }
  if (item.agente !== "caixaEntrada" && ctx.enviar && !(AG.vazio(item.agente, contexto))) {
    const aviso = { titulo: "Agente: " + (AG.AGENTES[item.agente] || {}).rot, corpo: "Rascunho pronto para você revisar.", url: "/#agentes", tag: "central-agente-" + item.agente };
    const para = AG.paraDe(item.agente);
    /* 5/12/2026: os pedagógicos vão para o Head Trainer (sem ele escolhido, para o Richard, como antes) */
    if (para === "head") await avisarPapel(ctx, EQ.papelPedagogico(await EQ.ler(ctx.db, hoje)), aviso).catch(() => {});
    else await avisarPapel(ctx, para, aviso).catch(() => {});
    /* os do administrativo seguem visíveis para o Richard (3/12/2026); desde 5/12/2026 só o Resumo da semana chega no celular dele */
    if (para === "administrativo" && item.agente === "resumoAdm") await avisarPapel(ctx, "richard", { ...aviso, corpo: "Rascunho do administrativo pronto." }).catch(() => {});
  }
  return { ok: true, custo, semIA };
}

/* cria o rascunho "gerando" (uma vez só por id) e chama a function em segundo plano */
async function criar(ctx, id, agente, extra) {
  try { await col(ctx.db, "centralAgentes").doc(id).create({ agente, para: AG.paraDe(agente), periodo: (extra && extra.periodo) || "", estado: "gerando", criadoEm: agoraISO(ctx.agoraMs), tentativas: 1, ...(extra && extra.entrada ? { entrada: extra.entrada } : {}) }); }
  catch (e) { return false; }
  await disparar(ctx, id);
  return true;
}
async function disparar(ctx, id) {
  const cfg = await lerConfig(ctx.db), base = process.env.URL || "https://app.39tennis.com.br";
  try {
    await (ctx.fetch || fetch)(base + "/.netlify/functions/central-agentes-background", { method: "POST", headers: { "content-type": "application/json", "x-central-segredo": cfg.segredo }, body: JSON.stringify({ id }) });
  } catch (e) { console.error("central-agentes: não disparou", id, e && e.message); }
}
/* o administrativo vê os dele; o Richard vê todos (desde 3/12/2026 os do administrativo também vão para ele) */
async function listar(db, n, papel) {
  const s = await col(db, "centralAgentes").orderBy("criadoEm", "desc").limit(120).get(), out = [];
  s.forEach((d) => out.push(AG.itemPublico(d.id, d.data())));
  /* 8/12/2026: o administrativo vê também os do Head Trainer; os do Richard (pessoais) não */
  return out.filter((x) => (papel === "head" ? x.para === papel : papel === "administrativo" ? x.para !== "richard" : true)).slice(0, n || 40);
}

module.exports = { lerConfig, lerRotina, lerRotinaAdm, avisarPapel, lerFontes, faltasDe, gerar, criar, disparar, listar, iaClaude, avisarRichard };
