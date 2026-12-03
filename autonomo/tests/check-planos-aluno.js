/* Plano do aluno (1/12/2026, pedido do Richard: "se na ficha dele entrar, tem que aparecer quais aulas ele faz e como é o
   sistema de cobrança... na aula individual é tanto, você tem tantos créditos, tá pago, não tá pago... Nas suas aulas em grupo
   é tanto, nas suas aulas em dupla"). Confere o módulo puro (mty/planos-aluno.js = netlify/functions/_planos-aluno.js), o legado
   (preço da turma, desconto e pacote com as chaves antigas), a cobrança do mês a partir dos planos e os créditos por modalidade.
   Rode: node autonomo/tests/check-planos-aluno.js */
const fs = require("fs"), path = require("path"), assert = require("assert");
const raiz = path.join(__dirname, "..", "..");
assert.strictEqual(fs.readFileSync(path.join(raiz, "mty/planos-aluno.js"), "utf8"), fs.readFileSync(path.join(raiz, "netlify/functions/_planos-aluno.js"), "utf8"), "as duas cópias de planos-aluno são iguais");
const P = require(path.join(raiz, "netlify/functions/_planos-aluno.js"));
const FC = require(path.join(raiz, "netlify/functions/_financeiro-calc.js"));
const Q = require(path.join(raiz, "mty/aulas-mes.js"));

const turmas = [
  { id: "t1", nome: "Turma Laranja", membros: ["a1", "a2"], professorUid: "p1", horarios: [{ dia: 1, hora: "17:00" }] },
  { id: "t2", nome: "Ana e Bia", dupla: true, membros: ["a1", "a3"], professorUid: "p2", horarios: [{ dia: 5, hora: "18:00" }] },
];
const alunos = [
  { id: "a1", nome: "Ana", professorUid: "p1", horarios: [{ dia: 3, hora: "16:00" }] },
  { id: "a2", nome: "Caio" },
  { id: "a3", nome: "Bia" },
];

/* rótulos e limpeza */
assert.strictEqual(P.rotuloPlano({ tipo: "individual" }, turmas), "Aulas individuais");
assert.strictEqual(P.rotuloPlano({ tipo: "turma", turmaId: "t1" }, turmas), "Grupo · Turma Laranja");
assert.strictEqual(P.rotuloPlano({ tipo: "turma", turmaId: "t2" }, turmas), "Dupla · Ana e Bia");
assert.strictEqual(P.modalidade({ tipo: "turma", turmaId: "t2" }, turmas), "dupla");
const limpos = P.limparPlanos([
  { id: "x1", tipo: "individual", valor: "450.555", aulasMes: "3", desde: "2026-12", obs: "pacote" },
  { id: "x2", tipo: "individual", valor: 10 }, /* segunda individual: fora */
  { id: "x3", tipo: "turma", turmaId: "t1", valor: -5, aulasMes: 99 },
  { id: "x4", tipo: "turma" }, { id: "bad id!", tipo: "individual" }, null,
]);
assert.deepStrictEqual(limpos, [
  { id: "x1", tipo: "individual", valor: 450.56, aulasMes: 3, desde: "2026-12", obs: "pacote" },
  { id: "x3", tipo: "turma", turmaId: "t1", valor: 0 },
]);
assert.deepStrictEqual(P.semValores(limpos), [{ id: "x1", tipo: "individual", aulasMes: 3, desde: "2026-12" }, { id: "x3", tipo: "turma", turmaId: "t1" }]);

/* legado: preço da turma com desconto e pacote, com as chaves de antes */
const configLegado = { turmas: { t1: { preco: 400 }, t2: { preco: 300 } }, descontos: { "t1:a1": { tipo: "pct", valor: 10 } }, pacotes: { a1: { preco: 500 } } };
let ef = P.planosEfetivos(configLegado, alunos, turmas);
assert.deepStrictEqual(ef.a1.map((p) => [p.chave, p.valor]), [["m:t1:a1", 360], ["m:t2:a1", 300], ["p:a1", 500]]);
assert.deepStrictEqual(ef.a2.map((p) => p.chave), ["m:t1:a2"]);

const dados = { alunos, turmas, ocorrencias: [] };
let r = FC.calcularMes(dados, { ...configLegado, meses: { "2026-12": { recebidos: { "m:t1:a1": true } } } }, "2026-12", "2026-12-05");
assert.strictEqual(r.receitas.mensalidades.total, 360 + 400 + 300 + 300);
assert.strictEqual(r.receitas.pacotes.total, 500);
const linhaA1 = r.receitas.mensalidades.turmas.find((t) => t.id === "t1").alunos.find((l) => l.alunoId === "a1");
assert.deepStrictEqual([linhaA1.chave, linhaA1.bruto, linhaA1.desconto, linhaA1.valor, linhaA1.recebido, linhaA1.rotulo], ["m:t1:a1", 400, 40, 360, true, "Grupo · Turma Laranja"]);
assert.strictEqual(r.receitas.mensalidades.turmas.find((t) => t.id === "t2").alunos[0].rotulo, "Dupla · Ana e Bia");

/* plano do aluno: vale no lugar do legado dele (só dele); os outros alunos seguem iguais */
const config = { ...configLegado, planos: { a1: [
  { id: "ind", tipo: "individual", valor: 450, aulasMes: 3 },
  { id: "g1", tipo: "turma", turmaId: "t1", valor: 250, aulasMes: 4 },
  { id: "d1", tipo: "turma", turmaId: "t2", valor: 200, desde: "2027-01" },
] }, meses: { "2026-12": { recebidos: { "pl:a1:ind": true } } } };
ef = P.planosEfetivos(config, alunos, turmas);
assert.deepStrictEqual(ef.a1.map((p) => p.chave), ["pl:a1:ind", "pl:a1:g1", "pl:a1:d1"]);
r = FC.calcularMes(dados, config, "2026-12", "2026-12-05");
const t1 = r.receitas.mensalidades.turmas.find((t) => t.id === "t1"), t2 = r.receitas.mensalidades.turmas.find((t) => t.id === "t2");
assert.deepStrictEqual(t1.alunos.map((l) => [l.chave, l.valor]), [["pl:a1:g1", 250], ["m:t1:a2", 400]], "ordem dos membros e o plano no lugar do preço");
assert.deepStrictEqual(t2.alunos.map((l) => [l.chave, l.valor]), [["m:t2:a3", 300]], "a dupla da Ana só começa em janeiro");
assert.deepStrictEqual(r.receitas.pacotes.alunos.map((l) => [l.chave, l.valor, l.recebido, l.rotulo]), [["pl:a1:ind", 450, true, "Aulas individuais"]]);
r = FC.calcularMes(dados, config, "2027-01", "2027-01-05");
assert.ok(r.receitas.mensalidades.turmas.find((t) => t.id === "t2").alunos.some((l) => l.chave === "pl:a1:d1"));
/* turma com alunos e sem preço nem plano entra em "sem preço" */
r = FC.calcularMes(dados, { planos: config.planos }, "2026-12", "2026-12-05");
assert.deepStrictEqual(r.receitas.mensalidades.semPreco.map((t) => t.id), ["t2"]);

/* planos para editar: os do legado sem as chaves; o explícito como está */
assert.deepStrictEqual(P.planosParaEditar(configLegado, alunos[1], turmas), [{ id: "t-t1", tipo: "turma", turmaId: "t1", valor: 400 }]);
assert.deepStrictEqual(P.planosParaEditar(config, alunos[0], turmas).map((p) => p.id), ["ind", "g1", "d1"]);

/* créditos por modalidade: o individual e o grupo contam separados, e um não paga o outro */
Q.definirMarco("");
const comPlanos = { ...alunos[0], planosAulas: P.semValores(config.planos.a1) };
const alunos2 = [comPlanos, alunos[1], alunos[2]];
/* dez/2026: quartas (individual) 2, 9, 16, 23, 30; segundas (turma) 7, 14, 21, 28 */
const ind = (data, pres) => ({ id: "i" + data, origemTipo: "individual", origemId: "a1", tipo: "regular", data, horaInicio: "16:00", horaFim: "17:00", status: "realizada", presencas: { a1: pres } });
const tur = (data, pres) => ({ id: "t" + data, origemTipo: "turma", origemId: "t1", tipo: "regular", data, horaInicio: "17:00", horaFim: "18:00", status: "realizada", presencas: { a1: pres, a2: "presente" } });
const ocs = ["2026-12-02", "2026-12-09", "2026-12-16", "2026-12-23", "2026-12-30"].map((d) => ind(d, "presente"))
  .concat([tur("2026-12-07", "presente"), tur("2026-12-14", "falta"), tur("2026-12-21", "falta"), tur("2026-12-28", "presente")]);
const s = Q.saldoDeAulas({ alunos: alunos2, turmas, ocorrencias: ocs, hoje: "2026-12-31", alunoId: "a1" });
assert.strictEqual(s.tipo, "planos");
const porTipo = (t) => s.porPlano.find((p) => p.tipo === t);
assert.deepStrictEqual([porTipo("individual").feitas, porTipo("individual").credito, porTipo("individual").aRepor], [5, 2, 0]);
assert.deepStrictEqual([porTipo("turma").feitas, porTipo("turma").credito, porTipo("turma").aRepor], [2, 0, 2]);
assert.deepStrictEqual([s.credito, s.aRepor], [2, 2], "crédito do individual não paga a falta do grupo");
assert.ok(!s.porPlano.some((p) => p.turmaId === "t2"), "a dupla sem aulas por mês não tem conta de crédito");
assert.ok(/Individual \(3\/mês\): 2 aulas \(2h\) de crédito · Turma Turma Laranja \(4\/mês\): 2 aulas \(2h\) para repor/.test(Q.textoSaldo(s, turmas)), Q.textoSaldo(s, turmas));
const pend = Q.pendentesDeReposicao({ alunos: alunos2, turmas, ocorrencias: ocs, hoje: "2026-12-31", tipo: "individual", id: "a1" });
assert.deepStrictEqual(pend.map((p) => p.data), ["2026-12-14", "2026-12-21"]);
const fech = Q.fechamento({ alunos: alunos2, turmas, ocorrencias: ocs, mes: "2026-12", hoje: "2026-12-31" });
assert.strictEqual(fech.porAluno.find((l) => l.id === "a1").aRemarcar, 2);

/* reposição de uma falta da turma conta para o plano da turma */
const rep = { id: "r1", origemTipo: "individual", origemId: "a1", tipo: "reposicao", repoeAulaId: "t2026-12-14", data: "2026-12-29", horaInicio: "10:00", horaFim: "11:00", status: "realizada", presencas: { a1: "presente" } };
const s2 = Q.saldoDeAulas({ alunos: alunos2, turmas, ocorrencias: ocs.concat([rep]), hoje: "2026-12-31", alunoId: "a1" });
assert.deepStrictEqual([s2.porPlano.find((p) => p.tipo === "individual").feitas, s2.porPlano.find((p) => p.tipo === "turma").feitas], [5, 3]);

/* sem planosAulas: a regra antiga (aulasPagasMes para todas as aulas) continua */
const antigo = { ...alunos[0], aulasPagasMes: 6, aulasPagasDesde: "2026-12" };
const s3 = Q.saldoDeAulas({ alunos: [antigo, alunos[1]], turmas, ocorrencias: ocs, hoje: "2026-12-31", alunoId: "a1" });
assert.deepStrictEqual([s3.tipo, s3.feitas, s3.credito], ["todas", 7, 1]);

/* aulas do mês no horário do plano (2/12/2026) */
let am = P.aulasDoMes("2026-12", [5], 3);
assert.deepStrictEqual([am.total, am.texto, am.aMais, am.credito], [4, "dezembro tem 4 sextas (4, 11, 18 e 25)", 1, "mensalidade de 3 · se fizer todas, 1 vira crédito"]);
am = P.aulasDoMes("2027-01", [5], 4);
assert.deepStrictEqual([am.total, am.cinco, am.credito], [5, true, "mensalidade de 4 · se fizer todas, 1 vira crédito"]);
assert.strictEqual(P.aulasDoMes("2027-02", [5], 4).credito, "mensalidade de 4 · o mês tem exatamente as 4");
assert.strictEqual(P.aulasDoMes("2026-12", [2, 4]).texto, "dezembro tem 10 aulas: 5 terças e 5 quintas");
assert.strictEqual(P.aulasDoMes("2026-12", []), null, "sem horário fixo, nada a contar");
assert.deepStrictEqual(P.diasDoPlano({ tipo: "individual" }, { id: "a1", horarios: [{ dia: 3 }, { dia: 3 }, { dia: 9 }] }, turmas), [3]);
assert.deepStrictEqual(P.diasDoPlano({ tipo: "turma", turmaId: "t1" }, alunos[0], turmas), [1]);
assert.deepStrictEqual(P.diasDoPlano({ tipo: "todas" }, { ...alunos[0], horarios: [{ dia: 3 }] }, turmas), [1, 3, 5]);
assert.deepStrictEqual(P.OPCOES_AULAS_MES, [3, 4]);
assert.strictEqual(P.somarMes("2026-12", 1), "2027-01");

console.log("check-planos-aluno: ok");
