/* Central Tsukada — agentes do dia a dia (3/12/2026, "Faça o 2 e o 3 os agentes me envie"): Resumo da manhã e Reposições.
   · Reposições (_central-reposicoes.js, sem IA): horários livres da Agenda (Agenda + horários fixos), professor, jogador e quadra;
     mensagem pronta; o de hoje substitui o de ontem; não gasta IA.
   · Resumo da manhã: agenda do Richard, aulas sem registro, reposições, pedidos dos alunos, eventos sem pagamento, tarefas do
     administrativo; com e sem IA; nada esperando = arquivado sem aviso.
   · Os agentes do administrativo também vão para o Richard (aviso e permissão).
   Rode: node tests/check-central-agentes-dia.js */
const assert = require("assert"), path = require("path"), Module = require("module");
const FN = path.join(__dirname, "../../netlify/functions/");

const banco = {};
function doc(c, id) {
  const k = c + "/" + id;
  return {
    id, get: async () => ({ exists: k in banco, id, data: () => banco[k] }),
    set: async (v) => { if (JSON.stringify(v).includes("undefined")) throw new Error("valor undefined"); banco[k] = JSON.parse(JSON.stringify(v)); },
    create: async (v) => { if (k in banco) throw new Error("ALREADY_EXISTS"); banco[k] = JSON.parse(JSON.stringify(v)); },
    delete: async () => { delete banco[k]; }, collection: (x) => col(k + "/" + x),
  };
}
function col(c) {
  const f = [], st = {};
  const q = {
    doc: (id) => doc(c, id), where: (k, op, v) => { f.push([k, v]); return q; }, orderBy: (k, d) => { st.o = [k, d]; return q; }, limit: (n) => { st.n = n; return q; },
    get: async () => {
      let l = Object.keys(banco).filter((k) => k.startsWith(c + "/") && k.slice(c.length + 1).indexOf("/") < 0).map((k) => ({ id: k.slice(c.length + 1), data: () => banco[k] })).filter((d) => f.every(([k, v]) => d.data()[k] === v));
      if (st.o) l.sort((a, b) => (String(a.data()[st.o[0]]) < String(b.data()[st.o[0]]) ? -1 : 1) * (st.o[1] === "desc" ? -1 : 1));
      if (st.n) l = l.slice(0, st.n);
      return { forEach: (fn) => l.forEach(fn), docs: l, size: l.length };
    },
  };
  return q;
}
const USU = { ric: { uid: "u-ric", email: "tsukada.richard@gmail.com" }, adm: { uid: "u-adm", email: "adm@teamyoda.com" } };
const adminFalso = { auth: () => ({ verifyIdToken: async (t) => { if (USU[t]) return USU[t]; throw new Error("x"); } }), firestore: () => ({ collection: (c) => col(c) }) };
const carregar = Module._load;
Module._load = function (pedido) { if (/_firebase-admin$/.test(pedido)) return { admin: adminFalso, app: () => {} }; return carregar.apply(this, arguments); };
process.env.PUSH_VAPID_PUBLICA = "BPublicaDeTeste"; process.env.PUSH_VAPID_PRIVADA = "privada"; process.env.URL = "https://teste.local";
delete process.env.QUADRALAB_ADMIN_SECRET; delete process.env.FINANCEIRO_DONOS; delete process.env.ANTHROPIC_API_KEY;

const AV = require(FN + "_central-avisos.js"), AG = require(FN + "_central-agentes.js"), M = require(FN + "_central-agentes-motor.js"), RP = require(FN + "_central-reposicoes.js");
const QA = require(FN + "_aulas-mes.js");
const ms = (d, h) => AV.momentoSP(d, h);

/* uma semana fixa: hoje = quarta 9/12/2026 (depois do marco zero); a falta foi na quinta 3/12 */
const HOJE = "2026-12-09";
const quadras = [{ id: "q1", nome: "Quadra 1" }];
const alunos = [
  { id: "a1", nome: "Lia Souza", professorUid: "p-ana", professorNome: "Ana", telefoneResponsavel: "(11) 98888-7777", horarios: [{ dia: 4, hora: "17:00", quadraId: "q1" }], duracaoPadrao: 60,
    pedidosReposicao: [{ id: "pr1", status: "pendente", texto: "Posso repor sábado?", em: "2026-12-08T10:00:00Z" }] },
  { id: "a2", nome: "Caio Reis", professorUid: "p-ana", professorNome: "Ana", horarios: [{ dia: 4, hora: "18:00", quadraId: "q1" }], duracaoPadrao: 60 },
];
const ocorrencias = [
  { id: "o1", tipo: "regular", origemTipo: "individual", origemId: "a1", data: "2026-12-03", horaInicio: "17:00", horaFim: "18:00", quadraId: "q1", professorUid: "p-ana", professorNome: "Ana", status: "realizada", presencas: { a1: "falta" } },
  { id: "o2", tipo: "regular", origemTipo: "individual", origemId: "a2", data: "2026-12-03", horaInicio: "18:00", horaFim: "19:00", quadraId: "q1", professorUid: "p-ana", professorNome: "Ana", status: "realizada", presencas: { a2: "presente" } },
];
const eventos = [{ id: "e1", nome: "Clínica de férias", data: "2026-12-15", convidados: [
  { id: "c1", status: "confirmado", criancaNome: "Bia", pagamento: { status: "pendente" } }, { id: "c2", status: "confirmado", criancaNome: "Leo", pagamento: { status: "pago" } }] }];
const lerAcademia = async () => ({ dados: { alunos, turmas: [], ocorrencias, quadras, eventos, professores: [] }, config: {} });

(async () => {
  /* ── horários livres (regra pura) ── */
  QA.definirMarco(QA.marcoVigente("team-yoda", HOJE));
  const pend = QA.todasPendentes({ ocorrencias, alunos, turmas: [], hoje: HOJE });
  assert.deepStrictEqual(pend.map((p) => p.entNome + " " + p.data), ["Lia Souza 2026-12-03"], "a falta da Lia está pendente");
  let s = RP.sugerir({ pendentes: pend, ocorrencias, alunos, turmas: [], quadras, hoje: HOJE });
  assert.strictEqual(s.de, "2026-12-10"); assert.strictEqual(s.ate, "2026-12-16"); assert.strictEqual(s.total, 1);
  let j = s.jogadores[0];
  assert.strictEqual(j.professor, "Ana", "professor de quem deu a aula que faltou"); assert.strictEqual(j.aRepor, 1);
  /* quinta 10/12: Lia 17h (fixo), Caio 18h com a Ana → logo antes da aula dela (16h); depois da Lia a Ana está com o Caio; depois do Caio (19h) vale menos */
  assert.deepStrictEqual(j.opcoes.map((o) => o.dia + " " + o.data + " " + o.hora + " " + o.quadra), ["qui 2026-12-10 16:00 Quadra 1"], JSON.stringify(j.opcoes));
  assert.ok(/logo antes da aula/.test(j.opcoes[0].motivo));
  assert.ok(/Lia tem 1 aula para repor \(a aula de 03\/12\)/.test(j.mensagem) && /com Ana/.test(j.mensagem) && /- qui 10\/12, 16h/.test(j.mensagem) && /Qual fica melhor\?/.test(j.mensagem), j.mensagem);
  assert.strictEqual(j.contato, "(11) 98888-7777");
  /* quadra ocupada às 16h (locação, sem professor): vai para 19h, na sequência das aulas da Ana */
  const comLocacao = ocorrencias.concat([{ id: "l1", tipo: "locacao", origemTipo: "locacao", data: "2026-12-10", horaInicio: "16:00", horaFim: "17:00", quadraId: "q1", status: "agendada" }]);
  s = RP.sugerir({ pendentes: pend, ocorrencias: comLocacao, alunos, turmas: [], quadras, hoje: HOJE });
  assert.deepStrictEqual(s.jogadores[0].opcoes.map((o) => o.data + " " + o.hora), ["2026-12-10 19:00"], "quadra ocupada não serve");
  /* duas quadras: a outra está livre às 16h */
  s = RP.sugerir({ pendentes: pend, ocorrencias: comLocacao, alunos, turmas: [], quadras: quadras.concat([{ id: "q2", nome: "Quadra 2" }]), hoje: HOJE });
  assert.deepStrictEqual(s.jogadores[0].opcoes.map((o) => o.hora + " " + o.quadra), ["16:00 Quadra 2"]);
  /* aula da Lia já aberta na Agenda e remarcada para 15h: o fixo das 17h não volta; antes/depois dela passa a valer */
  const remarcada = ocorrencias.concat([{ id: "o3", tipo: "regular", origemTipo: "individual", origemId: "a1", data: "2026-12-10", horaInicio: "15:00", horaFim: "16:00", quadraId: "q1", professorUid: "p-ana", professorNome: "Ana", status: "agendada", recorrenciaChave: "a:a1:4:17:00" }]);
  s = RP.sugerir({ pendentes: pend, ocorrencias: remarcada, alunos, turmas: [], quadras, hoje: HOJE });
  assert.deepStrictEqual(s.jogadores[0].opcoes.map((o) => o.hora), ["14:00"], "colado na aula remarcada das 15h (o fixo das 17h não conta; empate fica com o mais cedo)");
  assert.ok(/logo antes/.test(s.jogadores[0].opcoes[0].motivo));
  /* sem nada colado nesta semana: sem opção, a mensagem pergunta o melhor dia */
  s = RP.sugerir({ pendentes: pend, ocorrencias, alunos: alunos.map((a) => ({ ...a, horarios: [] })), turmas: [], quadras, hoje: HOJE });
  assert.deepStrictEqual(s.jogadores[0].opcoes, []); assert.ok(/Quais dias e horários ficam bons/.test(s.jogadores[0].mensagem));
  assert.ok(/Nada foi marcado nem enviado/.test(RP.texto(s)) && /Lia Souza · 1 aula para repor · Ana/.test(RP.texto(s)));
  assert.strictEqual(RP.texto({ total: 0, jogadores: [], turmasCanceladas: [] }), "Nenhuma reposição pendente.");

  /* ── quando rodam: de segunda a sábado às 7h, um por dia; domingo não ── */
  const cfg = AG.configPadrao();
  assert.deepStrictEqual(AG.devidos(ms("2026-12-09", "07:03"), cfg).map((d) => d.id), ["resumoManha-2026-12-09", "reposicoes-2026-12-09"]);
  assert.deepStrictEqual(AG.devidos(ms("2026-12-13", "07:03"), cfg).map((d) => d.id), [], "domingo");
  assert.ok(AG.podeMexer("richard", "resumoAdm") && AG.podeMexer("administrativo", "faltasAdm") && AG.podeMexer("administrativo", "reposicoes") && !AG.podeMexer("administrativo", "resumoManha"), "5/12/2026: as Reposições são do administrativo");

  /* ── motor: Reposições sem IA, com os cartões, e o de hoje substitui o de ontem ── */
  banco["pushInscricoes/r"] = { app: "central", uid: "u-ric", papel: "richard", endpoint: "https://fcm.googleapis.com/r", keys: {} };
  banco["pushInscricoes/a"] = { app: "central", uid: "u-adm", papel: "administrativo", endpoint: "https://fcm.googleapis.com/a", keys: {} };
  const P = require(FN + "_push.js"), enviados = [];
  P.enviarPara = async (a, filtro, aviso) => { enviados.push({ filtro, aviso }); return { enviados: 1, falhas: 0, removidos: 0 }; };
  global.fetch = async () => ({ ok: true, status: 202 });
  let chamouIA = 0, pedido = "";
  const ia = async (sist, msg) => { chamouIA++; pedido = msg; return { texto: "Bom dia, Richard!\nPara fazer agora:\n- Ver a reposição da Lia.", usage: { input_tokens: 3000, output_tokens: 400 } }; };
  const ctx = (dia) => ({ db: adminFalso.firestore(), agoraMs: ms(dia, "07:03"), ia, lerAcademia, enviar: (f, a) => P.enviarPara(null, f, a) });
  await M.criar({ ...ctx("2026-12-08"), fetch: global.fetch }, "reposicoes-2026-12-08", "reposicoes", { periodo: "2026-12-08" });
  await M.gerar(ctx("2026-12-08"), "reposicoes-2026-12-08");
  assert.strictEqual(banco["centralAgentes/reposicoes-2026-12-08"].estado, "novo");
  await M.criar({ ...ctx(HOJE), fetch: global.fetch }, "reposicoes-" + HOJE, "reposicoes", { periodo: HOJE });
  enviados.length = 0;
  await M.gerar(ctx(HOJE), "reposicoes-" + HOJE);
  let it = banco["centralAgentes/reposicoes-" + HOJE];
  assert.strictEqual(chamouIA, 0, "Reposições não usa IA"); assert.strictEqual(it.custoUSD, 0); assert.strictEqual(it.semIA, false);
  assert.strictEqual(it.estado, "novo"); assert.ok(/Lia Souza/.test(it.texto) && /qui 10\/12, 16:00–17:00 · Quadra 1/.test(it.texto), it.texto);
  assert.strictEqual(it.dados.jogadores[0].opcoes[0].hora, "16:00", "os cartões vão junto");
  assert.strictEqual(banco["centralAgentes/reposicoes-2026-12-08"].estado, "descartado", "o de ontem saiu"); assert.ok(banco["centralAgentes/reposicoes-2026-12-08"].substituido);
  assert.ok(enviados.length === 1 && enviados[0].filtro.uid === "u-adm" && /Reposições/.test(enviados[0].aviso.titulo), "5/12/2026: aviso só para o administrativo (o Richard só recebe o do Resumo da semana)");
  assert.strictEqual(AG.itemPublico("x", it).dados.jogadores.length, 1);

  /* ── Resumo da manhã ── */
  banco["central/dono"] = { dados: { agenda: [{ id: "g1", titulo: "Reunião com o contador", data: HOJE, inicio: "10:00" }, { id: "g2", titulo: "Treino físico", data: "2026-12-02", inicio: "06:30", semanal: true }, { id: "g3", titulo: "Outro dia", data: "2026-12-10" }],
    tarefas: [{ id: "t1", titulo: "Revisar contrato", prazo: "2026-12-08", feita: false }, { id: "t2", titulo: "Futura", prazo: "2026-12-20", feita: false }] } };
  banco["central/tarefasAdm"] = { tarefas: [{ id: "x1", titulo: "Ligar para a mãe da Bia", status: "nova", prazo: "2026-12-07" }, { id: "x2", titulo: "Planilha de viagens", status: "concluida", concluidaEm: "2026-12-08T20:00:00Z" }] };
  await M.criar({ ...ctx(HOJE), fetch: global.fetch }, "resumoManha-" + HOJE, "resumoManha", { periodo: HOJE });
  await M.gerar({ ...ctx(HOJE), ia: null }, "resumoManha-" + HOJE);
  it = banco["centralAgentes/resumoManha-" + HOJE];
  assert.strictEqual(it.estado, "novo"); assert.strictEqual(it.semIA, true);
  const t = it.texto;
  assert.ok(/Bom dia! Hoje é quarta/.test(t), t);
  assert.ok(/Sua agenda hoje\n- 06:30 Treino físico\n- 10:00 Reunião com o contador/.test(t), "agenda do dia, com o semanal: " + t);
  assert.ok(!/Outro dia/.test(t));
  assert.ok(/Reposições pendentes \(1\)\n- Lia Souza \(03\/12\)/.test(t), t);
  assert.ok(/Pedidos dos alunos\n- Lia Souza: pedido de reposição \(Posso repor sábado\?\)/.test(t), t);
  assert.ok(/Eventos com inscrição sem pagamento\n- Clínica de férias: 1 inscrição \(Bia\)/.test(t), t);
  assert.ok(/Atrasadas: Ligar para a mãe da Bia/.test(t) && /Concluídas desde ontem: Planilha de viagens/.test(t), t);
  assert.ok(/Suas tarefas vencidas\n- Revisar contrato \(08\/12\)/.test(t) && !/Futura/.test(t), t);
  assert.ok(/1 rascunho novo dos agentes/.test(t), "o rascunho de Reposições conta: " + t);
  /* com IA: o pedido leva os dados; o texto vem da IA */
  await M.criar({ ...ctx(HOJE), fetch: global.fetch }, "resumoManha-ia", "resumoManha", { periodo: HOJE });
  await M.gerar(ctx(HOJE), "resumoManha-ia");
  assert.strictEqual(chamouIA, 1); assert.ok(/Posso repor sábado/.test(pedido) && /Clínica de férias/.test(pedido) && /Revisar contrato/.test(pedido) && /Para fazer agora/.test(pedido));
  assert.ok(/Bom dia, Richard/.test(banco["centralAgentes/resumoManha-ia"].texto));
  assert.strictEqual(banco["centralAgentes/resumoManha-" + HOJE].estado, "descartado", "o mais novo substitui");
  /* nada esperando: arquivado, sem IA e sem aviso */
  const vazioCtx = AG.contexto("resumoManha", { hoje: HOJE, painel: null, agendaHoje: [], tarefasVencidas: [], pedidos: [], eventosSemPagamento: [], tarefasAdm: { atrasadas: [], concluidasDesdeOntem: [] }, rascunhosNovos: 0, reposicoes: { total: 0, lista: [] }, pagamentos: null });
  assert.ok(AG.vazio("resumoManha", vazioCtx)); assert.strictEqual(AG.semIA("resumoManha", vazioCtx), "Nada esperando por você hoje.");

  /* ── pela function: o Richard gera os do administrativo e os do dia a dia; o administrativo não gera os do Richard ── */
  banco["financeiro/_acesso"] = { admins: ["adm@teamyoda.com"] };
  const central = require(FN + "central.js");
  const chamar = (quem, corpo, m) => central.handler({ httpMethod: m || "POST", headers: { authorization: "Bearer " + quem }, body: corpo ? JSON.stringify(corpo) : undefined }).then((r) => ({ status: r.statusCode, corpo: JSON.parse(r.body) }));
  let r = await chamar("ric", { acao: "agenteGerar", agente: "reposicoes" }); assert.strictEqual(r.status, 200);
  r = await chamar("adm", { acao: "agenteGerar", agente: "resumoManha" }); assert.strictEqual(r.status, 400, "o administrativo não gera os do Richard");
  r = await chamar("adm", { acao: "agenteGerar", agente: "reposicoes" }); assert.strictEqual(r.status, 200, "as Reposições são do administrativo (5/12/2026)");
  r = await chamar("ric", { acao: "agenteGerar", agente: "faltasAdm" }); assert.strictEqual(r.status, 200, "o Richard gera os do administrativo");
  const idF = r.corpo.id;
  r = await chamar("ric", { acao: "agenteItem", id: "reposicoes-" + HOJE, op: "aprovar" }); assert.strictEqual(r.corpo.item.estado, "aprovado", "Feito");
  banco["centralAgentes/" + idF].estado = "novo"; banco["centralAgentes/" + idF].texto = "Para Ana: ...";
  r = await chamar("ric", { acao: "agenteItem", id: idF, op: "editar", texto: "Para Ana: revisado" }); assert.strictEqual(r.status, 200, "o Richard edita o do administrativo");
  r = await chamar("ric", null, "GET"); assert.ok(["resumoManha", "reposicoes", "resumoAdm", "faltasAdm", "viagens"].every((id) => r.corpo.agentesDef.some((d) => d.id === id && d.ativo)), "o Richard vê todos os agentes");
  r = await chamar("adm", null, "GET"); assert.deepStrictEqual(r.corpo.agentesDef.map((d) => d.id), ["painelSegunda", "conversas", "presenca", "mensagemCiclo", "resumoAdm", "faltasAdm", "viagens", "reposicoes"], "o administrativo com os agentes da operação, sem os do Richard (8/12/2026)");
  console.log("check-central-agentes-dia: ok");
})().catch((e) => { console.error(e); process.exit(1); });
