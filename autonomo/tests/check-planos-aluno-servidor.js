/* Plano do aluno no servidor (1/12/2026): financeiro.js acao "planoSalvar" com um Firebase falso. Dono e administrativo
   gravam; coordenador não; turma desconhecida e lixo saem; o recebido do mês passa do preço da turma para o plano da mesma
   modalidade; a ficha ganha só a parte sem valores (planosAulas); a tabela gravada inteira pelo dono não apaga os planos; a
   visão do administrativo traz o rótulo do plano e os alunos para editar. Rode: node autonomo/tests/check-planos-aluno-servidor.js */
const assert = require("assert"), path = require("path"), Module = require("module");
let alunosTY = [{ id: "a1", nome: "Ana", registros: [] }, { id: "a2", nome: "Bia", registros: [] }];
const banco = {
  "orgs/team-yoda/dados/mty:turmas:v1": [{ id: "t1", nome: "Sub-12", membros: ["a1", "a2"], professorUid: "p1" }, { id: "t2", nome: "Ana e Bia", dupla: true, membros: ["a1", "a2"] }],
};
const gravados = {
  "financeiro/team-yoda": { config: { turmas: { t1: { preco: 400 } }, meses: { "2026-12": { recebidos: { "m:t1:a1": true } } } } },
  "financeiro/_acesso": { admins: ["adm@x.com"] },
};
const doc = (caminho) => ({
  get: async () => {
    if (caminho.startsWith("financeiro/")) { const v = gravados[caminho]; return { exists: !!v, data: () => v }; }
    const v = banco[caminho]; return { exists: !!v, data: () => ({ value: JSON.stringify(v) }) };
  },
  set: async (v) => { gravados[caminho] = v; },
  collection: (c) => col(caminho + "/" + c),
});
const col = (caminho) => ({ doc: (d) => doc(caminho + "/" + d), where: () => ({ get: async () => [] }) });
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
  lerAlunos: async (base) => JSON.parse(JSON.stringify(alunosTY)),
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
const salvar = (token, corpo) => chamar("POST", token, { body: JSON.stringify(Object.assign({ acao: "planoSalvar", org: "team-yoda" }, corpo)) });

(async () => {
  assert.strictEqual((await salvar("coord", { alunoId: "a1", planos: [] })).status, 403, "coordenador não mexe");
  assert.strictEqual((await salvar("adm", { alunoId: "zz", planos: [] })).status, 404);
  assert.strictEqual((await salvar("adm", { alunoId: "a1", planos: "x" })).status, 400);

  /* o administrativo grava o plano da Ana: grupo (no lugar do preço da turma), dupla e individual; a turma desconhecida sai */
  const r = await salvar("adm", { alunoId: "a1", planos: [
    { id: "t-t1", tipo: "turma", turmaId: "t1", valor: 380, aulasMes: 4 },
    { id: "d1", tipo: "turma", turmaId: "t2", valor: 220 },
    { id: "ind", tipo: "individual", valor: 450, aulasMes: 3, obs: "pacote de 3" },
    { id: "x", tipo: "turma", turmaId: "nao-existe", valor: 1 },
  ] });
  assert.strictEqual(r.status, 200, JSON.stringify(r.corpo));
  const cfg = gravados["financeiro/team-yoda"].config;
  assert.deepStrictEqual(cfg.planos.a1.map((p) => p.id), ["t-t1", "d1", "ind"]);
  assert.strictEqual(cfg.turmas.t1.preco, 400, "o preço da turma continua para os outros");
  assert.strictEqual(cfg.meses["2026-12"].recebidos["pl:a1:t-t1"], true, "o recebido do mês passa para o plano do grupo");
  assert.deepStrictEqual(alunosTY[0].planosAulas, [{ id: "t-t1", tipo: "turma", turmaId: "t1", aulasMes: 4 }, { id: "d1", tipo: "turma", turmaId: "t2" }, { id: "ind", tipo: "individual", aulasMes: 3 }], "a ficha só tem a parte sem valores");
  assert(!JSON.stringify(alunosTY).includes("450"), "valor nunca vai para a ficha");

  /* o dono grava a tabela inteira (tela antiga, sem planos): os planos ficam */
  assert.strictEqual((await chamar("POST", "dono", { body: JSON.stringify({ org: "team-yoda", config: { turmas: { t1: { preco: 410 } } } }) })).status, 200);
  assert.strictEqual(gravados["financeiro/team-yoda"].config.planos.a1.length, 3, "planos não somem na gravação da tabela");

  /* visão do administrativo: linha com o rótulo do plano e os alunos para editar */
  const v = await chamar("GET", "adm", { queryStringParameters: { mes: "2026-12" } });
  assert.strictEqual(v.status, 200);
  const ty = v.corpo.academias.find((a) => a.org === "team-yoda");
  const daAna = ty.cobrar.filter((l) => l.alunoId === "a1");
  assert.deepStrictEqual(daAna.map((l) => l.rotulo).sort(), ["Aulas individuais", "Dupla · Ana e Bia", "Grupo · Sub-12"]);
  assert.strictEqual(daAna.find((l) => l.tipo === "individual").valor, 450);
  const bia = ty.alunos.find((a) => a.id === "a2");
  assert.deepStrictEqual(bia.planos, [{ id: "t-t1", tipo: "turma", turmaId: "t1", valor: 410 }], "sem plano: o preço da turma aparece para editar");
  assert.deepStrictEqual(bia.turmas.map((t) => [t.id, t.dupla]), [["t1", false], ["t2", true]]);
  /* o dono vê o mesmo na Financeiro */
  const d = await chamar("GET", "dono", { queryStringParameters: { mes: "2026-12" } });
  assert(d.corpo.academias[0].catalogo.alunosPlanos.some((a) => a.id === "a1" && a.temPlano));

  /* apagar todos os planos: volta ao preço da turma */
  assert.strictEqual((await salvar("dono", { alunoId: "a1", planos: [] })).status, 200);
  assert(!gravados["financeiro/team-yoda"].config.planos.a1);
  assert.deepStrictEqual(alunosTY[0].planosAulas, []);
  console.log("check-planos-aluno-servidor: ok");
})().catch((e) => { console.error(e); process.exit(1); });
