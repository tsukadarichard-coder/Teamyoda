/* WOOP no Percebi (13/12/2026): prática "Desejo com obstáculo" (Desejo, Resultado, Obstáculo, Plano se–então)
   em Práticas e o "o que em você pode atrapalhar?" no passo do Zanshin (dia e "Uma coisa na cabeça?").
   FOTOS=<pasta> tira fotos (iPhone 13). */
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
  const ctx = await b.newContext({ ...devices["iPhone 13"], deviceScaleFactor: FOTOS ? 2 : 1 });
  await ctx.route("https://www.gstatic.com/firebasejs/**/firebase-app-compat.js", (r) => r.fulfill({ contentType: "text/javascript", body: FB }));
  await ctx.route("**/api/michi", (r) => r.fulfill({ contentType: "application/json", body: '{"ok":true}' }));
  const A = { dias: {}, perfil: { inicio: k(5), guiaVisto: true, selos: {}, lembreteNao: k(0) } };
  A.dias[k(2)] = { energia: 3, texto: "Treino puxado." };
  await ctx.addInitScript((a) => { if (!localStorage.getItem("percebi:aparelho")) localStorage.setItem("percebi:aparelho", JSON.stringify(a)); }, A);
  const p = await ctx.newPage(); p.on("pageerror", (e) => erros.push(e.message));
  const dados = () => p.evaluate(() => JSON.parse(localStorage.getItem("percebi:aparelho")));

  /* 1. Práticas › WOOP */
  await p.goto(base + "/#praticas"); await p.waitForTimeout(800);
  ok(await p.isVisible("#woopSecao >> text=Desejo com obstáculo · WOOP") && await p.isVisible("#woopSecao >> text=Fazer um WOOP · 5 min"), "Práticas: seção Desejo com obstáculo · WOOP");
  await p.click("#woopSecao >> text=Fazer um WOOP · 5 min"); await p.waitForTimeout(400);
  ok(/#woop$/.test(p.url()) && await p.isVisible("h1 >> text=Desejo com obstáculo") && await p.isVisible("text=Oettingen"), "abre a explicação com a base (Oettingen, Gollwitzer)");
  await foto(p, "w1-intro");
  await p.click("[data-a=wComecar]"); await p.waitForTimeout(300);
  ok(await p.isVisible(".trilha-z.quatro") && await p.isVisible("#wTit >> text=O que você quer?"), "etapa 1: Desejo");
  await p.click("[data-a=wSeguir]"); await p.waitForTimeout(200);
  ok(await p.isVisible("#estWoop >> text=Escreva o seu desejo"), "não segue sem o desejo");
  await p.fill("#w-desejo", "Treinar o saque três vezes nesta semana"); await p.click("[data-a=wSeguir]"); await p.waitForTimeout(300);
  ok(await p.isVisible("#wTit >> text=Qual é a melhor coisa") && await p.isVisible(".z-antes >> text=Treinar o saque"), "etapa 2: Resultado, com o desejo lembrado");
  await p.click("[data-a=wImaginar]"); await p.waitForTimeout(1200);
  ok(/^\d+ s$/.test((await p.textContent("#btnImaginar")).trim()), "Contar 30 segundos conta na tela");
  await p.fill("#w-resultado", "Entrar no jogo de sábado confiante"); await p.click("[data-a=wSeguir]"); await p.waitForTimeout(300);
  ok(await p.isVisible("#wTit >> text=O que em você pode atrapalhar?"), "etapa 3: Obstáculo");
  await p.fill("#w-obstaculo", "Chegar cansado e pensar que amanhã eu faço."); await p.click("[data-a=wSeguir]"); await p.waitForTimeout(300);
  ok(await p.inputValue("#w-se") === "Chegar cansado e pensar que amanhã eu faço", "etapa 4: o Se… já vem com o obstáculo");
  await p.fill("#w-entao", "Então pego só a cesta de bolas e faço 15 minutos");
  ok((await p.textContent("#wpPrevia")) === "Se chegar cansado e pensar que amanhã eu faço, então pego só a cesta de bolas e faço 15 minutos.", "prévia do plano se–então ao digitar");
  await foto(p, "w2-plano");
  /* o rascunho sobrevive a recarregar */
  await p.reload(); await p.waitForTimeout(800);
  ok(await p.inputValue("#w-entao") === "Então pego só a cesta de bolas e faço 15 minutos", "rascunho guardado no aparelho");
  await p.click("[data-a=wGuardar]"); await p.waitForTimeout(600);
  ok(/#woop-/.test(p.url()) && await p.isVisible(".passo-dia >> text=Se chegar cansado e pensar que amanhã eu faço, então pego só a cesta"), "guardado: tela do WOOP com o plano");
  let w = (await dados()).perfil.woops; ok(w && w.length === 1 && w[0].desejo.startsWith("Treinar") && w[0].entao, "fica em perfil.woops");
  await p.click('[data-a=wUso][data-v="usei"]'); await p.waitForTimeout(400);
  ok(await p.isVisible("text=O obstáculo apareceu uma vez e você usou o plano em uma"), "Usei o plano conta");
  await foto(p, "w3-woop");
  await p.click("[data-a=wRefazer]"); await p.waitForTimeout(400);
  ok(await p.inputValue("#w-desejo") === "Treinar o saque três vezes nesta semana", "Refazer começa com o que já estava");
  for (let i = 0; i < 3; i++) { await p.click("[data-a=wSeguir]"); await p.waitForTimeout(150); }
  ok(await p.isVisible("text=Guardar o WOOP refeito"), "último passo: Guardar o WOOP refeito");
  await p.click("[data-a=wGuardar]"); await p.waitForTimeout(600);
  w = (await dados()).perfil.woops; ok(w.length === 1 && w[0].refeito.length === 1 && w[0].usos.length === 1, "refeito no mesmo WOOP, com os usos");
  ok(await p.isVisible("text=refeito uma vez"), "mostra refeito uma vez");
  await p.click('[data-a=wFim][data-v="chegou"]'); await p.waitForTimeout(400);
  ok(await p.isVisible("text=Você chegou lá em") && await p.isVisible("[data-a=wReabrir]"), "Cheguei lá encerra, com Reabrir");
  await p.goto(base + "/#praticas"); await p.waitForTimeout(400);
  ok(await p.isVisible("#woopSecao >> text=Um desejo já encerrado"), "Práticas conta os encerrados");

  /* 2. Zanshin: o que pode atrapalhar o passo */
  await p.goto(base + "/#hoje"); await p.waitForTimeout(600);
  await p.fill("#textoHoje", "O treino rendeu"); await p.click("text=Organizar pelo Zanshin"); await p.waitForTimeout(300);
  for (let i = 0; i < 2; i++) { await p.click("[data-a=zSeguir]"); await p.waitForTimeout(200); }
  ok(await p.isVisible("#zTit >> text=Qual o menor passo") && await p.isVisible("#z-atrapalha"), "passo do Zanshin: campo O que em você pode atrapalhar?");
  await p.fill("#z-passo", "Sacar 15 minutos"); await p.fill("#z-atrapalha", "Se a preguiça bater");
  ok((await p.textContent("#zSeEntao")) === "Se a preguiça bater, então sacar 15 minutos.", "prévia se–então no passo");
  await foto(p, "w4-zanshin");
  await p.click("[data-a=zSeguir]"); await p.waitForTimeout(200); await p.click("#btnGuardar"); await p.waitForTimeout(700);
  const dia = (await dados()).dias[k(0)];
  ok(dia && dia.passo === "Sacar 15 minutos" && dia.atrapalha === "Se a preguiça bater", "o dia guarda passo e atrapalha");
  await p.goto(base + "/#relato-" + k(0)); await p.waitForTimeout(500);
  ok(await p.isVisible("text=Se a preguiça bater, então sacar 15 minutos."), "relato mostra o plano se–então");

  /* 3. Uma coisa na cabeça? */
  await p.goto(base + "/#pensar"); await p.waitForTimeout(400);
  await p.fill("#z-texto", "O torneio de domingo"); for (let i = 0; i < 3; i++) { await p.click("[data-a=zSeguir]"); await p.waitForTimeout(150); }
  await p.fill("#z-passo", "Ver a chave hoje à noite"); await p.fill("#z-atrapalha", "ficar ansioso olhando a chave");
  await p.click("[data-a=zSeguir]"); await p.waitForTimeout(150); await p.click("#btnPz"); await p.waitForTimeout(600);
  ok(await p.isVisible("text=Se ficar ansioso olhando a chave, então ver a chave hoje à noite."), "pensamento organizado guarda e mostra o plano");

  ok(!erros.length, "sem erros na página" + (erros.length ? ": " + erros.join(" | ") : ""));
  console.log(falhas ? falhas + " falha(s)" : "smoke-percebi-woop: tudo ok");
  await b.close(); srv.close(); process.exit(falhas ? 1 : 0);
})();
