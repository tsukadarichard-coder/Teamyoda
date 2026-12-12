/* Painel de gestão do Team Yoda (teamyoda.com.br/gestao, 18/11/2026): o app inteiro (mty/index.html) num servidor local, com
   React/Babel locais e um Firebase em memória.
   · app dos professores (/treinador): sem o grupo "Gestão da academia" nem "Equipe da organização"; Agenda continua;
     abrir uma tela de gestão no app manda para /gestao?aba=…;
   · painel (/gestao): só as telas de gestão da conta (coordenação: aulas da equipe, relatório, equipe; dono: + financeiro e
     padrão de atendimento), com a tela inicial de atalhos; professor vê que o painel é da coordenação.
   Rode: node tests/check-painel-gestao.js [pasta-das-capturas] */
const fs = require("fs"), path = require("path"), http = require("http"), assert = require("assert");
const { chromium } = require("playwright");
const CDN = process.env.CDN_DIR || "/tmp/claude-0/-home-user-Teamyoda/f36f7b1a-5380-5cd8-93be-4b9b8aa1980b/scratchpad/cdn";
if (!fs.existsSync(CDN)) { console.log("check-painel-gestao: pulado (sem React/Babel locais; defina CDN_DIR)"); process.exit(0); }
const capturas = process.argv[2] || "";
const raiz = path.join(__dirname, "../../mty");
const html = fs.readFileSync(path.join(raiz, "index.html"), "utf8");
const dono = (/const DONOS_FINANCEIRO = \["([^"]+)"/.exec(html) || [])[1];
/* netlify.toml: /gestao abre o app sem redirecionar (a Netlify trata /gestao e /gestao/ como o mesmo endereço; uma regra
   "/gestao/ → /gestao" virou laço de redirecionamento em 18/11/2026) */
{
  const toml = fs.readFileSync(path.join(__dirname, "../../netlify.toml"), "utf8");
  const regras = toml.split("[[redirects]]").slice(1).map((r) => ({ from: (/from\s*=\s*"([^"]+)"/.exec(r) || [])[1], to: (/to\s*=\s*"([^"]+)"/.exec(r) || [])[1], status: Number((/status\s*=\s*(\d+)/.exec(r) || [])[1]) }));
  const daGestao = regras.filter((r) => /^\/gestao/.test(r.from || ""));
  assert(daGestao.length && daGestao.every((r) => r.status === 200), "regras de /gestao só reescrevem (200): " + JSON.stringify(daGestao));
  assert(!regras.some((r) => /^\/gestao/.test(r.to || "")), "nenhuma regra manda para /gestao (laço)");
  assert.deepStrictEqual(daGestao.find((r) => r.from === "/gestao"), { from: "/gestao", to: "/index.html", status: 200 });
  /* app instalado (manifest.json) só cobre /treinador: no Android, o link do painel (/gestao) abre no navegador, não dentro do app (25/11/2026) */
  const man = JSON.parse(fs.readFileSync(path.join(__dirname, "../../mty/manifest.json"), "utf8"));
  assert(man.scope === "/treinador" && !"/gestao".startsWith(man.scope) && ("/" + man.start_url.replace(/^\.\//, "")).startsWith(man.scope), "escopo do app: " + man.scope);
}
assert(dono, "lista de donos do Financeiro");
const FAKE = `window.firebase = (function () {
  var F = window.__FAKE || {}, store = F.store ? JSON.parse(JSON.stringify(F.store)) : {}, ouv = [];
  var J = function (v) { return JSON.parse(JSON.stringify(v)); };
  function notificar() { ouv.slice().forEach(function (o) { o(); }); }
  function snapDoc(p) { var v = store[p]; return { id: p.split("/").pop(), exists: v !== undefined, data: function () { return v === undefined ? undefined : J(v); }, metadata: { hasPendingWrites: false }, ref: docRef(p) }; }
  function docRef(p) { return { id: p.split("/").pop(), path: p, collection: function (n) { return colRef(p + "/" + n); },
    get: function () { return Promise.resolve(snapDoc(p)); },
    set: function (v, o) { store[p] = o && o.merge ? Object.assign({}, store[p] || {}, J(v)) : J(v); setTimeout(notificar, 0); return Promise.resolve(); },
    update: function (v) { store[p] = Object.assign({}, store[p] || {}, J(v)); setTimeout(notificar, 0); return Promise.resolve(); },
    delete: function () { delete store[p]; setTimeout(notificar, 0); return Promise.resolve(); },
    onSnapshot: function (cb) { var f = function () { cb(snapDoc(p)); }; ouv.push(f); setTimeout(f, 0); return function () { var i = ouv.indexOf(f); if (i >= 0) ouv.splice(i, 1); }; } }; }
  function colRef(p, filtros, lim) { filtros = filtros || [];
    var docs = function () { var ks = Object.keys(store).filter(function (k) { return k.indexOf(p + "/") === 0 && k.slice(p.length + 1).indexOf("/") < 0; })
      .filter(function (k) { return filtros.every(function (f) { return f[1] === "==" ? store[k][f[0]] === f[2] : f[1] === "array-contains" ? (store[k][f[0]] || []).indexOf(f[2]) >= 0 : true; }); });
      if (lim) ks = ks.slice(0, lim); return ks.map(snapDoc); };
    var res = function () { var d = docs(); return { docs: d, size: d.length, empty: !d.length, forEach: function (g) { d.forEach(g); }, docChanges: function () { return []; } }; };
    return { doc: function (id) { return docRef(p + "/" + (id || "id" + Math.random().toString(36).slice(2))); },
      add: function (v) { var r = docRef(p + "/id" + Math.random().toString(36).slice(2)); return r.set(v).then(function () { return r; }); },
      where: function (c, o, v) { return colRef(p, filtros.concat([[c, o, v]]), lim); }, orderBy: function () { return colRef(p, filtros, lim); }, limit: function (n) { return colRef(p, filtros, n); },
      get: function () { return Promise.resolve(res()); },
      onSnapshot: function (cb) { var f = function () { cb(res()); }; ouv.push(f); setTimeout(f, 0); return function () { var i = ouv.indexOf(f); if (i >= 0) ouv.splice(i, 1); }; } }; }
  var db = { collection: function (n) { return colRef(n); }, settings: function () {}, enablePersistence: function () { return Promise.resolve(); },
    runTransaction: function (fn) { return fn({ get: function (r) { return r.get(); }, set: function (r, v, o) { r.set(v, o); }, update: function (r, v) { r.update(v); }, delete: function (r) { r.delete(); } }); } };
  var user = { uid: "u-" + (F.papel || "x"), email: F.email, displayName: "Conta teste", getIdToken: function () { return Promise.resolve("tk"); },
    getIdTokenResult: function () { return Promise.resolve({ claims: { orgId: F.org || "team-yoda", role: F.papel } }); } };
  var auth = { currentUser: user, onAuthStateChanged: function (cb) { setTimeout(function () { cb(user); }, 0); return function () {}; },
    signInWithEmailAndPassword: function () { return Promise.resolve({ user: user }); }, signOut: function () { return Promise.resolve(); }, sendPasswordResetEmail: function () { return Promise.resolve(); } };
  var fs = function () { return db; }; fs.FieldValue = {};
  return { apps: [], initializeApp: function () { this.apps.push({}); }, firestore: fs, auth: function () { return auth; } };
})();`;
const LIB = { "react.production.min.js": CDN + "/react-18.3.1/package/umd/react.production.min.js", "react-dom.production.min.js": CDN + "/react-dom-18.3.1/package/umd/react-dom.production.min.js",
  "prop-types.min.js": CDN + "/prop-types-15.8.1/package/prop-types.min.js", "Recharts.js": CDN + "/recharts-2.15.4/package/umd/Recharts.js", "babel.min.js": CDN + "/babel-standalone-7.29.9/package/babel.min.js" };
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml" };
const viaCentral = [], pedidosFin = [];
const srv = http.createServer((q, r) => {
  const u = new URL(q.url, "http://x");
  /* a Central repassa /ty/* para este site (central/netlify.toml): aqui o servidor de teste faz o mesmo */
  if (u.pathname.startsWith("/ty/")) { if (u.pathname.startsWith("/ty/.netlify/")) viaCentral.push(u.pathname); u.pathname = u.pathname.slice(3); }
  if (u.pathname.startsWith("/.netlify/functions/")) { r.writeHead(200, { "content-type": "application/json" }); return r.end(u.pathname.endsWith("/financeiro") ? '{"papel":null}' : "{}"); }
  let rel = u.pathname === "/gestao" || u.pathname === "/treinador" ? "/index.html" : decodeURIComponent(u.pathname);
  if (rel.endsWith("/")) rel += "index.html";
  const f = path.join(raiz, rel);
  if (f.startsWith(raiz) && fs.existsSync(f) && fs.statSync(f).isFile()) { r.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream" }); return r.end(fs.readFileSync(f)); }
  r.writeHead(404); r.end();
}).listen(0);
const base = "http://localhost:" + srv.address().port;
(async () => {
  const b = await chromium.launch({ args: ["--no-sandbox"] });
  const erros = [];
  const abrir = async (papel, email, caminho, papelFin, org, extra) => {
    extra = extra || {};
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: "block" });
    if (extra.rotaFin) await ctx.route(/\/\.netlify\/functions\/financeiro/, extra.rotaFin);
    else if (papelFin) await ctx.route(/\/\.netlify\/functions\/financeiro/, (rota) => pedidosFin.push(rota.request().url()) && rota.fulfill({ contentType: "application/json", body: JSON.stringify(/visao=completa/.test(rota.request().url()) ? { papel: papelFin, mes: "2026-12", academias: [], acesso: null } : { papel: papelFin }) }));
    await ctx.addInitScript((f) => { window.__FAKE = f; try { localStorage.setItem("ql-onboarding-dispensado", "1"); } catch (e) { /* ok */ } }, { papel, email, org, store: extra.store });
    await ctx.route(/^https?:\/\/(?!localhost)/, (rota) => {
      const url = rota.request().url(), nome = url.split("?")[0].split("/").pop();
      if (/firebase-app-compat/.test(url)) return rota.fulfill({ contentType: "text/javascript", body: FAKE });
      if (/unpkg\.com/.test(url)) { const k = Object.keys(LIB).find((x) => nome === x); if (k) return rota.fulfill({ contentType: "text/javascript", body: fs.readFileSync(LIB[k]) }); }
      rota.fulfill({ contentType: /fonts/.test(url) ? "text/css" : "text/javascript", body: "" });
    });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => erros.push(papel + " " + caminho + ": " + e.message)); p.on("dialog", (d) => d.accept());
    await p.goto(base + caminho);
    return p;
  };
  const menu = (p) => p.innerText("[data-menu-lateral]");
  const fechaNovidades = async (p) => { const bt = p.getByRole("button", { name: /Entendi/ }); if (await bt.count()) await bt.first().click().catch(() => {}); };

  /* 1. coordenação no app dos professores */
  let p = await abrir("coordenador", "coord@teste.com", "/treinador");
  await p.waitForSelector("[data-menu-lateral]", { timeout: 120000 }); await p.waitForTimeout(800); await fechaNovidades(p);
  let m = await menu(p);
  assert(/Agenda/.test(m) && /Grupos/i.test(m) && /Treino e análise/i.test(m), "app segue com Agenda e os grupos dos professores:\n" + m);
  assert(!/Gestão da academia/i.test(m) && !/Equipe da organização/i.test(m) && !/Aulas da equipe/i.test(m) && !/Relatório de aulas/i.test(m), "gestão fora do app:\n" + m);
  if (capturas) await p.screenshot({ path: path.join(capturas, "app-sem-gestao.png") });
  /* tela de gestão guardada da navegação antiga não abre mais no app */
  await p.evaluate(() => { sessionStorage.setItem("mty:nav:aba", "aulas-equipe"); location.reload(); });
  await p.waitForSelector("[data-menu-lateral]", { timeout: 60000 }); await p.waitForTimeout(600);
  assert(/\/treinador$/.test(p.url()) && !/Aulas da equipe/.test(await p.innerText("main")), "app volta para Hoje");
  await p.close();

  /* 2. Team Yoda (26/11/2026, "Deixe na central e pode tirar o acesso do coordenador"): /gestao vai para a Central e, lá, a
     coordenação não entra */
  p = await abrir("coordenador", "coord@teste.com", "/gestao");
  await p.waitForURL(/central-tsukada\.netlify\.app\/ty\/gestao/, { timeout: 120000 });
  await p.close();
  p = await abrir("coordenador", "coord@teste.com", "/ty/gestao");
  await p.waitForSelector("[data-gestao-sem-acesso]", { timeout: 120000 });
  assert(/fica na Central, só para o Richard, o Head Trainer e o administrativo/.test(await p.innerText("[data-gestao-sem-acesso]")), "coordenação do Team Yoda sem a gestão");
  await p.close();

  /* 2b. coordenação de outra academia (39 Ranch) segue com o painel no próprio endereço */
  p = await abrir("coordenador", "coord@teste.com", "/gestao", null, "39-ranch");
  await p.waitForSelector("[data-gestao-inicio]", { timeout: 120000 }); await fechaNovidades(p);
  m = await menu(p);
  assert(/Gestão da academia/i.test(m) && /Aulas da equipe/.test(m) && /Relatório de aulas/.test(m) && /Equipe da organização/.test(m), "itens da coordenação no painel:\n" + m);
  assert(!/Jogadores/.test(m) && !/Grupos/i.test(m) && !/Agenda/.test(m) && !/Financeiro/.test(m), "painel sem o app dos professores e sem Financeiro para a coordenação:\n" + m);
  assert(/Gestão/.test(await p.title()), "título do painel: " + (await p.title()));
  const atalhos = await p.locator("[data-atalho-gestao]").evaluateAll((l) => l.map((x) => x.getAttribute("data-atalho-gestao")));
  assert(atalhos.includes("equipe") && atalhos.includes("relatorio") && atalhos.includes("aulas-equipe") && !atalhos.includes("financeiro"), "atalhos: " + atalhos.join(","));
  if (capturas) await p.screenshot({ path: path.join(capturas, "painel-gestao.png") });
  await p.locator('[data-atalho-gestao="equipe"]').evaluate((e) => e.click());
  await p.waitForFunction(() => !document.querySelector("[data-gestao-inicio]"));
  /* tela que não é de gestão pedida no painel volta para o início */
  await p.evaluate(() => sessionStorage.clear());
  await p.goto(base + "/gestao?aba=dashboard"); await p.waitForSelector("[data-gestao-inicio]", { timeout: 60000 });
  /* atalho vindo do app: /gestao?aba=… abre direto na tela */
  await p.goto(base + "/gestao?aba=relatorio"); await p.waitForSelector("[data-menu-lateral]", { timeout: 60000 }); await p.waitForTimeout(800);
  assert(!(await p.$("[data-gestao-inicio]")), "abriu direto no relatório de aulas");
  /* fora da Central, os links seguem o endereço de onde o painel abriu */
  assert.strictEqual(await p.evaluate(() => ORIGEM_PUBLICA), base, "fora da Central, o próprio endereço");
  assert(!(await p.$("[data-voltar-central]")), "sem Voltar para a Central fora dela");
  await p.close();

  /* 3. dono: financeiro e padrão de atendimento no painel, e fora do app */
  p = await abrir("coordenador", dono, "/ty/gestao");
  await p.waitForSelector("[data-gestao-inicio]", { timeout: 120000 }); await fechaNovidades(p);
  m = await menu(p);
  assert(/Financeiro/.test(m) && /Padrão de atendimento/.test(m), "dono vê Financeiro e Padrão de atendimento:\n" + m);
  await p.close();
  p = await abrir("coordenador", dono, "/treinador");
  await p.waitForSelector("[data-menu-lateral]", { timeout: 120000 }); await p.waitForTimeout(800);
  m = await menu(p);
  assert(!/Financeiro/.test(m) && !/Padrão de atendimento/.test(m), "Financeiro fora do app:\n" + m);
  await p.close();

  /* 3b. acesso total (25/11/2026): o Richard e o administrativo, com conta de professor, veem todas as telas do painel */
  const TODAS = ["quadras", "grade-aulas", "clientes", "torneios", "eventos", "aulas-equipe", "relatorio", "atendimento", "equipe"];
  for (const [quem, email, fin, propria] of [["dono", dono, null, "financeiro"], ["administrativo", "adm@teste.com", "admin", "cobranca"]]) {
    p = await abrir("treinador", email, "/ty/gestao", fin);
    await p.waitForSelector("[data-gestao-inicio]", { timeout: 120000 }); await fechaNovidades(p); await p.waitForTimeout(600);
    const at = await p.locator("[data-atalho-gestao]").evaluateAll((l) => l.map((x) => x.getAttribute("data-atalho-gestao")));
    assert(TODAS.concat([propria]).every((v) => at.includes(v)), quem + " vê todas as telas: " + at.join(","));
    assert(at.includes("cobranca") && at.includes("financeiro"), quem + ": Financeiro e Cobrança do Richard e do administrativo (Financeiro do administrativo desde 8/12/2026)");
    await p.goto(base + "/ty/gestao?aba=eventos"); await p.waitForSelector("[data-menu-lateral]", { timeout: 60000 }); await p.waitForTimeout(800);
    assert(!(await p.$("[data-gestao-inicio]")) && /Eventos/.test(await p.innerText("main")), quem + " abre Eventos");
    await p.goto(base + "/ty/gestao?aba=equipe"); await p.waitForSelector("[data-menu-lateral]", { timeout: 60000 }); await p.waitForTimeout(800);
    assert(!(await p.$("[data-gestao-inicio]")), quem + " abre Equipe da organização");
    /* Agenda de aulas no painel (8/12/2026): academia toda, sem abrir a sessão da aula */
    assert(at.includes("agenda") && at.includes("reposicoes"), quem + " tem a Agenda de aulas e as Reposições: " + at.join(","));
    await p.goto(base + "/ty/gestao?aba=agenda"); await p.waitForSelector("[data-menu-lateral]", { timeout: 60000 }); await p.waitForTimeout(1000);
    const tag = await p.innerText("main");
    assert(!(await p.$("[data-gestao-inicio]")) && /Agenda/.test(tag) && /\+ Agendar/.test(tag) && !/seus horários/.test(tag), quem + " abre a Agenda da academia toda: " + tag.slice(0, 300));
    if (capturas) await p.screenshot({ path: path.join(capturas, "painel-agenda-" + quem + ".png") });
    if (fin === "admin") {
      /* Financeiro completo para o administrativo (8/12/2026): abre a tela, pede a visão completa, sem "Acesso administrativo" */
      pedidosFin.length = 0;
      await p.goto(base + "/ty/gestao?aba=financeiro"); await p.waitForSelector("[data-menu-lateral]", { timeout: 60000 }); await p.waitForTimeout(1200);
      const tm = await p.innerText("main");
      assert(/Financeiro/.test(tm) && /Importar planilha/.test(tm) && !/Acesso administrativo/.test(tm) && !(await p.$("[data-gestao-inicio]")), "administrativo abre o Financeiro: " + tm.slice(0, 300));
      assert(pedidosFin.some((x) => /visao=completa/.test(x)), "pede a visão completa: " + pedidosFin.join(","));
    }
    if (capturas) await p.screenshot({ path: path.join(capturas, "painel-total-" + quem + ".png") });
    await p.close();
  }
  /* 3c. implantação pela gestão (8/12/2026): Novo aluno na Cobrança abre o Plano do aluno; filtro "Sem aula marcada";
     Turmas e duplas sem horário no painel */
  {
    const totais = { aReceber: 0, recebido: 0, emAberto: 0, atrasados: 0, valorAtrasado: 0, pendencias: 0, pagoProfessores: 0, aPagarProfessores: 0 };
    const alunosCob = [{ id: "a1", nome: "Ana Souza", planos: [{ id: "p1", tipo: "individual", valor: 400 }], temPlano: true, semAula: ["Aulas individuais"], professorNome: "Prof Um", turmas: [] }];
    const posts = [];
    const rotaFin = (rota) => {
      const q = rota.request(), url = q.url();
      if (q.method() === "POST") {
        const corpo = JSON.parse(q.postData() || "{}"); posts.push(corpo);
        if (corpo.acao === "alunoNovo" && /ana/i.test(corpo.aluno.nome) && !corpo.mesmoAssim) return rota.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: false, repetido: { id: "a1", nome: "Ana Souza" } }) });
        if (corpo.acao === "alunoNovo") { alunosCob.push({ id: "a2", nome: corpo.aluno.nome, planos: [], temPlano: false, semAula: [], novoNaGestao: true, professorNome: "Prof Um", turmas: [] }); return rota.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: true, aluno: { id: "a2", nome: corpo.aluno.nome } }) }); }
        return rota.fulfill({ contentType: "application/json", body: '{"ok":true}' });
      }
      const corpo = /visao=cobranca/.test(url) ? { papel: "admin", mes: "2026-12", academias: [{ org: "team-yoda", nome: "Team Yoda", cobrar: [], alunos: alunosCob, equipe: [{ uid: "p1", nome: "Prof Um" }], professores: [], pendencias: [], totais }] } : { papel: "admin" };
      return rota.fulfill({ contentType: "application/json", body: JSON.stringify(corpo) });
    };
    const lista = [{ id: "a1", nome: "Ana Souza", horarios: [] }, { id: "a3", nome: "Bia Ramos", horarios: [] }, { id: "a4", nome: "Caio Dias", horarios: [] }];
    p = await abrir("treinador", "adm@teste.com", "/ty/gestao?aba=cobranca", "admin", null, { rotaFin, store: { "orgs/team-yoda/dados/mty:alunos:v2": { value: JSON.stringify(lista) } } });
    await p.waitForSelector("[data-menu-lateral]", { timeout: 120000 }); await fechaNovidades(p);
    await p.getByRole("button", { name: /Sem aula marcada \(1\)/ }).click();
    assert(/Ana Souza/.test(await p.innerText("[data-cobranca-sem-aula]")) && /Aulas individuais/.test(await p.innerText("[data-cobranca-sem-aula]")), "filtro sem aula marcada");
    await p.getByRole("button", { name: "+ Novo aluno" }).click();
    await p.fill("[data-novo-nome]", "Ana Souza");
    await p.selectOption("[data-novo-professor]", "p1");
    await p.getByRole("button", { name: "Cadastrar e abrir o plano" }).click();
    await p.waitForSelector("[data-novo-repetido]");
    await p.fill("[data-novo-nome]", "Bruno Lima");
    await p.getByRole("button", { name: "Cadastrar e abrir o plano" }).click();
    await p.waitForSelector("[data-editor-plano]", { timeout: 20000 });
    const novo = posts.filter((x) => x.acao === "alunoNovo").pop();
    assert(novo && novo.org === "team-yoda" && novo.aluno.nome === "Bruno Lima" && novo.aluno.professorUid === "p1", "pedido do aluno novo: " + JSON.stringify(novo));
    assert(/Bruno Lima/.test(await p.getAttribute("[data-editor-plano]", "aria-label")), "abre o plano do aluno novo");
    if (capturas) await p.screenshot({ path: path.join(capturas, "painel-novo-aluno-plano.png") });
    /* Turmas e duplas */
    assert(/Turmas e duplas/.test(await menu(p)), "menu com Turmas e duplas");
    await p.goto(base + "/ty/gestao?aba=turmas-gestao"); await p.waitForSelector("[data-turmas-gestao]", { timeout: 60000 }); await fechaNovidades(p);
    await p.getByRole("button", { name: "+ Nova dupla" }).click();
    await p.fill("[data-turma-nome]", "Ana e Bia");
    for (const nome of ["Ana", "Bia", "Caio"]) { await p.fill("[data-turma-busca]", nome); await p.locator("[data-turma-add]").first().click(); }
    await p.getByRole("button", { name: "Salvar" }).click();
    assert(/no máximo 2/.test(await p.innerText("[data-form-turma-gestao]")), "dupla com no máximo 2");
    await p.getByRole("button", { name: "Tirar Caio Dias" }).click();
    await p.getByRole("button", { name: "Salvar" }).click();
    await p.waitForSelector("[data-turma-gestao]");
    const linha = await p.innerText("[data-turma-gestao]");
    assert(/Ana e Bia/.test(linha) && /Dupla/.test(linha) && /sem horário ainda/.test(linha) && /Ana Souza, Bia Ramos/.test(linha), "dupla criada sem horário: " + linha);
    if (capturas) await p.screenshot({ path: path.join(capturas, "painel-turmas-duplas.png") });
    await p.close();
    /* a coordenação da 39 Ranch não tem Turmas e duplas no painel */
    p = await abrir("coordenador", "coord@teste.com", "/gestao", null, "39-ranch");
    await p.waitForSelector("[data-gestao-inicio]", { timeout: 120000 });
    assert(!/Turmas e duplas/.test(await menu(p)), "coordenação da 39 Ranch sem Turmas e duplas");
    await p.close();
  }
  /* dentro da Central (25/11/2026): o mesmo painel em /ty/gestao; as functions passam por /ty/.netlify/functions; links públicos
     com o endereço do Team Yoda; volta para a Central */
  pedidosFin.length = 0;
  p = await abrir("treinador", "adm@teste.com", "/ty/gestao", "admin");
  await p.waitForSelector("[data-gestao-inicio]", { timeout: 120000 }); await fechaNovidades(p); await p.waitForTimeout(600);
  const atC = await p.locator("[data-atalho-gestao]").evaluateAll((l) => l.map((x) => x.getAttribute("data-atalho-gestao")));
  assert(TODAS.concat(["cobranca"]).every((v) => atC.includes(v)), "na Central, o administrativo vê todas as telas: " + atC.join(","));
  assert(pedidosFin.length && pedidosFin.every((x) => /\/ty\/\.netlify\/functions\/financeiro/.test(x)), "functions pela Central: " + pedidosFin.join(","));
  assert.strictEqual(await p.evaluate(() => ORIGEM_PUBLICA), "https://teamyoda.com.br", "links públicos com o endereço do Team Yoda");
  assert.strictEqual(await p.getAttribute("[data-voltar-central]", "href"), "/", "voltar para a Central");
  assert(/Voltar para a Central/.test(await menu(p)), "menu com Voltar para a Central");
  await p.goto(base + "/ty/gestao?aba=eventos"); await p.waitForSelector("[data-menu-lateral]", { timeout: 60000 }); await p.waitForTimeout(800);
  assert(!(await p.$("[data-gestao-inicio]")) && /Eventos/.test(await p.innerText("main")), "aviso da Central abre Eventos");
  if (capturas) await p.screenshot({ path: path.join(capturas, "painel-na-central.png") });
  await p.close();
  const toml = fs.readFileSync(path.join(raiz, "..", "central", "netlify.toml"), "utf8");
  assert(/from = "\/ty\/gestao"\s+to = "https:\/\/app\.39tennis\.com\.br\/gestao"\s+status = 200/.test(toml) && /from = "\/ty\/\*"\s+to = "https:\/\/app\.39tennis\.com\.br\/:splat"\s+status = 200/.test(toml), "Central repassa /ty/* ao Team Yoda");
  assert(/const GESTAO_TY = "\/ty\/gestao(\?academia=team-yoda)?"/.test(fs.readFileSync(path.join(raiz, "..", "central", "index.html"), "utf8")), "o atalho da Central abre a gestão dentro dela");

  /* no app, o administrativo continua sem a gestão */
  p = await abrir("treinador", "adm@teste.com", "/treinador", "admin");
  await p.waitForSelector("[data-menu-lateral]", { timeout: 120000 }); await p.waitForTimeout(800);
  m = await menu(p);
  assert(!/Gestão da academia|Equipe da organização|Eventos|Quadras/.test(m), "app do administrativo sem gestão:\n" + m);
  await p.close();

  /* 4. professor no painel */
  p = await abrir("treinador", "prof@teste.com", "/ty/gestao");
  await p.waitForSelector("[data-gestao-sem-acesso]", { timeout: 120000 });
  assert(/fica na Central/.test(await p.innerText("[data-gestao-sem-acesso]")));
  await p.close();

  const reais = erros.filter((e) => !/tailwind|ResizeObserver/i.test(e));
  assert.deepStrictEqual(reais, [], "erros de JS: " + reais.join(" | "));
  console.log("check-painel-gestao: ok");
  await b.close(); srv.close();
})().catch((e) => { console.error(e.message || e); process.exit(1); });
