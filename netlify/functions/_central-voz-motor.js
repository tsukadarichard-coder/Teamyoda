/* Central › Falar com a Central (4/12/2026): o motor. Lê o que o Richard tem (agenda, tarefas, notas, tarefas do administrativo,
   rotina da semana, rascunhos dos agentes e, no Team Yoda, os preços), chama a IA (a mesma dos agentes, dentro do mesmo teto do
   mês, em central/agentesConfig) e guarda o pedido interpretado em centralVoz/{id}. Nada é gravado nos dados aqui: só no
   vozConfirmar (central.js), com o que o Richard marcou. */
const AV = require("./_central-avisos");
const AG = require("./_central-agentes");
const R = require("./_central-rotina");
const V = require("./_central-voz");
const F = require("./_financeiro-calc");
const QP = require("./_planos-aluno");
const M = require("./_central-agentes-motor");

const col = (db, c) => db.collection(c);
const ORG = "team-yoda";

/* preços do Team Yoda como a conferência e a IA precisam (só nomes, ids e valores; nada de telefone ou ficha) */
function precosDe(dados, config, mes) {
  const c = config || {}, r = F.calcularMes(dados, c, mes), turmas = dados.turmas || [];
  const nomes = {}; (dados.professores || []).forEach((p) => { nomes["u:" + p.uid] = p.nome; });
  const professores = r.despesas.professores.lista.map((p) => ({ chave: p.professor, nome: nomes[p.professor] || p.nome, cfg: (c.professores || {})[p.professor] || null }));
  return {
    professores,
    turmas: turmas.filter((t) => t && t.id).map((t) => ({ id: t.id, nome: t.nome || "Turma", dupla: !!t.dupla, preco: Number((c.turmas || {})[t.id] && c.turmas[t.id].preco) || 0, membros: (t.membros || []).slice() })),
    alunos: (dados.alunos || []).filter((a) => a && a.id).map((a) => ({ id: a.id, nome: a.nome || "Sem nome",
      turmas: turmas.filter((t) => (t.membros || []).includes(a.id)).map((t) => t.id), planos: QP.planosParaEditar(c, a, turmas), cobranca: (c.cobranca || {})[a.id] || null }))
      .sort((x, y) => x.nome.localeCompare(y.nome)),
    numeros: { mes, entradas: r.entradas, saidas: r.saidas, recebido: r.controle.recebido, aReceber: r.controle.aReceber, mensalidadesEmAberto: r.controle.emAberto.length,
      jogadores: (dados.alunos || []).length, turmas: turmas.length },
  };
}

async function lerFontes(ctx, texto) {
  const hoje = AV.sp(ctx.agoraMs).data, hhmm = AV.sp(ctx.agoraMs).hhmm, db = ctx.db;
  const [dono, tadm, rot, agentes] = await Promise.all([
    col(db, "central").doc("dono").get(), col(db, "central").doc("tarefasAdm").get().catch(() => null),
    M.lerRotina(db).catch(() => null), M.listar(db, 40, "richard").catch(() => []),
  ]);
  const f = { hoje, hhmm, dono: dono.exists ? dono.data().dados || {} : {}, tarefasAdm: tadm && tadm.exists ? tadm.data().tarefas || [] : [],
    rotina: rot ? R.semana(rot, AV.segundaDe(hoje)) : null,
    rascunhos: agentes.filter((x) => x.estado === "novo").map((x) => ({ id: x.id, agente: x.rot, periodo: x.periodo, ...(x.agente === "caixaEntrada" ? { caixaEntrada: true } : {}) })) };
  try {
    const { dados, config } = await (ctx.lerAcademia || require("./financeiro")._lerAcademia)(ORG);
    const p = precosDe(dados, config, hoje.slice(0, 7)); f.numeros = p.numeros; delete p.numeros; f.precos = p;
  } catch (e) { console.error("central-voz: não leu o Team Yoda", e && e.message); f.precos = null; f.numeros = null; }
  return f;
}

/* IA com a resposta no formato do esquema (structured outputs); esforço baixo: é pedido do dia a dia e ele está esperando */
async function iaVoz(sistema, msg) {
  const mod = require("@anthropic-ai/sdk"), Anthropic = mod.default || mod.Anthropic || mod;
  const client = new Anthropic();
  const r = await client.beta.messages.create({
    model: AG.MODELO, max_tokens: 8000, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
    output_config: { effort: "low", format: { type: "json_schema", schema: V.SCHEMA } }, system: sistema, messages: [{ role: "user", content: msg }],
  });
  if (r.stop_reason === "refusal") return { recusa: true, usage: r.usage };
  return { texto: r.content.filter((b) => b.type === "text").map((b) => b.text).join("\n").trim(), usage: r.usage, cortado: r.stop_reason === "max_tokens" };
}
function iaPadrao() { return process.env.ANTHROPIC_API_KEY ? iaVoz : null; }

async function gerar(ctx, id) {
  const ref = col(ctx.db, "centralVoz").doc(id), d = await ref.get();
  if (!d.exists) return { ok: false, motivo: "não existe" };
  const item = d.data(); if (item.estado !== "gerando") return { ok: false, motivo: "já interpretado" };
  const cfg = await M.lerConfig(ctx.db), hoje = AV.sp(ctx.agoraMs).data, mes = hoje.slice(0, 7);
  const fontes = await lerFontes(ctx, item.texto);
  const ia = ctx.ia === undefined ? iaPadrao() : ctx.ia;
  let r = null, motivo = "", custo = 0;
  if (!ia) motivo = "A IA não está configurada no servidor.";
  else if (!AG.dentroDoTeto(cfg, hoje)) motivo = "O teto de US$ " + cfg.tetoUSD.toFixed(2).replace(".", ",") + " do mês foi atingido.";
  else {
    try {
      const x = await ia(V.SISTEMA, V.mensagem(item.texto, V.contexto(fontes, item.texto)));
      custo = AG.custoUSD(x.usage);
      r = x.recusa || !x.texto || x.cortado ? null : V.lerResposta(x.texto);
      if (!r) motivo = "A IA não respondeu este pedido.";
    } catch (e) { motivo = "A IA falhou agora (" + String(e && e.message || e).slice(0, 80) + ")."; }
  }
  const semIA = !r; if (!r) r = V.semIA(item.texto, motivo);
  const v = V.validar(r.acoes, fontes);
  await ref.set({ ...item, estado: "pronto", resposta: r.resposta, duvida: r.duvida, acoes: v.acoes, ignoradas: v.ignoradas, semIA, motivoSemIA: motivo, custoUSD: custo, prontoEm: new Date(ctx.agoraMs).toISOString() });
  if (custo) { const c2 = await M.lerConfig(ctx.db); c2.gasto[mes] = (c2.gasto[mes] || 0) + custo; await col(ctx.db, "central").doc("agentesConfig").set(c2); }
  return { ok: true, custo, semIA };
}

module.exports = { precosDe, lerFontes, iaVoz, gerar, ORG };
