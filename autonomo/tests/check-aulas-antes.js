/* Aulas a repor de antes do marco zero (3/12/2026, pedido do Richard: "com essa migração de dados vão vir muitos alunos com aulas a
   serem repostas antes do dia 1º de dezembro. Eu precisaria ter dentro de cada aluno um campo para acrescentar créditos de aula";
   decisões dele: qualquer professor lança, e a planilha de migração também traz o número).
   Confere a conta (QLAulasMes: pendências "ini:", reposição paga, em minutos também, saldo por modalidade, fechamento), a página
   do aluno (ver-aluno › aulasAntesResumo), a planilha (_financeiro-importar: coluna "Aulas a repor"; importar de novo troca, não
   soma) e a tela (ficha › CardAulasAntes: acrescentar e tirar). Rode: node autonomo/tests/check-aulas-antes.js */
const fs = require("fs"), path = require("path"), http = require("http"), assert = require("assert");
const raiz = path.join(__dirname, "..", "..");
assert.strictEqual(fs.readFileSync(path.join(raiz, "mty/aulas-mes.js"), "utf8"), fs.readFileSync(path.join(raiz, "netlify/functions/_aulas-mes.js"), "utf8"));
const Q = require(path.join(raiz, "mty/aulas-mes.js"));
Q.definirMarco("2026-12-01");

/* limpeza: meia em meia, sem id ou zero sai */
assert.deepStrictEqual(Q.limparAulasARepor([{ id: "e1", aulas: 2.4 }, { id: "e2", aulas: 0 }, { aulas: 3 }, { id: "e3", aulas: "1,5" }, { id: "e4", aulas: 500 }]),
  [{ id: "e1", aulas: 2.5 }]);
assert.deepStrictEqual(Q.limparAulasARepor(null), []);

/* 2,5 aulas viram três pendências: 1, 1 e meia */
const ana = { id: "a1", nome: "Ana", registros: [], aulasARepor: [{ id: "e1", aulas: 2.5, obs: "sistema antigo", em: "2026-12-03" }] };
let itens = Q.aulasAntesDoAluno(ana, []);
assert.deepStrictEqual(itens.map((i) => [i.id, i.aulas, i.origemTipo, i.origemId]),
  [["ini:e1:1", 1, "individual", "a1"], ["ini:e1:2", 1, "individual", "a1"], ["ini:e1:3", 0.5, "individual", "a1"]]);

/* sem plano de N aulas: aparecem em Reposições e no a remarcar do mês */
let pend = Q.pendentesDeReposicao({ alunos: [ana], turmas: [], ocorrencias: [], hoje: "2026-12-03", tipo: "individual", id: "a1" });
assert.strictEqual(pend.length, 3);
assert.deepStrictEqual([pend[0].data, pend[0].origem, pend[0].rotulo, pend[0].motivo], ["2026-11-30", "inicial", "aula a repor de antes de 01/12", "sistema antigo"]);
assert.strictEqual(pend[2].rotulo, "meia aula a repor de antes de 01/12");
let f = Q.fechamento({ alunos: [ana], turmas: [], ocorrencias: [], mes: "2026-12", hoje: "2026-12-03" });
let linha = f.porAluno.find((l) => l.id === "a1");
assert.deepStrictEqual([linha && linha.aulasAntes, linha && linha.aRemarcar], [2.5, 2.5], JSON.stringify(linha));

/* uma reposição comum paga a primeira; duas de 30 min pagam a segunda */
const repo = (id, data, repoe, min) => ({ id, origemTipo: "individual", origemId: "a1", tipo: "reposicao", data, horaInicio: "18:00", horaFim: "19:00",
  status: "realizada", presencas: { a1: "presente" }, professorUid: "p1", professorNome: "Leo", repoeAulaId: repoe, ...(min ? { minutosReposicao: min, extensao: true, juntoDe: "x" } : {}) });
let ocs = [repo("r1", "2026-12-02", "ini:e1:1"), repo("r2", "2026-12-02", "ini:e1:2", 30)];
pend = Q.pendentesDeReposicao({ alunos: [ana], turmas: [], ocorrencias: ocs, hoje: "2026-12-03", tipo: "individual", id: "a1", todas: true });
assert(pend.find((p) => p.id === "ini:e1:1").coberta, "reposição paga a aula de antes");
assert.strictEqual(pend.find((p) => p.id === "ini:e1:2").reposto, 0.5, "30 min = meia paga");
ocs = ocs.concat([repo("r3", "2026-12-03", "ini:e1:2", 30)]);
pend = Q.pendentesDeReposicao({ alunos: [ana], turmas: [], ocorrencias: ocs, hoje: "2026-12-03", tipo: "individual", id: "a1" });
assert.deepStrictEqual(pend.map((p) => p.id), ["ini:e1:3"], "sobra só a meia aula");
f = Q.fechamento({ alunos: [ana], turmas: [], ocorrencias: ocs, mes: "2026-12", hoje: "2026-12-03" });
assert.strictEqual(f.porAluno.find((l) => l.id === "a1").aulasAntes, 0.5);
/* "não vai repor" dispensa */
pend = Q.pendentesDeReposicao({ alunos: [{ ...ana, repoDispensadas: ["ini:e1:3"] }], turmas: [], ocorrencias: ocs, hoje: "2026-12-03", tipo: "individual", id: "a1" });
assert.strictEqual(pend.length, 0);

/* com planos de N aulas: entram no saldo da modalidade escolhida (sem escolha: individual) e um plano não paga o outro */
const turmas = [{ id: "t1", nome: "Sub-12", membros: ["b1"], horarios: [] }];
const bia = { id: "b1", nome: "Bia", registros: [], planosAulas: [{ id: "ind", tipo: "individual", aulasMes: 4, desde: "2026-12" }, { id: "g", tipo: "turma", turmaId: "t1", aulasMes: 4, desde: "2026-12" }],
  aulasARepor: [{ id: "x", aulas: 2 }, { id: "y", aulas: 1, planoId: "g" }] };
const biaSem = { ...bia, aulasARepor: [] };
const s0 = Q.saldoDeAulas({ alunos: [biaSem], turmas, ocorrencias: [], hoje: "2026-12-03", alunoId: "b1" });
let s = Q.saldoDeAulas({ alunos: [bia], turmas, ocorrencias: [], hoje: "2026-12-03", alunoId: "b1" });
const pl = (x, t) => x.porPlano.find((p) => p.tipo === t);
assert.deepStrictEqual([pl(s, "individual").inicial, pl(s, "individual").aRepor - pl(s0, "individual").aRepor, pl(s, "turma").inicial, pl(s, "turma").aRepor - pl(s0, "turma").aRepor, s.inicial, s.aRepor - s0.aRepor],
  [2, 2, 1, 1, 3, 3]);
assert.strictEqual(Q.aulasAntesDoAluno(bia, []).find((i) => i.entradaId === "y").origemTipo, "turma", "a da turma é da turma");
/* a reposição da aula de antes da turma conta para o plano da turma */
const repT = { id: "rt", origemTipo: "individual", origemId: "b1", tipo: "reposicao", data: "2026-12-02", horaInicio: "18:00", horaFim: "19:00", status: "realizada", presencas: { b1: "presente" }, repoeAulaId: "ini:y:1" };
s = Q.saldoDeAulas({ alunos: [bia], turmas, ocorrencias: [repT], hoje: "2026-12-03", alunoId: "b1" });
assert.deepStrictEqual([s.porPlano.find((p) => p.tipo === "turma").feitasNoMes, s.porPlano.find((p) => p.tipo === "individual").feitasNoMes], [1, 0]);
pend = Q.pendentesDeReposicao({ alunos: [bia], turmas, ocorrencias: [repT], hoje: "2026-12-03", tipo: "individual", id: "b1" });
assert.deepStrictEqual(pend.map((p) => p.id).sort(), ["ini:x:1", "ini:x:2"]);

/* ── página do aluno ── */
const modAdmin = path.join(raiz, "netlify/functions/_firebase-admin.js");
require.cache[require.resolve(modAdmin)] = { id: modAdmin, filename: modAdmin, loaded: true, exports: { admin: { firestore: () => ({}) }, app: () => {} } };
const VA = require(path.join(raiz, "netlify/functions/ver-aluno.js")).interno;
assert.strictEqual(VA.aulasAntesResumo({ org: "team-yoda", aluno: { id: "z" }, ocorrencias: [], hoje: "2026-12-03" }), null);
assert.deepStrictEqual(VA.aulasAntesResumo({ org: "team-yoda", aluno: ana, ocorrencias: ocs, hoje: "2026-12-03" }), { total: 2.5, repostas: 2, faltam: 0.5, antesDe: "2026-12-01" });
const pagina = fs.readFileSync(path.join(raiz, "mty/aluno.html"), "utf8");
assert(/function painelAulasAntes\(d\)/.test(pagina) && /painelAulasAntes\(d\)/.test(pagina.replace(/function painelAulasAntes\(d\)/, "")), "a página do aluno mostra as aulas de antes");

/* ── planilha de migração ── */
const IMP = require(path.join(raiz, "netlify/functions/_financeiro-importar.js"));
const abas = { Alunos: [
  { "Nome completo do aluno *": "Ana Souza Lima", "Responsável (nome)": "Carla Souza", "Unidade *": "Team Yoda", "Aulas a repor (antes de 1/12)": 2 }, // exemplo: sai
  { "Nome completo do aluno *": "Caio Lima", "Unidade *": "Team Yoda", "Situação *": "Ativo", "Aulas a repor (antes de 1/12)": "3,5" },
  { "Nome completo do aluno *": "Duda Reis", "Unidade *": "Team Yoda", "Situação *": "Ativo" },
] };
const estado = { "team-yoda": { alunos: [{ id: "c1", nome: "Caio Lima", registros: [], aulasARepor: [{ id: "m1", aulas: 1, obs: "à mão" }] }], turmas: [], professores: [], config: {} },
  "39-ranch": { alunos: [], turmas: [], professores: [], config: {} } };
let n = 0;
let plano = IMP.planejar(IMP.lerPlanilha(abas), estado, { inicio: "2026-12", id: (p) => p + "N" + (++n) });
let caio = plano.estado["team-yoda"].alunos.find((a) => a.nome === "Caio Lima");
assert.deepStrictEqual(caio.aulasARepor.map((e) => [e.aulas, e.origem || "", e.obs]), [[1, "", "à mão"], [3.5, "planilha", "Planilha de migração"]], JSON.stringify(caio.aulasARepor));
assert.strictEqual(plano.relatorio["team-yoda"].aulasARepor, 3.5);
assert(!plano.estado["team-yoda"].alunos.find((a) => a.nome === "Duda Reis").aulasARepor, "sem número, nada lançado");
/* importar de novo com outro número troca o da planilha (o lançado à mão fica) */
const abas2 = { Alunos: [abas.Alunos[0], { ...abas.Alunos[1], "Aulas a repor (antes de 1/12)": 2 }] };
plano = IMP.planejar(IMP.lerPlanilha(abas2), plano.estado, { inicio: "2026-12", id: (p) => p + "N" + (++n) });
caio = plano.estado["team-yoda"].alunos.find((a) => a.nome === "Caio Lima");
assert.deepStrictEqual(caio.aulasARepor.map((e) => e.aulas), [1, 2]);

/* ── tela ── */
const CDN = process.env.CDN_DIR || "/tmp/claude-0/-home-user-Teamyoda/f36f7b1a-5380-5cd8-93be-4b9b8aa1980b/scratchpad/cdn";
if (!fs.existsSync(CDN + "/babel-standalone-7.29.9")) { console.log("check-aulas-antes: ok (tela pulada: sem React/Babel locais)"); process.exit(0); }
const m = { "/r.js": CDN + "/react-18.3.1/package/umd/react.development.js", "/d.js": CDN + "/react-dom-18.3.1/package/umd/react-dom.development.js",
  "/p.js": CDN + "/prop-types-15.8.1/package/prop-types.min.js", "/c.js": CDN + "/recharts-2.15.4/package/umd/Recharts.js", "/b.js": CDN + "/babel-standalone-7.29.9/package/babel.min.js" };
(async () => {
  const { chromium } = require("playwright");
  const b = await chromium.launch({ args: ["--no-sandbox"] });
  const pasta = path.join(raiz, "mty"), html = fs.readFileSync(path.join(pasta, "index.html"), "utf8");
  const ms = [...html.matchAll(/<script type="text\/babel"[^>]*>([\s\S]*?)<\/script>/g)].map((x) => x[1]).join("\n");
  const corte = ms.indexOf('ReactDOM.createRoot(document.getElementById("root")).render(<App />);');
  const al = { id: "a1", nome: "Ana", registros: [], planosAulas: [{ id: "ind", tipo: "individual", aulasMes: 4 }, { id: "g", tipo: "turma", turmaId: "t1", aulasMes: 4 }] };
  const tela = `function T(){ const [a, setA] = React.useState(${JSON.stringify(al)}); window.__al = a; MARCO_ORG_APP = "2026-12-01";
    return <CardAulasAntes aluno={a} turmas={${JSON.stringify(turmas)}} ocorrencias={[]} podeEditar={true} quem="Leo" aoMudar={(patch) => setA({ ...a, ...patch })} />; }`;
  const corpo = `async function listaProfessores(){return [];} async function organizacao(){return "team-yoda";} var db=null, auth=null;
window.mtyAuth={usuario:()=>null,tokenId:async()=>""};\n` + ms.slice(0, corte) + `\n${tela}\nReactDOM.createRoot(document.getElementById("root")).render(<div style={{padding:12}}><T /></div>);`;
  const pag = `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><div id=root></div><script src=/r.js></script><script src=/d.js></script><script src=/p.js></script><script src=/c.js></script><script src=/b.js></script><script src=/aulas-mes.js></script><script src=/planos-aluno.js></script>
<script>window.MTY={evento(){},id:()=>"x",map(){},tokenSeguro(){return ""}};</script><script src=/sync-listas.js></script><script type="text/babel">${corpo}</script>`;
  const srv = http.createServer((q, r) => { const u = q.url.split("?")[0]; if (u === "/") { r.writeHead(200, { "content-type": "text/html; charset=utf-8" }); return r.end(pag); } if (m[u]) { r.writeHead(200, { "content-type": "text/javascript" }); return r.end(fs.readFileSync(m[u])); } const f2 = path.join(pasta, u); if (f2.startsWith(pasta) && fs.existsSync(f2) && fs.statSync(f2).isFile()) { r.writeHead(200, { "content-type": "text/javascript" }); return r.end(fs.readFileSync(f2)); } r.writeHead(404); r.end(); }).listen(0);
  const p = await b.newPage({ viewport: { width: 390, height: 800 } }), erros = [];
  p.on("pageerror", (e) => erros.push(e.message));
  p.on("dialog", (d) => d.accept());
  await p.goto("http://localhost:" + srv.address().port + "/");
  await p.waitForSelector("[data-abrir-aulas-antes]", { timeout: 90000 }).catch(() => { throw new Error("não renderizou: " + erros.join(" | ")); });
  assert(/de antes de 01\/12/.test(await p.innerText("[data-aulas-antes]")));
  await p.click("[data-abrir-aulas-antes]");
  await p.fill("[data-aulas-antes-qtd]", "2,5".replace(",", "."));
  await p.selectOption("[data-aulas-antes] select", "g");
  await p.fill('[data-aulas-antes] input[placeholder^="Observação"]', "vindas do Let's Play");
  await p.click('[data-aulas-antes] button:text-is("Acrescentar")');
  await p.waitForSelector("[data-aulas-antes-resumo]");
  const e = await p.evaluate(() => window.__al.aulasARepor[0]);
  assert.deepStrictEqual([e.aulas, e.planoId, e.obs, e.por, /^\d{4}-\d{2}-\d{2}$/.test(e.em)], [2.5, "g", "vindas do Let's Play", "Leo", true]);
  assert(/2,5 aulas \(2h30\) para repor/.test(await p.innerText("[data-aulas-antes-resumo]")));
  assert(/Grupo · Sub-12/.test(await p.innerText("[data-aulas-antes-item]")));
  await p.click('[data-aulas-antes-item] button:text-is("Tirar")');
  await p.waitForFunction(() => !(window.__al.aulasARepor || []).length);
  assert.deepStrictEqual(erros, []);
  await b.close(); srv.close();
  console.log("check-aulas-antes: ok");
})().catch((e) => { console.error(e); process.exit(1); });
