/* Percebi enxuto (12/12/2026): entrada curta, primeiro registro sem conta, "O que o Percebi notou" sem IA,
   "Ontem você percebeu" no dia seguinte e a camada de jogo fora da navegação.
   FOTOS=<pasta> tira fotos (iPhone 13, modo escuro). */
const http = require("http"), fs = require("fs"), path = require("path");
const { chromium, devices } = require("playwright");
const RAIZ = path.join(__dirname, "..", "..", "michi-site");
const FB = `window.firebase={apps:[],initializeApp(c){this.apps.push(c)},auth(){return window.__auth}};window.__auth={_u:null,onAuthStateChanged(cb){setTimeout(()=>cb(null),0)},async signOut(){},async sendPasswordResetEmail(){}};`;
let falhas = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FALHA ") + m); if (!c) falhas++; };
const FOTOS = process.env.FOTOS || "";
const k = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
(async () => {
  const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split("?")[0]); if (p.endsWith("/")) p += "index.html"; const f = p === "/mty-nuvem.js" ? path.join(__dirname, "..", "..", "mty", "mty-nuvem.js") : path.join(RAIZ, p); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } const t = { js: "text/javascript", svg: "image/svg+xml", webp: "image/webp", png: "image/png", html: "text/html; charset=utf-8" }[p.split(".").pop()] || "application/octet-stream"; r.writeHead(200, { "content-type": t }); fs.createReadStream(f).pipe(r); }).listen(0);
  const base = "http://localhost:" + srv.address().port, b = await chromium.launch(), erros = [];
  const foto = async (p, n) => { if (FOTOS) await p.screenshot({ path: path.join(FOTOS, n + ".png"), fullPage: true }); };
  const ctx = await b.newContext({ ...devices["iPhone 13"], deviceScaleFactor: FOTOS ? 2 : 1, colorScheme: "dark" });
  await ctx.route("https://www.gstatic.com/firebasejs/**/firebase-app-compat.js", (r) => r.fulfill({ contentType: "text/javascript", body: FB }));
  await ctx.route("**/api/michi", (r) => r.fulfill({ contentType: "application/json", body: "{}" }));
  const p = await ctx.newPage(); p.on("pageerror", (e) => erros.push(e.message));

  /* 1. entrada curta */
  await p.goto(base + "/"); await p.waitForTimeout(800);
  ok(!/conheca/.test(p.url()) && await p.isVisible("text=Em dois minutos por dia, registre uma cena") && await p.isVisible("#bvComecar") && await p.isVisible("a.bv-conta"), "entrada: uma tela com a promessa, o botão e Já tenho conta");
  ok(await p.evaluate(() => document.querySelector(".nav").hidden), "entrada sem menu");
  await foto(p, "1-entrada");
  await p.click("#bvComecar"); await p.waitForTimeout(600);
  ok(await p.isVisible("h1 >> text=Como você chega agora?") && await p.isVisible("text=Sem conta"), "o botão leva direto ao primeiro registro, sem conta");
  await foto(p, "2-primeiro-registro");

  /* 2. primeiro registro: O que o Percebi notou (sem IA) */
  await p.click('[data-a=chegada][data-v="tranquilo"]'); await p.waitForTimeout(200);
  await p.fill("#textoHoje", "o café com a minha irmã me deixou leve"); await p.click("#extrasHoje summary"); await p.click('#extrasHoje [data-a=energia][data-n="4"]');
  await p.click("#btnGuardar"); await p.waitForTimeout(800);
  ok(await p.isVisible(".frase-hero >> text=o café com a minha irmã") && await p.isVisible(".leitura-dia >> text=O que o Percebi notou") && await p.isVisible("text=Um dia de energia boa"), "depois do primeiro registro: a frase e O que o Percebi notou");
  ok(await p.isVisible("text=Faltam 2."), "notou: quanto falta para o primeiro padrão (número real)");
  ok(!(await p.isVisible(".jornada-linha")) && !(await p.isVisible("text=Dia 1 de 30")), "sem a linha da jornada de 30 dias");
  await foto(p, "3-notou");
  const salvo = await p.evaluate(() => JSON.parse(localStorage.getItem("percebi:aparelho")));
  ok(salvo && Object.values(salvo.dias).some((x) => x.texto === "o café com a minha irmã me deixou leve"), "guardado só neste aparelho");
  await p.goto(base + "/"); await p.waitForTimeout(800);
  ok(/#hoje$/.test(p.url()) && await p.isVisible(".frase-hero"), "quem já registrou sem conta volta direto ao Hoje");

  /* 3. dia seguinte: Ontem você percebeu */
  const c2 = await b.newContext({ ...devices["iPhone 13"], deviceScaleFactor: FOTOS ? 2 : 1, colorScheme: "dark" });
  await c2.route("https://www.gstatic.com/firebasejs/**/firebase-app-compat.js", (r) => r.fulfill({ contentType: "text/javascript", body: FB }));
  await c2.route("**/api/michi", (r) => r.fulfill({ contentType: "application/json", body: "{}" }));
  const A = { dias: {}, perfil: { inicio: k(9), guiaVisto: true, selos: {} } };
  A.dias[k(9)] = { energia: 3, texto: "Reunião longa e cansativa." }; A.dias[k(1)] = { energia: 4, texto: "O café com a minha irmã me deixou leve." };
  await c2.addInitScript((a) => { if (!localStorage.getItem("percebi:aparelho")) localStorage.setItem("percebi:aparelho", JSON.stringify(a)); }, A);
  const q = await c2.newPage(); q.on("pageerror", (e) => erros.push(e.message));
  await q.goto(base + "/#hoje"); await q.waitForTimeout(900);
  ok(await q.isVisible(".ontem-cartao >> text=Ontem você percebeu") && await q.isVisible("text=O café com a minha irmã me deixou leve.") && await q.isVisible("text=Energia 4 de 5."), "dia seguinte: Ontem você percebeu, a frase e a energia");
  ok(await q.isVisible("h1 >> text=E hoje, foi parecido ou diferente?") && await q.isVisible("#textoHoje"), "pergunta: E hoje, foi parecido ou diferente? (campo já aberto)");
  ok(!(await q.isVisible(".semana-peca")), "sem a semana da peça do Zanshin");
  await foto(q, "4-ontem");
  await q.fill("#textoHoje", "Diferente: a reunião foi curta e saí com energia"); await q.click("#btnGuardar"); await q.waitForTimeout(800);
  ok(await q.isVisible(".leitura-dia >> text=Essa cena lembra o seu registro de"), "notou: um registro parecido de antes");

  /* 4. a camada de jogo fora da navegação */
  await q.goto(base + "/#praticas"); await q.waitForTimeout(500);
  ok(!(await q.isVisible("h2 >> text=Trilhas")) && !(await q.isVisible("text=Desafios de 7 dias")) && !(await q.isVisible("text=Desafios percebendo")) && await q.isVisible("text=Rotinas prontas"), "Práticas sem trilhas e desafios");
  await foto(q, "5-praticas");
  await q.goto(base + "/#eu"); await q.waitForTimeout(500);
  ok(!(await q.isVisible(".jornada-eu")) && !(await q.isVisible("text=Acompanhar, reconhecer, pausar")), "Eu sem a jornada e sem Juntos");
  await q.goto(base + "/#diario"); await q.waitForTimeout(500);
  ok(!(await q.isVisible("text=Soltar a semana")) && !(await q.isVisible("text=/Dia \\d+$/")) && await q.isVisible("text=Percepções"), "Percepções sem a revisão Mujō nem o dia da jornada");
  const dados = await q.evaluate(() => JSON.parse(localStorage.getItem("percebi:aparelho")));
  ok(dados.dias[k(9)] && dados.dias[k(9)].texto === "Reunião longa e cansativa.", "nenhum dado apagado");
  await q.goto(base + "/#caminhos"); await q.waitForTimeout(400);
  ok(await q.isVisible("h1 >> text=Minha jornada"), "a jornada continua existindo pelo endereço (código guardado)");

  ok(!erros.length, "sem erros na página" + (erros.length ? ": " + erros.join(" | ") : ""));
  console.log(falhas ? falhas + " falha(s)" : "smoke-percebi-enxuto: tudo ok");
  await b.close(); srv.close(); process.exit(falhas ? 1 : 0);
})();
