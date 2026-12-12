/* Percebi no navegador: as ideias do protótipo (8/12/2026, "Faça tudo") e o redesenho do mesmo dia (Hoje, editor de compartilhar, Juntos, Quando aperta: os 7 percursos). Hoje eu percebi…, compartilhar (nada sai sem escolher,
   nada em dia pesado), Percepções (semana em luz, um padrão, mural), mês percebido, Juntos (dupla, Percebi em você), Pausa juntos,
   desafio 7 dias percebendo e a página pública juntos.html (corrente e elogio). Firebase e /api/michi falsos.
   Rode: node autonomo/tests/smoke-percebi.js (precisa do Playwright) */
const http = require("http"), fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const RAIZ = path.join(__dirname, "../../michi-site"), MTY = path.join(__dirname, "../../mty");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".webp": "image/webp", ".jpg": "image/jpeg", ".png": "image/png", ".svg": "image/svg+xml" };
const FIREBASE_FALSO = `window.firebase = { apps: [], initializeApp(c) { this.apps.push(c); }, auth() { return window.__auth; } };
window.__auth = { _u: { email: "ana@teste.com", getIdToken: async () => "tk" }, _cbs: [], onAuthStateChanged(cb) { this._cbs.push(cb); setTimeout(() => cb(this._u), 0); },
  async signOut() { this._u = null; }, async sendPasswordResetEmail() {} };`;
require("../../michi-site/percebi.js");
const PC = globalThis.Percebi;

const hojeSP = (off) => { const d = new Date(Date.now() + (off || 0) * 864e5); return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(d); };

(async () => {
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split("?")[0]); if (p.endsWith("/")) p += "index.html";
    const f = p === "/mty-nuvem.js" ? path.join(MTY, "mty-nuvem.js") : path.join(RAIZ, p); if (!(f.startsWith(RAIZ) || f.startsWith(MTY)) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "content-type": TIPOS[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res);
  }).listen(0);
  const base = "http://localhost:" + srv.address().port, log = [], erros = [], pedidos = [];
  const ok = (c, m) => log.push((c ? "OK   " : "FALHA ") + m);
  const FOTOS = process.env.FOTOS || "", foto = async (pg, nome) => { if (FOTOS) await pg.screenshot({ path: path.join(FOTOS, nome + ".png"), fullPage: !/compart/.test(nome) }); };
  const HOJE = hojeSP(0), MES = HOJE.slice(0, 7);
  /* dias deste mês antes de hoje (falam de trabalho), para o padrão e o mural; a conta já tem o guia visto */
  const docs = { perfil: { guiaVisto: true, inicio: hojeSP(-40), voltaInicio: hojeSP(-40), correntes: [{ id: "abcdefgh23", t: "o céu ficou laranja", em: hojeSP(-1) }] } };
  const antes = []; for (let i = 1; i <= 40 && antes.length < 6; i++) { const k = hojeSP(-i); if (k.startsWith(MES)) antes.push(k); }
  antes.forEach((k, i) => { docs[k] = { energia: 3 + (i % 2), texto: "Percebi que a reunião de trabalho rendeu " + i }; });
  const estado = { dupla: { nenhuma: true }, pausa: { horario: "11:00", aberta: true, n: 3, eu: false } };

  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 390, height: 844 }, colorScheme: process.env.ESCURO ? "dark" : "light", timezoneId: "America/Sao_Paulo" });
  { const nc = b.newContext.bind(b); b.newContext = async (o) => { const c = await nc(o); await c.addInitScript(() => { try { localStorage.setItem("percebi:jogo", "1"); } catch (e) {} }); return c; }; } /* estes testes cobrem a camada de jogo, escondida no Percebi enxuto */
  await ctx.addInitScript(() => { try { localStorage.setItem("percebi:jogo", "1"); } catch (e) {} });
  await ctx.addInitScript(() => { try { localStorage.setItem("michi:conta", "1"); } catch (e) {} });
  await ctx.route("https://www.gstatic.com/firebasejs/**/firebase-app-compat.js", (r) => r.fulfill({ contentType: "text/javascript", body: FIREBASE_FALSO }));
  await ctx.route("https://www.gstatic.com/firebasejs/**/firebase-auth-compat.js", (r) => r.fulfill({ contentType: "text/javascript", body: "" }));
  const json = (r, o, s) => r.fulfill({ status: s || 200, contentType: "application/json", body: JSON.stringify(o) });
  await ctx.route("**/api/michi", async (r) => {
    const q = r.request();
    if (q.method() === "GET") return json(r, { docs, ia: false, gastoMes: 0, teto: 2, dono: false, consentiu: true });
    const c = JSON.parse(q.postData() || "{}"); pedidos.push(c.acao);
    if (c.acao === "gravar") { docs[c.id] = c.valor; return json(r, { ok: true }); }
    if (c.acao === "corrente") return json(r, { n: c.somar ? 5 : 4 });
    if (c.acao === "duplaEstado") return json(r, { dupla: estado.dupla.nenhuma ? null : estado.dupla });
    if (c.acao === "duplaCriar") { estado.dupla = { codigo: "ABCDEF", esperando: true }; return json(r, { codigo: "ABCDEF" }); }
    if (c.acao === "pausaEstado") return json(r, estado.pausa);
    if (c.acao === "pausaParei") { estado.pausa = Object.assign({}, estado.pausa, { n: 4, eu: true }); return json(r, { n: 4 }); }
    if (c.acao === "avisosEstado") return json(r, { inscrito: false });
    return json(r, {}, 400);
  });
  const p = await ctx.newPage(); p.on("pageerror", (e) => erros.push(e.message));
  await p.addInitScript(() => { navigator.share = undefined; });

  /* Hoje: como você chega → o que percebeu → registro salvo (8/12/2026) */
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: base });
  const clip = () => p.evaluate(() => navigator.clipboard.readText());
  await p.goto(base + "/#hoje"); await p.waitForTimeout(900);
  await foto(p, "1-hoje");
  ok(await p.isVisible("h1 >> text=E hoje, foi parecido ou diferente?") && await p.isVisible(".ontem-cartao >> text=Ontem você percebeu") && await p.isVisible("text=Como você chega agora?") && (await p.$$("[data-a=chegada]")).length === 6, "Hoje: o registro de ontem, a pergunta do dia seguinte e como você chega (seis estados)");
  ok(/Hoje.*Percepções.*Práticas.*Eu/s.test(await p.textContent(".nav")), "menu: Hoje · Percepções · Práticas · Eu");
  /* menu de baixo: as quatro abas ocupam a barra por igual e a barra fica no meio (8/12/2026, "botões todos amontoados") */
  for (const w of [390, 320]) {
    await p.setViewportSize({ width: w, height: 760 }); await p.waitForTimeout(150);
    if (FOTOS) await p.screenshot({ path: path.join(FOTOS, "0-menu-" + w + ".png") });
    const m = await p.evaluate(() => { const n = document.querySelector(".nav").getBoundingClientRect(); const ls = [...document.querySelectorAll(".nav a:not(.marca)")].map((a) => { const r = a.getBoundingClientRect(); return { w: r.width, x: r.left, h: r.height, quebra: [...a.querySelectorAll(".nome")].some((e) => e.getClientRects().length > 1 || e.scrollWidth > e.clientWidth + 1) }; }); return { esq: n.left, dir: innerWidth - n.right, larg: n.width, ls }; });
    const ws = m.ls.map((l) => l.w), soma = ws.reduce((a, x) => a + x, 0);
    ok(m.ls.length === 4 && Math.max(...ws) - Math.min(...ws) < 2 && soma > m.larg * 0.9 && Math.abs(m.esq - m.dir) < 2 && !m.ls.some((l) => l.quebra), "menu de baixo a " + w + " px: quatro botões iguais, barra cheia e centrada, nomes sem quebrar");
  }
  await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(150);
  await p.click('[data-a=chegada][data-v="tenso"]'); await p.waitForTimeout(300);
  ok(await p.isVisible("text=O que você percebeu?") && (await p.textContent("#btnGuardar")).trim() === "Guardar só como estou", "depois do estado: O que você percebeu? e Guardar só como estou");
  ok(!(await p.isVisible("[data-a=energia]")), "a energia fica guardada em Energia e cuidados (opcional)");
  await foto(p, "1b-hoje-estado");
  /* percurso 1: guardar só o estado */
  await p.click("[data-a=guardar]"); await p.waitForTimeout(700);
  ok(docs[HOJE] && docs[HOJE].chegada === "tenso" && !docs[HOJE].texto && !docs[HOJE].energia, "1. guardar só o estado");
  ok(await p.isVisible(".frase-hero >> text=Tenso") && await p.isVisible("text=✓ Registro salvo") && !(await p.isVisible(".hero-dia [data-a=pcPercepcao]")), "o estado aparece como o registro do dia, sem compartilhar");
  ok(await p.isVisible(".jornada-linha >> text=/Dia \\d+ de 30/"), "uma linha de progresso: Minha jornada · Dia X de 30");
  await foto(p, "1c-hoje-so-estado");
  /* outro momento no mesmo dia, separado */
  await p.click("[data-a=outroMomento]"); await p.waitForTimeout(300);
  ok(await p.isVisible("h1 >> text=Como você está agora?"), "Registrar outro momento abre um novo registro");
  await p.click('[data-a=chegada][data-v="tranquilo"]'); await p.fill("#textoHoje", "que respirar antes da reunião ajudou");
  await p.click("#extrasHoje summary"); await p.click('[data-a=energia][data-n="2"]'); await p.click("[data-a=guardar]"); await p.waitForTimeout(700);
  const mo = (docs[HOJE].momentos || [])[0];
  ok(mo && mo.texto === "que respirar antes da reunião ajudou" && mo.chegada === "tranquilo" && mo.energia === 2 && docs[HOJE].chegada === "tenso", "cada momento fica separado no dia");
  ok(await p.isVisible(".lista-momentos >> text=que respirar antes da reunião ajudou") && !(await p.isVisible(".lista-momentos [data-a=pcPercepcao]")), "o momento aparece na lista; energia baixa: sem compartilhar");

  /* dia de energia baixa: o app não sugere postar */
  docs[HOJE] = { texto: "que o sol na janela muda o meu humor", energia: 2 }; await p.reload(); await p.waitForTimeout(900);
  ok(await p.isVisible(".frase-hero >> text=que o sol na janela muda o meu humor") && !(await p.isVisible(".hero-dia [data-a=pcPercepcao]")), "dia de energia baixa: o app não sugere postar");

  /* percursos 3 e 4: editar uma cópia sem mudar o diário e compartilhar um post curto */
  docs[HOJE] = { texto: "o sol na janela muda o meu humor", energia: 4, chegada: "animado" }; await p.reload(); await p.waitForTimeout(900);
  await foto(p, "2-hoje-salvo");
  ok(await p.isVisible(".frase-hero >> text=o sol na janela muda o meu humor") && await p.isVisible("text=Energia 4 de 5"), "a frase é o destaque, com a energia embaixo");
  await p.click(".hero-dia [data-a=pcPercepcao]"); await p.waitForTimeout(900);
  ok(await p.isVisible("h2 >> text=Compartilhar percepção") && await p.isVisible('[data-a=edFormato][data-v="post"][aria-checked=true]') && (await p.$$("#edPrevia canvas")).length === 1, "o editor abre com a prévia e o Post na primeira vez");
  ok(!(await p.isVisible("#edT0")) && await p.isVisible("text=Editar frase"), "o teclado só abre quando a pessoa pede (Editar frase)");
  await foto(p, "3-compart-post");
  await p.click('[data-a=edEditar][data-i="0"]'); await p.fill("#edT0", "o sol na janela"); await p.waitForTimeout(450);
  ok(/o sol na janela$/.test(await p.getAttribute("#edPrevia canvas", "aria-label")) && docs[HOJE].texto === "o sol na janela muda o meu humor", "3. editar muda a cópia; o diário fica com o original");
  await p.click("[data-a=edPronto]");
  await p.click("[data-a=edCopiarTexto]"); await p.waitForTimeout(200);
  ok((await clip()) === "Hoje eu percebi… o sol na janela", "Copiar texto do post");
  let dl = p.waitForEvent("download", { timeout: 5000 }).catch(() => null);
  await p.click("[data-a=edPrincipal]"); let arq = await dl; await p.waitForTimeout(400);
  ok(arq && arq.suggestedFilename() === "percebi-post.png" && /Imagem salva/.test(await p.textContent("#edEstado")), "4. compartilhar post curto (sem Web Share, a imagem é salva)");
  await p.click('[data-a=edFormato][data-v="story"]'); await p.waitForTimeout(500);
  ok(/o sol na janela$/.test(await p.getAttribute("#edPrevia canvas", "aria-label")) && await p.evaluate(() => { const c = document.querySelector("#edPrevia canvas"); return c.width === 1080 && c.height === 1920; }), "trocar para Story mantém o texto editado (1080×1920)");
  await foto(p, "3b-compart-story");
  await p.click("[data-a=edFechar]"); await p.click(".hero-dia [data-a=pcPercepcao]"); await p.waitForTimeout(500);
  ok(await p.isVisible('[data-a=edFormato][data-v="story"][aria-checked=true]'), "depois da primeira vez, lembra o formato");
  /* texto longo: oferecer o fio antes de a letra ficar pequena */
  await p.click('[data-a=edFormato][data-v="post"]'); await p.click('[data-a=edEditar][data-i="0"]');
  await p.fill("#edT0", "Hoje eu percebi que a pressa não me leva mais longe. Quando paro um minuto antes de responder, a conversa muda de tom. Com o meu filho foi assim no jantar, com a equipe foi assim na reunião da manhã. E à noite, sozinho na varanda, percebi que eu também mereço essa calma que ofereço aos outros, todos os dias.");
  await p.waitForTimeout(600);
  ok(await p.isVisible("[data-a=edDividir]"), "texto longo: o editor oferece dividir em fio");
  await p.click("[data-a=edDividir]"); await p.waitForTimeout(500);
  ok(await p.isVisible('[data-a=edFormato][data-v="fio"][aria-checked=true]') && (await p.$$("#edPrevia canvas")).length >= 2, "dividir em fio monta as partes");
  await p.click("[data-a=edFechar]");

  /* percurso 5: um fio de 3 partes, copiado em ordem */
  await p.click(".hero-dia [data-a=pcPercepcao]"); await p.waitForTimeout(400);
  await p.click('[data-a=edFormato][data-v="fio"]'); await p.waitForTimeout(400);
  ok(await p.isVisible("text=Um fio tem duas partes ou mais"), "fio com uma parte: convida a adicionar ou usar o Post");
  await p.click("[data-a=edAdicionar]"); await p.fill("#edT1", "a luz entra devagar"); await p.click("[data-a=edPronto]");
  await p.click("[data-a=edAdicionar]"); await p.fill("#edT2", "e eu também"); await p.click("[data-a=edPronto]"); await p.waitForTimeout(500);
  ok((await p.$$("#edPrevia canvas")).length === 3 && /Cartão 3 de 3/.test(await p.getAttribute("#edPrevia canvas:nth-of-type(3)", "aria-label")), "fio: três cartões numerados na prévia");
  await foto(p, "3c-compart-fio");
  await p.click('[data-a=edMover][data-i="2"][data-d="-1"]');
  ok(/e eu também/.test(await p.textContent(".ed-parte:nth-child(2) .ed-txt")), "reordenar as partes");
  await p.click('[data-a=edMover][data-i="1"][data-d="1"]');
  await p.click('[data-a=edCopiarParte][data-i="0"]'); await p.waitForTimeout(200); const c1 = await clip();
  ok(/Próxima para copiar: parte 2 de 3/.test(await p.textContent("#edProxima")), "depois de copiar, o indicador vai para a próxima parte");
  await p.click('[data-a=edCopiarParte][data-i="1"]'); await p.waitForTimeout(200); const c2 = await clip();
  await p.click('[data-a=edCopiarParte][data-i="2"]'); await p.waitForTimeout(200); const c3 = await clip();
  ok(c1 === "o sol na janela muda o meu humor 1/3" && c2 === "a luz entra devagar 2/3" && c3 === "e eu também 3/3", "5. fio de 3 partes copiado em ordem");
  const baixados = []; const ouvir = (d) => baixados.push(d.suggestedFilename()); p.on("download", ouvir);
  await p.click("[data-a=edPrincipal]"); await p.waitForTimeout(1500); p.off("download", ouvir);
  ok(baixados.join(",") === "percebi-fio-1-de-3.png,percebi-fio-2-de-3.png,percebi-fio-3-de-3.png", "Salvar cartões: uma imagem por parte, em ordem");
  if (await p.isVisible('[data-a=edFormato][data-v="video"]')) {
    await p.click('[data-a=edFormato][data-v="video"]'); await p.waitForTimeout(400);
    await p.click("#edTocar"); await p.waitForTimeout(400);
    ok((await p.textContent("#edTocar")).trim() === "Parar" && (await p.textContent("#edBotao")).trim() === "Compartilhar vídeo", "vídeo de 9 s: dá para ver a prévia antes de exportar");
    await foto(p, "3d-compart-video");
  }
  ok(await p.evaluate(() => document.querySelector(".cp-caixa").scrollWidth <= document.querySelector(".cp-caixa").clientWidth + 1), "editor sem rolagem lateral no celular");
  await p.click("[data-a=edFechar]");
  ok(docs[HOJE].texto === "o sol na janela muda o meu humor", "o diário guardou o original o tempo todo");

  /* Percepções */
  await p.goto(base + "/#diario"); await p.waitForTimeout(500);
  await foto(p, "4-percepcoes");
  ok(await p.isVisible("h1 >> text=Percepções") && (await p.$$(".luas > span")).length === 7, "Percepções: minha semana em luz");
  ok(await p.isVisible(".padrao-box >> text=falam de trabalho"), "um padrão com os registros do mês");
  ok((await p.$$(".mural li")).length === antes.length + 1, "o mural mostra as percepções do mês");
  ok(await p.isVisible("text=Seu mês percebido"), "com 5+ registros, o mês percebido");
  await p.goto(base + "/#mes-" + MES); await p.waitForTimeout(400);
  ok(new RegExp("^" + (antes.length + 1) + "\\b").test((await p.textContent(".mes-numeros b")).trim()), "mês percebido com o número real de registros");

  /* Juntos: primeiro a escolha */
  await p.goto(base + "/#juntos"); await p.waitForTimeout(700);
  await foto(p, "5-juntos");
  ok(await p.isVisible("text=O que você quer fazer com alguém?") && (await p.$$(".escolhas-juntos a")).length === 5 && !(await p.isVisible("#pcNomeDupla")) && !(await p.isVisible("#pcElogio")), "Juntos: cinco escolhas, sem formulário antes de escolher");
  /* percurso 6: entrar pela corrente com o convite ativo */
  await p.click(".escolhas-juntos >> text=Participar da corrente"); await p.waitForTimeout(900);
  ok(await p.isVisible("#edSw[aria-checked=true]") && await p.isVisible("[data-a=edLink]"), "6. Participar da corrente abre o editor com Adicione o seu ligado");
  await foto(p, "5b-corrente-editor");
  await p.click("[data-a=edLink]"); await p.waitForTimeout(300);
  ok(/juntos\.html#corrente=/.test(await clip()) && (docs.perfil.correntes || []).some((c) => c.t === "o sol na janela muda o meu humor"), "Copiar link da corrente e guardar a corrente");
  await p.click("[data-a=edFechar]"); await p.waitForTimeout(300);
  ok(await p.isVisible(".lista-correntes >> text=4 pessoas adicionaram"), "a corrente mostra o número real");
  await p.goto(base + "/#juntos-acompanhar"); await p.waitForTimeout(700);
  ok(await p.isVisible("text=continua privado"), "o convite da dupla explica que só se vê se há registro");
  await p.fill("#pcNomeDupla", "Ana"); await p.click("[data-a=pcDuplaCriar]"); await p.waitForTimeout(700);
  ok(await p.isVisible("text=/#dupla-ABCDEF"), "dupla: convite criado com o link");
  await p.goto(base + "/#juntos-reconhecer"); await p.waitForTimeout(500);
  await p.fill("#pcPara", "Bia"); await p.fill("#pcElogio", "escuta sem pressa"); await p.fill("#pcDe", ""); await p.click("[data-a=pcElogioMandar]");
  ok(/Escreva para quem é/.test(await p.textContent("#estElogio")), "Percebi em você não sai sem o nome de quem manda");
  await p.fill("#pcDe", "Ana"); await p.click("[data-a=pcElogioMandar]"); await p.waitForTimeout(400);
  ok(await p.isVisible("text=Vai com o seu nome"), "Percebi em você abre a prévia com o nome");
  await p.click("[data-a=pcFechar]");
  await p.goto(base + "/#perfil"); await p.waitForTimeout(500);
  ok(await p.isVisible(".jornada-eu >> text=Minha jornada") && await p.isVisible('.nav a[data-tab=perfil][aria-current=page]'), "Eu reúne a jornada");

  /* percurso 7: Quando aperta (30 s) e voltar ao rascunho */
  const p4 = await ctx.newPage(); p4.on("pageerror", (e) => erros.push(e.message)); await p4.clock.install();
  delete docs[HOJE];
  await p4.goto(base + "/#hoje"); await p4.waitForTimeout(900);
  await p4.click('[data-a=chegada][data-v="disperso"]'); await p4.fill("#textoHoje", "rascunho no meio"); await p4.locator("#textoHoje").blur(); await p4.clock.runFor(400);
  await p4.click("#pillAperta"); await p4.clock.runFor(500);
  ok(await p4.isVisible("#pausa30 >> text=Quando aperta · 30 segundos") && await p4.isVisible("#p30Txt"), "Quando aperta abre a pausa de 30 segundos por cima da tela");
  await foto(p4, "8-aperta");
  await p4.clock.runFor(31000); await p4.waitForTimeout(200);
  ok(await p4.isVisible("text=Voltar para onde eu estava") && await p4.isVisible("text=188"), "no fim: voltar, ou 3 minutos guiados, e o CVV");
  await p4.click("text=Voltar para onde eu estava"); await p4.clock.runFor(300);
  ok(!(await p4.isVisible("#pausa30")) && (await p4.inputValue("#textoHoje")) === "rascunho no meio" && await p4.isVisible('[data-a=chegada][data-v="disperso"][aria-checked=true]') && !docs[HOJE], "7. Quando aperta e voltar ao rascunho, do jeito que estava");
  ok(await p4.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Hoje sem rolagem lateral");
  await p4.evaluate(() => localStorage.removeItem("michi:rascunho")); await p4.close();

  /* Pausa juntos */
  await p.clock.install(); await p.goto(base + "/#pausa"); await p.waitForTimeout(700);
  ok(await p.isVisible("text=Pausa juntos · 11:00") && await p.isVisible("[data-a=pcPausaComecar]"), "Pausa juntos: começar 1 minuto");
  await p.click("[data-a=pcPausaComecar]"); await p.clock.runFor(62000); await p.waitForTimeout(400);
  await foto(p, "6-pausa");
  ok(pedidos.includes("pausaParei") && await p.isVisible("text=Você e mais 3 pessoas pararam hoje."), "depois do minuto, o número real de quem parou");

  /* desafio 7 dias percebendo */
  const p2 = await ctx.newPage(); p2.on("pageerror", (e) => erros.push(e.message));
  delete docs[HOJE];
  await p2.goto(base + "/#desafio-percebendo7"); await p2.waitForTimeout(800);
  await p2.click("[data-a=iniciarDesafio]"); await p2.waitForTimeout(500);
  await p2.goto(base + "/#hoje"); await p2.waitForTimeout(500);
  ok(await p2.isVisible(".tema-desafio >> text=" + PC.TEMAS7[0][0]), "desafio: o tema do dia 1 aparece no Hoje antes de tudo");
  await p2.click('[data-a=chegada][data-v="animado"]'); await p2.waitForTimeout(200);
  ok(await p2.isVisible("text=" + PC.TEMAS7[0][1]), "desafio: a pergunta do dia 1 ajuda a escrever");
  await p2.fill("#textoHoje", "uma cena de almoço com calma"); await p2.click("#extrasHoje summary"); await p2.click('[data-a=energia][data-n="4"]'); await p2.click("[data-a=guardar]"); await p2.waitForTimeout(800);
  const des = (docs.perfil.desafios || {}).percebendo7;
  ok(des && des.dias.length === 1 && /almoço/.test(des.dias[0].nota), "salvar o dia marca o desafio");
  /* percurso 2: salvar e reler uma frase */
  ok(docs[HOJE].texto === "uma cena de almoço com calma" && docs[HOJE].chegada === "animado" && await p2.isVisible(".frase-hero >> text=uma cena de almoço com calma"), "2. salvar uma frase: ela vira o destaque do dia");
  await p2.reload(); await p2.waitForTimeout(800);
  ok(await p2.isVisible(".frase-hero >> text=uma cena de almoço com calma") && await p2.isVisible("text=Registrar outro momento"), "ao voltar no mesmo dia: reler o registro ou registrar outro momento");
  await p2.click(".hero-dia >> text=Reler"); await p2.waitForTimeout(500);
  ok(await p2.isVisible("text=uma cena de almoço com calma") && /relato-/.test(p2.url()), "Reler abre o registro completo");

  /* página pública: corrente e elogio */
  const p3 = await ctx.newPage(); p3.on("pageerror", (e) => erros.push(e.message));
  await p3.goto(base + "/juntos.html#corrente=" + PC.codificar({ t: "o céu ficou laranja", id: "abcdefgh23" })); await p3.waitForTimeout(700);
  await foto(p3, "7-corrente");
  ok(await p3.isVisible("text=o céu ficou laranja") && /4/.test(await p3.textContent("#nCor")), "corrente: a frase e o número real");
  await p3.goto(base + "/juntos.html#elogio=" + PC.codificar({ de: "Ana", para: "Bia", t: "escuta sem pressa" })); await p3.waitForTimeout(500);
  ok(await p3.isVisible("text=escuta sem pressa") && await p3.isVisible("text=Ana"), "Percebi em você: quem manda aparece");
  await p3.goto(base + "/juntos.html#elogio=" + PC.codificar({ para: "Bia", t: "anônimo" })); await p3.waitForTimeout(500);
  ok(!(await p3.isVisible("text=anônimo")), "elogio sem nome não abre");
  ok(await p3.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "juntos.html sem rolagem lateral");
  ok(/noindex/.test(fs.readFileSync(path.join(RAIZ, "juntos.html"), "utf8")), "juntos.html fora dos buscadores");

  ok(!erros.length, "sem erros na página" + (erros.length ? ": " + erros.join(" | ") : ""));
  await b.close(); srv.close();
  console.log(log.join("\n"));
  const f = log.filter((l) => l.startsWith("FALHA")).length; console.log(f ? f + " falha(s)" : "smoke-percebi: " + log.length + " verificações ok"); process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
