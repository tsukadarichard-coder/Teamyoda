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
  const posts = [];
  await ctx.route("**/api/michi", (r) => { const c = JSON.parse(r.request().postData() || "{}"); posts.push(c); r.fulfill({ contentType: "application/json", body: c.acao === "lembreteChave" ? JSON.stringify({ chave: "BAAA" }) : '{"ok":true}' }); });
  /* push falso: permissão concedida e uma inscrição de mentira (o Chromium de teste não tem serviço de push) */
  await ctx.addInitScript(() => {
    const sub = { endpoint: "https://fcm.googleapis.com/fcm/send/teste", toJSON() { return { endpoint: this.endpoint, keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) } }; }, async unsubscribe() { window.__desinscreveu = true; return true; } };
    let tem = null; const reg = { pushManager: { async getSubscription() { return tem; }, async subscribe() { tem = sub; return sub; } } };
    if (!("PushManager" in window)) window.PushManager = function () {};
    window.Notification = window.Notification || function () {}; window.Notification.requestPermission = async () => "granted";
    Object.defineProperty(navigator, "serviceWorker", { value: { register: async () => reg, ready: Promise.resolve(reg), getRegistration: async () => reg, addEventListener() {} }, configurable: true });
  });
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
  ok(await p.isVisible("#lembrete >> text=Quer que eu te lembre amanhã?") && await p.isVisible('[data-a=lembHora][data-v="08:00"]') && await p.isVisible('[data-a=lembHora][data-v="12:30"]') && await p.isVisible('[data-a=lembHora][data-v="21:00"]') && await p.isVisible("#lembOutra"), "depois do registro: Quer que eu te lembre amanhã? com 8h, 12h30, 21h e outro horário");
  await foto(p, "3-notou");
  await p.click('[data-a=lembHora][data-v="21:00"]'); await p.waitForTimeout(700);
  const insc = posts.find((c) => c.acao === "lembreteInscrever");
  ok(insc && insc.hora === "21:00" && insc.feito && !JSON.stringify(insc).includes("café"), "sem conta: inscrição anônima com a hora, sem a frase");
  ok(await p.isVisible("#lembrete >> text=Amanhã às 21h chega um aviso assim:") && await p.isVisible(".notif-previa >> text=Ontem você percebeu: “o café com a minha irmã me deixou leve”. E hoje?"), "mostra como o aviso chega, citando a frase");
  await foto(p, "3b-lembrete");
  const ult = await p.evaluate(() => new Promise((ok) => { const r = indexedDB.open("percebi", 1); r.onsuccess = () => { const g = r.result.transaction("kv").objectStore("kv").get("ultima"); g.onsuccess = () => ok(g.result); }; }));
  ok(ult && /café/.test(ult.texto), "a frase fica no aparelho para o aviso");
  /* o service worker monta o aviso com a frase guardada no aparelho */
  const corpoSW = await p.evaluate(async () => {
    const cod = await (await fetch("/sw.js")).text(), ouvintes = {}, mostrados = [];
    const self = { addEventListener: (t, f) => { ouvintes[t] = f; }, registration: { showNotification: async (t, o) => mostrados.push(o.body) }, location: { origin: location.origin }, clients: {} };
    new Function("self", cod)(self);
    const amanha = new Date(Date.now() + 864e5), d = (x) => x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0");
    let espera; ouvintes.push({ data: { json: () => ({ titulo: "Percebi", corpo: "Dois minutos para perceber o seu dia?", tag: "michi-lembrete" }) }, waitUntil: (pr) => { espera = pr; } }); await espera;
    return mostrados[0];
  });
  ok(corpoSW === "Você já percebeu hoje. Quer registrar outro momento?", "aviso montado no celular (dia já registrado: convida a outro momento)");
  await p.click("[data-a=lembMudar]"); await p.waitForTimeout(300);
  ok(await p.isVisible("#lembrete >> text=Quer que eu te lembre amanhã?"), "Mudar horário volta à escolha");
  await p.fill("#lembOutra", "07:15"); await p.click("[data-a=lembOutra]"); await p.waitForTimeout(600);
  ok(await p.isVisible("text=Amanhã às 7h15 chega um aviso assim:") && posts.filter((c) => c.acao === "lembreteInscrever").pop().hora === "07:15", "outro horário");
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
  ok(await q.isVisible("#lembrete"), "o convite do lembrete aparece para quem ainda não escolheu");
  await q.click("[data-a=lembNao]"); await q.waitForTimeout(300);
  ok(!(await q.isVisible("#lembrete")), "Agora não esconde o convite por hoje");
  /* o service worker no dia seguinte: cita a frase de ontem */
  const corpoOntem = await q.evaluate(async () => {
    await new Promise((ok) => { const r = indexedDB.open("percebi", 1); r.onupgradeneeded = () => r.result.createObjectStore("kv"); r.onsuccess = () => { const ontem = new Date(Date.now() - 864e5), d = ontem.getFullYear() + "-" + String(ontem.getMonth() + 1).padStart(2, "0") + "-" + String(ontem.getDate()).padStart(2, "0"); const t = r.result.transaction("kv", "readwrite"); t.objectStore("kv").put({ data: d, texto: "Caminhei cedo e o dia rendeu muito mais do que eu esperava, foi ótimo mesmo." }, "ultima"); t.oncomplete = ok; }; });
    const cod = await (await fetch("/sw.js")).text(), ouvintes = {}, mostrados = [];
    new Function("self", cod)({ addEventListener: (t, f) => { ouvintes[t] = f; }, registration: { showNotification: async (t, o) => mostrados.push(o.body) }, location: { origin: location.origin }, clients: {} });
    let espera; ouvintes.push({ data: { json: () => ({ corpo: "Dois minutos para perceber o seu dia?", tag: "michi-lembrete" }) }, waitUntil: (pr) => { espera = pr; } }); await espera; return mostrados[0];
  });
  ok(/^Ontem você percebeu: “Caminhei cedo e o dia rendeu muito mais do que eu esperava, foi”. E hoje\?$/.test(corpoOntem) || /^Ontem você percebeu: “Caminhei cedo.*…”. E hoje\?$/.test(corpoOntem), "aviso do dia seguinte: Ontem você percebeu, com a frase curta");
  await q.goto(base + "/#eu"); await q.waitForTimeout(500);
  ok(await q.isVisible("#avisos >> text=Desligado. Escolha um horário") && await q.isVisible('#avisos [data-a=lembHora][data-v="08:00"]'), "Eu: lembrete diário também sem conta");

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
