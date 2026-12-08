/* Implantação pela gestão (8/12/2026): financeiro.js acao "alunoNovo" e o "sem aula marcada" da Cobrança, com um Firebase
   falso. O administrativo e o Richard cadastram; o coordenador não; nome curto, e-mail ruim e professor de fora são recusados;
   nome repetido devolve o que já existe (e "mesmoAssim" cria); o aluno nasce como o Cadastro rápido do app (soCadastro,
   origem "gestao", professor, linkToken com e-mail). Na visão da Cobrança, plano sem horário fixo nem aula futura na Agenda vem
   em semAula (individual pelo aluno, turma pela turma); aula futura ou horário fixo tira; o cadastro da gestão sem plano vem
   com novoNaGestao; a equipe vem para escolher o professor. Rode: node autonomo/tests/check-aluno-gestao.js */
const assert = require("assert"), path = require("path"), Module = require("module");
let alunosTY = [{ id: "a1", nome: "Ana Souza", registros: [] }, { id: "a2", nome: "Bia", registros: [], horarios: [{ dia: 2, hora: "18:00" }] }];
const hoje = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);
const banco = {
  "orgs/team-yoda/dados/mty:turmas:v1": [{ id: "t1", nome: "Sub-12", membros: ["a1"], professorUid: "p1", horarios: [] },
    { id: "t2", nome: "Ana e Bia", dupla: true, membros: ["a1", "a2"], horarios: [] }],
  "orgs/team-yoda/dados/mty:ocorrencias:v1": [{ id: "o1", origemTipo: "turma", origemId: "t2", data: "2999-01-01", status: "agendada" },
    { id: "o2", origemTipo: "individual", origemId: "a1", data: "2000-01-01", status: "realizada" }],
};
const sols = { p1: { status: "aprovada", nome: "Prof Um", email: "p1@x.com" }, p2: { status: "pendente", nome: "Prof Dois" } };
const gravados = {
  "financeiro/team-yoda": { config: { planos: {
    a1: [{ id: "i", tipo: "individual", valor: 400 }, { id: "g", tipo: "turma", turmaId: "t1", valor: 300 }, { id: "d", tipo: "turma", turmaId: "t2", valor: 200 }],
    a2: [{ id: "i2", tipo: "individual", valor: 400 }],
  } } },
  "financeiro/_acesso": { admins: ["adm@x.com"] },
};
const doc = (caminho) => ({
  get: async () => {
    if (caminho.startsWith("financeiro/")) { const v = gravados[caminho]; return { exists: !!v, data: () => v }; }
    const m = /solicitacoes\/(.+)$/.exec(caminho);
    if (m) { const v = sols[m[1]]; return { exists: !!v, data: () => v }; }
    const v = banco[caminho]; return { exists: !!v, data: () => ({ value: JSON.stringify(v) }) };
  },
  set: async (v) => { gravados[caminho] = v; },
  collection: (c) => col(caminho + "/" + c),
});
const col = (caminho) => ({ doc: (d) => doc(caminho + "/" + d), where: () => ({ get: async () => (/solicitacoes$/.test(caminho)
  ? { forEach: (f) => Object.keys(sols).filter((k) => sols[k].status === "aprovada").forEach((k) => f({ id: k, data: () => sols[k] })) } : []) }) });
const adminFalso = {
  apps: [1], app: () => {},
  auth: () => ({ verifyIdToken: async (t) => {
    if (t === "dono") return { email: "Tsukada.Richard@gmail.com", orgId: "team-yoda" };
    if (t === "adm") return { email: "adm@x.com", orgId: "team-yoda" };
    if (t === "coord") return { email: "coord@x.com", orgId: "team-yoda", role: "coordenador" };
    throw new Error("inválido"); } }),
  firestore: () => ({ collection: (c) => col(c) }),
};
const LAfalso = {
  lerAlunos: async () => JSON.parse(JSON.stringify(alunosTY)),
  mudarAlunos: async (db, base, mudar) => { const nova = await mudar(JSON.parse(JSON.stringify(alunosTY))); if (nova) alunosTY = nova; return nova; },
};
const carregar = Module._load;
Module._load = function (pedido) {
  if (/_firebase-admin$/.test(pedido)) return { admin: adminFalso, app: () => {} };
  if (/_lista-alunos$/.test(pedido)) return LAfalso;
  return carregar.apply(this, arguments);
};
const fn = require(path.join(__dirname, "../../netlify/functions/financeiro.js"));
const chamar = (metodo, token, extra) => fn.handler(Object.assign({ httpMethod: metodo, headers: token ? { authorization: "Bearer " + token } : {}, queryStringParameters: {} }, extra)).then((r) => ({ status: r.statusCode, corpo: JSON.parse(r.body) }));
const novo = (token, aluno, extra) => chamar("POST", token, { body: JSON.stringify(Object.assign({ acao: "alunoNovo", org: "team-yoda", aluno }, extra)) });

(async () => {
  assert.strictEqual((await novo("coord", { nome: "Caio" })).status, 403, "coordenador não cadastra por aqui");
  assert.strictEqual((await novo("adm", { nome: "C" })).status, 400, "nome curto");
  assert.strictEqual((await novo("adm", { nome: "Caio", emails: ["sem-arroba"] })).status, 400, "e-mail ruim");
  assert.strictEqual((await novo("adm", { nome: "Caio", professorUid: "p2" })).status, 400, "professor fora da equipe aprovada");
  assert.strictEqual((await chamar("POST", "adm", { body: JSON.stringify({ acao: "alunoNovo", org: "outra", aluno: { nome: "Caio" } }) })).status, 400, "academia desconhecida");
  assert.strictEqual(alunosTY.length, 2, "nada criado nas recusas");

  /* nome repetido (sem acento e sem diferença de maiúsculas) devolve o que existe */
  let r = await novo("adm", { nome: "ana  souza" });
  assert.strictEqual(r.status, 200); assert.deepStrictEqual(r.corpo, { ok: false, repetido: { id: "a1", nome: "Ana Souza" } });
  assert.strictEqual(alunosTY.length, 2);
  r = await novo("adm", { nome: "Ana Souza" }, { mesmoAssim: true });
  assert(r.corpo.ok && alunosTY.length === 3, "mesmoAssim cria outra Ana");

  r = await novo("adm", { nome: "  Caio   Dias ", nascimento: "2014-05-02", telefoneResponsavel: "(11) 98888-7777<x>", nomeResponsavel: "Rita", emails: ["Caio@Mail.com", "caio@mail.com"], professorUid: "p1" });
  assert(r.corpo.ok && r.corpo.aluno.nome === "Caio Dias" && r.corpo.aluno.professorNome === "Prof Um", JSON.stringify(r.corpo));
  const c = alunosTY.find((a) => a.id === r.corpo.aluno.id);
  assert(c.soCadastro === true && c.cadastroConcluido === true && c.origem === "gestao" && c.criadoPor === "administrativo", "marcas do cadastro rápido");
  assert(c.professorUid === "p1" && c.professorNome === "Prof Um" && c.nascimento === "2014-05-02" && c.nomeResponsavel === "Rita");
  assert.strictEqual(c.telefoneResponsavel, "(11) 98888-7777");
  assert.deepStrictEqual(c.emailsAcesso, ["caio@mail.com"]);
  assert(/^[0-9a-f]{48}$/.test(c.linkToken), "link do aluno com e-mail");
  assert(Array.isArray(c.horarios) || c.horarios === undefined, "sem horário");
  r = await novo("dono", { nome: "Duda", nascimento: "2999-01-01" });
  const d = alunosTY.find((a) => a.id === r.corpo.aluno.id);
  assert(d.criadoPor === "richard" && d.nascimento === "" && !d.linkToken && d.professorUid === "", "o Richard também; nascimento no futuro some");

  /* visão da Cobrança */
  const v = await chamar("GET", "adm", { queryStringParameters: { mes: hoje.slice(0, 7), visao: "cobranca" } });
  assert.strictEqual(v.status, 200, JSON.stringify(v.corpo));
  const A = v.corpo.academias.find((x) => x.org === "team-yoda");
  assert.deepStrictEqual(A.equipe, [{ uid: "p1", nome: "Prof Um" }], "equipe para escolher o professor");
  const por = (id) => A.alunos.find((x) => x.id === id);
  /* a1: individual sem horário (a aula individual é do passado) e Sub-12 sem horário; a dupla tem aula futura na Agenda */
  assert.deepStrictEqual(por("a1").semAula.length, 2, JSON.stringify(por("a1").semAula));
  assert(!por("a1").semAula.some((x) => /Ana e Bia/.test(x)), "dupla com aula na Agenda sai");
  assert.deepStrictEqual(por("a2").semAula, [], "horário fixo tira");
  assert(por(c.id).novoNaGestao && !por(c.id).temPlano && por(c.id).semAula.length === 0, "cadastro da gestão sem plano");
  assert(!por("a1").novoNaGestao, "aluno antigo não é marcado");
  console.log("check-aluno-gestao: ok");
})().catch((e) => { console.error(e); process.exit(1); });
