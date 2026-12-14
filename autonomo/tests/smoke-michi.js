/* Michi by Alvor (michi-site/, publicado em percebi.netlify.app) no navegador: login com Firebase falso, servidor michi.js falso (guarda em memória
   e responde a IA), check-in guardado na nuvem, leitura do Michi com pistas, recarregar e sair.
   Rode: node autonomo/tests/smoke-michi.js (precisa do Playwright) */
const http = require("http"), fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const RAIZ = path.join(__dirname, "../../michi-site"), MTY = path.join(__dirname, "../../mty");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".webp": "image/webp", ".jpg": "image/jpeg", ".png": "image/png", ".svg": "image/svg+xml" };

const FIREBASE_FALSO = `window.firebase = { apps: [], initializeApp(c) { this.apps.push(c); }, auth() { return window.__auth; } };
window.__auth = { _u: localStorage.getItem("fakeuser") ? { email: localStorage.getItem("fakeuser"), getIdToken: async () => "tk" } : null, _cbs: [],
  onAuthStateChanged(cb) { this._cbs.push(cb); setTimeout(() => cb(this._u), 0); },
  async signInWithEmailAndPassword(e, s) { if (s !== "certa") throw new Error("senha"); this._u = { email: e, getIdToken: async () => "tk" }; localStorage.setItem("fakeuser", e); this._cbs.forEach((cb) => cb(this._u)); },
  async createUserWithEmailAndPassword(e, s) { if (e === "ja@existe.com") { const x = new Error("x"); x.code = "auth/email-already-in-use"; throw x; } window.__criada = e; this._u = { email: e, getIdToken: async () => "tk" }; localStorage.setItem("fakeuser", e); this._cbs.forEach((cb) => cb(this._u)); },
  async signOut() { this._u = null; localStorage.removeItem("fakeuser"); }, async sendPasswordResetEmail() {} };`;

(async () => {
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split("?")[0]); if (p.endsWith("/")) p += "index.html";
    const f = p === "/mty-nuvem.js" ? path.join(MTY, "mty-nuvem.js") : path.join(RAIZ, p); if (!(f.startsWith(RAIZ) || f.startsWith(MTY)) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "content-type": TIPOS[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res);
  }).listen(0);
  const base = "http://localhost:" + srv.address().port;
  const docs = {}, chamadas = { gravar: 0, ia: 0 }, log = [], erros = [], lista = [], estado = { dono: true, consentiu: false };
  const ok = (c, m) => log.push((c ? "OK   " : "FALHA ") + m);
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  { const nc = b.newContext.bind(b); b.newContext = async (o) => { const c = await nc(o); await c.addInitScript(() => { try { localStorage.setItem("percebi:jogo", "1"); } catch (e) {} }); return c; }; } /* estes testes cobrem a camada de jogo, escondida no Percebi enxuto */
  await ctx.addInitScript(() => { try { localStorage.setItem("percebi:jogo", "1"); } catch (e) {} });
  await ctx.route("https://www.gstatic.com/firebasejs/**/firebase-app-compat.js", (r) => r.fulfill({ contentType: "text/javascript", body: FIREBASE_FALSO }));
  await ctx.route("https://www.gstatic.com/firebasejs/**/firebase-auth-compat.js", (r) => r.fulfill({ contentType: "text/javascript", body: "" }));
  await ctx.route("**/api/michi", async (r) => {
    const q = r.request(), h = q.headers();
    if (h.authorization !== "Bearer tk") return r.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ erro: "Entre." }) });
    if (q.method() === "GET") return r.fulfill({ contentType: "application/json", body: JSON.stringify({ docs, ia: true, gastoMes: 0, teto: 5, dono: estado.dono, consentiu: estado.consentiu }) });
    const c = JSON.parse(q.postData() || "{}");
    if (c.acao === "gravar") { chamadas.gravar++; docs[c.id] = c.valor; return r.fulfill({ contentType: "application/json", body: "{\"ok\":true}" }); }
    if (c.acao === "ia") { chamadas.ia++; const t = /reflexao/.test(c.prompt) ? "Aqui está: " + JSON.stringify({ reflexao: "Você contou que caminhou cedo. Para observar amanhã: a hora em que a energia sobe.", pistas: [{ tipo: "energia", texto: "caminhar cedo" }] }) : JSON.stringify({ pergunta: "Qual foi a cena mais leve de hoje?" }); return r.fulfill({ contentType: "application/json", body: JSON.stringify({ texto: t }) }); }
    if (c.acao === "testadoresVer") return r.fulfill({ contentType: "application/json", body: JSON.stringify({ lista }) });
    if (c.acao === "testadorAdicionar") { lista.push({ email: c.email, nome: c.nome }); return r.fulfill({ contentType: "application/json", body: JSON.stringify({ lista, criada: true }) }); }
    if (c.acao === "consentir") { estado.consentiu = true; return r.fulfill({ contentType: "application/json", body: "{\"ok\":true}" }); }
    if (c.acao === "avisosEstado") return r.fulfill({ contentType: "application/json", body: "{\"inscrito\":false}" });
    return r.fulfill({ status: 400, body: "{}" });
  });
  const p = await ctx.newPage(); p.on("pageerror", (e) => erros.push(e.message));
  await p.goto(base + "/"); await p.waitForTimeout(600);
  ok(!/conheca/.test(p.url()) && await p.isVisible("text=Fazer meu primeiro registro") && await p.isVisible("a.bv-conta >> text=Já tenho conta") && await p.evaluate(() => document.querySelector(".nav").hidden), "quem chega sem conta vê a entrada curta (uma tela, sem menu)");
  await p.goto(base + "/conheca.html"); await p.waitForTimeout(500);
  ok(await p.isVisible("text=Qual momento de hoje você gostaria de repetir amanhã?"), "a apresentação longa continua no ar");
  ok(await p.isVisible("text=Exemplo de registro") && await p.isVisible("text=Como o Percebi funciona") && await p.isVisible("text=Já tem conta?"), "apresentação com exemplo, passos e entrar");
  await p.goto(base + "/#entrar"); await p.waitForTimeout(500);
  ok(await p.isVisible("text=Entrar") && await p.isVisible("#email"), "sem login abre a tela de entrar");
  ok(await p.evaluate(() => document.querySelector(".nav").hidden), "barra escondida antes do login");
  await p.fill("#email", "tsukada.richard@gmail.com"); await p.fill("#senha", "errada"); await p.click("#btEntrar"); await p.waitForTimeout(200);
  ok((await p.textContent("#estEntrar")).length > 10, "senha errada avisa o motivo");
  await p.fill("#senha", "certa"); await p.click("#btEntrar"); await p.waitForTimeout(500);
  ok(await p.isVisible("#guia") && await p.isVisible("text=Para que serve o Percebi") && await p.isVisible("text=Passo 1 de 4"), "primeiro acesso abre o passo a passo");
  for (let i = 0; i < 3; i++) await p.click("#guiaProx");
  ok(await p.isVisible("text=Uma espiral sem fim") && (await p.textContent("#guiaProx")) === "Começar" && !(await p.isVisible("#guiaPular")), "último passo termina em Começar");
  await p.click("#guiaVoltar"); ok(await p.isVisible("text=Depois, um próximo passo"), "Voltar volta um passo");
  await p.click("#guiaProx"); await p.click("#guiaProx"); await p.waitForTimeout(300);
  ok(!(await p.isVisible("#guia")) && docs.perfil && docs.perfil.guiaVisto, "Começar fecha e guarda que o guia foi visto");
  await p.goto(base + "/#manha"); await p.waitForTimeout(400);
  ok(await p.isVisible("text=Bom dia") && await p.isVisible("text=Agora deixe o celular") && await p.isVisible("text=Abrir esta tela ao desligar o despertador (iPhone)"), "tela de manhã com a frase, a intenção e o passo a passo do iPhone");
  await p.fill("#intencaoDia", "Almoçar sem o celular."); await p.click("[data-a=salvarManha]"); await p.waitForTimeout(300);
  const hojeM = Object.keys(docs).find((k) => /^\d{4}-\d{2}-\d{2}$/.test(k));
  ok(hojeM && docs[hojeM].intencaoManha === "Almoçar sem o celular." && !docs[hojeM].energia && /À noite/.test(await p.textContent("#estManha")), "intenção da manhã guardada sem contar como registro");
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "tela de manhã sem rolagem lateral");
  await p.goto(base + "/#hoje"); await p.waitForTimeout(400);
  ok(await p.isVisible("text=De manhã você quis") && await p.isVisible("text=Almoçar sem o celular."), "à noite o check-in lembra a intenção da manhã");
  ok(await p.isVisible("text=Como você chega agora?"), "depois do login abre o Hoje");
  await p.click('[data-a=chegada][data-v="animado"]'); await p.click("#extrasHoje summary"); await p.click(".circulos button:nth-child(4)"); await p.fill("#textoHoje", "Caminhei cedo e voltei com mais disposição.");
  await p.click("#btnGuardar"); await p.waitForTimeout(800);
  ok(await p.isVisible("text=✓ Registro salvo"), "check-in guardado");
  await p.waitForTimeout(400); ok(/Novo selo: /.test(await p.textContent("#toastSelo")), "o selo novo aparece num aviso");
  const hoje = Object.keys(docs).find((k) => /^\d{4}-\d{2}-\d{2}$/.test(k));
  ok(hoje && docs[hoje].energia === 4 && docs[hoje].texto.startsWith("Caminhei"), "o dia chegou ao servidor");
  ok(docs[hoje].intencaoManha === "Almoçar sem o celular.", "o check-in mantém a intenção da manhã no mesmo dia");
  ok(docs.perfil && docs.perfil.inicio === hoje, "o início da jornada foi guardado no perfil");
  ok(chamadas.ia >= 1 && await p.isVisible("text=Para observar amanhã"), "a IA leu o dia (resposta com texto antes do JSON)");
  ok(docs[hoje].pistas && docs[hoje].pistas[0].texto === "caminhar cedo", "pista guardada no dia");
  await p.reload(); await p.waitForTimeout(600);
  ok(await p.isVisible("text=✓ Registro salvo"), "ao reabrir, o dia vem da nuvem");
  ok(docs.perfil.selos && docs.perfil.selos.cena1, "primeiro check-in ganha o selo (guardado no perfil)");
  ok(!(await p.isVisible(".faixa-jornada")) && !(await p.isVisible("[data-a=intencao]")) && await p.isVisible("text=Protocolo Zanshin") && (await p.isVisible(".passo-dia") || await p.isVisible(".sugestao")), "no 1º dia: um próximo passo e a frase do Zanshin, sem mandala nem intenção (aos poucos)");
  await p.goto(base + "/#espiral"); await p.waitForTimeout(400);
  ok(await p.isVisible("text=Selos e voltas") && await p.isVisible("text=O Protocolo Zanshin"), "tela de selos e voltas com o protocolo");
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "espiral sem rolagem lateral");
  await p.goto(base + "/#volta"); await p.waitForTimeout(300); ok(await p.isVisible("text=O fechamento abre no dia 30"), "fechamento só no dia 30");
  await p.goto(base + "/#hoje"); await p.waitForTimeout(300);
  await p.click(".nav a[data-tab=perfil]"); await p.waitForTimeout(200);
  ok(await p.isVisible("text=Conectado como tsukada.richard@gmail.com"), "Perfil mostra a conta");
  ok(!(await p.isVisible("#guia")), "ao reabrir com registros, o guia não volta sozinho");
  ok(!(await p.isVisible("text=Pessoas no teste")) && await p.isVisible("text=Ajustes do teste"), "Eu fica curto: as pessoas do teste ficam em Ajustes");
  await p.click("text=Ajustes do teste"); await p.waitForTimeout(200);
  ok(await p.isVisible("text=Pessoas no teste") && await p.isVisible("text=Ninguém liberado ainda"), "o dono vê Pessoas no teste");
  await p.fill("#tNome", "Ana Souza"); await p.fill("#tEmail", "ana@exemplo.com"); await p.click("[data-a=tAdicionar]"); await p.waitForTimeout(300);
  ok(lista[0] && lista[0].email === "ana@exemplo.com" && await p.isVisible("text=Copiar a mensagem") && /Oi, Ana!.*Recebi um convite/.test(await p.textContent("#tConvite")), "liberar mostra a pessoa e a mensagem do convite");
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Pessoas no teste sem rolagem lateral");
  await p.click(".nav a[data-tab=perfil]"); await p.waitForTimeout(200);
  ok(await p.isVisible("text=Lembretes no celular") && await p.isVisible("[data-a=ativarAvisos]"), "Perfil oferece ativar os lembretes");
  await p.click("[data-a=guia]"); ok(await p.isVisible("text=Para que serve o Percebi"), "Perfil reabre o passo a passo");
  await p.keyboard.press("Escape"); await p.waitForTimeout(150); ok(!(await p.isVisible("#guia")), "Esc fecha o passo a passo");
  for (const w of [320, 430]) { await p.setViewportSize({ width: w, height: 640 }); await p.click("[data-a=guia]"); for (let i = 0; i < 4; i++) { ok(await p.evaluate(() => { const g = document.getElementById("guia"); return document.documentElement.scrollWidth <= innerWidth && [...g.querySelectorAll("button")].every((b) => b.hidden || b.getBoundingClientRect().right <= innerWidth + 1); }), w + "px passo " + (i + 1) + " sem cortes"); if (i < 3) await p.click("#guiaProx"); } await p.keyboard.press("Escape"); }
  await p.setViewportSize({ width: 390, height: 844 });
  /* pessoa do teste: aceite antes de começar e sem a parte do dono */
  estado.dono = false; await p.reload(); await p.waitForTimeout(500);
  ok(await p.isVisible("text=Antes de começar") && await p.evaluate(() => document.querySelector(".nav").hidden), "pessoa do teste vê o aceite primeiro");
  await p.click("#btAceito"); await p.waitForTimeout(200);
  ok(!estado.consentiu && /18 anos/.test(await p.textContent("#estAceite")), "sem marcar os 18 anos, não segue");
  await p.check("#cbMaior"); await p.click("#btAceito"); await p.waitForTimeout(500);
  ok(estado.consentiu && !(await p.isVisible("text=Antes de começar")), "aceite guardado e o app abre");
  await p.click(".nav a[data-tab=perfil]"); await p.waitForTimeout(200);
  ok(!(await p.isVisible("text=Pessoas no teste")) && await p.isVisible("text=Apagar todos os meus registros"), "pessoa do teste não vê a lista e pode apagar os registros");
  await p.click("[data-a=sair]"); await p.waitForTimeout(500);
  ok(await p.isVisible("#email") && await p.evaluate(() => !localStorage.getItem("michi:v3")), "sair volta para entrar e apaga a cópia do aparelho");
  /* conta sem acesso */
  await ctx.unroute("**/api/michi");
  await ctx.route("**/api/michi", (r) => r.fulfill({ status: 403, contentType: "application/json", body: JSON.stringify({ erro: "O Percebi ainda é de uso pessoal. Esta conta não tem acesso." }) }));
  await p.fill("#email", "outra@pessoa.com"); await p.fill("#senha", "certa"); await p.click("#btEntrar"); await p.waitForTimeout(500);
  ok(await p.isVisible("text=Teste fechado"), "conta não liberada vê o aviso de teste fechado");
  await p.click("[data-a=sair]"); await p.waitForTimeout(400); await p.click("#btPrimeiro");
  ok(/do convite/.test(await p.textContent("#estEntrar")), "Recebi um convite pede o e-mail");
  /* criar a própria conta */
  await p.click("#btModo"); ok(await p.isVisible("#senha2") && (await p.textContent("#btEntrar")) === "Criar conta", "criar conta mostra repetir a senha");
  await p.fill("#email", "ja@existe.com"); await p.fill("#senha", "abc"); await p.fill("#senha2", "abc"); await p.click("#btEntrar");
  ok(/6 caracteres/.test(await p.textContent("#estEntrar")), "senha curta avisa");
  await p.fill("#senha", "segredo1"); await p.fill("#senha2", "segredo2"); await p.click("#btEntrar"); ok(/não são iguais/.test(await p.textContent("#estEntrar")), "senhas diferentes avisam");
  await p.fill("#senha2", "segredo1"); await p.click("#btEntrar"); await p.waitForTimeout(200); ok(/Já existe uma conta/.test(await p.textContent("#estEntrar")), "e-mail que já tem conta avisa");
  await ctx.unroute("**/api/michi");
  await ctx.route("**/api/michi", (r) => r.fulfill({ contentType: "application/json", body: JSON.stringify({ docs: {}, ia: true, dono: false, consentiu: false }) }));
  await p.fill("#email", "nova@pessoa.com"); await p.click("#btEntrar"); await p.waitForTimeout(600);
  ok(await p.evaluate(() => window.__criada) === "nova@pessoa.com" && await p.isVisible("text=Antes de começar"), "conta criada vai para o aceite");
  for (const w of [320, 390, 430]) { await p.setViewportSize({ width: w, height: 800 }); ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), w + "px sem rolagem lateral"); }
  ok(!erros.length, "sem erros de script" + (erros.length ? ": " + erros.join(" | ") : ""));
  /* primeiro registro começado na apresentação e salvo pelo app depois de criar a conta */
  {
    const c2 = await b.newContext({ viewport: { width: 390, height: 844 } }), docs2 = {}; let gravacoes = 0, apagou = 0;
    await c2.route("https://www.gstatic.com/firebasejs/**/firebase-app-compat.js", (r) => r.fulfill({ contentType: "text/javascript", body: FIREBASE_FALSO }));
    await c2.route("https://www.gstatic.com/firebasejs/**/firebase-auth-compat.js", (r) => r.fulfill({ contentType: "text/javascript", body: "" }));
    await c2.route("**/api/michi", async (r) => {
      const q = r.request(); if (q.method() === "GET") return r.fulfill({ contentType: "application/json", body: JSON.stringify({ docs: docs2, ia: false, dono: false, consentiu: !!docs2._c }) });
      const c = JSON.parse(q.postData() || "{}");
      if (c.acao === "gravar") { if (/^\d{4}-/.test(c.id)) gravacoes++; docs2[c.id] = c.valor; }
      if (c.acao === "consentir") docs2._c = true;
      if (c.acao === "apagarTudo") apagou++;
      return r.fulfill({ contentType: "application/json", body: c.acao === "avisosEstado" ? '{"inscrito":false}' : '{"ok":true}' });
    });
    const q = await c2.newPage(); q.on("pageerror", (e) => erros.push(e.message));
    for (const [w, h] of [[320, 640], [360, 740], [390, 844]]) {
      await q.setViewportSize({ width: w, height: h }); await q.goto(base + "/conheca.html"); await q.waitForTimeout(400);
      ok(await q.evaluate(() => { const bs = [...document.querySelectorAll("#escala button")], ult = bs[4].getBoundingClientRect(); return document.documentElement.scrollWidth <= innerWidth && ult.bottom <= innerHeight && bs.every((b) => b.getBoundingClientRect().width >= 44); }), w + "x" + h + ": pergunta e as cinco opções antes de rolar");
    }
    await q.setViewportSize({ width: 390, height: 844 });
    ok(await q.evaluate(() => [...document.querySelectorAll("#escala button")].every((b) => b.getAttribute("aria-checked") === "false")) && !(await q.isVisible("#texto")) && !(await q.isVisible("text=Michi by Alvor >> .. >> .topo")), "na primeira visita, nada marcado e o campo fechado");
    await q.focus("#escala button >> nth=0"); await q.keyboard.press("ArrowRight"); await q.keyboard.press("ArrowRight");
    ok(await q.getAttribute("#escala button >> nth=2", "aria-checked") === "true" && await q.isVisible("#texto") && await q.evaluate(() => document.activeElement.dataset.n === "3"), "teclado escolhe a energia e abre o campo");
    await q.click("#escala button >> nth=3");
    ok(await q.getAttribute("#escala button >> nth=3", "aria-checked") === "true" && await q.getAttribute("#escala button >> nth=2", "aria-checked") === "false", "toque troca a energia antes de salvar");
    await q.fill("#texto", "Almocei com calma e voltei leve.");
    await q.reload(); await q.waitForTimeout(400);
    ok(await q.getAttribute("#escala button >> nth=3", "aria-checked") === "true" && (await q.inputValue("#texto")) === "Almocei com calma e voltei leve.", "o rascunho volta ao reabrir a página");
    await q.fill("#texto", ""); await q.click("#irRegistro"); await q.waitForTimeout(700);
    ok(await q.evaluate(() => document.activeElement && document.activeElement.id === "texto") && /Passo 2 de 2/.test(await q.textContent("#passoGuia")), "o botão do fim leva ao passo que falta, com o guia visível");
    await q.fill("#texto", "Almocei com calma e voltei leve.");
    await q.click("#salvar"); await q.waitForTimeout(900);
    ok(/#hoje/.test(q.url()) && await q.isVisible("text=✓ Registro salvo") && await q.isVisible(".faixa-aparelho") && await q.isVisible("text=Almocei com calma e voltei leve."), "salvar sem conta mostra o próprio Hoje, guardado neste aparelho");
    ok(gravacoes === 0, "nada vai para a nuvem antes da conta");
    await q.goto(base + "/conheca.html"); await q.waitForTimeout(500);
    ok(await q.isVisible("#guardado") && !(await q.isVisible("#escala")) && (await q.textContent("#irRegistro")) === "Abrir o meu Hoje", "a apresentação mostra o registro guardado no aparelho");
    await q.goto(base + "/#criar"); await q.waitForTimeout(700);
    ok(await q.isVisible("#senha2") && await q.isVisible("#semConta"), "criar a conta avisa que os registros do aparelho passam para a conta");
    await q.fill("#email", "nova@pessoa.com"); await q.fill("#senha", "segredo1"); await q.fill("#senha2", "segredo1"); await q.click("#btEntrar"); await q.waitForTimeout(700);
    ok(await q.isVisible("text=Antes de começar"), "conta nova passa pelo aceite");
    await q.check("#cbMaior"); await q.click("#btAceito"); await q.waitForTimeout(1200);
    ok(await q.isVisible("text=Registros feitos sem conta") && gravacoes === 0, "antes de levar os registros do aparelho, pergunta (nada gravado ainda)");
    await q.click("#apLevar"); await q.waitForTimeout(1200);
    const dia = Object.keys(docs2).find((k) => /^\d{4}-\d{2}-\d{2}$/.test(k));
    ok(dia && docs2[dia].energia === 4 && docs2[dia].texto === "Almocei com calma e voltei leve." && gravacoes === 1, "o registro do aparelho passa para a conta uma vez só, com a energia e a cena");
    ok(await q.isVisible("text=✓ Registro salvo") && !(await q.isVisible("#guia")), "a confirmação aparece depois de salvar");
    await q.reload(); await q.waitForTimeout(800);
    ok(gravacoes === 1, "reabrir não grava de novo");
    /* apagar tudo: confirmação na própria tela, sem confirm() do navegador */
    let dialogo = false; q.on("dialog", (d) => { dialogo = true; d.dismiss(); });
    await q.evaluate(() => { location.hash = "perfil"; }); await q.waitForTimeout(600);
    await q.click("[data-a=apagarTudo]"); await q.waitForTimeout(300);
    ok(!dialogo && await q.isVisible("text=Sim, apagar tudo") && apagou === 0, "Apagar todos os meus registros abre a confirmação na tela, sem apagar ainda");
    await q.click("[data-a=apagarTudoNao]"); await q.waitForTimeout(200);
    ok(apagou === 0 && await q.isVisible("text=Nada foi apagado."), "Cancelar não apaga");
    await q.click("[data-a=apagarTudo]"); await q.click("[data-a=apagarTudoSim]"); await q.waitForTimeout(800);
    ok(apagou === 1, "Sim, apagar tudo chama o servidor uma vez");
    await c2.close();
  }
  for (const [w, h] of [[1280, 800]]) { const c3 = await b.newContext({ viewport: { width: w, height: h } }), d3 = await c3.newPage(); await d3.goto(base + "/conheca.html"); await d3.waitForTimeout(400); ok(await d3.evaluate(() => { const t = document.querySelector("#titulo").getBoundingClientRect(), e = document.querySelector("#registro").getBoundingClientRect(); return e.left > t.right && e.bottom <= innerHeight; }), "desktop: chamada e registro lado a lado"); await c3.close(); }
  /* pulou um dia: a IA recebe a data de hoje e a distância certa até o último registro */
  {
    const c4 = await b.newContext({ viewport: { width: 390, height: 844 } }), k = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
    const d4 = { perfil: { guiaVisto: true, inicio: k(5) } }; d4[k(2)] = { energia: 3, texto: "Dia de antes de ontem." }; d4[k(5)] = { energia: 4, texto: "Primeiro dia." };
    const prompts = [];
    await c4.addInitScript(() => localStorage.setItem("fakeuser", "tsukada.richard@gmail.com"));
    await c4.route("https://www.gstatic.com/firebasejs/**/firebase-app-compat.js", (r) => r.fulfill({ contentType: "text/javascript", body: FIREBASE_FALSO }));
    await c4.route("https://www.gstatic.com/firebasejs/**/firebase-auth-compat.js", (r) => r.fulfill({ contentType: "text/javascript", body: "" }));
    await c4.route("**/api/michi", async (r) => {
      const q = r.request(); if (q.method() === "GET") return r.fulfill({ contentType: "application/json", body: JSON.stringify({ docs: d4, ia: true, dono: true }) });
      const c = JSON.parse(q.postData() || "{}"); if (c.acao === "gravar") d4[c.id] = c.valor;
      if (c.acao === "ia") { prompts.push(c.prompt); return r.fulfill({ contentType: "application/json", body: JSON.stringify({ texto: '{"reflexao":"ok","pistas":[],"pergunta":"Qual cena?"}' }) }); }
      if (c.acao === "numerosChave" || c.acao === "numerosTrocar") return r.fulfill({ contentType: "application/json", body: JSON.stringify({ chave: (c.acao === "numerosTrocar" ? "N" : "K").repeat(43) }) });
      return r.fulfill({ contentType: "application/json", body: c.acao === "avisosEstado" ? '{"inscrito":false}' : '{"ok":true}' });
    });
    const q = await c4.newPage(); q.on("pageerror", (e) => erros.push(e.message));
    await q.goto(base + "/#hoje"); await q.waitForTimeout(800);
    await q.click('[data-a=chegada][data-v="naosei"]'); await q.click("#extrasHoje summary"); await q.click(".circulos button:nth-child(3)"); await q.fill("#textoHoje", "Voltei depois de pular um dia."); await q.click("#btnGuardar"); await q.waitForTimeout(900);
    const pr = prompts.find((x) => /reflexao/.test(x)) || "";
    ok(/Data de hoje: \d{4}-\d{2}-\d{2}/.test(pr) && /Último registro antes de hoje: \d{4}-\d{2}-\d{2} \([^)]*, há 2 dias\)/.test(pr) && /ficaram 1 dia sem registro/.test(pr), "a IA sabe que o último registro foi há 2 dias");
    ok(!new RegExp(k(2) + " \\([^)]*ontem").test(pr) && new RegExp(k(5) + " \\([^)]*há 5 dias\\)").test(pr), "cada dia do histórico vai com a distância certa");
    await q.goto(base + "/#ajustes"); await q.waitForTimeout(500);
    ok(await q.isVisible("text=Endereço dos números") && await q.isVisible("text=Voltaram no dia seguinte ao 1º registro") && !(await q.isVisible("#chaveNum")), "Ajustes: endereço dos números e as voltas no dia seguinte");
    await q.click("[data-a=numChave]"); await q.waitForTimeout(300);
    ok((await q.inputValue("#chaveNum")) === "K".repeat(43), "o dono vê a chave");
    await q.click("[data-a=numTrocar]"); await q.waitForTimeout(200);
    ok((await q.inputValue("#chaveNum")) === "K".repeat(43) && await q.isVisible("text=Toque de novo para confirmar"), "trocar a chave pede um segundo toque");
    await q.click("[data-a=numTrocar]"); await q.waitForTimeout(300);
    ok((await q.inputValue("#chaveNum")) === "N".repeat(43), "chave trocada");
    await c4.close();
  }
  /* práticas: respirar, desafios de 7 dias e o Protocolo Zanshin */
  {
    const c5 = await b.newContext({ viewport: { width: 390, height: 844 } }), k = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
    const d5 = { perfil: { guiaVisto: true, inicio: k(3) } }; d5[k(1)] = { energia: 3, texto: "Ontem." }; d5[k(2)] = { energia: 4, texto: "Anteontem." };
    await c5.addInitScript(() => localStorage.setItem("fakeuser", "tsukada.richard@gmail.com"));
    await c5.route("https://www.gstatic.com/firebasejs/**/firebase-app-compat.js", (r) => r.fulfill({ contentType: "text/javascript", body: FIREBASE_FALSO }));
    await c5.route("https://www.gstatic.com/firebasejs/**/firebase-auth-compat.js", (r) => r.fulfill({ contentType: "text/javascript", body: "" }));
    await c5.route("**/api/michi", async (r) => {
      const q = r.request(); if (q.method() === "GET") return r.fulfill({ contentType: "application/json", body: JSON.stringify({ docs: d5, ia: false, dono: true }) });
      const c = JSON.parse(q.postData() || "{}"); if (c.acao === "gravar") d5[c.id] = c.valor;
      return r.fulfill({ contentType: "application/json", body: c.acao === "avisosEstado" ? '{"inscrito":false}' : '{"ok":true}' });
    });
    const q = await c5.newPage(); q.on("pageerror", (e) => erros.push(e.message));
    await q.clock.install();
    await q.goto(base + "/#respirar"); await q.clock.runFor(1500);
    ok((await q.locator(".tecnicas li").count()) === 5 && await q.isVisible("text=Suspiro cíclico") && await q.isVisible("text=Balban et al., Cell Reports Medicine, 2023") && await q.isVisible("text=Se sentir tontura"), "tela Respirar com 5 técnicas, a fonte e o cuidado");
    await q.click("text=Ver o desafio"); await q.clock.runFor(500);
    await q.click("[data-a=iniciarDesafio]"); await q.clock.runFor(500);
    ok(d5.perfil.desafios && d5.perfil.desafios.respirar && d5.perfil.desafios.respirar.inicio && await q.isVisible("text=Hoje · dia 1 de 7"), "começar o desafio de respirar");
    await q.click("text=Começar: Três respirações"); await q.clock.runFor(40000); await q.click("#respVoltar"); await q.clock.runFor(1500);
    ok(d5.perfil.desafios.respirar.dias.length === 1 && d5.perfil.desafios.respirar.dias[0].tecnica === "tres", "terminar a técnica marca o dia do desafio");
    await q.goto(base + "/#desafio-respirar"); await q.clock.runFor(800);
    ok(await q.isVisible("text=Feito hoje"), "o desafio mostra o dia feito");
    await q.click("text=Quatro tempos iguais").catch(() => {});
    await q.goto(base + "/#respirar"); await q.clock.runFor(500);
    await q.click("[data-a=respirar][data-modo=quadrada]"); await q.clock.runFor(4000);
    ok(/Puxe o ar em 4 tempos|Segure|Solte/.test(await q.textContent("#respInstr")) && /\d:\d\d/.test(await q.textContent("#respCont")), "técnica com ciclo guia as fases e o tempo");
    await q.clock.runFor(125000); await q.click("#respVoltar"); await q.clock.runFor(800);
    ok(d5.perfil.desafios.respirar.dias.length === 1, "um dia de desafio por data (a segunda técnica não marca outro)");
    await q.goto(base + "/#zanshin"); await q.clock.runFor(800);
    ok(await q.isVisible("text=A mente que permanece") && (await q.locator(".peca-z").count()) === 4 && await q.isVisible("text=Como as peças giram") && await q.isVisible("text=Desafio Zanshin"), "tela do Protocolo Zanshin com as quatro peças e o desafio");
    ok(await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Zanshin sem rolagem lateral");
    await q.goto(base + "/#desafio-zanshin"); await q.clock.runFor(500); await q.click("[data-a=iniciarDesafio]"); await q.clock.runFor(500);
    d5[k(0)] = Object.assign({}, d5[k(0)] || {}, { energia: 4, texto: "Hoje." }); await q.goto(base + "/#hoje"); await q.reload(); await q.clock.runFor(1500);
    ok(await q.isVisible("text=Desafio Zanshin · dia 1 de 7") && await q.isVisible(".jornada-linha"), "do 3º registro: o Hoje mostra a jornada e o dia do desafio como próximo passo");
    await q.goto(base + "/#espiral"); await q.clock.runFor(600); await q.click("[data-a=intencao][data-n='3']"); await q.clock.runFor(400);
    ok(d5.perfil.intencao && d5.perfil.intencao.n === 3 && /\d de 3|cumprida/.test(await q.textContent(".intencao")), "intenção da semana escolhida na espiral, com o progresso");
    await q.goto(base + "/#perfil"); await q.clock.runFor(600);
    ok(/Dia \d+ de 30/.test(await q.textContent(".jornada-eu")), "o Eu mostra a jornada");
    await q.goto(base + "/#desafio-zanshin"); await q.clock.runFor(500);
    await q.fill("#notaDesafio", "Voltei quatro vezes."); await q.click("[data-a=fizDesafio]"); await q.clock.runFor(800);
    ok(d5.perfil.desafios.zanshin.dias[0].nota === "Voltei quatro vezes." && await q.isVisible("text=Voltei quatro vezes."), "Fiz hoje guarda o dia e a frase");
    await q.goto(base + "/#hoje"); await q.clock.runFor(800);
    ok(!(await q.isVisible("text=Desafio Zanshin · dia 1 de 7")), "dia feito sai do próximo passo");
    await q.goto(base + "/#caminhos"); await q.clock.runFor(700);
    ok(/Estar presente/.test(await q.textContent(".peca-semana")) && /Ichigo Ichie/.test(await q.textContent(".peca-semana")) && await q.isVisible("text=O que permanece") && await q.isVisible("text=Um passo · Kaizen") && await q.isVisible(".fasesv >> text=Voltar"), "aba Espiral: a peça da semana, as quatro semanas e o Voltar");
    ok(/Hoje.*Percepções.*Práticas.*Eu/s.test(await q.textContent(".nav")) && !(/Espiral/.test(await q.textContent(".nav"))), "o menu é Hoje · Percepções · Práticas · Eu (a jornada fica no Eu)");
    await q.goto(base + "/#revisao"); await q.clock.runFor(600);
    ok(await q.isVisible("h1 >> text=Soltar a semana"), "a revisão de domingo virou Soltar a semana");
    await q.fill("#boa1", "Almoço com calma."); await q.fill("#revSolto", "A reunião de terça."); await q.click("[data-a=revisao]"); await q.clock.runFor(800);
    ok(d5.revisoes && d5.revisoes.lista && d5.revisoes.lista[0].solto === "A reunião de terça.", "o que deixar ir fica guardado na revisão");
    await c5.close();
  }
  /* Fukkatsu: voltar depois de dias fora, sem culpa */
  {
    const c6 = await b.newContext({ viewport: { width: 390, height: 844 } }), k = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
    const d6 = { perfil: { guiaVisto: true, inicio: k(9) } }; d6[k(9)] = { energia: 3, texto: "a" }; d6[k(8)] = { energia: 3, texto: "b" }; d6[k(6)] = { energia: 3, texto: "c" };
    await c6.addInitScript(() => localStorage.setItem("fakeuser", "tsukada.richard@gmail.com"));
    await c6.route("https://www.gstatic.com/firebasejs/**/firebase-app-compat.js", (r) => r.fulfill({ contentType: "text/javascript", body: FIREBASE_FALSO }));
    await c6.route("https://www.gstatic.com/firebasejs/**/firebase-auth-compat.js", (r) => r.fulfill({ contentType: "text/javascript", body: "" }));
    await c6.route("**/api/michi", async (r) => { const q2 = r.request(); if (q2.method() === "GET") return r.fulfill({ contentType: "application/json", body: JSON.stringify({ docs: d6, ia: false, dono: true }) }); return r.fulfill({ contentType: "application/json", body: '{"ok":true}' }); });
    const q6 = await c6.newPage(); q6.on("pageerror", (e) => erros.push(e.message));
    await q6.goto(base + "/#hoje"); await q6.waitForTimeout(900);
    ok(await q6.isVisible("text=Bem-vindo de volta.") && /Faz 6 dias/.test(await q6.textContent(".fukkatsu")) && await q6.isVisible("text=Semana de Soltar · Mujō"), "Fukkatsu: quem volta depois de 6 dias é recebido sem culpa, na semana de Soltar");
    await c6.close();
  }
  /* plataforma de presença: teste, resultado, prática guiada, Quando aperta e trilha */
  {
    const c7 = await b.newContext({ viewport: { width: 390, height: 844 } }), k = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
    const d7 = { perfil: { guiaVisto: true, inicio: k(3) } }; d7[k(1)] = { energia: 3, texto: "a" }; d7[k(0)] = { energia: 3, texto: "b" };
    await c7.addInitScript(() => localStorage.setItem("fakeuser", "tsukada.richard@gmail.com"));
    await c7.route("https://www.gstatic.com/firebasejs/**/firebase-app-compat.js", (r) => r.fulfill({ contentType: "text/javascript", body: FIREBASE_FALSO }));
    await c7.route("https://www.gstatic.com/firebasejs/**/firebase-auth-compat.js", (r) => r.fulfill({ contentType: "text/javascript", body: "" }));
    await c7.route("**/api/michi", async (r) => { const q2 = r.request(); if (q2.method() === "GET") return r.fulfill({ contentType: "application/json", body: JSON.stringify({ docs: d7, ia: false, dono: true }) }); const c = JSON.parse(q2.postData() || "{}"); if (c.acao === "gravar") d7[c.id] = c.valor; return r.fulfill({ contentType: "application/json", body: '{"ok":true}' }); });
    const q7 = await c7.newPage(); q7.on("pageerror", (e) => erros.push(e.message)); await q7.clock.install();
    await q7.goto(base + "/#hoje"); await q7.waitForTimeout(900);
    ok(await q7.isVisible("#pillAperta") && await q7.isVisible(".passo-dia >> text=Onde está a sua presença?"), "Hoje: a pílula Quando aperta e o teste como próximo passo");
    await q7.goto(base + "/#praticas"); await q7.waitForTimeout(400);
    ok(await q7.isVisible("text=Como você chega agora?") && (await q7.$$(".linha-estado")).length === 5 && await q7.isVisible(".aperta-card") && await q7.isVisible("text=Rotinas prontas") && await q7.isVisible(".desafio-card >> text=7 Dias de Presença"), "Práticas: os cinco momentos, o Quando aperta, as rotinas e as trilhas");
    await q7.goto(base + "/#presenca"); await q7.click("[data-a=pComecar]"); await q7.waitForTimeout(200);
    ok(/1 de 20/.test(await q7.textContent(".teste-topo")) && !(await q7.isVisible("#pillAperta")), "teste: uma frase por tela, sem a pílula por cima");
    for (let i = 0; i < 20; i++) { await q7.click('[data-a=pResp][data-v="' + (i % 5 === 3 ? 3 : 1) + '"]'); await q7.clock.runFor(400); }
    await q7.waitForTimeout(300);
    ok(/Preso ao passado/.test(await q7.textContent("h1")) && await q7.isVisible("text=Começar os 7 dias") && d7.perfil.presenca && d7.perfil.presenca[0].p.D === 12, "resultado: o padrão dominante e o teste guardado no perfil");
    await q7.click("text=Começar os 7 dias"); await q7.waitForTimeout(400);
    ok(/#desafio-presenca7/.test(q7.url()) && await q7.isVisible("text=Pergunta da noite: Em qual das pausas foi mais difícil parar?"), "a trilha de 7 dias começa no dia 1, com a pergunta da noite");
    await q7.goto(base + "/#pratica-tresrespiros"); await q7.waitForTimeout(300);
    await q7.click('[data-a=guiar][data-voz="0"]'); await q7.waitForTimeout(300);
    ok(await q7.isVisible("#guiado") && (await q7.textContent("#guiTxt")).length > 5, "a prática guiada abre em tela cheia");
    await q7.clock.runFor(120000); await q7.waitForTimeout(300);
    ok(await q7.isVisible("text=Como você está agora?"), "no fim, a pergunta de como a pessoa está");
    await q7.click("[data-g=leve]"); await q7.waitForTimeout(400);
    ok(await q7.isHidden("#guiado") && d7.perfil.praticasFeitas && d7.perfil.praticasFeitas[0].id === "tresrespiros" && d7.perfil.praticasFeitas[0].como === "leve", "a prática fica guardada com o como ficou");
    await q7.click("#pillAperta"); await q7.waitForTimeout(300);
    ok(await q7.isVisible("#pausa30") && /30 segundos/.test(await q7.textContent("#pausa30")), "a pílula começa a pausa de 30 segundos na hora");
    await q7.clock.runFor(31000); await q7.waitForTimeout(200); await q7.click("[data-a=p30Mais]"); await q7.waitForTimeout(300);
    ok(await q7.isVisible("#guiado") && /Quando aperta/.test(await q7.textContent("#guiNome")), "ainda apertado: os 3 minutos guiados");
    await q7.clock.runFor(200000); await q7.waitForTimeout(300); await q7.click("[data-g=dificil]"); await q7.waitForTimeout(200);
    ok(await q7.isVisible('#guiFimBox a[href="tel:188"]') && await q7.isVisible("text=Soltar o ar de novo · 1 min"), "ainda difícil: repetir o passo 1 e o CVV 188");
    await q7.click("[data-g=fechar]"); await q7.goto(base + "/#caminhos"); await q7.waitForTimeout(400);
    ok(await q7.isVisible("svg.radar") && await q7.isVisible("text=Onde está a sua presença"), "Espiral: o radar do teste");
    await c7.close();
  }
  /* direcional de pensamento pelo Zanshin: o check-in em cinco peças, o passo de ontem e uma coisa na cabeça */
  {
    const c8 = await b.newContext({ viewport: { width: 390, height: 844 } }), k = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
    const d8 = { perfil: { guiaVisto: true, inicio: k(3) } }; d8[k(1)] = { energia: 3, texto: "Reunião longa.", passo: "Caminhar 10 minutos" };
    await c8.addInitScript(() => localStorage.setItem("fakeuser", "tsukada.richard@gmail.com"));
    await c8.route("https://www.gstatic.com/firebasejs/**/firebase-app-compat.js", (r) => r.fulfill({ contentType: "text/javascript", body: FIREBASE_FALSO }));
    await c8.route("https://www.gstatic.com/firebasejs/**/firebase-auth-compat.js", (r) => r.fulfill({ contentType: "text/javascript", body: "" }));
    await c8.route("**/api/michi", async (r) => { const q2 = r.request(); if (q2.method() === "GET") return r.fulfill({ contentType: "application/json", body: JSON.stringify({ docs: d8, ia: false, dono: true }) }); const c = JSON.parse(q2.postData() || "{}"); if (c.acao === "gravar") d8[c.id] = c.valor; return r.fulfill({ contentType: "application/json", body: '{"ok":true}' }); });
    const q8 = await c8.newPage(); q8.on("pageerror", (e) => erros.push(e.message));
    await q8.goto(base + "/#hoje"); await q8.waitForTimeout(900);
    ok(await q8.isVisible("text=“Caminhar 10 minutos”") && await q8.isVisible("text=Deu para fazer?"), "Hoje lembra o passo de ontem");
    await q8.click('[data-a=passoFeito][data-v="parte"]'); await q8.waitForTimeout(300);
    ok(d8[k(1)].passoFeito === "parte" && !(await q8.isVisible("text=Deu para fazer?")), "o passo de ontem fica marcado como feito em parte");
    ok(await q8.isVisible(".ontem-cartao >> text=Ontem você percebeu") && await q8.isVisible("text=Reunião longa.") && await q8.isVisible("text=E hoje, foi parecido ou diferente?") && await q8.isVisible("text=Como você chega agora?"), "o Hoje lembra o registro de ontem e pergunta se hoje foi parecido ou diferente");
    await q8.click('[data-a=chegada][data-v="tenso"]'); await q8.waitForTimeout(200);
    ok(await q8.isVisible("text=O que você percebeu?") && await q8.isVisible("text=Organizar pelo Zanshin"), "depois: O que você percebeu? e o caminho do Zanshin");
    await q8.click("#extrasHoje summary"); await q8.click(".circulos button:nth-child(4)"); await q8.fill("#textoHoje", "Discuti o prazo com meu sócio."); await q8.click("[data-a=zSeguir]"); await q8.waitForTimeout(200);
    ok(await q8.isVisible("h1 >> text=O que disso já passou ou não depende de você?") && await q8.isVisible(".z-antes >> text=Discuti o prazo com meu sócio.") && await q8.isVisible('a[href="#pratica-rio"]'), "Soltar · Mujō: a pergunta, o fato à vista e a prática de apoio");
    await q8.fill("#z-solto", "O prazo veio do cliente."); await q8.click("[data-a=zSeguir]"); await q8.fill("#z-flui", "Desenhar a solução."); await q8.click("[data-a=zSeguir]"); await q8.fill("#z-passo", "Mandar uma mensagem amanhã cedo."); await q8.click("[data-a=zSeguir]");
    await q8.reload(); await q8.waitForTimeout(900);
    ok(await q8.isVisible("h1 >> text=Que frase você leva daqui?"), "o rascunho guarda a etapa ao recarregar");
    await q8.fill("#z-frase", "A resposta é minha."); await q8.click("#btnGuardar"); await q8.waitForTimeout(800);
    const dh = d8[k(0)] || {};
    ok(dh.energia === 4 && dh.solto === "O prazo veio do cliente." && dh.flui === "Desenhar a solução." && dh.passo === "Mandar uma mensagem amanhã cedo." && dh.frase === "A resposta é minha.", "o dia guarda as cinco peças");
    ok(await q8.isVisible("text=Seu dia, organizado") && (await q8.$$(".dia-organizado .organizado li")).length === 5, "o Hoje mostra o dia organizado");
    await q8.goto(base + "/#pensar"); await q8.waitForTimeout(300);
    await q8.click("[data-a=zSeguir]"); ok(/cabeça/.test(await q8.textContent("#estPz")), "uma coisa na cabeça: pede o assunto primeiro");
    await q8.fill("#z-texto", "Aceito a proposta de mudar de área?"); await q8.click("[data-a=zSeguir]"); await q8.click("[data-a=zSeguir]"); await q8.click("[data-a=zSeguir]"); await q8.fill("#z-passo", "Perguntar a duas pessoas da área."); await q8.click("#btnPz"); await q8.waitForTimeout(500);
    const pe = (d8.perfil.pensamentos || [])[0] || {};
    ok(pe.texto === "Aceito a proposta de mudar de área?" && pe.passo === "Perguntar a duas pessoas da área." && /#pensamento-/.test(q8.url()) && await q8.isVisible("text=Pensamento organizado"), "o pensamento fica guardado e abre organizado");
    await q8.goto(base + "/#diario"); await q8.waitForTimeout(300);
    ok(await q8.isVisible("h2 >> text=Pensamentos organizados") && await q8.isVisible(".pensamentos >> text=Aceito a proposta de mudar de área?"), "o Diário lista os pensamentos organizados");
    await q8.goto(base + "/#caminhos"); await q8.waitForTimeout(300);
    ok(await q8.isVisible("h2 >> text=O que você organizou") && await q8.isVisible("text=O prazo veio do cliente."), "a Espiral mostra o que se repete nas peças");
    await c8.close();
  }
  await b.close(); srv.close();
  console.log(log.join("\n"));
  if (log.some((l) => l.startsWith("FALHA"))) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
