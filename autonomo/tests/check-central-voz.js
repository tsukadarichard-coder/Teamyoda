/* Central › Falar com a Central (4/12/2026): regras puras de _central-voz.js, o motor (_central-voz-motor.js) com IA falsa e as
   ações da function central.js (só o Richard; só grava o que ele confirma). Rode: node autonomo/tests/check-central-voz.js */
const path = require("path"), assert = require("assert");
const F = (n) => path.join(__dirname, "../../netlify/functions/" + n);
const V = require(F("_central-voz.js"));

/* ── esquema: todos os campos presentes e obrigatórios (structured outputs) ── */
const it = V.SCHEMA.properties.acoes.items;
assert.deepStrictEqual(it.required.slice().sort(), Object.keys(it.properties).sort());
assert.strictEqual(it.additionalProperties, false); assert.strictEqual(V.SCHEMA.additionalProperties, false);
assert.deepStrictEqual(it.properties.tipo.enum.slice().sort(), Object.keys(V.TIPOS).sort());

/* ── dados de exemplo ── */
const hoje = "2026-12-04"; // sexta
const fontes = {
  hoje, hhmm: "09:10",
  dono: {
    agenda: [{ id: "ag1", titulo: "Reunião com o contador", data: "2026-12-05", inicio: "10:00", negocio: "geral" }, { id: "ag2", titulo: "Treino", data: "2026-11-02", inicio: "07:00", semanal: true, negocio: "geral" }],
    tarefas: [{ id: "ta1", titulo: "Relatório do mês", prazo: "2026-12-03", prioridade: "media", negocio: "team-yoda", feita: false }, { id: "ta2", titulo: "Pagar luz", feita: true, feitaEm: "2026-12-01", prioridade: "media", negocio: "geral" }],
    notas: [],
  },
  tarefasAdm: [{ id: "tf1", titulo: "Conferir reservas", status: "nova", prazo: "", prioridade: "normal" }],
  rotina: { semana: "2026-11-30", modo: "ct", blocos: [{ id: "g", titulo: "Gestão", data: "2026-11-30", inicio: "08:00", duracaoMin: 60, feito: false }, { id: "q", titulo: "Presença em quadra", data: "2026-12-02", inicio: "17:00", duracaoMin: 90, feito: true }] },
  rascunhos: [{ id: "resumoManha-1", agente: "Resumo da manhã", periodo: hoje }],
  numeros: { jogadores: 2 },
  precos: {
    professores: [{ chave: "u:p1", nome: "Ana", cfg: { forma: "aula", individual: 70, turma: 50, horaIndividual: 0, horaTurma: 0, fixo: 0, fixoHoras: 0, pct: 0, auxiliarHora: 0 } }, { chave: "n:Beto", nome: "Beto", cfg: null }],
    turmas: [{ id: "tL", nome: "Laranja", dupla: false, preco: 400, membros: ["a1"] }, { id: "tD", nome: "Ana e Bia", dupla: true, preco: 0, membros: [] }],
    alunos: [{ id: "a1", nome: "João", turmas: ["tL"], planos: [{ id: "t-tL", tipo: "turma", turmaId: "tL", valor: 400 }], cobranca: null }, { id: "a2", nome: "Maria", turmas: [], planos: [], cobranca: { venc: 5, forma: "pix" } }],
  },
};
const A = (o) => ({ tipo: "", ref: "", titulo: "", data: "", hora: "", prioridade: "", negocio: "", texto: "", decisao: false, forma: "", porAulaIndividual: null, porAulaTurma: null, porHoraIndividual: null,
  porHoraTurma: null, fixo: null, horasDoFixo: null, percentual: null, porHoraAuxiliar: null, valor: null, modalidade: "", turma: "", aulasMes: null, desde: "", vencimento: null, formaPagamento: "", pagador: "", ...o });

/* ── contexto: os alunos só vão quando o pedido é de preço/plano ── */
let ctx = V.contexto(fontes, "o que eu tenho hoje?");
assert.strictEqual(typeof ctx.precosTeamYoda.alunos, "string", "sem alunos num pedido de agenda");
assert.strictEqual(ctx.diaDaSemana, "sexta-feira");
assert(ctx.agenda.some((x) => x.id === "ag2"), "compromisso semanal vai");
assert(!ctx.tarefasAbertas.some((x) => x.id === "ta2"), "feita não vai nas abertas");
assert(ctx.precosTeamYoda.professores[0].pagamentoAtual.includes("individual R$ 70"));
assert(!("membros" in ctx.precosTeamYoda.turmas[0]), "membros não vão para a IA");
ctx = V.contexto(fontes, "o João paga 600 por mês no individual");
assert(Array.isArray(ctx.precosTeamYoda.alunos) && ctx.precosTeamYoda.alunos[0].planos[0].modalidade === "turma");
assert(/João paga 600/.test(V.mensagem("o João paga 600", ctx)));

/* ── conferência ── */
const v = V.validar([
  A({ tipo: "tarefa_criar", titulo: "Ligar para o contador", data: "2026-12-05", prioridade: "alta", negocio: "geral" }),
  A({ tipo: "tarefa_concluir", ref: "ta1" }),
  A({ tipo: "tarefa_concluir", ref: "ta2" }),                       // já feita
  A({ tipo: "tarefa_concluir", ref: "inventada" }),                 // não existe
  A({ tipo: "tarefa_prazo", ref: "ta1", data: "", prioridade: "alta" }),  // "" mantém o prazo
  A({ tipo: "compromisso_criar", titulo: "Dentista", data: "2026-12-08", hora: "15:00", texto: "Centro" }),
  A({ tipo: "compromisso_criar", titulo: "Sem data" }),             // sem data
  A({ tipo: "compromisso_mudar", ref: "ag1", hora: "11:30" }),
  A({ tipo: "nota_criar", texto: "Decidi abrir turma de sábado", decisao: true, negocio: "team-yoda" }),
  A({ tipo: "adm_criar", titulo: "Ligar para os pais do João", data: "2026-12-05", prioridade: "alta", texto: "sobre a viagem" }),
  A({ tipo: "adm_comentar", ref: "tf1", texto: "veja as de sábado" }),
  A({ tipo: "rotina_feito", ref: "g" }), A({ tipo: "rotina_feito", ref: "q" }),
  A({ tipo: "agente_aprovar", ref: "resumoManha-1" }),
  A({ tipo: "prof_pagamento", ref: "u:p1", porHoraIndividual: 80, porHoraTurma: 60 }),
  A({ tipo: "prof_pagamento", ref: "n:Beto", forma: "fixo", fixo: 3000 }),
  A({ tipo: "turma_preco", ref: "tL", valor: 450 }),
  A({ tipo: "aluno_plano", ref: "a2", modalidade: "individual", valor: 600, aulasMes: 4, desde: "2026-12" }),
  A({ tipo: "aluno_plano", ref: "a1", modalidade: "turma", turma: "tL", valor: null, aulasMes: 0 }),
  A({ tipo: "aluno_plano", ref: "a2", modalidade: "turma", turma: "tD", valor: null }),   // plano novo sem valor
  A({ tipo: "aluno_cobranca", ref: "a1", vencimento: 10, formaPagamento: "boleto", pagador: "Mãe" }),
  { tipo: "mandar_whatsapp" },
], fontes);
const por = (tipo) => v.acoes.filter((a) => a.tipo === tipo);
assert.strictEqual(por("tarefa_concluir").length, 1);
assert(v.ignoradas.some((t) => /já está concluída/.test(t)) && v.ignoradas.some((t) => /Não achei a tarefa/.test(t)) && v.ignoradas.some((t) => /sem data/.test(t)));
assert(v.ignoradas.some((t) => /não sei fazer/.test(t)) && v.ignoradas.some((t) => /já está feito/.test(t)) && v.ignoradas.some((t) => /faltou o valor/.test(t)));
const prazo = por("tarefa_prazo")[0];
assert.strictEqual(prazo.data, "2026-12-03", "prazo mantido"); assert(/prioridade alta/.test(prazo.resumo) && !/→/.test(prazo.resumo));
assert(/sáb 05\/12 às 11:30/.test(por("compromisso_mudar")[0].resumo) && /10:00/.test(por("compromisso_mudar")[0].resumo));
const pg = por("prof_pagamento");
assert.strictEqual(pg[0].pagamento.forma, "hora", "só valores por hora → forma por hora"); assert.strictEqual(pg[0].pagamento.horaIndividual, 80); assert.strictEqual(pg[0].pagamento.individual, 70, "o resto fica");
assert(/antes: por aula/.test(pg[0].resumo));
assert.deepStrictEqual([pg[1].pagamento.forma, pg[1].pagamento.fixo], ["fixo", 3000]);
assert(/antes R\$ 400/.test(por("turma_preco")[0].resumo));
const planos = por("aluno_plano");
assert.strictEqual(planos.length, 2);
assert(/Aulas individuais: R\$ 600 por mês · 4 aulas no mês · a partir de 12\/2026 · plano novo/.test(planos[0].resumo), planos[0].resumo);
assert(/Grupo · Laranja: R\$ 400 por mês · todas as aulas/.test(planos[1].resumo), planos[1].resumo);
assert(/vence dia 10 · Boleto · quem paga: Mãe/.test(por("aluno_cobranca")[0].resumo));
assert(/ele recebe o aviso/.test(por("adm_criar")[0].resumo));
v.acoes.forEach((a) => assert(a.resumo && a.grupo && /^a\d+$/.test(a.id), "cada ação tem resumo, grupo e id"));

/* plano: mudar só o que ele disse; o id do plano antigo continua */
let l = V.planosComAcao([{ id: "t-tL", tipo: "turma", turmaId: "tL", valor: 400, aulasMes: 4 }, { id: "ind", tipo: "individual", valor: 300 }], { modalidade: "individual", turma: "", valor: 350, aulasMes: null, desde: "" });
assert.deepStrictEqual(l, [{ id: "t-tL", tipo: "turma", turmaId: "tL", valor: 400, aulasMes: 4 }, { id: "ind", tipo: "individual", valor: 350 }]);
l = V.planosComAcao([{ id: "t-tL", tipo: "turma", turmaId: "tL", valor: 400, aulasMes: 4 }], { modalidade: "turma", turma: "tL", valor: null, aulasMes: 0, desde: "" });
assert.deepStrictEqual(l, [{ id: "t-tL", tipo: "turma", turmaId: "tL", valor: 400 }], "0 = todas as aulas");
assert.strictEqual(V.planosComAcao([], { modalidade: "individual", valor: null, aulasMes: 3 }), null);

/* aplicar na agenda/tarefas/notas */
const dados = JSON.parse(JSON.stringify(fontes.dono)); dados.notas = [];
const res = V.aplicarDono(dados, v.acoes.filter((a) => a.grupo === "dono"), hoje, "x");
assert(Object.values(res).every((x) => x === "ok"));
assert.strictEqual(dados.tarefas[0].titulo, "Ligar para o contador"); assert.strictEqual(dados.tarefas[0].prioridade, "alta");
assert(dados.tarefas.find((t) => t.id === "ta1").feita && dados.tarefas.find((t) => t.id === "ta1").prioridade === "alta");
assert.strictEqual(dados.agenda.find((c) => c.id === "ag1").inicio, "11:30");
assert(dados.agenda.some((c) => c.titulo === "Dentista" && c.local === "Centro"));
assert(dados.notas[0].decisao && dados.notas[0].negocio === "team-yoda");
const r2 = V.aplicarDono({ tarefas: [], agenda: [], notas: [] }, [{ id: "a1", tipo: "tarefa_apagar", ref: "sumiu" }], hoje, "y");
assert(/não existe mais/.test(r2.a1));

/* aplicar nos preços */
const cfg = { professores: {}, turmas: { tL: { preco: 400 } }, cobranca: { a1: { venc: 5, obs: "x" } } };
const rc = V.aplicarConfig(cfg, v.acoes.filter((a) => a.grupo === "precos" && a.tipo !== "aluno_plano"), { turma: (id) => id === "tL", aluno: () => true });
assert(Object.values(rc).every((x) => x === "ok"));
assert.strictEqual(cfg.turmas.tL.preco, 450); assert.strictEqual(cfg.professores["u:p1"].horaIndividual, 80);
assert.deepStrictEqual(cfg.cobranca.a1, { venc: 10, obs: "x", forma: "boleto", pagador: "Mãe" });

/* resposta da IA e sem IA */
assert.strictEqual(V.lerResposta("nada"), null);
assert.strictEqual(V.lerResposta('{"resposta":"Oi","duvida":"","acoes":[{"tipo":"tarefa_criar"}]}').acoes.length, 1);
const s = V.semIA("Comprar bolas novas", "Teto.");
assert.strictEqual(s.acoes[0].tipo, "tarefa_criar"); assert(/Teto\. Sem a IA/.test(s.resposta));

/* ── function central.js com Firestore falso ── */
const Module = require("module"), gravados = {}, enviados = [], disparos = [];
const doc = (c) => ({ _p: c, get: async () => ({ exists: !!gravados[c], id: c.split("/").pop(), data: () => JSON.parse(JSON.stringify(gravados[c])) }), set: async (x) => { gravados[c] = JSON.parse(JSON.stringify(x)); },
  create: async (x) => { if (gravados[c]) throw new Error("existe"); gravados[c] = JSON.parse(JSON.stringify(x)); }, update: async (x) => { gravados[c] = { ...gravados[c], ...x }; }, delete: async () => { delete gravados[c]; } });
const consulta = (c) => { const f = []; let ord = null, lim = 1e9; const q = { where: (k, op, x) => { f.push([k, x]); return q; }, orderBy: (k, d) => { ord = [k, d]; return q; }, limit: (n) => { lim = n; return q; },
  get: async () => { let l = Object.keys(gravados).filter((k) => k.startsWith(c + "/") && k.split("/").length === 2).map((k) => ({ id: k.slice(c.length + 1), data: () => gravados[k] })).filter((d) => f.every(([k, x]) => d.data()[k] === x));
    if (ord) l.sort((a, b) => String(a.data()[ord[0]]).localeCompare(String(b.data()[ord[0]])) * (ord[1] === "desc" ? -1 : 1)); l = l.slice(0, lim); return { forEach: (fn) => l.forEach(fn), docs: l }; } }; return q; };
const col = (c) => ({ doc: (d) => doc(c + "/" + d), where: (k, op, x) => consulta(c).where(k, op, x), orderBy: (k, d) => consulta(c).orderBy(k, d), get: () => consulta(c).get() });
const fsFalso = { collection: col, doc: (p) => doc(p), runTransaction: async (fn) => fn({ get: (ref) => ref.get(), update: (ref, x) => ref.update(x), set: (ref, x) => ref.set(x) }) };
const adminFalso = { auth: () => ({ verifyIdToken: async (t) => (t === "dono" ? { email: "tsukada.richard" + "@gmail.com", uid: "u-ric" } : t === "adm" ? { email: "adm@x.com", uid: "u-adm" } : { email: "o@x.com", uid: "u-o" }) }), firestore: () => fsFalso };
adminFalso.firestore.FieldValue = { serverTimestamp: () => Date.now(), increment: (n) => n, arrayUnion: (...x) => x, delete: () => undefined };
const carregar = Module._load;
Module._load = function (pedido) { if (/_firebase-admin$/.test(pedido)) return { admin: adminFalso, app: () => {} }; return carregar.apply(this, arguments); };
gravados["financeiro/_acesso"] = { admins: ["adm@x.com"] };
gravados["pushInscricoes/p1"] = { app: "central", uid: "u-adm", papel: "administrativo" };
const PUSH = require(F("_push.js"));
PUSH.avisar = async (ad, filtro, aviso) => { enviados.push({ filtro, aviso }); return 1; };
global.fetch = async (url, o) => { disparos.push({ url, corpo: JSON.parse(o.body) }); return { ok: true }; };
const FIN = require(F("financeiro.js"));
/* o Team Yoda de mentira: o motor e o central.js leem pelo FIN._lerAcademia; o plano do aluno vai pelo FIN._handlePlanoSalvar */
const academia = { dados: { alunos: [{ id: "a1", nome: "João" }, { id: "a2", nome: "Maria" }], turmas: [{ id: "tL", nome: "Laranja", membros: ["a1"] }], ocorrencias: [], registros: [], professores: [{ uid: "p1", nome: "Ana" }], reservas: [], quadras: [], torneios: [], eventos: [] },
  config: { turmas: { tL: { preco: 400 } }, professores: { "u:p1": { forma: "aula", individual: 70, turma: 50 } } } };
const configGravadas = [], planosSalvos = [];
FIN._lerAcademia = async () => JSON.parse(JSON.stringify(academia));
FIN._gravarConfig = async (org, c) => { configGravadas.push({ org, c }); academia.config = c; return c; };
FIN._handlePlanoSalvar = async (corpo) => { planosSalvos.push(corpo); return { statusCode: 200 }; };
const central = require(F("central.js"));
const VM = require(F("_central-voz-motor.js"));
const chamar = async (quem, corpo) => { const r = await central.handler({ httpMethod: "POST", headers: { authorization: "Bearer " + quem }, body: JSON.stringify(corpo) }); return { st: r.statusCode, d: JSON.parse(r.body || "{}") }; };

(async () => {
  gravados["central/dono"] = { dados: { agenda: [], tarefas: [{ id: "ta1", titulo: "Relatório do mês", prazo: "2026-12-03", prioridade: "media", negocio: "geral", feita: false }], negocios: {}, revisoes: {}, notas: [] } };
  let r = await chamar("adm", { acao: "vozPedir", texto: "criar tarefa" });
  assert.strictEqual(r.st, 403, "o administrativo não usa a voz");
  r = await chamar("dono", { acao: "vozPedir", texto: "a" });
  assert.strictEqual(r.st, 400);
  r = await chamar("dono", { acao: "vozPedir", texto: "o relatório está feito, a turma laranja passa para 450 e o João paga 600 no individual com 4 aulas" });
  assert.strictEqual(r.st, 200, JSON.stringify(r.d)); assert.strictEqual(r.d.pedido.estado, "gerando");
  const id = r.d.pedido.id;
  assert(disparos.length === 1 && disparos[0].corpo.id === id && /central-agentes-background/.test(disparos[0].url), "dispara o segundo plano");
  r = await chamar("dono", { acao: "vozConfirmar", id, escolhidas: ["a1"] });
  assert.strictEqual(r.st, 409, "não confirma enquanto entende");

  /* o segundo plano, com a IA de mentira (vê o pedido e os alunos, porque o pedido é de preço) */
  let visto = "";
  const ia = async (sis, msg) => { visto = msg; return { usage: { input_tokens: 1000, output_tokens: 200 }, texto: JSON.stringify({ resposta: "Vou concluir o relatório, mudar a Laranja e o plano do João.", duvida: "", acoes: [
    A({ tipo: "tarefa_concluir", ref: "ta1" }), A({ tipo: "turma_preco", ref: "tL", valor: 450 }), A({ tipo: "aluno_plano", ref: "a1", modalidade: "individual", valor: 600, aulasMes: 4 }),
    A({ tipo: "prof_pagamento", ref: "u:p1", porAulaIndividual: 75 }), A({ tipo: "tarefa_apagar", ref: "nao-existe" })] }) }; };
  await VM.gerar({ db: fsFalso, agoraMs: Date.parse("2026-12-04T12:10:00Z"), ia }, id);
  assert(/"João"/.test(visto) && /Relatório do mês/.test(visto), "a IA recebeu a agenda e os alunos");
  r = await chamar("dono", { acao: "vozVer", id });
  const p = r.d.pedido;
  assert.strictEqual(p.estado, "pronto"); assert.strictEqual(p.acoes.length, 4); assert(p.ignoradas.length === 1);
  assert(/Vou concluir/.test(p.resposta));
  assert(gravados["central/agentesConfig"].gasto["2026-12"] > 0, "soma no gasto do mês (mesmo teto dos agentes)");
  /* nada mudou ainda */
  assert.strictEqual(gravados["central/dono"].dados.tarefas[0].feita, false); assert.strictEqual(configGravadas.length, 0);

  /* confirma só três: o pagamento da Ana fica de fora */
  const ids = p.acoes.filter((a) => a.tipo !== "prof_pagamento").map((a) => a.id);
  r = await chamar("dono", { acao: "vozConfirmar", id, escolhidas: ids });
  assert.strictEqual(r.st, 200, JSON.stringify(r.d));
  assert.strictEqual(r.d.pedido.estado, "executado");
  assert(ids.every((i) => r.d.pedido.resultados[i] === "ok"), JSON.stringify(r.d.pedido.resultados));
  assert.strictEqual(gravados["central/dono"].dados.tarefas[0].feita, true);
  assert.strictEqual(configGravadas.length, 1); assert.strictEqual(configGravadas[0].c.turmas.tL.preco, 450);
  assert.strictEqual(configGravadas[0].c.professores["u:p1"].individual, 70, "o desmarcado não mudou");
  assert.strictEqual(planosSalvos.length, 1); assert.strictEqual(planosSalvos[0].org, "team-yoda");
  assert.deepStrictEqual(planosSalvos[0].planos.find((x) => x.tipo === "individual"), { id: "ind", tipo: "individual", valor: 600, aulasMes: 4 });
  assert(planosSalvos[0].planos.some((x) => x.tipo === "turma" && x.turmaId === "tL"), "o plano da turma (legado) continua");
  r = await chamar("dono", { acao: "vozConfirmar", id, escolhidas: ids });
  assert.strictEqual(r.st, 409, "não roda duas vezes");

  /* tarefa para o administrativo: ele recebe o aviso */
  r = await chamar("dono", { acao: "vozPedir", texto: "manda o administrativo conferir as reservas de sábado" });
  const id2 = r.d.pedido.id;
  await VM.gerar({ db: fsFalso, agoraMs: Date.now(), ia: async () => ({ usage: {}, texto: JSON.stringify({ resposta: "Vou mandar.", duvida: "", acoes: [A({ tipo: "adm_criar", titulo: "Conferir as reservas de sábado", prioridade: "alta" })] }) }) }, id2);
  r = await chamar("dono", { acao: "vozVer", id: id2 });
  r = await chamar("dono", { acao: "vozConfirmar", id: id2, escolhidas: [r.d.pedido.acoes[0].id] });
  assert.strictEqual(r.st, 200, JSON.stringify(r.d));
  assert.strictEqual(gravados["central/tarefasAdm"].tarefas[0].titulo, "Conferir as reservas de sábado");
  assert(enviados.some((e) => e.filtro.uid === "u-adm" && /alta prioridade/.test(e.aviso.titulo)), "aviso ao administrativo");

  /* sem IA (sem chave): o pedido vira uma tarefa, que ele confirma ou descarta */
  r = await chamar("dono", { acao: "vozPedir", texto: "comprar bolas novas para a escolinha" });
  const id3 = r.d.pedido.id;
  await VM.gerar({ db: fsFalso, agoraMs: Date.now(), ia: null }, id3);
  r = await chamar("dono", { acao: "vozVer", id: id3 });
  assert(r.d.pedido.semIA && r.d.pedido.acoes[0].tipo === "tarefa_criar" && /não está configurada/.test(r.d.pedido.motivoSemIA));
  r = await chamar("dono", { acao: "vozDescartar", id: id3 });
  assert.strictEqual(r.d.pedido.estado, "descartado");
  r = await chamar("dono", { acao: "vozListar" });
  assert.strictEqual(r.d.pedidos.length, 3);
  r = await chamar("dono", { acao: "vozVer", id: "../central/dono" });
  assert.strictEqual(r.st, 400, "id inválido");
  console.log("check-central-voz: ok");
})().catch((e) => { console.error(e); process.exit(1); });
