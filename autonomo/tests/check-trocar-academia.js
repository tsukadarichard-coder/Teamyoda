/* check-trocar-academia.js — Trocar de academia (12/12/2026, "Construa o botão"): o Richard e o administrativo passam o próprio
   login do Team Yoda para o 39 Ranch e de volta (function trocar-academia: só troca orgId, guarda orgCasa, mantém o papel; só dono
   e administrativo), o painel mostra "Academia: Team Yoda | 39 Ranch", a faixa "Você está no 39 Ranch · Voltar", o menu
   "↔ Ir para o 39 Ranch" e o atalho ?academia= da Central; quem não é dono nem administrativo não troca.
   Rode: node tests/check-trocar-academia.js [pasta-das-capturas] */
const fs = require("fs"), path = require("path"), http = require("http"), assert = require("assert");
const fx = path.join(__dirname, "../../netlify/functions/");

/* ── 1 · function ── */
let claims = {}, trocas = [];
const auth = {
  verifyIdToken: async (t) => { if (t !== "tk") throw new Error("token"); return Object.assign({ uid: "u1" }, claims); },
  getUser: async () => { const c = Object.assign({}, claims); delete c.email; return { customClaims: c }; },
  setCustomUserClaims: async (uid, c) => { claims = Object.assign({ email: claims.email }, c); },
};
const admin = { auth: () => auth, firestore: () => ({ collection: (n) => ({ add: async (x) => { trocas.push(Object.assign({ col: n }, x)); } }) }) };
require.cache[require.resolve(fx + "_firebase-admin.js")] = { id: "y", filename: "y", loaded: true, exports: { admin, app: () => {} } };
require.cache[require.resolve(fx + "financeiro.js")] = { id: "f", filename: "f", loaded: true,
  exports: { _papelDe: async (c) => (c.email === "dono@teste.com" ? "dono" : c.email === "adm@teste.com" ? "admin" : null) } };
const F = require(fx + "trocar-academia.js");
const chama = (m, corpo, semToken) => F.handler({ httpMethod: m, headers: semToken ? {} : { authorization: "Bearer tk" }, body: corpo ? JSON.stringify(corpo) : null });

(async () => {
  assert.deepStrictEqual(F._novasClaims({ orgId: "team-yoda", role: "coordenador" }, "39-ranch"), { orgId: "39-ranch", role: "coordenador", orgCasa: "team-yoda" });
  assert.deepStrictEqual(F._novasClaims({ orgId: "39-ranch", role: "treinador", orgCasa: "team-yoda" }, "team-yoda"), { orgId: "team-yoda", role: "treinador", orgCasa: "team-yoda" });
  assert.strictEqual((await chama("POST", { org: "39-ranch" }, true)).statusCode, 401, "sem login");
  claims = { email: "prof@teste.com", orgId: "team-yoda", role: "treinador" };
  let r = await chama("GET"); assert.strictEqual(JSON.parse(r.body).pode, false);
  r = await chama("POST", { org: "39-ranch" }); assert.strictEqual(r.statusCode, 403, "professor não troca");
  assert.strictEqual(claims.orgId, "team-yoda");
  claims = { email: "coord@teste.com", orgId: "39-ranch", role: "coordenador" };
  assert.strictEqual((await chama("POST", { org: "team-yoda" })).statusCode, 403, "coordenação não troca");
  claims = { email: "adm@teste.com", orgId: "team-yoda", role: "treinador" };
  r = await chama("GET"); let j = JSON.parse(r.body);
  assert(j.pode && j.orgAtual === "team-yoda" && j.academias.map((a) => a.org).join() === "team-yoda,39-ranch", r.body);
  assert.strictEqual((await chama("POST", { org: "outra" })).statusCode, 400, "academia desconhecida");
  r = await chama("POST", { org: "39-ranch" }); assert.strictEqual(r.statusCode, 200, r.body);
  assert(claims.orgId === "39-ranch" && claims.orgCasa === "team-yoda" && claims.role === "treinador", JSON.stringify(claims));
  assert(trocas.length === 1 && trocas[0].col === "acessoTrocas" && trocas[0].de === "team-yoda" && trocas[0].para === "39-ranch" && trocas[0].papel === "admin");
  r = await chama("POST", { org: "39-ranch" }); assert(JSON.parse(r.body).igual && trocas.length === 1, "mesma academia: nada muda");
  r = await chama("POST", { org: "team-yoda" }); assert(claims.orgId === "team-yoda" && claims.orgCasa === "team-yoda");
  claims = { email: "dono@teste.com", orgId: "team-yoda", role: "coordenador" };
  r = await chama("POST", { org: "39-ranch" }); assert(r.statusCode === 200 && claims.role === "coordenador" && claims.orgId === "39-ranch", "dono troca e segue coordenador");
  console.log("check-trocar-academia: function ok");
  await telas();
})().catch((e) => { console.error(e); process.exit(1); });

/* ── 2 · telas (painel na Central, /ty/gestao) ── */
async function telas() {
  const CDN = process.env.CDN_DIR || "/tmp/claude-0/-home-user-Teamyoda/f36f7b1a-5380-5cd8-93be-4b9b8aa1980b/scratchpad/cdn";
  if (!fs.existsSync(CDN)) { console.log("check-trocar-academia: telas puladas (sem React/Babel locais; defina CDN_DIR)"); return; }
  const { chromium } = require("playwright");
  const capturas = process.argv[2] || "";
  const raiz = path.join(__dirname, "../../mty");
  /* o Firebase em memória do check-painel-gestao, com as claims lidas do servidor de teste (mudam quando a function troca) */
  const base0 = fs.readFileSync(path.join(__dirname, "check-painel-gestao.js"), "utf8");
  let FAKE = /const FAKE = `([\s\S]*?)`;/.exec(base0)[1];
  const velho = 'getIdTokenResult: function () { return Promise.resolve({ claims: { orgId: F.org || "team-yoda", role: F.papel } }); }';
  assert(FAKE.includes(velho), "Firebase de teste mudou");
  FAKE = FAKE.replace(velho, 'getIdTokenResult: function () { return fetch("/__claims").then(function (r) { return r.json(); }).then(function (c) { return { claims: c }; }); }');
  const LIB = { "react.production.min.js": CDN + "/react-18.3.1/package/umd/react.production.min.js", "react-dom.production.min.js": CDN + "/react-dom-18.3.1/package/umd/react-dom.production.min.js",
    "prop-types.min.js": CDN + "/prop-types-15.8.1/package/prop-types.min.js", "Recharts.js": CDN + "/recharts-2.15.4/package/umd/Recharts.js", "babel.min.js": CDN + "/babel-standalone-7.29.9/package/babel.min.js" };
  const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml" };
  let papelFin = null, posts = 0;
  const srv = http.createServer((q, r) => {
    const u = new URL(q.url, "http://x"); let corpo = ""; q.on("data", (d) => (corpo += d));
    q.on("end", async () => {
      if (u.pathname.startsWith("/ty/")) u.pathname = u.pathname.slice(3);
      if (u.pathname === "/__claims") { r.writeHead(200, { "content-type": "application/json" }); return r.end(JSON.stringify(claims)); }
      if (u.pathname === "/.netlify/functions/trocar-academia") {
        if (q.method === "POST") posts++;
        const x = await F.handler({ httpMethod: q.method, headers: { authorization: q.headers.authorization || "" }, body: corpo || null });
        r.writeHead(x.statusCode, x.headers); return r.end(x.body);
      }
      if (u.pathname.startsWith("/.netlify/functions/")) { r.writeHead(200, { "content-type": "application/json" }); return r.end(u.pathname.endsWith("/financeiro") ? JSON.stringify({ papel: papelFin }) : "{}"); }
      let rel = u.pathname === "/gestao" || u.pathname === "/treinador" ? "/index.html" : decodeURIComponent(u.pathname);
      if (rel.endsWith("/")) rel += "index.html";
      const f = path.join(raiz, rel);
      if (f.startsWith(raiz) && fs.existsSync(f) && fs.statSync(f).isFile()) { r.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream" }); return r.end(fs.readFileSync(f)); }
      r.writeHead(404); r.end();
    });
  }).listen(0);
  const base = "http://localhost:" + srv.address().port;
  const b = await chromium.launch({ args: ["--no-sandbox"] }), erros = [];
  async function abrir(email, caminho) {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: "block" });
    await ctx.addInitScript((f) => { window.__FAKE = f; try { localStorage.setItem("ql-onboarding-dispensado", "1"); } catch (e) { /* ok */ } }, { papel: claims.role, email });
    await ctx.route(/^https?:\/\/(?!localhost)/, (rota) => {
      const url = rota.request().url(), nome = url.split("?")[0].split("/").pop();
      if (/firebase-app-compat/.test(url)) return rota.fulfill({ contentType: "text/javascript", body: FAKE });
      if (/unpkg\.com/.test(url)) { const k = Object.keys(LIB).find((x) => nome === x); if (k) return rota.fulfill({ contentType: "text/javascript", body: fs.readFileSync(LIB[k]) }); }
      rota.fulfill({ contentType: /fonts/.test(url) ? "text/css" : "text/javascript", body: "" });
    });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => erros.push(email + ": " + e.message)); p.on("dialog", (d) => d.accept());
    await p.goto(base + caminho);
    await p.waitForSelector("[data-menu-lateral]", { timeout: 120000 });
    return p;
  }
  const fechaNovidades = async (p) => { const bt = p.getByRole("button", { name: /Entendi/ }); if (await bt.count()) await bt.first().click().catch(() => {}); };

  /* administrativo: Team Yoda → 39 Ranch → volta */
  claims = { email: "adm@teste.com", orgId: "team-yoda", role: "treinador" }; papelFin = "admin";
  let p = await abrir("adm@teste.com", "/ty/gestao");
  await p.waitForSelector("[data-troca-academia]", { timeout: 60000 }); await fechaNovidades(p);
  assert.strictEqual(await p.getAttribute('[data-academia="team-yoda"]', "aria-pressed"), "true");
  assert(!(await p.locator("[data-faixa-academia]").count()), "na academia de origem, sem faixa");
  assert(/Ir para o 39 Ranch/.test(await p.innerText("[data-menu-lateral]")), "menu tem a troca");
  if (capturas) { fs.mkdirSync(capturas, { recursive: true }); await p.screenshot({ path: path.join(capturas, "troca-team-yoda.png") }); }
  await Promise.all([p.waitForNavigation({ timeout: 60000 }), p.click('[data-academia="39-ranch"]')]);
  await p.waitForSelector("[data-faixa-academia]", { timeout: 120000 }); await fechaNovidades(p);
  assert(claims.orgId === "39-ranch" && claims.orgCasa === "team-yoda", JSON.stringify(claims));
  assert(/Você está no 39 Ranch/.test(await p.innerText("[data-faixa-academia]")) && /Voltar para o Team Yoda/.test(await p.innerText("[data-faixa-academia]")));
  await p.waitForSelector("[data-troca-academia]");
  assert.strictEqual(await p.getAttribute('[data-academia="39-ranch"]', "aria-pressed"), "true");
  assert.strictEqual(await p.evaluate(() => typeof ORIGEM_PUBLICA === "string" ? ORIGEM_PUBLICA : ""), "https://app.39tennis.com.br", "links públicos do 39 Ranch pelo endereço dele");
  assert(/Ir para o Team Yoda/.test(await p.innerText("[data-menu-lateral]")));
  if (capturas) await p.screenshot({ path: path.join(capturas, "troca-39-ranch.png") });
  await Promise.all([p.waitForNavigation({ timeout: 60000 }), p.click("[data-voltar-academia]")]);
  await p.waitForSelector("[data-troca-academia]", { timeout: 120000 });
  assert(claims.orgId === "team-yoda" && !(await p.locator("[data-faixa-academia]").count()), "voltou ao Team Yoda");
  assert.strictEqual(await p.evaluate(() => ORIGEM_PUBLICA), "https://teamyoda.com.br");
  await p.close();

  /* atalho da Central: ?academia=39-ranch&aba=agenda troca e mantém a aba */
  p = await abrir("adm@teste.com", "/ty/gestao?academia=39-ranch&aba=agenda");
  await p.waitForSelector("[data-faixa-academia]", { timeout: 120000 });
  assert(claims.orgId === "39-ranch", "trocou pelo endereço");
  assert(!/academia=/.test(p.url()) && /aba=agenda/.test(p.url()), "endereço sem o parâmetro, com a aba: " + p.url());
  await p.close();
  /* já no 39 Ranch, ?academia=39-ranch não troca de novo */
  const antes = posts;
  p = await abrir("adm@teste.com", "/ty/gestao?academia=39-ranch");
  await p.waitForSelector("[data-faixa-academia]", { timeout: 120000 }); await p.waitForTimeout(800);
  assert(posts === antes && !/academia=/.test(p.url()), "mesma academia: só limpa o endereço");
  await p.close();

  /* coordenação (sem papel no Financeiro): sem botão e o atalho não troca */
  claims = { email: "coord@teste.com", orgId: "39-ranch", role: "coordenador" }; papelFin = null;
  const postsAntes = posts;
  p = await abrir("coord@teste.com", "/gestao?academia=team-yoda");
  await p.waitForTimeout(1500);
  assert(!(await p.locator("[data-troca-academia]").count()) && !/Ir para o/.test(await p.innerText("[data-menu-lateral]")), "coordenação sem troca");
  assert(posts === postsAntes && claims.orgId === "39-ranch" && !/academia=/.test(p.url()), "atalho ignorado: " + p.url());
  await p.close();

  assert.deepStrictEqual(erros, [], "erros na página: " + erros.join(" | "));
  await b.close(); srv.close();
  console.log("check-trocar-academia: telas ok");
}
