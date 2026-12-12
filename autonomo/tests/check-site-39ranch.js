/* check-site-39ranch.js — site do 39 Ranch (39ranch/) com a mesma estrutura de aulas do site do Team Yoda (12/12/2026):
   "Quero fazer aula" leva à seção Aulas logo depois da abertura; turmas com vaga do 39 Ranch pela function site-aulas
   (o site chama /api/site-aulas, que o netlify.toml repassa ao app.39tennis.com.br); aula experimental numa data, pedido
   individual para o filho com autorização, filtros só com os públicos que existem, sem preço nem nome de aluno, 390 px sem
   rolagem lateral, e o formulário de novidades continua. Uso: node tests/check-site-39ranch.js [pasta-das-fotos] */
const fs = require("fs"), path = require("path"), http = require("http"), assert = require("assert");
const raiz = path.join(__dirname, "../../39ranch"), fx = path.join(__dirname, "../../netlify/functions/");

const toml = fs.readFileSync(path.join(raiz, "netlify.toml"), "utf8");
assert(/from = "\/api\/site-aulas"[\s\S]*?to = "https:\/\/app\.39tennis\.com\.br\/\.netlify\/functions\/site-aulas"[\s\S]*?status = 200/.test(toml), "netlify.toml repassa /api/site-aulas");

const store = {}; const J = (x) => JSON.parse(JSON.stringify(x));
function docRef(p) { return { id: p.split("/").pop(), path: p, collection: (n) => colRef(p + "/" + n), async get() { const x = store[p]; return { exists: x !== undefined, data: () => J(x) }; }, async set(x) { store[p] = J(x); } }; }
function colRef(p) { return { doc: (id) => docRef(p + "/" + id), where: () => colRef(p), async get() { return { docs: [], forEach() {} }; } }; }
const admin = { firestore: () => ({ collection: (n) => colRef(n), runTransaction: async (fn) => fn({ get: (r) => r.get(), set: (r, x) => { store[r.path] = J(x); } }) }) };
require.cache[require.resolve(fx + "_firebase-admin.js")] = { id: "y", filename: "y", loaded: true, exports: { admin, app: () => {} } };
require.cache[require.resolve(fx + "_push.js")] = { id: "p", filename: "p", loaded: true, exports: { COLECAO: "pushInscricoes", avisar: async () => {} } };
const F = require(fx + "site-aulas.js");
store["orgs/39-ranch/dados/mty:turmas:v1"] = { value: JSON.stringify([
  { id: "r1", nome: "Ranch adultos da Bia", professorNome: "Marina Lopes", membros: ["a1"], horarios: [0, 1, 2, 3, 4, 5, 6].map((d) => ({ dia: d, hora: "19:00" })), duracaoPadrao: "1h", site: { mostrar: true, publico: "adultos", nivel: "iniciante", vagas: 5 } },
  { id: "r2", nome: "Kids lotada", professorNome: "Davi Souza", membros: ["k1", "k2"], horarios: [{ dia: 6, hora: "09:00" }], site: { mostrar: true, publico: "kids", vagas: 2, titulo: "Kids sábado" } },
]) };
const lerPedidos = () => JSON.parse((store["orgs/39-ranch/dados/mty:pedidosSite:v1"] || { value: "[]" }).value);

(async () => {
  const { chromium } = require("playwright");
  const capturas = process.argv[2] || "";
  const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".json": "application/json" };
  let semTurmas = false;
  const srv = http.createServer((q, r) => {
    const u = new URL(q.url, "http://x"); let b = ""; q.on("data", (d) => (b += d));
    q.on("end", async () => {
      if (u.pathname === "/api/site-aulas") {
        if (semTurmas && q.method === "GET") { r.writeHead(200, { "content-type": "application/json" }); return r.end('{"turmas":[]}'); }
        const x = await F.handler({ httpMethod: q.method, body: b || null, queryStringParameters: Object.fromEntries(u.searchParams) }); r.writeHead(x.statusCode, x.headers); return r.end(x.body);
      }
      let rel = decodeURIComponent(u.pathname); if (rel.endsWith("/")) rel += "index.html";
      const f = path.join(raiz, rel);
      if (f.startsWith(raiz) && fs.existsSync(f) && fs.statSync(f).isFile()) { r.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream" }); return r.end(fs.readFileSync(f)); }
      r.writeHead(404); r.end();
    });
  }).listen(0);
  const url = "http://localhost:" + srv.address().port + "/";
  const b = await chromium.launch({ args: ["--no-sandbox"] }), erros = [];
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route(/^https?:\/\/(?!localhost)/, (rota) => rota.fulfill({ contentType: "text/css", body: "" }));
  const p = await ctx.newPage();
  p.on("pageerror", (e) => erros.push(e.message));
  await p.goto(url);
  /* estrutura: Aulas logo depois da abertura, antes da lista de novidades */
  const ordem = await p.evaluate(() => [...document.querySelectorAll("main > section")].map((s) => s.id));
  assert.deepStrictEqual(ordem.slice(0, 3), ["inicio", "aulas", "interesse"], "ordem das seções: " + ordem);
  await p.click("[data-quero-aula]");
  await p.waitForSelector('[data-turma-site="r1"]');
  const txt = await p.innerText("#aulas");
  assert(/Turmas com vaga/.test(txt) && /Adultos · iniciante/.test(txt) && /Professor\(a\) Marina/.test(txt) && /Formatos de aula/.test(txt) && /Como funciona/.test(txt), txt);
  assert(!/R\$/.test(txt) && !/Bia|Lopes|Ranch adultos/.test(txt), "sem preço, sem nome de aluno, sobrenome ou nome interno da turma");
  assert(/4 vagas de 5/.test(await p.innerText('[data-turma-site="r1"] [data-vagas]')));
  assert(/Lotada/.test(await p.innerText('[data-turma-site="r2"]')) && await p.isVisible('[data-turma-site="r2"] [data-pedir="espera"]'), "lotada: lista de espera");
  /* filtros: só Todas, Kids e Adultos (não há juvenil) */
  assert(await p.isVisible(".filtros-t") && !(await p.isVisible('[data-filtro-t="juvenil"]')) && await p.isVisible('[data-filtro-t="kids"]'));
  await p.click('[data-filtro-t="kids"]');
  assert.strictEqual(await p.locator("[data-turma-site]").count(), 1);
  await p.click('[data-filtro-t=""]');
  /* aula experimental numa data */
  await p.click('[data-turma-site="r1"] [data-pedir="experimental"]');
  const f = p.locator('[data-form-pedido="experimental"]');
  assert(await f.locator('input[name="dataHora"]').count() >= 2, "datas da turma");
  await f.locator('button[type="submit"]').click();
  assert(/seu nome/i.test(await f.locator(".msg-p").innerText()));
  await f.locator('input[name="nome"]').fill("Marcos Lima");
  await f.locator('input[name="telefone"]').fill("(11) 95555-4444");
  await f.locator('input[name="nivelJogo"][value="nunca"]').check({ force: true });
  if (capturas) { fs.mkdirSync(capturas, { recursive: true }); await p.locator('[data-turma-site="r1"]').screenshot({ path: path.join(capturas, "39-experimental.png") }); }
  await f.locator('button[type="submit"]').click();
  await p.waitForSelector("[data-pedido-ok]");
  assert(/39 Ranch/.test(await p.innerText("[data-pedido-ok]")));
  const pm = lerPedidos().find((x) => x.nome === "Marcos Lima");
  assert(pm && pm.tipo === "experimental" && pm.turmaId === "r1" && pm.hora === "19:00" && pm.nivelJogo === "nunca", JSON.stringify(pm));
  /* individual para o filho, com autorização */
  await p.click('[data-formato="individual"] [data-pedir="individual"]');
  const fi = p.locator('[data-form-pedido="individual"]');
  await fi.locator('input[name="paraQuem"][value="filho"]').check({ force: true });
  assert(/39 Ranch/.test(await fi.locator(".autoriza").innerText()));
  await fi.locator('input[name="alunoNome"]').fill("Lia");
  await fi.locator('input[name="nascimento"]').fill("2016-05-10");
  await fi.locator('input[name="nome"]').fill("Paula Lima");
  await fi.locator('input[name="telefone"]').fill("11944443333");
  await fi.locator('input[name="periodos"][value="manha"]').check({ force: true });
  await fi.locator('button[type="submit"]').click();
  assert(/autoriza/.test(await fi.locator(".msg-p").innerText()));
  await fi.locator('input[name="autorizacao"]').check({ force: true });
  await fi.locator('button[type="submit"]').click();
  await p.waitForSelector('[data-formato="individual"] [data-pedido-ok]');
  const pl = lerPedidos().find((x) => x.alunoNome === "Lia");
  assert(pl && pl.tipo === "individual" && pl.paraQuem === "filho" && pl.autorizacaoEm && pl.preferencia.periodos[0] === "manha", JSON.stringify(pl));
  const larg = await p.evaluate(() => document.documentElement.scrollWidth); assert(larg <= 390, "sem rolagem lateral: " + larg);
  if (capturas) await p.locator("#aulas").screenshot({ path: path.join(capturas, "39-aulas.png") });
  /* o formulário de novidades continua */
  assert(await p.locator("#formInteresse").count() === 1 && /novidades do clube/.test(await p.innerText("#interesse")));
  /* sem turmas no site: aviso e os pedidos gerais continuam */
  semTurmas = true;
  await p.goto(url + "?de=teste#aulas");
  await p.waitForSelector("[data-sem-turmas]");
  assert(!(await p.isVisible(".filtros-t")) && await p.isVisible('[data-pedir="novaTurma"]'));
  await p.click('[data-pedir="novaTurma"]');
  assert(await p.isVisible('[data-form-pedido="novaTurma"]'));
  assert.deepStrictEqual(erros, [], "erros na página: " + erros.join(" | "));
  await b.close(); srv.close();
  console.log("check-site-39ranch: ok");
})().catch((e) => { console.error(e); process.exit(1); });
