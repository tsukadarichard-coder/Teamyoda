/* Financeiro › pagamento dos professores por hora, fixo + horas extras e auxiliar por hora (3/12/2026, pedido do Richard:
   "cada professor recebe um valor diferenciado por hora aula, outros tem fixo... valor de auxiliar tb que varia"; decisões dele:
   auxiliar por hora, valor muda de turma e individual, professor com fixo mais extra).
   Rode: node tests/check-financeiro-horas.js */
const assert = require("assert"), path = require("path"), fs = require("fs");
const FN = path.join(__dirname, "../../netlify/functions/");
const F = require(FN + "_financeiro-calc.js");

const alunos = [{ id: "a1", nome: "Lia" }, { id: "a2", nome: "Caio" }];
const turmas = [{ id: "t1", nome: "Sub-12", membros: ["a2"] }];
const oc = (id, data, ini, fim, extra) => ({ id, tipo: "regular", data, horaInicio: ini, horaFim: fim, status: "realizada", ...extra });
const ocorrencias = [
  /* Ana: 2 individuais (1h e 1h30) e 1 turma de 1h30; na turma, o Bruno é auxiliar */
  oc("o1", "2026-12-02", "08:00", "09:00", { origemTipo: "individual", origemId: "a1", professorUid: "ana", professorNome: "Ana", presencas: { a1: "presente" } }),
  oc("o2", "2026-12-03", "08:00", "09:30", { origemTipo: "individual", origemId: "a1", professorUid: "ana", professorNome: "Ana", presencas: { a1: "presente" } }),
  oc("o3", "2026-12-04", "17:00", "18:30", { origemTipo: "turma", origemId: "t1", professorUid: "ana", professorNome: "Ana", professorAuxiliarUid: "bruno", professorAuxiliarNome: "Bruno", presencas: { a2: "presente" } }),
  /* reposição de 30 min a mais logo depois da o2 (extensão): é tempo a mais, mas não é outra aula */
  oc("o4", "2026-12-03", "09:30", "10:00", { tipo: "reposicao", origemTipo: "individual", origemId: "a1", professorUid: "ana", professorNome: "Ana", juntoDe: "o2", extensao: true, minutosReposicao: 30, presencas: { a1: "presente" } }),
  /* reposição junto na mesma aula (sem extensão): não conta nem como hora */
  oc("o5", "2026-12-04", "17:00", "18:30", { tipo: "reposicao", origemTipo: "individual", origemId: "a1", professorUid: "ana", professorNome: "Ana", juntoDe: "o3", presencas: { a1: "presente" } }),
  /* cancelada não conta */
  oc("o6", "2026-12-05", "08:00", "09:00", { origemTipo: "individual", origemId: "a1", professorUid: "ana", professorNome: "Ana", status: "cancelada" }),
];
const dados = { alunos, turmas, ocorrencias, professores: [{ uid: "ana", nome: "Ana" }, { uid: "bruno", nome: "Bruno" }] };
const prof = (cfg, quem) => F.calcularMes(dados, { professores: cfg }, "2026-12", "2026-12-31").despesas.professores.lista.find((p) => p.professor === "u:" + (quem || "ana"));

/* aulas e horas */
let p = prof({});
assert.strictEqual(p.aulasIndividuais, 2, "a extensão e a reposição junto não são outra aula"); assert.strictEqual(p.aulasTurma, 1);
assert.strictEqual(p.horasIndividuais, 3, "1h + 1h30 + 30 min da extensão"); assert.strictEqual(p.horasTurma, 1.5);
/* por aula continua igual */
assert.strictEqual(prof({ "u:ana": { forma: "aula", individual: 100, turma: 60 } }).valor, 260);
/* por hora: valor diferente para individual e turma */
p = prof({ "u:ana": { forma: "hora", horaIndividual: 80, horaTurma: 50 } });
assert.strictEqual(p.valor, 3 * 80 + 1.5 * 50); assert.strictEqual(p.forma, "hora");
/* fixo + horas extras: o fixo cobre 2 h; as aulas em ordem enchem o fixo (o1 1h, o2 1h de 1h30) e o resto vai pela hora */
p = prof({ "u:ana": { forma: "fixoExtra", fixo: 1000, fixoHoras: 2, horaIndividual: 80, horaTurma: 50 } });
assert.strictEqual(p.horasExtra, 2.5, "0,5 h da o2 + 0,5 h da extensão + 1,5 h da turma");
assert.strictEqual(p.valorExtra, 0.5 * 80 + 0.5 * 80 + 1.5 * 50); assert.strictEqual(p.valor, 1000 + 155);
p = prof({ "u:ana": { forma: "fixoExtra", fixo: 1000, fixoHoras: 10, horaIndividual: 80, horaTurma: 50 } });
assert.strictEqual(p.valor, 1000, "dentro das horas do fixo, só o fixo"); assert.strictEqual(p.horasExtra, 0);
/* fixo puro segue igual */
assert.strictEqual(prof({ "u:ana": { forma: "fixo", fixo: 1500 } }).valor, 1500);
/* auxiliar por hora: o Bruno foi auxiliar 1h30 na turma; vale em qualquer forma, à parte */
let b = prof({ "u:bruno": { forma: "aula", individual: 100, turma: 60, auxiliarHora: 40 } }, "bruno");
assert.strictEqual(b.horasAuxiliar, 1.5); assert.strictEqual(b.valorAuxiliar, 60); assert.strictEqual(b.valor, 60, "sem aula própria: só a parte de auxiliar");
b = prof({ "u:bruno": { forma: "fixo", fixo: 900, auxiliarHora: 40 } }, "bruno"); assert.strictEqual(b.valor, 960);
assert.strictEqual(prof({}, "bruno").valor, 0, "sem valor de auxiliar, nada");
/* auxiliar que não está na lista de professores aprovados entra pela uid */
const semLista = F.calcularMes({ ...dados, professores: [] }, { professores: { "u:bruno": { forma: "aula", auxiliarHora: 40 } } }, "2026-12", "2026-12-31");
assert.strictEqual(semLista.despesas.professores.lista.find((x) => x.professor === "u:bruno").valor, 60);
/* o pacote do aluno conta as aulas sem a extensão */
const comPlano = F.calcularMes(dados, { planos: { a1: [{ id: "pl1", tipo: "individual", valor: 400 }] } }, "2026-12", "2026-12-31");
assert.strictEqual(comPlano.receitas.pacotes.alunos[0].aulasNoMes, 2);

/* o servidor guarda os campos novos (e recusa forma desconhecida) */
const src = fs.readFileSync(FN + "financeiro.js", "utf8");
assert.ok(/\["aula", "hora", "fixo", "fixoExtra", "pct"\]/.test(src) && /horaIndividual: n\(v\.horaIndividual\)/.test(src) && /auxiliarHora: n\(v\.auxiliarHora\)/.test(src) && /fixoHoras:/.test(src));
/* a tela de Preços tem os campos */
const html = fs.readFileSync(path.join(__dirname, "../../mty/index.html"), "utf8");
assert.ok(/fixoExtra: "Fixo \+ horas extras"/.test(html) && /data-prof-aux/.test(html) && /data-prof-hora-ind/.test(html) && /data-prof-fixo-horas/.test(html));
console.log("check-financeiro-horas: ok");
