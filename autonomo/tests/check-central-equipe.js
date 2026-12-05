/* Equipe da Central (5/12/2026, "Faça como for melhor p minha saúde mental... o head trainer fica com o Davi"): regras puras
   (_central-equipe.js), o Head Trainer escolhido pelo Richard entra na Central com a conta do app (papel "head") e vê só a rotina, os
   agentes de aula, os chamados e o combinado; os chamados vão para ele e ele encaminha ao Richard; a pausa cala os avisos do Richard e
   para o Resumo da manhã; sem Head Trainer, tudo volta para o Richard.
   Rode: node autonomo/tests/check-central-equipe.js */
const path = require("path"), assert = require("assert");
const F = (n) => path.join(__dirname, "../../netlify/functions/" + n);
process.env.PUSH_VAPID_PUBLICA = "BPublicaDeTeste"; process.env.PUSH_VAPID_PRIVADA = "privada"; process.env.URL = "https://teste.local";

const EQ = require(F("_central-equipe.js")), AV = require(F("_central-avisos.js")), AG = require(F("_central-agentes.js"));
const HOJE = AV.sp(Date.now()).data;

/* ── regras puras ── */
const vazio = EQ.limpar(null, HOJE);
assert.strictEqual(vazio.head, null); assert.strictEqual(vazio.pausa, null); assert(vazio.combinados.length >= 8, "combinado de partida");
assert(vazio.combinados.some((c) => c.quem === "richard") && vazio.combinados.some((c) => c.quem === "administrativo") && vazio.combinados.some((c) => c.quem === "head"));
const profs = [{ uid: "u-davi", nome: "Davi Lima", email: "Davi@X.com" }, { uid: "u-ana", nome: "Ana", email: "ana@x.com" }, { uid: "u-sem", nome: "Davi Sem", email: "" }];
assert.deepStrictEqual(EQ.sugestaoHead(profs, "davi"), { email: "davi@x.com", nome: "Davi Lima" }, "sugere o único Davi com e-mail");
assert.strictEqual(EQ.sugestaoHead([...profs, { nome: "Davi Outro", email: "d2@x.com" }], "davi"), null, "dois Davis: o Richard escolhe");
assert.throws(() => EQ.validarHead({ email: "fora@x.com" }, profs), /professor aprovado/);
assert.strictEqual(EQ.validarHead({ email: "DAVI@x.com" }, profs).uid, "u-davi");
assert.throws(() => EQ.validarPausa({ ate: "2020-01-01" }, HOJE), /já passou/);
assert.throws(() => EQ.validarPausa({ ate: EQ.somaDias(HOJE, 200) }, HOJE), /180/);
assert.strictEqual(EQ.validarPausa({ ate: EQ.somaDias(HOJE, 7), recado: "  volto  dia 12 " }, HOJE).recado, "volto dia 12");
assert.strictEqual(EQ.limpar({ pausa: { ate: "2020-01-01" } }, HOJE).pausa, null, "pausa vencida sai sozinha");
const comHead = EQ.limpar({ head: { email: "davi@x.com", nome: "Davi Lima", uid: "u-davi" } }, HOJE);
assert.strictEqual(EQ.destinoChamado(comHead, {}), "head"); assert.strictEqual(EQ.destinoChamado(comHead, { encaminhado: true }), "richard");
assert.strictEqual(EQ.destinoChamado(vazio, {}), "richard", "sem Head Trainer, como antes");
assert.strictEqual(EQ.publico(comHead, HOJE, "head").head.email, undefined, "o e-mail do Head Trainer só aparece para o Richard");
assert.strictEqual(EQ.publico(comHead, HOJE, "richard").head.email, "davi@x.com");
assert.strictEqual(EQ.limparCombinados([{ assunto: "x", quem: "hacker" }])[0].quem, "head");
/* pausa nas preferências: cala qualquer aviso até o dia (inclusive) */
const ms = (d, h) => AV.momentoSP(d, h);
const pr = AV.prefsDe({ tipos: {}, silencio: { ativo: false }, pausaAte: "2026-12-10" }, "richard");
assert.strictEqual(pr.pausaAte, "2026-12-10");
assert(AV.emSilencio(pr, ms("2026-12-10", "12:00")) && !AV.emSilencio(pr, ms("2026-12-11", "12:00")));
assert.deepStrictEqual(AV.tiposDoPapel("head"), ["blocos", "agentes", "chamados"]);
assert.deepStrictEqual(Object.keys(AG.AGENTES).filter((k) => AG.paraDe(k) === "head"), ["painelSegunda", "conversas", "presenca", "mensagemCiclo"]);
assert(AG.podeMexer("head", "conversas") && !AG.podeMexer("head", "resumoManha") && !AG.podeMexer("head", "resumoAdm") && AG.podeMexer("richard", "conversas"));
assert.deepStrictEqual(AG.contexto("conversas", { hoje: HOJE, headTrainer: "Davi Lima", professores: ["Davi Lima", "Ana"] }).professores.map((p) => p.nome), ["Ana"], "o Davi não conversa com ele mesmo");

/* ── servidor com Firestore falso ── */
const Module = require("module"), gravados = {}, enviados = [];
const doc = (c) => ({ get: async () => ({ exists: !!gravados[c], id: c.split("/").pop(), data: () => JSON.parse(JSON.stringify(gravados[c])) }), set: async (x) => { gravados[c] = JSON.parse(JSON.stringify(x)); },
  create: async (x) => { if (gravados[c]) throw new Error("existe"); gravados[c] = JSON.parse(JSON.stringify(x)); },
  update: async (x) => { gravados[c] = { ...gravados[c], ...x }; }, delete: async () => { delete gravados[c]; } });
const consulta = (c) => { const f = []; let ord = null, lim = 1e9; const q = { where: (k, op, x) => { f.push([k, x]); return q; }, orderBy: (k, d) => { ord = [k, d]; return q; }, limit: (n) => { lim = n; return q; },
  get: async () => { let l = Object.keys(gravados).filter((k) => k.startsWith(c + "/") && k.split("/").length === c.split("/").length + 1).map((k) => ({ id: k.slice(c.length + 1), data: () => gravados[k] })).filter((d) => f.every(([k, x]) => d.data()[k] === x));
    if (ord) l.sort((a, b) => String(a.data()[ord[0]]).localeCompare(String(b.data()[ord[0]])) * (ord[1] === "desc" ? -1 : 1)); l = l.slice(0, lim); return { forEach: (fn) => l.forEach(fn), docs: l, empty: !l.length }; } }; return q; };
const col = (c) => ({ doc: (d) => ({ ...doc(c + "/" + d), collection: (s) => col(c + "/" + d + "/" + s) }), where: (k, op, x) => consulta(c).where(k, op, x), orderBy: (k, d) => consulta(c).orderBy(k, d), limit: (n) => consulta(c).limit(n), get: () => consulta(c).get() });
const fsFalso = { collection: (c) => col(c), runTransaction: async (fn) => fn({ get: (ref) => ref.get(), update: (ref, x) => ref.update(x), set: (ref, x) => ref.set(x), create: (ref, x) => ref.create(x) }) };
const contas = { dono: { email: "tsukada.richard" + "@gmail.com", uid: "u-ric" }, adm: { email: "adm@x.com", uid: "u-adm" },
  davi: { email: "davi@x.com", uid: "u-davi", orgId: "team-yoda", role: "treinador", name: "Davi Lima" }, ana: { email: "ana@x.com", uid: "u-ana", orgId: "team-yoda", role: "treinador", name: "Ana" } };
const adminFalso = { auth: () => ({ verifyIdToken: async (t) => { if (!contas[t]) throw new Error("token"); return contas[t]; } }), firestore: () => fsFalso };
adminFalso.firestore.FieldValue = { serverTimestamp: () => Date.now(), increment: (n) => n, arrayUnion: (...x) => x, delete: () => undefined };
const carregar = Module._load;
Module._load = function (pedido) { if (/_firebase-admin$/.test(pedido)) return { admin: adminFalso, app: () => {} }; return carregar.apply(this, arguments); };
gravados["financeiro/_acesso"] = { admins: ["adm@x.com"] };
gravados["orgs/team-yoda/solicitacoes/u-davi"] = { status: "aprovada", email: "davi@x.com", nome: "Davi Lima" };
gravados["orgs/team-yoda/solicitacoes/u-ana"] = { status: "aprovada", email: "ana@x.com", nome: "Ana" };
gravados["pushInscricoes/p1"] = { app: "central", uid: "u-ric", papel: "richard" };
gravados["pushInscricoes/p2"] = { app: "central", uid: "u-adm", papel: "administrativo" };
gravados["pushInscricoes/p3"] = { app: "central", uid: "u-davi", papel: "head" };
gravados["pushInscricoes/p4"] = { app: "central", uid: "u-velho", papel: "head" }; // aparelho de quem já não é o Head Trainer
const PUSH = require(F("_push.js"));
PUSH.avisar = async (ad, filtro, aviso) => { enviados.push({ filtro, aviso }); return 1; };
const central = require(F("central.js")), ajuda = require(F("ajuda-treinador.js")), M = require(F("_central-agentes-motor.js")), AGEND = require(F("central-agentes.js"));
const chamar = async (fn, quem, corpo, metodo) => { const r = await fn.handler({ httpMethod: metodo || "POST", headers: { authorization: "Bearer " + quem }, body: corpo ? JSON.stringify(corpo) : undefined }); return { st: r.statusCode, d: JSON.parse(r.body || "{}") }; };
const uidsAvisados = () => enviados.map((e) => e.filtro.uid);

(async () => {
  /* antes de escolher: o Davi não entra; o administrativo não escolhe */
  let r = await chamar(central, "davi", null, "GET"); assert.strictEqual(r.st, 403, "professor comum não entra");
  r = await chamar(central, "adm", { acao: "equipeVer" }); assert.strictEqual(r.st, 403);
  /* sem Head Trainer, o chamado vai para o Richard */
  r = await chamar(ajuda, "ana", { acao: "chamadoCriar", texto: "Não acho a turma", contexto: { tela: "turmas" } }); assert.strictEqual(r.st, 200, JSON.stringify(r.d));
  assert.deepStrictEqual(uidsAvisados(), ["u-ric"], "sem Head Trainer: Richard"); enviados.length = 0;

  /* o Richard vê a sugestão e confirma o Davi */
  r = await chamar(central, "dono", { acao: "equipeVer" });
  assert.strictEqual(r.st, 200); assert.deepStrictEqual(r.d.sugestao, { email: "davi@x.com", nome: "Davi Lima" }); assert.strictEqual(r.d.professores.length, 2);
  r = await chamar(central, "dono", { acao: "equipeHead", email: "fora@x.com" }); assert.strictEqual(r.st, 400, "só professor aprovado");
  r = await chamar(central, "dono", { acao: "equipeHead", email: "davi@x.com" }); assert.strictEqual(r.st, 200);
  assert.strictEqual(r.d.equipe.head.nome, "Davi Lima"); assert.strictEqual(gravados["central/equipe"].head.uid, "u-davi");

  /* o Davi entra como Head Trainer: rotina, agentes dele, chamados e combinado; nada de agenda, negócios, financeiro ou Implantação */
  r = await chamar(central, "davi", null, "GET"); assert.strictEqual(r.st, 200, JSON.stringify(r.d));
  assert.strictEqual(r.d.papel, "head"); assert(r.d.rotina && r.d.equipe.combinados.length);
  assert.deepStrictEqual(r.d.agentesDef.map((x) => x.id), ["painelSegunda", "conversas", "presenca", "mensagemCiclo"]);
  ["dados", "auto", "implantacao", "rotinaAdm", "tarefasAdm"].forEach((k) => assert(!(k in r.d), "o Head Trainer não recebe " + k));
  assert.strictEqual(r.d.equipe.head.email, undefined);
  assert.deepStrictEqual(r.d.tipos.map((t) => t.id), ["blocos", "agentes", "chamados"]);
  r = await chamar(central, "davi", { acao: "quemSou" }); assert.deepStrictEqual(r.d, { papel: "head", nome: "Davi Lima" });
  r = await chamar(central, "ana", { acao: "quemSou" }); assert.strictEqual(r.st, 403, "a Ana não é da Central");
  r = await chamar(central, "davi", { acao: "rotinaVer" }); assert.strictEqual(r.st, 200, "a rotina é dele");
  r = await chamar(central, "davi", { acao: "rotinaModo", modo: "viagem" }); assert.strictEqual(r.st, 200);
  for (const corpo of [{ acao: "agentesConfig", tetoUSD: 100 }, { acao: "caixaEntrada", texto: "algo" }, { acao: "implantacaoSalvar", tarefas: [] }, { acao: "equipeHead", email: "ana@x.com" },
    { acao: "equipePausa", ate: EQ.somaDias(HOJE, 3) }, { acao: "agenteGerar", agente: "resumoManha" }, { acao: "tarefaAdmCriar", tarefa: { titulo: "x" } }, { acao: "tarefasAdmVer" }, { acao: "admVer" }, { acao: "vozPedir", texto: "x" }]) {
    r = await chamar(central, "davi", corpo); assert([400, 403].includes(r.st), corpo.acao + " → " + r.st);
  }
  r = await chamar(central, "davi", { dados: {} }); assert.strictEqual(r.st, 403, "não grava a agenda do Richard");

  /* chamados: vão para o Davi (só o aparelho dele), ele responde com o nome dele e encaminha ao Richard */
  r = await chamar(ajuda, "ana", { acao: "chamadoCriar", texto: "O app não salva a presença", contexto: { tela: "aulas-hoje" } }); const idC = r.d.chamado.id;
  assert.deepStrictEqual(uidsAvisados(), ["u-davi"], "o chamado vai só para o Davi"); enviados.length = 0;
  r = await chamar(central, "davi", { acao: "chamadosVer" }); assert(r.d.chamados.some((c) => c.id === idC));
  r = await chamar(central, "davi", { acao: "chamadoResponder", id: idC, texto: "Vou ver com o Richard" });
  assert.strictEqual(r.d.chamado.respostas.slice(-1)[0].por, "Davi Lima"); assert(/Davi Lima respondeu/.test(enviados[0].aviso.titulo)); enviados.length = 0;
  r = await chamar(central, "dono", { acao: "chamadoEncaminhar", id: idC }); assert.strictEqual(r.st, 403, "só o Head Trainer encaminha");
  r = await chamar(central, "davi", { acao: "chamadoEncaminhar", id: idC, nota: "Parece erro: não salva" }); assert.strictEqual(r.st, 200);
  assert(r.d.chamado.encaminhado && r.d.chamado.notaEncaminhar === "Parece erro: não salva" && r.d.chamado.status === "aberto");
  assert.deepStrictEqual(uidsAvisados(), ["u-ric"], "o encaminhado avisa o Richard"); enviados.length = 0;
  r = await chamar(central, "davi", { acao: "chamadoEncaminhar", id: idC }); assert.strictEqual(r.st, 400, "uma vez só");
  r = await chamar(ajuda, "ana", { acao: "chamadoComentar", id: idC, texto: "Ainda não salva" });
  assert.deepStrictEqual(uidsAvisados(), ["u-ric"], "a resposta do professor num encaminhado vai ao Richard"); enviados.length = 0;
  r = await chamar(central, "dono", null, "GET"); assert.strictEqual(r.d.chamadosAbertos, 1, "o Richard conta só os encaminhados"); assert.strictEqual(r.d.equipe.head.email, "davi@x.com");
  r = await chamar(central, "dono", { acao: "chamadoResponder", id: idC, texto: "Corrigido", status: "resolvido" }); assert.strictEqual(r.d.chamado.respostas.slice(-1)[0].por, "Richard");
  enviados.length = 0;

  /* agentes de aula: o aviso vai para o Davi; o Richard não recebe; o Davi lista só os dele */
  const ctxM = { db: fsFalso, agoraMs: Date.now(), enviar: (filtro, aviso) => { enviados.push({ filtro, aviso }); return 1; } };
  await M.avisarPapel(ctxM, "head", { titulo: "Agente: Painel de segunda" });
  assert.deepStrictEqual(uidsAvisados(), ["u-davi"], "só o aparelho do Head Trainer de agora"); enviados.length = 0;
  gravados["centralAgentes/conversas-x"] = { agente: "conversas", para: "head", estado: "novo", criadoEm: "2026-12-05T10:00:00Z", periodo: HOJE };
  gravados["centralAgentes/resumoManha-x"] = { agente: "resumoManha", para: "richard", estado: "novo", criadoEm: "2026-12-05T10:00:00Z", periodo: HOJE };
  r = await chamar(central, "davi", { acao: "agentesListar" }); assert.deepStrictEqual(r.d.agentes.map((x) => x.id), ["conversas-x"]);
  r = await chamar(central, "davi", { acao: "agenteItem", id: "conversas-x", op: "aprovar" }); assert.strictEqual(r.d.item.estado, "aprovado");
  r = await chamar(central, "davi", { acao: "agenteItem", id: "resumoManha-x", op: "aprovar" }); assert.strictEqual(r.st, 403, "o do Richard não");

  /* pausa: o Richard sai até daqui a 7 dias; nenhum aviso chega para ele, o Resumo da manhã não roda, a equipe vê a faixa */
  const ate = EQ.somaDias(HOJE, 7);
  r = await chamar(central, "dono", { acao: "equipePausa", ate, recado: "Volto descansado" }); assert.strictEqual(r.st, 200);
  assert.strictEqual(gravados["centralAvisos/u-ric"].pausaAte, ate, "a pausa vai para as preferências do Richard");
  r = await chamar(central, "dono", { acao: "avisosSalvar", prefs: { tipos: { chamados: true }, silencio: { ativo: false } } });
  assert.strictEqual(gravados["centralAvisos/u-ric"].pausaAte, ate, "salvar os avisos não apaga a pausa");
  await M.avisarPapel(ctxM, "richard", { titulo: "qualquer" });
  r = await chamar(ajuda, "ana", { acao: "chamadoCriar", texto: "Outra coisa", contexto: {} });
  await chamar(central, "davi", { acao: "chamadoEncaminhar", id: r.d.chamado.id });
  assert(!uidsAvisados().includes("u-ric"), "em pausa o Richard não recebe nada: " + uidsAvisados()); enviados.length = 0;
  r = await chamar(central, "davi", null, "GET"); assert.deepStrictEqual(r.d.equipe.pausa, { ate, recado: "Volto descansado" });
  r = await chamar(central, "adm", null, "GET"); assert.strictEqual(r.d.equipe.pausa.ate, ate); assert.strictEqual(r.d.equipe.head.nome, "Davi Lima");
  /* o agendador: segunda às 7h, com pausa, o Resumo da manhã não é criado; os de aula e os do administrativo seguem */
  const segunda = (() => { let d = HOJE; while (new Date(d + "T12:00:00Z").getUTCDay() !== 1) d = EQ.somaDias(d, 1); return d; })();
  const criados = await AGEND._rodar({ db: fsFalso, agoraMs: AV.momentoSP(segunda, "07:03"), fetch: async () => ({ ok: true }) });
  assert(!criados.criados.some((id) => /^resumoManha/.test(id)) && criados.criados.some((id) => /^painelSegunda/.test(id)) && criados.criados.some((id) => /^reposicoes/.test(id)), JSON.stringify(criados));
  r = await chamar(central, "dono", { acao: "equipePausaFim" }); assert.strictEqual(r.d.equipe.pausa, null);
  assert(!("pausaAte" in gravados["centralAvisos/u-ric"]), "fim da pausa limpa as preferências");

  /* trocar o combinado e tirar o Head Trainer: tudo volta para o Richard e o Davi sai da Central */
  r = await chamar(central, "dono", { acao: "equipeCombinados", combinados: [{ assunto: "Tudo de aula", quem: "head" }] }); assert.strictEqual(r.d.equipe.combinados.length, 1);
  r = await chamar(central, "dono", { acao: "equipeHead", email: "" }); assert.strictEqual(r.d.equipe.head, null);
  r = await chamar(central, "davi", null, "GET"); assert.strictEqual(r.st, 403);
  r = await chamar(ajuda, "ana", { acao: "chamadoCriar", texto: "Mais uma", contexto: {} }); assert.deepStrictEqual(uidsAvisados(), ["u-ric"]);
  console.log("check-central-equipe: ok");
})().catch((e) => { console.error(e); process.exit(1); });
