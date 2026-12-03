/* Fechar a aula num fluxo só (3/12/2026, pedido do Richard: "eu tenho que finalizar a aula e ainda tenho que marcar como
   registrado ou não... precisa ser um fluxo só"; "marquei uma aula de ontem da turma das 18... finalizei... aparece para o
   aluno como se ele tivesse feito 2 aulas").
   A · regras (mty/aulas-mes.js = netlify/functions/_aulas-mes.js): registro com ocorrenciaId vale para aquela aula; registro
       antigo feito no dia seguinte junta com a aula da Agenda (uma aula só, não duas); fecharPeloRegistro; aula sugerida;
       registro de aula cancelada não vira aula a mais.
   B · telas (código real do mty/index.html, React/Babel locais): finalizar a sessão individual e a de turma grava o registro na
       data da aula da Agenda escolhida, com ocorrenciaId, e fecha a aula na Agenda com a presença de cada um.
   Rode: node autonomo/tests/check-fechar-aula.js */
const fs = require("fs"), path = require("path"), http = require("http"), assert = require("assert");
const raiz = path.join(__dirname, "../../mty");
const Q = require(path.join(raiz, "aulas-mes.js"));
assert.strictEqual(fs.readFileSync(path.join(raiz, "aulas-mes.js"), "utf8"), fs.readFileSync(path.join(__dirname, "../../netlify/functions/_aulas-mes.js"), "utf8"), "cópia idêntica no servidor");

/* ── A · regras ── */
Q.definirMarco("2026-12-01");
const HOJE = "2026-12-03"; /* quinta */
const turma = { id: "t18", nome: "Turma 18h", membros: ["a1", "a2"], professorUid: "p1", professorNome: "Carlos" };
const ocT = (id, data, extra) => ({ id, tipo: "regular", origemTipo: "turma", origemId: "t18", data, horaInicio: "18:00", horaFim: "19:00", professorUid: "p1", professorNome: "Carlos", status: "agendada", ...extra });
const reg = (data, extra) => ({ id: "r" + data + Math.random(), tipo: "sessao", data, turma: "Turma 18h", registradoPorUid: "p1", ...extra });
const presentes = (aulas, id) => aulas.filter((a) => a.presencas[id] === "presente" || (a.status === "realizada" && !a.presencas[id] && a.membros.includes(id)));

/* o caso do Richard: quarta 18h marcada como dada na Agenda e a sessão finalizada de novo na quinta (registro com a data de quinta) */
{
  const ocs = [ocT("o-qua", "2026-12-02", { status: "realizada", presencas: { a1: "presente", a2: "presente" } })];
  const alunos = [{ id: "a1", nome: "Ana", registros: [reg("2026-12-03")] }, { id: "a2", nome: "Bia", registros: [reg("2026-12-03", { presenca: "ausente" })] }];
  const aulas = Q.aulasDoPeriodo({ ocorrencias: ocs, alunos, turmas: [turma], inicio: "2026-12-01", fim: "2026-12-31", hoje: HOJE });
  assert.strictEqual(aulas.length, 1, "uma aula só, não quarta e quinta\n" + JSON.stringify(aulas.map((a) => [a.id, a.data])));
  assert.strictEqual(aulas[0].id, "o-qua");
  assert.strictEqual(presentes(aulas, "a1").length, 1, "para o aluno: 1 aula");
  /* sem aula na Agenda nos 3 dias anteriores, o registro continua sendo uma aula fora da Agenda */
  const longe = Q.aulasDoPeriodo({ ocorrencias: [ocT("o-x", "2026-11-26")], alunos, turmas: [turma], inicio: "2026-12-01", fim: "2026-12-31", hoje: HOJE });
  assert.deepStrictEqual(longe.map((a) => a.id), ["reg:turma:t18|2026-12-03"], "registro sem aula perto fica como aula avulsa");
  /* registro no mesmo dia de uma aula da Agenda continua indo para ela (sem mudança) */
  const mesmo = Q.aulasDoPeriodo({ ocorrencias: [ocT("o-qui", "2026-12-03")], alunos, turmas: [turma], inicio: "2026-12-01", fim: "2026-12-31", hoje: HOJE });
  assert.deepStrictEqual(mesmo.map((a) => [a.id, a.status]), [["o-qui", "realizada"]]);
}
/* registro novo com ocorrenciaId: vale para aquela aula, qualquer que seja a data gravada */
{
  const ocs = [ocT("o-ter", "2026-12-01"), ocT("o-qui", "2026-12-03")];
  const alunos = [{ id: "a1", nome: "Ana", registros: [reg("2026-12-03", { ocorrenciaId: "o-ter" })] }, { id: "a2", nome: "Bia", registros: [] }];
  const aulas = Q.aulasDoPeriodo({ ocorrencias: ocs, alunos, turmas: [turma], inicio: "2026-12-01", fim: "2026-12-31", hoje: HOJE });
  assert.deepStrictEqual(aulas.map((a) => [a.id, a.status]), [["o-ter", "realizada"], ["o-qui", "hoje"]], "o registro fecha a terça, não a quinta");
  /* fecharPeloRegistro: a terça (agendada, com registro) fecha sozinha com a presença do registro */
  const f = Q.fecharPeloRegistro({ ocorrencias: ocs, alunos, turmas: [turma], hoje: HOJE });
  assert.deepStrictEqual([...f.keys()], ["o-ter"]);
  assert.deepStrictEqual(f.get("o-ter").status, "realizada");
  assert.deepStrictEqual(f.get("o-ter").presencas, { a1: "presente" });
  assert.deepStrictEqual(f.get("o-ter").membrosNaAula, ["a1", "a2"]);
  /* aula futura e aula de antes do marco não são fechadas */
  const f2 = Q.fecharPeloRegistro({ ocorrencias: [ocT("o-fut", "2026-12-05"), ocT("o-velha", "2026-11-28")],
    alunos: [{ id: "a1", registros: [reg("2026-12-05"), reg("2026-11-28")] }], turmas: [turma], hoje: HOJE });
  assert.strictEqual(f2.size, 0, "só aula de hoje ou antes, do marco em diante");
}
/* falta no registro individual vira falta na Agenda */
{
  const oc = { id: "o-ind", tipo: "regular", origemTipo: "individual", origemId: "a1", data: "2026-12-02", horaInicio: "09:00", horaFim: "10:00", status: "agendada" };
  const f = Q.fecharPeloRegistro({ ocorrencias: [oc], alunos: [{ id: "a1", registros: [{ tipo: "sessao", data: "2026-12-03", presenca: "ausente" }] }], turmas: [], hoje: HOJE });
  assert.deepStrictEqual(f.get("o-ind").presencas, { a1: "falta" }, "registro do dia seguinte, aluno faltou");
}
/* registro de aula cancelada não vira aula a mais */
{
  const ocs = [{ id: "o-c", tipo: "regular", origemTipo: "individual", origemId: "a1", data: "2026-12-02", horaInicio: "09:00", status: "cancelada", motivoCancelamento: "Chuva" }];
  const alunos = [{ id: "a1", nome: "Ana", registros: [{ tipo: "sessao", data: "2026-12-02", ocorrenciaId: "o-c" }, { tipo: "sessao", data: "2026-12-03", aulaCancelada: true }] }];
  const aulas = Q.aulasDoPeriodo({ ocorrencias: ocs, alunos, turmas: [], inicio: "2026-12-01", fim: "2026-12-31", hoje: HOJE });
  assert.deepStrictEqual(aulas.map((a) => [a.id, a.status]), [["o-c", "cancelada"]]);
}
/* aula sugerida: a de hoje; sem aula hoje, a mais recente ainda sem fechar; nada de antes do marco nem de mais de 7 dias */
{
  const ocs = [ocT("o-ter", "2026-12-01"), ocT("o-qua", "2026-12-02", { status: "realizada" }), ocT("o-sab", "2026-12-05"), ocT("o-nov", "2026-11-30"),
    ocT("o-can", "2026-12-03", { status: "cancelada" }), { ...ocT("o-out", "2026-12-03"), origemId: "outra" }];
  const l = Q.aulasParaRegistro({ ocorrencias: ocs, origemTipo: "turma", origemId: "t18", hoje: HOJE });
  assert.deepStrictEqual(l.map((o) => o.id), ["o-qua", "o-ter"], "mais recente primeiro, sem futura, cancelada, outra turma nem antes do marco");
  assert.strictEqual(Q.aulaSugeridaParaRegistro({ ocorrencias: ocs, origemTipo: "turma", origemId: "t18", hoje: HOJE }).id, "o-ter", "a mais recente ainda sem fechar");
  assert.strictEqual(Q.aulaSugeridaParaRegistro({ ocorrencias: ocs.concat([ocT("o-hoje", HOJE)]), origemTipo: "turma", origemId: "t18", hoje: HOJE }).id, "o-hoje", "a de hoje vem antes");
  assert.strictEqual(Q.aulaSugeridaParaRegistro({ ocorrencias: [], origemTipo: "turma", origemId: "t18", hoje: HOJE }), null);
}
Q.definirMarco("");
console.log("  A · regras: uma aula só, ocorrenciaId, fechar pelo registro, sugestão, cancelada");

/* ── B · telas ── */
const CDN = process.env.CDN_DIR || "/tmp/claude-0/-home-user-Teamyoda/f36f7b1a-5380-5cd8-93be-4b9b8aa1980b/scratchpad/cdn";
if (!fs.existsSync(CDN)) { console.log("check-fechar-aula: ok (telas puladas: sem React/Babel locais; defina CDN_DIR)"); process.exit(0); }
const { chromium } = require("/opt/node22/lib/node_modules/playwright");
const hoje = Q.hojeSP();
const ontem = Q.somaDias(hoje, -1), anteontem = Q.somaDias(hoje, -2);
const html = fs.readFileSync(path.join(raiz, "index.html"), "utf8");
const ms = [...html.matchAll(/<script type="text\/babel"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join("\n");
const corte = ms.indexOf('ReactDOM.createRoot(document.getElementById("root")).render(<App />);');
const base0 = { estagio: "C", nivel: "Y5", prioridades: ["fundo", "saque"], competicoes: [], professorUid: "p1", professorNome: "Carlos", registros: [] };
const fixtures = JSON.stringify([{ ...base0, id: "j1", nome: "Ana Souza" }, { ...base0, id: "j2", nome: "Bia Lima" }, { ...base0, id: "j3", nome: "Caio Reis" }]);
const oc = (id, tipo, origemId, data, extra) => ({ id, tipo: "regular", origemTipo: tipo, origemId, data, horaInicio: "18:00", horaFim: "19:00", professorUid: "p1", professorNome: "Carlos", status: "agendada", ...extra });
const ocorrencias = JSON.stringify([oc("oi-ante", "individual", "j1", anteontem, { status: "realizada", presencas: { j1: "presente" } }), oc("oi-ontem", "individual", "j1", ontem),
  oc("ot-ontem", "turma", "t1", ontem)]);
const turmaJ = JSON.stringify({ id: "t1", nome: "Turma Azul", membros: ["j2", "j3"], duracaoPadrao: "1h", professorUid: "p1", professorNome: "Carlos", horarios: [] });
const corpo = `async function listaProfessores(){return [{uid:"p1",nome:"Carlos"}];}
async function organizacao(){return null;} var db=null, auth=null;
window.storage = { async get(k, sh) { const raw = localStorage.getItem((sh ? "shared:" : "local:") + k); return raw === null ? null : { key: k, value: raw }; }, async set(k, v, sh) { localStorage.setItem((sh ? "shared:" : "local:") + k, v); return { key: k }; } };
` + ms.slice(0, corte) + `
window.mtyAuth={entrar:async()=>{},usuario:()=>({ email: "prof@exemplo.com", uid: "p1" })};
function Raiz(){
  const [alunos, setAlunosBase] = React.useState(() => ${fixtures}.map((a) => ({ ...novoAluno(), ...a })));
  const [turmas, setTurmasBase] = React.useState(() => [${turmaJ}]);
  const [ocorrencias, setOcBase] = React.useState(() => ${ocorrencias});
  const [tela, setTela] = React.useState({ v: "nada" });
  const setAlunos = (l) => setAlunosBase((prev) => { const n = typeof l === "function" ? l(prev) : l; window.__alunos = n; return n; });
  const setTurmas = (l) => setTurmasBase((prev) => (typeof l === "function" ? l(prev) : l));
  const setOcorrencias = (l) => setOcBase((prev) => { const n = typeof l === "function" ? l(prev) : l; window.__ocs = n; return n; });
  window.__alunos = alunos; window.__ocs = ocorrencias; window.__tela = setTela;
  const comum = { papelAtual: "coordenador", uidAtual: "p1", exerciciosCustom: [], setExerciciosCustom: () => {} };
  if (tela.v === "sessao") return <TelaSessao key="s" aluno={alunos.find((a) => a.id === "j1")} alunos={alunos} setAlunos={setAlunos} setSubaba={() => {}} ocorrencias={ocorrencias} setOcorrencias={setOcorrencias} {...comum} />;
  if (tela.v === "turma") return <SessaoTurma turma={turmas[0]} alunos={alunos} setAlunos={setAlunos} turmas={turmas} setTurmas={setTurmas} aoFechar={() => {}} aoRemover={() => {}} identidade={{ nome: "Team Yoda" }} ocorrencias={ocorrencias} setOcorrencias={setOcorrencias} quadras={[]} {...comum} />;
  return <div>pronto</div>;
}
ReactDOM.createRoot(document.getElementById("root")).render(<Raiz />);`;
const sc = ["sync-listas.js", "scout/graficos.js", "scout/ao-vivo.js", "scout/relatorio-jogos.js", "scout/movimento-motor.js", "scout/evidencias.js", "aulas-mes.js", "planos-aluno.js", "tecnica-especifica.js", "situacoes-jogo.js", "alto-rendimento.js", "atendimento.js", "plano-equipe.js", "equipe-rendimento.js", "relatorio-atleta.js"]
  .filter((s) => fs.existsSync(path.join(raiz, s)));
const paginaApp = `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><div id=root style="padding:16px"></div>
<script src=/__cdn/r.js></script><script src=/__cdn/d.js></script><script src=/__cdn/p.js></script><script src=/__cdn/c.js></script><script src=/__cdn/b.js></script>
${sc.map((s) => "<script src=/" + s + "></script>").join("")}
<script type="text/babel">${corpo}</script>`;
const cdn = { "/__cdn/r.js": CDN + "/react-18.3.1/package/umd/react.development.js", "/__cdn/d.js": CDN + "/react-dom-18.3.1/package/umd/react-dom.development.js",
  "/__cdn/p.js": CDN + "/prop-types-15.8.1/package/prop-types.min.js", "/__cdn/c.js": CDN + "/recharts-2.15.4/package/umd/Recharts.js", "/__cdn/b.js": CDN + "/babel-standalone-7.29.9/package/babel.min.js" };
const srv = http.createServer((q, r) => {
  const u = new URL(q.url, "http://x");
  if (u.pathname === "/__app") { r.writeHead(200, { "content-type": "text/html; charset=utf-8" }); return r.end(paginaApp); }
  if (cdn[u.pathname]) { r.writeHead(200, { "content-type": "text/javascript" }); return r.end(fs.readFileSync(cdn[u.pathname])); }
  const f = path.join(raiz, decodeURIComponent(u.pathname));
  if (f.startsWith(raiz) && fs.existsSync(f) && fs.statSync(f).isFile()) { r.writeHead(200, { "content-type": "text/javascript" }); return r.end(fs.readFileSync(f)); }
  r.writeHead(404); r.end();
}).listen(0);
const base = "http://localhost:" + srv.address().port;

(async () => {
  const b = await chromium.launch({ args: ["--no-sandbox"] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route(/^https?:\/\/(?!localhost)/, (rota) => rota.fulfill({ contentType: /fonts/.test(rota.request().url()) ? "text/css" : "text/javascript", body: "" }));
  const p = await ctx.newPage();
  const erros = []; p.on("pageerror", (e) => erros.push(e.message)); p.on("dialog", (d) => d.accept());
  p.on("console", (x) => { if (x.type() === "error" && !/Failed to load|BABEL|unique "key"|404/.test(x.text())) erros.push("c:" + x.text().slice(0, 200)); });
  const texto = () => p.evaluate(() => document.body.innerText);
  const espera = async (re, ms = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (re.test(await texto())) return; await p.waitForTimeout(150); } throw new Error("não apareceu " + re + "\n" + (await texto()).slice(0, 1200) + "\n" + erros.join(" | ")); };
  const botao = (nome) => p.getByRole("button", { name: nome, exact: true });
  const ir = (t) => p.evaluate((x) => window.__tela(x), t);
  const sel = () => p.getByLabel("Aula da Agenda que este registro fecha");

  await p.goto(base + "/__app");
  await espera(/pronto/);

  /* B1 · sessão individual: a aula de ontem (ainda sem fechar) vem escolhida; o registro sai com a data de ontem e fecha a aula */
  await ir({ v: "sessao" });
  await botao("Gerar sessão").click();
  await botao("Finalizar e registrar aula").evaluate((el) => el.click());
  await p.waitForSelector("[data-aula-do-registro]");
  assert.strictEqual(await sel().inputValue(), "oi-ontem", "sugere a aula de ontem, ainda sem fechar");
  const opcoes = await sel().locator("option").allInnerTexts();
  assert(/18:00 · ainda sem fechar/.test(opcoes[0]) && /já marcada como dada/.test(opcoes[1]) && /Outra aula, fora da Agenda/.test(opcoes[2]), opcoes.join(" | "));
  assert(/não precisa marcar de novo/.test(await p.locator("[data-aula-do-registro]").innerText()));
  await botao("Confirmar registro no caderno").click();
  await p.waitForFunction(() => (window.__alunos.find((a) => a.id === "j1").registros || []).length === 1, null, { timeout: 15000 });
  const r1 = await p.evaluate(() => window.__alunos.find((a) => a.id === "j1").registros[0]);
  assert.deepStrictEqual([r1.data, r1.ocorrenciaId], [ontem, "oi-ontem"], "registro na data da aula da Agenda");
  await p.waitForFunction(() => window.__ocs.find((o) => o.id === "oi-ontem").status === "realizada");
  const o1 = await p.evaluate(() => window.__ocs.find((o) => o.id === "oi-ontem"));
  assert.deepStrictEqual([o1.presencas, o1.fechadaPeloRegistro], [{ j1: "presente" }, true], "a aula fica fechada na Agenda");
  console.log("  B1 · individual: aula de ontem escolhida, registro com a data dela e aula fechada na Agenda");

  /* B2 · sessão de turma: quem faltou fica falta na Agenda; registro na data da aula */
  await ir({ v: "turma" });
  await espera(/Turma Azul/);
  await botao("Sessão").click();
  await espera(/Gerar sessão|Ausente/);
  if (await botao("Gerar sessão").count()) await botao("Gerar sessão").first().click();
  await botao("Ausente").nth(1).click();
  await botao("Finalizar e registrar aula").evaluate((el) => el.click());
  await p.waitForSelector("[data-aula-do-registro]");
  assert.strictEqual(await sel().inputValue(), "ot-ontem");
  await botao("Salvar sessão").click();
  await p.waitForFunction(() => (window.__alunos.find((a) => a.id === "j2").registros || []).length === 1, null, { timeout: 15000 });
  const [rb, rc] = await p.evaluate(() => ["j2", "j3"].map((id) => window.__alunos.find((a) => a.id === id).registros[0]));
  assert.deepStrictEqual([rb.data, rb.ocorrenciaId, rc.data, rc.presenca], [ontem, "ot-ontem", ontem, "ausente"]);
  await p.waitForFunction(() => window.__ocs.find((o) => o.id === "ot-ontem").status === "realizada");
  const o2 = await p.evaluate(() => window.__ocs.find((o) => o.id === "ot-ontem"));
  assert.deepStrictEqual(o2.presencas, { j2: "presente", j3: "falta" }, "presença de cada um na Agenda");
  /* para a conta das aulas: uma aula de ontem, e só */
  const aulas = await p.evaluate(({ hoje }) => QLAulasMes.aulasDoPeriodo({ ocorrencias: window.__ocs, alunos: window.__alunos, turmas: [{ id: "t1", nome: "Turma Azul", membros: ["j2", "j3"] }],
    inicio: QLAulasMes.somaDias(hoje, -7), fim: hoje, hoje }).map((a) => [a.id, a.status]), { hoje });
  assert.deepStrictEqual(aulas.filter((a) => a[0].startsWith("reg:")), [], "nenhuma aula a mais vinda do caderno");
  console.log("  B2 · turma: registro na data da aula, ausente vira falta na Agenda, nenhuma aula a mais");

  assert.deepStrictEqual(erros, [], "erros de JS: " + erros.join(" | "));
  console.log("check-fechar-aula: ok");
  await b.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
