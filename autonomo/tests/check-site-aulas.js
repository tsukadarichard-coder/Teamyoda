/* Aulas no site do Team Yoda (12/12/2026, referência: site da DTênis; sem preço, sem pagamento, Team Yoda e 39 Ranch).
   1 · regras puras (mty/site-aulas.js = netlify/functions/_site-aulas.js): turma pública sem nome de aluno, vagas, datas,
       pedido conferido, repetido, limite da lista, WhatsApp;
   2 · function site-aulas.js sobre um Firestore em memória: GET por unidade, POST guardado em mty:pedidosSite:v1, recusas;
   3 · site (mty/portal/, 390 px) com a function real: turmas com vaga, lotada com lista de espera, aula experimental numa data,
       individual com períodos, troca para o 39 Ranch, sem preço e sem rolagem lateral;
   4 · painel (TelaSiteAulas real em React/Babel locais): pedidos, WhatsApp, status, cadastrar como aluno e "No site" da turma.
   Rode: node tests/check-site-aulas.js [pasta-das-capturas] */
const fs = require("fs"), path = require("path"), http = require("http"), assert = require("assert");
const raiz = path.join(__dirname, "../../mty"), fx = path.join(__dirname, "../../netlify/functions/");
const S = require(path.join(raiz, "site-aulas.js"));

/* ── 1 · regras ── */
assert.strictEqual(fs.readFileSync(path.join(raiz, "site-aulas.js"), "utf8"), fs.readFileSync(fx + "_site-aulas.js", "utf8"), "cópia idêntica no servidor");
const hoje = "2026-12-12"; /* sábado */
const turmas = [
  { id: "t1", nome: "Turma da Ana e Bia", professorNome: "Vagner Moraes", membros: ["a1", "a2"], horarios: [{ dia: 2, hora: "18:00" }, { dia: 4, hora: "18:00" }], duracaoPadrao: "1h",
    site: { mostrar: true, publico: "adultos", nivel: "iniciante", vagas: 6 }, agendaExcluidas: ["2026-12-15|18:00"] },
  { id: "t2", nome: "Kids sábado", professorNome: "Luiz Gomes", membros: ["k1", "k2", "k3", "k4"], horarios: [{ dia: 6, hora: "11:00" }], duracaoPadrao: "1h30",
    site: { mostrar: true, publico: "kids", vagas: 4, titulo: "Kids sábado de manhã" } },
  { id: "t3", nome: "Dupla escondida", professorNome: "X", membros: ["a3"], horarios: [{ dia: 1, hora: "07:00" }] },
  { id: "t4", nome: "Sem horário", membros: [], horarios: [], site: { mostrar: true } },
];
const ocs = [{ origemTipo: "turma", origemId: "t1", data: "2026-12-17", horaInicio: "18:00", status: "cancelada" }];
const pub = S.turmasPublicas(turmas, { hojeISO: hoje, ocorrencias: ocs });
assert.deepStrictEqual(pub.map((t) => t.id), ["t2", "t1"], "só as marcadas com horário, kids primeiro: " + pub.map((t) => t.id));
const t1 = pub.find((t) => t.id === "t1"), t2 = pub.find((t) => t.id === "t2");
assert.strictEqual(t1.titulo, "Adultos · iniciante");
assert(!JSON.stringify(pub).includes("Ana") && !JSON.stringify(pub).includes("Moraes") && !JSON.stringify(pub).includes("membros"), "sem nome de aluno, sobrenome do professor ou membros");
assert.strictEqual(t1.professor, "Vagner");
assert.strictEqual(t1.livres, 4); assert.strictEqual(t1.lotada, false);
assert.strictEqual(t2.lotada, true); assert.strictEqual(t2.experimental, false); assert.deepStrictEqual(t2.datas, []);
assert.deepStrictEqual(t1.horarios.map((h) => h.texto), ["Ter · 18:00 às 19:00", "Qui · 18:00 às 19:00"]);
/* 15/12 tirada da Agenda e 17/12 cancelada: ficam duas de cada horário (22 e 29, 24 e 31) */
assert.deepStrictEqual(t1.datas.map((d) => d.data), ["2026-12-22", "2026-12-24", "2026-12-29", "2026-12-31"], JSON.stringify(t1.datas));
assert.strictEqual(t1.datas[0].rotulo, "Ter 22/12 · 18:00");
assert.strictEqual(S.limparConfig({ vagas: 99 }).vagas, 6); assert.strictEqual(S.limparConfig({ vagas: "8", publico: "x" }).publico, "adultos");

const base = { nome: "Carla Souza", telefone: "(11) 98888-7777", hojeISO: hoje };
const V = (b) => S.validarPedido(b, { publicas: pub, hojeISO: hoje, agoraISO: "2026-12-12T15:00:00.000Z" });
let v = V({ ...base, tipo: "experimental", turmaId: "t1", data: "2026-12-22", hora: "18:00", nivelJogo: "nunca" });
assert(v.ok, v.erro); assert.strictEqual(v.pedido.turmaTitulo, "Adultos · iniciante"); assert.strictEqual(v.pedido.horaFim, "19:00"); assert.strictEqual(v.pedido.alunoNome, "Carla Souza");
assert(!V({ ...base, tipo: "experimental", turmaId: "t1", data: "2026-12-15", hora: "18:00" }).ok, "data tirada da Agenda não vale");
assert(/lista de espera/.test(V({ ...base, tipo: "experimental", turmaId: "t2", data: "2026-12-19", hora: "11:00" }).erro), "turma lotada não aceita experimental");
assert(/lotou/.test(V({ ...base, tipo: "matricula", turmaId: "t2" }).erro));
assert(V({ ...base, tipo: "espera", turmaId: "t2" }).ok);
assert.strictEqual(V({ ...base, tipo: "espera", turmaId: "t3" }).ok, false, "turma fora do site");
assert.strictEqual(V({ ...base, telefone: "1234", tipo: "novaTurma" }).campo, "telefone");
assert.strictEqual(V({ ...base, tipo: "individual", periodos: [] }).campo, "periodos");
v = V({ ...base, tipo: "individual", periodos: ["manha", "x"], dias: [2, 2, 9, 4], paraQuem: "filho", alunoNome: "Theo", nascimento: "2017-03-01", autorizacao: true });
assert(v.ok, v.erro); assert.deepStrictEqual(v.pedido.preferencia, { periodos: ["manha"], dias: [2, 4] }); assert(v.pedido.autorizacaoEm);
assert.strictEqual(V({ ...base, tipo: "individual", periodos: ["manha"], paraQuem: "filho", alunoNome: "Theo" }).campo, "autorizacao");
assert(/Theo/.test(S.descricaoPedido(v.pedido)) === false && /manhã · Ter, Qui/.test(S.descricaoPedido(v.pedido)), S.descricaoPedido(v.pedido));
const zap = S.linkWhats(v.pedido, "39-ranch");
assert(zap.startsWith("https://wa.me/5511988887777?text=") && /39%20Ranch/.test(zap) && /Theo/.test(decodeURIComponent(zap)), zap);
const ex = V({ ...base, tipo: "experimental", turmaId: "t1", data: "2026-12-24", hora: "18:00" }).pedido;
assert(/quinta \(24\/12\) às 18:00/.test(S.textoWhats(ex, "team-yoda")), S.textoWhats(ex, "team-yoda"));
assert(S.repetido([{ ...ex, criadoEm: new Date(Date.now() - 60000).toISOString() }], ex, Date.now()), "o mesmo pedido em 30 min é repetido");
assert(!S.repetido([{ ...ex, criadoEm: new Date(Date.now() - 31 * 60000).toISOString() }], ex, Date.now()));
const muitos = Array.from({ length: 600 }, (_, i) => ({ id: "p" + i, status: i < 3 ? "arquivado" : "novo", criadoEm: "2026-11-" + String(1 + (i % 28)).padStart(2, "0") }));
const junta = S.juntarPedido(muitos, { id: "novo", status: "novo", criadoEm: "2026-12-12" });
assert.strictEqual(junta.length, 600); assert(junta.some((x) => x.id === "novo") && !junta.some((x) => x.id === "p0"), "sai primeiro o arquivado mais antigo");
assert.deepStrictEqual(S.contar([{ status: "novo" }, { status: "agendado" }, { status: "aluno" }]), { novo: 1, contato: 0, agendado: 1, aluno: 1, arquivado: 0, abertos: 2 });
const mud = S.mudarStatus(ex, "contato", { por: "Adm", emISO: "2026-12-12T16:00:00Z" });
assert.strictEqual(mud.status, "contato"); assert.strictEqual(mud.historico[0].por, "Adm");
console.log("check-site-aulas: regras ok");

/* ── 2 · function ── */
const store = {}; const J = (x) => JSON.parse(JSON.stringify(x));
function docRef(p) { return { id: p.split("/").pop(), path: p, collection: (n) => colRef(p + "/" + n), async get() { const x = store[p]; return { exists: x !== undefined, data: () => J(x) }; }, async set(x) { store[p] = J(x); } }; }
function colRef(p) { return { doc: (id) => docRef(p + "/" + id), where: () => colRef(p), async get() { return { docs: [], forEach() {} }; } }; }
const admin = { firestore: () => ({ collection: (n) => colRef(n), runTransaction: async (fn) => fn({ get: (r) => r.get(), set: (r, x) => { store[r.path] = J(x); } }) }) };
const avisos = [];
require.cache[require.resolve(fx + "_firebase-admin.js")] = { id: "y", filename: "y", loaded: true, exports: { admin, app: () => {} } };
require.cache[require.resolve(fx + "_push.js")] = { id: "p", filename: "p", loaded: true, exports: { COLECAO: "pushInscricoes", avisar: async (a, alvo, aviso) => { avisos.push({ alvo, aviso }); } } };
const F = require(fx + "site-aulas.js");
/* datas relativas ao relógio de verdade: a turma t1 treina todos os dias para sempre ter datas */
const turmasNuvem = [
  { ...turmas[0], horarios: [0, 1, 2, 3, 4, 5, 6].map((d) => ({ dia: d, hora: "18:00" })), agendaExcluidas: [] },
  turmas[1], turmas[2],
];
store["orgs/team-yoda/dados/mty:turmas:v1"] = { value: JSON.stringify(turmasNuvem) };
store["orgs/39-ranch/dados/mty:turmas:v1"] = { value: JSON.stringify([{ id: "r1", nome: "Ranch adultos", professorNome: "Marina Lopes", membros: [], horarios: [{ dia: 3, hora: "19:00" }], site: { mostrar: true, vagas: 5 } }]) };
const chama = (m, q, b) => F.handler({ httpMethod: m, queryStringParameters: q || {}, body: b ? JSON.stringify(b) : null });
(async () => {
  let r = await chama("GET", { org: "team-yoda" }), j = JSON.parse(r.body);
  assert.strictEqual(r.statusCode, 200); assert.deepStrictEqual(j.turmas.map((t) => t.id), ["t2", "t1"]); assert.strictEqual(j.unidade, "Team Yoda · Cooper Tênis");
  assert(!r.body.includes("Ana") && !r.body.includes("membros"));
  assert.strictEqual((await chama("GET", { org: "outra" })).statusCode, 404, "só as duas unidades");
  const data0 = j.turmas[1].datas[0];
  r = await chama("POST", null, { org: "team-yoda", tipo: "experimental", turmaId: "t1", data: data0.data, hora: data0.hora, nome: "Carla Souza", telefone: "11988887777" });
  assert.strictEqual(r.statusCode, 200, r.body);
  let guard = JSON.parse(store["orgs/team-yoda/dados/mty:pedidosSite:v1"].value);
  assert.strictEqual(guard.length, 1); assert.strictEqual(guard[0].status, "novo"); assert.strictEqual(guard[0].origem, "site");
  r = await chama("POST", null, { org: "team-yoda", tipo: "experimental", turmaId: "t1", data: data0.data, hora: data0.hora, nome: "Carla Souza", telefone: "11988887777" });
  assert.strictEqual(r.statusCode, 200); assert.strictEqual(JSON.parse(store["orgs/team-yoda/dados/mty:pedidosSite:v1"].value).length, 1, "clique duplo não repete");
  r = await chama("POST", null, { org: "team-yoda", tipo: "espera", turmaId: "t2", nome: "Pai", telefone: "11 9 7777 6666", site: "robô" });
  assert.strictEqual(JSON.parse(store["orgs/team-yoda/dados/mty:pedidosSite:v1"].value).length, 1, "campo escondido preenchido: nada guardado");
  r = await chama("POST", null, { org: "team-yoda", tipo: "matricula", turmaId: "t2", nome: "Pai", telefone: "11977776666" });
  assert.strictEqual(r.statusCode, 400); assert(/lotou/.test(JSON.parse(r.body).erro));
  r = await chama("POST", null, { org: "39-ranch", tipo: "novaTurma", nome: "Rui", telefone: "11966665555", periodos: ["noite"] });
  assert.strictEqual(r.statusCode, 200);
  assert.strictEqual(JSON.parse(store["orgs/39-ranch/dados/mty:pedidosSite:v1"].value)[0].tipo, "novaTurma");
  assert(avisos.some((a) => a.alvo.orgId === "39-ranch" && a.alvo.papel === "coordenador" && /gestao\?aba=pedidos-site/.test(a.aviso.url)), "39 Ranch: aviso à coordenação");
  console.log("check-site-aulas: function ok");
  await telas();
})().catch((e) => { console.error(e); process.exit(1); });

/* ── 3 e 4 · telas ── */
async function telas() {
  const CDN = process.env.CDN_DIR || "/tmp/claude-0/-home-user-Teamyoda/f36f7b1a-5380-5cd8-93be-4b9b8aa1980b/scratchpad/cdn";
  if (!fs.existsSync(CDN)) { console.log("check-site-aulas: telas puladas (sem React/Babel locais; defina CDN_DIR)"); return; }
  const { chromium } = require("playwright");
  const capturas = process.argv[2] || "";
  const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml" };
  const srvSite = http.createServer((q, r) => {
    const u = new URL(q.url, "http://x"); let b = ""; q.on("data", (d) => (b += d));
    q.on("end", async () => {
      if (u.pathname === "/.netlify/functions/site-aulas") { const x = await F.handler({ httpMethod: q.method, body: b || null, queryStringParameters: Object.fromEntries(u.searchParams) }); r.writeHead(x.statusCode, x.headers); return r.end(x.body); }
      if (u.pathname.startsWith("/.netlify/functions/")) { r.writeHead(200, { "content-type": "application/json" }); return r.end("{}"); }
      let rel = decodeURIComponent(u.pathname); if (rel.endsWith("/")) rel += "index.html";
      const f = path.join(raiz, rel);
      if (f.startsWith(raiz) && fs.existsSync(f) && fs.statSync(f).isFile()) { r.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream" }); return r.end(fs.readFileSync(f)); }
      r.writeHead(404); r.end();
    });
  }).listen(0);
  const b = await chromium.launch({ args: ["--no-sandbox"] });
  const erros = [];
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route(/^https?:\/\/(?!localhost)/, (rota) => rota.fulfill({ contentType: /fonts/.test(rota.request().url()) ? "text/css" : "text/javascript", body: "" }));
  const p = await ctx.newPage();
  p.on("pageerror", (e) => erros.push("site: " + e.message));
  await p.goto("http://localhost:" + srvSite.address().port + "/portal/");
  await p.click("[data-quero-aula]");
  await p.waitForSelector('[data-turma-site="t1"]');
  const txt = await p.innerText("#aulas");
  assert(/Turmas com vaga/.test(txt) && /Adultos · iniciante/.test(txt) && /Kids sábado de manhã/.test(txt) && /Professor\(a\) Vagner/.test(txt), txt);
  assert(!/R\$/.test(txt) && !/Ana|Moraes/.test(txt), "sem preço e sem nome de aluno");
  assert(/4 vagas de 6/.test(await p.innerText('[data-turma-site="t1"] [data-vagas]')));
  assert(/Lotada/.test(await p.innerText('[data-turma-site="t2"]')) && await p.isVisible('[data-turma-site="t2"] [data-pedir="espera"]'));
  /* filtro Kids */
  await p.click('[data-filtro-t="kids"]');
  assert.strictEqual(await p.locator("[data-turma-site]").count(), 1);
  await p.click('[data-filtro-t=""]');
  /* aula experimental numa data */
  await p.click('[data-turma-site="t1"] [data-pedir="experimental"]');
  const f = p.locator('[data-form-pedido="experimental"]');
  assert(await f.locator('input[name="dataHora"]').count() >= 2, "datas da turma");
  assert(!(await f.locator("[data-so-filho]").first().isVisible()), "turma de adultos: para mim");
  await f.locator('button[type="submit"]').click();
  assert(/nome de quem|seu nome/i.test(await f.locator(".msg").innerText()));
  await f.locator('input[name="nome"]').fill("Marcos Lima");
  await f.locator('input[name="telefone"]').fill("(11) 95555-4444");
  await f.locator('input[name="nivelJogo"][value="comecando"]').check({ force: true });
  if (capturas) await p.locator('[data-turma-site="t1"]').screenshot({ path: path.join(capturas, "site-experimental.png") });
  await f.locator('button[type="submit"]').click();
  await p.waitForSelector("[data-pedido-ok]");
  let lista = JSON.parse(store["orgs/team-yoda/dados/mty:pedidosSite:v1"].value);
  const pm = lista.find((x) => x.nome === "Marcos Lima");
  assert(pm && pm.tipo === "experimental" && pm.data && pm.hora === "18:00" && pm.nivelJogo === "comecando", JSON.stringify(pm));
  /* individual para o filho */
  await p.click('[data-pedir="individual"]');
  const fi = p.locator('[data-form-pedido="individual"]');
  await fi.locator('input[name="paraQuem"][value="filho"]').check({ force: true });
  assert(await fi.locator('input[name="alunoNome"]').isVisible());
  await fi.locator('input[name="alunoNome"]').fill("Lia");
  await fi.locator('input[name="nascimento"]').fill("2016-05-10");
  await fi.locator('input[name="nome"]').fill("Paula Lima");
  await fi.locator('input[name="telefone"]').fill("11944443333");
  await fi.locator('input[name="periodos"][value="tarde"]').check({ force: true });
  await fi.locator('button[type="submit"]').click();
  assert(/autoriza/.test(await fi.locator(".msg").innerText()));
  await fi.locator('input[name="autorizacao"]').check({ force: true });
  await fi.locator('button[type="submit"]').click();
  await p.waitForSelector('[data-formato="individual"] [data-pedido-ok]');
  lista = JSON.parse(store["orgs/team-yoda/dados/mty:pedidosSite:v1"].value);
  const pl = lista.find((x) => x.alunoNome === "Lia");
  assert(pl && pl.tipo === "individual" && pl.paraQuem === "filho" && pl.nomeContato === undefined && pl.nome === "Paula Lima" && pl.preferencia.periodos[0] === "tarde", JSON.stringify(pl));
  /* 39 Ranch */
  await p.click('[data-unid="39-ranch"]');
  await p.waitForSelector('[data-turma-site="r1"]');
  assert(/39 Ranch/.test(await p.innerText("#unidNome")) && /Professor\(a\) Marina/.test(await p.innerText('[data-turma-site="r1"]')));
  const larg = await p.evaluate(() => document.documentElement.scrollWidth); assert(larg <= 390, "sem rolagem lateral: " + larg);
  if (capturas) await p.locator("#aulas").screenshot({ path: path.join(capturas, "site-aulas.png") });
  /* ?unidade=39ranch abre direto no 39 Ranch */
  await p.goto("http://localhost:" + srvSite.address().port + "/portal/?unidade=39ranch#aulas");
  await p.waitForSelector('[data-turma-site="r1"]');
  assert.strictEqual(await p.getAttribute('[data-unid="39-ranch"]', "aria-pressed"), "true");
  console.log("check-site-aulas: site ok");

  /* ── 4 · painel ── */
  const html = fs.readFileSync(path.join(raiz, "index.html"), "utf8");
  const ms = [...html.matchAll(/<script type="text\/babel"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join("\n");
  const corte = ms.indexOf('ReactDOM.createRoot(document.getElementById("root")).render(<App />);');
  const corpo = ms.slice(0, corte) + `
function Host() {
  const [pedidos, setPedidos] = useState(window.__pedidos);
  const [turmas, setTurmas] = useState(window.__turmas);
  const [alunos, setAlunos] = useState([]);
  window.__estado = { pedidos, turmas, alunos };
  return <div style={{ padding: 12, maxWidth: 760 }}><TelaSiteAulas pedidos={pedidos} setPedidos={setPedidos} turmas={turmas} setTurmas={setTurmas} alunos={alunos} setAlunos={setAlunos} orgAtual="team-yoda" uidAtual="u1" irAgenda={() => { window.__agenda = true; }} /></div>;
}
ReactDOM.createRoot(document.getElementById("root")).render(<Host />);`;
  const pagina = `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><div id=root></div><script src=/r.js></script><script src=/d.js></script><script src=/p.js></script><script src=/c.js></script><script src=/b.js></script><script src=/aulas-mes.js></script><script src=/site-aulas.js></script>
<script>window.MTY={evento(){},id:()=>"x",map(){},tokenSeguro(){return "tok"}};window.__pedidos=${JSON.stringify(lista)};window.__turmas=${JSON.stringify(turmasNuvem)};</script><script type="text/babel">${corpo}</script>`;
  const LIBS = { "/r.js": CDN + "/react-18.3.1/package/umd/react.development.js", "/d.js": CDN + "/react-dom-18.3.1/package/umd/react-dom.development.js", "/p.js": CDN + "/prop-types-15.8.1/package/prop-types.min.js", "/c.js": CDN + "/recharts-2.15.4/package/umd/Recharts.js", "/b.js": CDN + "/babel-standalone-7.29.9/package/babel.min.js", "/aulas-mes.js": path.join(raiz, "aulas-mes.js"), "/site-aulas.js": path.join(raiz, "site-aulas.js") };
  const srvP = http.createServer((q, r) => { const u = q.url.split("?")[0]; if (u === "/") { r.writeHead(200, { "content-type": "text/html; charset=utf-8" }); return r.end(pagina); } if (LIBS[u]) { r.writeHead(200, { "content-type": "text/javascript" }); return r.end(fs.readFileSync(LIBS[u])); } r.writeHead(404); r.end(); }).listen(0);
  const ctx2 = await b.newContext({ viewport: { width: 1100, height: 900 } });
  await ctx2.route(/tailwindcss/, (rr) => rr.fulfill({ status: 200, contentType: "text/javascript", body: "" }));
  const q = await ctx2.newPage();
  q.on("pageerror", (e) => erros.push("painel: " + e.message));
  await q.goto("http://localhost:" + srvP.address().port + "/");
  await q.waitForSelector("[data-site-aulas]", { timeout: 60000 });
  assert(/Pedidos \(3 novos\)/.test(await q.innerText('[data-parte-site="pedidos"]')), await q.innerText('[data-parte-site="pedidos"]'));
  const cart = q.locator('[data-pedido-site="' + pm.id + '"]');
  assert(/Aula experimental em turma · Adultos · iniciante/.test(await cart.locator("[data-pedido-desc]").innerText()));
  const href = await cart.locator("[data-zap-pedido]").getAttribute("href");
  assert(href.startsWith("https://wa.me/5511955554444?text=") && /Marcos/.test(decodeURIComponent(href)), href);
  await cart.locator("[data-zap-pedido]").evaluate((a) => { a.removeAttribute("href"); a.click(); });
  assert.strictEqual(await q.evaluate((id) => window.__estado.pedidos.find((x) => x.id === id).status, pm.id), "contato", "abrir o WhatsApp passa para Em conversa");
  /* cadastrar como aluno (a Lia, pela mãe) */
  await q.locator('[data-pedido-site="' + pl.id + '"] [data-pedido-cadastrar]').click();
  const est = await q.evaluate(() => window.__estado);
  const novo = est.alunos[0];
  assert(novo && novo.nome === "Lia" && novo.soCadastro && novo.origem === "site" && novo.nomeResponsavel === "Paula Lima" && novo.telefoneResponsavel === "11944443333" && novo.nascimento === "2016-05-10", JSON.stringify(novo));
  assert.strictEqual(est.pedidos.find((x) => x.id === pl.id).status, "aluno");
  assert.strictEqual(est.pedidos.find((x) => x.id === pl.id).alunoId, novo.id);
  /* fechados saem do filtro Em aberto */
  assert.strictEqual(await q.locator('[data-pedido-site="' + pl.id + '"]').count(), 0);
  /* turmas no site: pôr a t3 no site com 4 vagas */
  await q.click('[data-parte-site="turmas"]');
  await q.click('[data-editar-turma-site="t3"]');
  await q.locator("[data-site-mostrar]").check();
  await q.locator("[data-site-titulo]").fill("Adultos 7h");
  await q.locator("[data-site-vagas]").fill("4");
  await q.click("[data-site-salvar]");
  const t3 = await q.evaluate(() => window.__estado.turmas.find((t) => t.id === "t3"));
  assert.deepStrictEqual({ m: t3.site.mostrar, t: t3.site.titulo, v: t3.site.vagas }, { m: true, t: "Adultos 7h", v: 4 }, JSON.stringify(t3.site));
  assert(/No site · Adultos 7h/.test(await q.innerText('[data-turma-site="t3"]')) && /3 vagas de 4/.test(await q.innerText('[data-turma-site="t3"]')));
  if (capturas) await q.screenshot({ path: path.join(capturas, "painel-site-aulas.png"), fullPage: true });
  console.log("check-site-aulas: painel ok");
  await b.close(); srvSite.close(); srvP.close();
  if (erros.length) { console.error(erros.join("\n")); process.exit(1); }
}
