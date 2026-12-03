/* Reposição em minutos (3/12/2026, pedido do Richard: "o professor adicionar de 30 min a 1 h de reposição em uma aula... uma aula é
   equivalente a uma hora... teria que fazer 2 reposições de 30 minutos para poder matar aquela aula... que isso aparecesse para o aluno").
   Decisões dele: só a reposição conta pelo tempo (aula normal vale 1), lançada na própria aula, saldo em aulas e horas.
   Confere a conta (QLAulasMes: valeAulas, saldo, falta coberta só com 1 aula somada, plano da aula, professor não conta de novo) e a tela
   (CartaoOcorrencia › "+ Reposição a mais": +30/+45/+1 h, falta que repõe, a ocorrência gravada). Rode: node autonomo/tests/check-reposicao-minutos.js */
const fs = require("fs"), path = require("path"), http = require("http"), assert = require("assert");
const raiz = path.join(__dirname, "..", "..");
assert.strictEqual(fs.readFileSync(path.join(raiz, "mty/aulas-mes.js"), "utf8"), fs.readFileSync(path.join(raiz, "netlify/functions/_aulas-mes.js"), "utf8"));
const Q = require(path.join(raiz, "mty/aulas-mes.js"));
Q.definirMarco("");

/* textos */
assert.strictEqual(Q.textoAulas(1.5), "1,5 aulas (1h30)");
assert.strictEqual(Q.textoAulas(0.5), "0,5 aula (30 min)");
assert.strictEqual(Q.textoAulas(1), "1 aula (1h)");
assert.strictEqual(Q.textoAulas(0.75), "0,75 aula (45 min)");
assert.strictEqual(Q.valeAulasDe({ tipo: "reposicao", minutosReposicao: 30 }), 0.5);
assert.strictEqual(Q.valeAulasDe({ tipo: "reposicao" }), 1, "reposição comum vale 1");
assert.strictEqual(Q.valeAulasDe({ tipo: "regular", minutosReposicao: 30 }), 1, "só reposição conta pelo tempo");

/* aluno com mensalidade de 4 aulas individuais; terças de dezembro 1, 8, 15, 22, 29 */
const aluno = { id: "a1", nome: "Ana", horarios: [{ dia: 2, hora: "17:00" }], planosAulas: [{ id: "ind", tipo: "individual", aulasMes: 4 }], registros: [] };
const oc = (id, data, extra) => Object.assign({ id, origemTipo: "individual", origemId: "a1", recorrenciaChave: "individual:a1:2:17:00", tipo: "regular", data, horaInicio: "17:00", horaFim: "18:00",
  status: "realizada", presencas: { a1: "presente" }, professorUid: "p1", professorNome: "Leo" }, extra);
const ext = (id, data, min, repoe) => ({ id, origemTipo: "individual", origemId: "a1", tipo: "reposicao", data, horaInicio: "18:00", horaFim: min === 30 ? "18:30" : "19:00",
  status: "realizada", presencas: { a1: "presente" }, professorUid: "p1", professorNome: "Leo", juntoDe: "o" + data.slice(8), extensao: true, minutosReposicao: min, ...(repoe ? { repoeAulaId: repoe } : {}) });
let ocs = [oc("o01", "2026-12-01"), oc("o08", "2026-12-08", { presencas: { a1: "falta" } }), oc("o15", "2026-12-15"), oc("o22", "2026-12-22"), oc("o29", "2026-12-29")];
const base = { alunos: [aluno], turmas: [] };
let s = Q.saldoDeAulas({ ...base, ocorrencias: ocs, hoje: "2026-12-31", alunoId: "a1" });
assert.deepStrictEqual([s.feitas, s.saldo], [4, 0], "4 de 5 feitas, mensalidade de 4: em dia");
let pend = Q.pendentesDeReposicao({ ...base, ocorrencias: ocs, hoje: "2026-12-31", tipo: "individual", id: "a1", todas: true });
assert.strictEqual(pend.length, 1);

/* uma reposição de 30 min na aula do dia 15, repondo a falta do dia 8: conta 0,5; a falta ainda não está paga */
ocs = ocs.concat([ext("x1", "2026-12-15", 30, "o08")]);
s = Q.saldoDeAulas({ ...base, ocorrencias: ocs, hoje: "2026-12-31", alunoId: "a1" });
assert.deepStrictEqual([s.feitas, s.credito], [4.5, 0.5], "30 min = meia aula de crédito");
pend = Q.pendentesDeReposicao({ ...base, ocorrencias: ocs, hoje: "2026-12-31", tipo: "individual", id: "a1", todas: true });
assert.deepStrictEqual([pend[0].coberta, pend[0].reposto], [null, 0.5], "falta com meia aula reposta");
/* a segunda de 30 min fecha a falta */
ocs = ocs.concat([ext("x2", "2026-12-22", 30, "o08")]);
pend = Q.pendentesDeReposicao({ ...base, ocorrencias: ocs, hoje: "2026-12-31", tipo: "individual", id: "a1", todas: true });
assert(pend[0].coberta && !pend[0].reposto, "duas de 30 min pagam a aula");
s = Q.saldoDeAulas({ ...base, ocorrencias: ocs, hoje: "2026-12-31", alunoId: "a1" });
assert.deepStrictEqual([s.feitas, s.credito, s.meses[0].reposicoes], [5, 1, 2]);
assert.strictEqual(Q.textoSaldo(s), "Individual (4/mês): 1 aula (1h) de crédito");

/* o professor não conta a reposição a mais como outra aula (como a reposição junto) */
const f = Q.fechamento({ ...base, ocorrencias: ocs, mes: "2026-12", hoje: "2026-12-31" });
const prof = f.porProfessor.find((p) => p.uid === "p1");
assert.strictEqual(prof.dadas, 4, "4 aulas dadas pelo professor, sem as reposições a mais: " + prof.dadas);

/* numa turma: sem falta escolhida, conta para o plano da turma */
const turmas = [{ id: "t1", nome: "Sub-12", membros: ["a2"], horarios: [] }];
const aluno2 = { id: "a2", nome: "Bia", planosAulas: [{ id: "g", tipo: "turma", turmaId: "t1", aulasMes: 4 }, { id: "ind", tipo: "individual", aulasMes: 4 }], registros: [] };
const aulaTurma = { id: "tt", origemTipo: "turma", origemId: "t1", tipo: "regular", data: "2026-12-03", horaInicio: "08:00", horaFim: "09:00", status: "realizada", presencas: { a2: "presente" } };
const extT = { id: "xt", origemTipo: "individual", origemId: "a2", tipo: "reposicao", data: "2026-12-03", horaInicio: "09:00", horaFim: "09:45", status: "realizada", presencas: { a2: "presente" }, juntoDe: "tt", extensao: true, minutosReposicao: 45 };
s = Q.saldoDeAulas({ alunos: [aluno2], turmas, ocorrencias: [aulaTurma, extT], hoje: "2026-12-03", alunoId: "a2" });
assert.strictEqual(s.porPlano.find((p) => p.tipo === "turma").feitasNoMes, 1.75, "45 min a mais entram no plano da turma");
assert.strictEqual(s.porPlano.find((p) => p.tipo === "individual").feitasNoMes, 0);

/* ── tela ── */
const CDN = process.env.CDN_DIR || "/tmp/claude-0/-home-user-Teamyoda/f36f7b1a-5380-5cd8-93be-4b9b8aa1980b/scratchpad/cdn";
if (!fs.existsSync(CDN + "/babel-standalone-7.29.9")) { console.log("check-reposicao-minutos: ok (tela pulada: sem React/Babel locais)"); process.exit(0); }
const m = { "/r.js": CDN + "/react-18.3.1/package/umd/react.development.js", "/d.js": CDN + "/react-dom-18.3.1/package/umd/react-dom.development.js",
  "/p.js": CDN + "/prop-types-15.8.1/package/prop-types.min.js", "/c.js": CDN + "/recharts-2.15.4/package/umd/Recharts.js", "/b.js": CDN + "/babel-standalone-7.29.9/package/babel.min.js" };
(async () => {
  const { chromium } = require("playwright");
  const b = await chromium.launch({ args: ["--no-sandbox"] });
  const pasta = path.join(raiz, "mty"), html = fs.readFileSync(path.join(pasta, "index.html"), "utf8");
  const ms = [...html.matchAll(/<script type="text\/babel"[^>]*>([\s\S]*?)<\/script>/g)].map((x) => x[1]).join("\n");
  const corte = ms.indexOf('ReactDOM.createRoot(document.getElementById("root")).render(<App />);');
  const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  const al = [{ id: "a1", nome: "Ana", registros: [] }];
  const ocsTela = [{ id: "falta1", origemTipo: "individual", origemId: "a1", tipo: "regular", data: "2026-12-01", horaInicio: "17:00", horaFim: "18:00", status: "realizada", presencas: { a1: "falta" }, professorUid: "p1", professorNome: "Leo", quadraId: "q1" },
    { id: "hoje1", origemTipo: "individual", origemId: "a1", tipo: "regular", data: hoje, horaInicio: "17:00", horaFim: "18:00", status: "realizada", presencas: { a1: "presente" }, professorUid: "p1", professorNome: "Leo", quadraId: "q1" }];
  const tela = `function T(){ const [ocs, setOcs] = React.useState(${JSON.stringify(ocsTela)}); window.__ocs = ocs; const o = ocs.find((x) => x.id === "hoje1");
    return <CartaoOcorrencia ocorrencia={o} alunos={${JSON.stringify(al)}} setAlunos={() => {}} turmas={[]} quadras={[]} regras={{}} conflitos={[]} aberta={true} aoAbrir={() => {}} aoAtualizar={() => {}}
      ocorrencias={ocs} aoAdicionarOcorrencia={(n) => setOcs([...ocs, n])} aoRemoverOcorrencia={(id) => setOcs(ocs.filter((x) => x.id !== id))} />; }`;
  const corpo = `async function listaProfessores(){return [];} async function organizacao(){return "team-yoda";} var db=null, auth=null;
window.mtyAuth={usuario:()=>null,tokenId:async()=>""};\n` + ms.slice(0, corte) + `\n${tela}\nReactDOM.createRoot(document.getElementById("root")).render(<div style={{padding:12}}><T /></div>);`;
  const pagina = `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><div id=root></div><script src=/r.js></script><script src=/d.js></script><script src=/p.js></script><script src=/c.js></script><script src=/b.js></script><script src=/aulas-mes.js></script><script src=/planos-aluno.js></script>
<script>window.MTY={evento(){},id:()=>"x",map(){},tokenSeguro(){return ""}};</script><script src=/sync-listas.js></script><script type="text/babel">${corpo}</script>`;
  const srv = http.createServer((q, r) => { const u = q.url.split("?")[0]; if (u === "/") { r.writeHead(200, { "content-type": "text/html; charset=utf-8" }); return r.end(pagina); } if (m[u]) { r.writeHead(200, { "content-type": "text/javascript" }); return r.end(fs.readFileSync(m[u])); } const f2 = path.join(pasta, u); if (f2.startsWith(pasta) && fs.existsSync(f2) && fs.statSync(f2).isFile()) { r.writeHead(200, { "content-type": "text/javascript" }); return r.end(fs.readFileSync(f2)); } r.writeHead(404); r.end(); }).listen(0);
  const p = await b.newPage({ viewport: { width: 390, height: 800 } }), erros = [];
  p.on("pageerror", (e) => erros.push(e.message));
  p.on("dialog", (d) => d.accept());
  await p.goto("http://localhost:" + srv.address().port + "/");
  await p.waitForSelector("[data-abrir-reposicao-a-mais]", { timeout: 90000 }).catch(() => { throw new Error("não renderizou: " + erros.join(" | ")); });
  await p.click("[data-abrir-reposicao-a-mais]");
  assert.deepStrictEqual(await p.$$eval("[data-minutos]", (l) => l.map((x) => x.getAttribute("data-minutos"))), ["30", "45", "60"]);
  const t1 = await p.innerText("[data-reposicao-a-mais]");
  assert(/18:00–18:30 · conta 0,5 aula \(30 min\)/.test(t1), t1);
  assert.strictEqual(await p.$eval('select[aria-label="Repõe qual falta"]', (x) => x.value), "falta1", "já sugere a falta em aberto");
  await p.click('[data-minutos="45"]');
  await p.click('button:text-is("Lançar reposição")');
  await p.waitForSelector("[data-extensao]");
  const nova = await p.evaluate(() => window.__ocs.find((x) => x.extensao));
  assert.deepStrictEqual([nova.tipo, nova.origemId, nova.juntoDe, nova.minutosReposicao, nova.horaInicio, nova.horaFim, nova.repoeAulaId, nova.status, nova.presencas.a1, nova.quadraId],
    ["reposicao", "a1", "hoje1", 45, "18:00", "18:45", "falta1", "realizada", "presente", "q1"]);
  assert(/Reposição a mais: Ana \+45 min \(18:00–18:45\) · 0,75 aula \(45 min\) · repõe a falta de 01\/12/.test(await p.innerText("[data-extensao]")));
  await p.click('[data-extensao] button:text-is("Tirar")');
  await p.waitForFunction(() => !window.__ocs.some((x) => x.extensao));
  assert.deepStrictEqual(erros, []);
  await b.close(); srv.close();
  console.log("check-reposicao-minutos: ok");
})().catch((e) => { console.error(e); process.exit(1); });
