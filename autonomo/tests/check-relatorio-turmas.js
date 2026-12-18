/* Relatório de aulas por turma e o período "Desde 1/12" (18/12/2026): por turma e por aluno, feitas, faltas e o que aconteceu
   com cada aula perdida (reposta, marcada, a repor, sem reposição). Rode: node tests/check-relatorio-turmas.js */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const A = require("../../mty/aulas-mes.js");
A.definirMarco("2026-12-01");
let n = 0;
const oc = (o) => ({ id: "oc" + (++n), origemTipo: "turma", origemId: "t1", tipo: "regular", status: "agendada",
  horaInicio: "17:00", horaFim: "18:00", professorUid: "p1", professorNome: "Paula", presencas: {}, ...o });
const alunos = [
  { id: "a1", nome: "Ana", registros: [], creditosReposicao: [] },
  { id: "a2", nome: "Bia", registros: [], creditosReposicao: [] },
  { id: "a3", nome: "Caio", registros: [], creditosReposicao: [] },
];
const turmas = [
  { id: "t1", nome: "Terça", membros: ["a1", "a2"], professorUid: "p1", professorNome: "Paula" },
  { id: "t2", nome: "Caio e Ana", dupla: true, membros: ["a3", "a1"], professorUid: "p2", professorNome: "Rui" },
];
const d1 = oc({ data: "2026-12-01", status: "realizada", presencas: { a1: "presente", a2: "falta" } });
const d8 = oc({ data: "2026-12-08", status: "realizada", presencas: { a1: "falta", a2: "presente" } });
const d15 = oc({ data: "2026-12-15", status: "cancelada", motivoCancelamento: "Chuva" });
const ocorrencias = [
  oc({ data: "2026-11-24", status: "realizada", presencas: { a1: "falta" } }), // antes do marco: não conta
  d1, d8, d15,
  oc({ data: "2026-12-22" }), // futura
  // Bia repôs a falta do dia 1
  oc({ data: "2026-12-05", origemTipo: "individual", origemId: "a2", tipo: "reposicao", status: "realizada", presencas: { a2: "presente" }, repoeAulaId: d1.id }),
  // Ana marcou a reposição da aula cancelada do dia 15
  oc({ data: "2026-12-20", origemTipo: "individual", origemId: "a1", tipo: "reposicao", status: "agendada", repoeAulaId: d15.id }),
  // dupla: uma aula dada, Caio faltou
  oc({ data: "2026-12-10", origemId: "t2", professorUid: "p2", professorNome: "Rui", status: "realizada", presencas: { a3: "falta", a1: "presente" } }),
];
const hoje = "2026-12-18";
const per = A.periodo("desde", hoje);
assert.deepStrictEqual([per.inicio, per.fim], ["2026-12-01", hoje], "Desde o marco até hoje");
assert.strictEqual(A.navegarPeriodo("desde", hoje, 1), hoje, "o período desde o marco não navega");
const f = A.fechamento({ ocorrencias, alunos, turmas, inicio: per.inicio, fim: per.fim, rotulo: per.rotulo, hoje });

assert.deepStrictEqual(f.porTurma.map((t) => t.nome), ["Caio e Ana", "Terça"], "duas turmas com aula no período");
const t1 = f.porTurma.find((t) => t.id === "t1");
assert.deepStrictEqual([t1.dadas, t1.canceladas, t1.pendentes, t1.presencas, t1.faltas], [2, 1, 0, 2, 2], "Terça: números " + JSON.stringify(t1));
const ana = t1.alunos.find((a) => a.id === "a1"), bia = t1.alunos.find((a) => a.id === "a2");
assert.deepStrictEqual([ana.presencas, ana.faltas, ana.canceladas], [1, 1, 1], "Ana na Terça");
assert.strictEqual(ana.perdidas.find((p) => p.aula.id === d8.id).situacao, "aRepor", "falta do dia 8 da Ana: a repor");
assert.strictEqual(ana.perdidas.find((p) => p.aula.id === d15.id).situacao, "marcada", "cancelada do dia 15 da Ana: reposição marcada");
assert.strictEqual(bia.perdidas.find((p) => p.aula.id === d1.id).situacao, "reposta", "falta do dia 1 da Bia: reposta");
assert.strictEqual(bia.perdidas.find((p) => p.aula.id === d15.id).situacao, "aRepor", "cancelada do dia 15 da Bia: a repor");
assert.deepStrictEqual([ana.aReporAgora, bia.aReporAgora], [1, 1], "a repor agora: Ana só a falta (a cancelada já está marcada), Bia só a cancelada");
assert.deepStrictEqual([t1.repostas, t1.marcadas, t1.aRepor, t1.aReporAgora], [1, 1, 2, 2], "Terça: totais das perdidas");
assert(t1.aulas.every((a) => a.data >= "2026-12-01"), "a aula de antes do marco não entra");
const t2 = f.porTurma.find((t) => t.id === "t2");
assert(t2.dupla && t2.professorNome === "Rui", "dupla com professor");
assert.strictEqual(t2.alunos.find((a) => a.id === "a3").perdidas[0].situacao, "aRepor", "Caio faltou na dupla");
assert(/Terça,Ana,1,1,1,0,1,1,0,1/.test(A.csvTurmas(f)), A.csvTurmas(f));
/* aba Alunos: o "a repor" é o mesmo da lista de Reposições (Ana: a falta do dia 8; Bia: a cancelada do dia 15; Caio: a falta na dupla) */
const pa = (id) => f.porAluno.find((l) => l.id === id).aReporAgora;
assert.deepStrictEqual([pa("a1"), pa("a2"), pa("a3")], [1, 1, 1], "a repor por aluno");
/* aula de antes do marco lançada à mão entra no a repor do aluno */
const alunos2 = alunos.map((a) => (a.id === "a3" ? { ...a, aulasARepor: [{ id: "e1", aulas: 1.5 }] } : a));
const f2 = A.fechamento({ ocorrencias, alunos: alunos2, turmas, inicio: per.inicio, fim: per.fim, hoje });
assert.strictEqual(f2.porAluno.find((l) => l.id === "a3").aReporAgora, 2.5, "Caio: 1 da dupla + 1,5 de antes");

/* o professor só vê as turmas das aulas dele */
const soRui = A.fechamento({ ocorrencias, alunos, turmas, inicio: per.inicio, fim: per.fim, hoje, soProfessor: "p2" });
assert.deepStrictEqual(soRui.porTurma.map((t) => t.id), ["t2"], "professor: só a dupla dele");

/* a tela: aba Turmas, o período desde o marco e o painel vendo a academia toda */
const html = fs.readFileSync(path.join(__dirname, "../../mty/index.html"), "utf8");
assert(html.includes('{ v: "turmas", r: "Turmas" }') && html.includes("data-vista-turmas") && html.includes("data-linha-turma"), "aba Turmas no Relatório");
assert(html.includes('{ v: "desde", r: marcoRel ?'), "período desde o marco");
assert(html.includes("data-resumo-aluno"), "resumo do aluno com feitas, repostas, a repor e crédito");
assert(html.includes("verTudo={PAINEL_GESTAO && (gestaoPainel || headPainel)}"), "no painel a gestão vê a academia toda");
console.log("check-relatorio-turmas: ok");
