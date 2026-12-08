/* Percebi no navegador: as ideias do protótipo (8/12/2026, "Faça tudo"). Hoje eu percebi…, compartilhar (nada sai sem escolher,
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

  /* Hoje */
  await p.goto(base + "/#hoje"); await p.waitForTimeout(900);
  await foto(p, "1-hoje");
  ok(await p.isVisible("h1 >> text=Hoje eu percebi…") && await p.isVisible("#textoHoje") && await p.isVisible("text=Organizar pelo Zanshin"), "Hoje: a pergunta é Hoje eu percebi…");
  ok(/Hoje.*Percepções.*Práticas.*Eu/s.test(await p.textContent(".nav")), "menu: Hoje · Percepções · Práticas · Eu");
  await p.fill("#textoHoje", "que o sol na janela muda o meu humor");
  await p.click('[data-a=energia][data-n="2"]');
  await p.click("[data-a=guardar]"); await p.waitForTimeout(700);
  ok(docs[HOJE] && docs[HOJE].texto === "que o sol na janela muda o meu humor" && docs[HOJE].energia === 2 && await p.isVisible("h1 >> text=Percebi!"), "salva a percepção do dia");
  ok(!(await p.isVisible("text=Compartilhar minha percepção")), "dia de energia baixa: o app não sugere postar");

  /* dia bom: a folha de compartilhar */
  docs[HOJE].energia = 4; await p.goto(base + "/#diario"); await p.goto(base + "/#hoje"); await p.reload(); await p.waitForTimeout(900);
  await foto(p, "2-hoje-salvo");
  await p.click("[data-a=pcPercepcao]"); await p.waitForTimeout(800); await foto(p, "3-compartilhar");
  ok(await p.isVisible("text=Nada sai do Percebi sem você escolher") && (await p.$$("#cpPrevia canvas")).length === 1, "compartilhar abre a prévia para editar antes");
  await p.fill("#cp-t", "o sol na janela"); await p.waitForTimeout(400);
  await p.click('[data-a=pcEstilo][data-v="corrente"]'); await p.waitForTimeout(400);
  ok(await p.isVisible("[data-a=pcLink]") && await p.isVisible("text=Copiar a mensagem"), "corrente Adicione o seu: link e mensagem");
  const dl = p.waitForEvent("download", { timeout: 5000 }).catch(() => null);
  await p.click("[data-a=pcCompartilhar]"); const arq = await dl; await p.waitForTimeout(500);
  ok(arq && /\.png$/.test(arq.suggestedFilename()) && /salva/.test(await p.textContent("#cpEstado")), "sem Web Share, a imagem é baixada");
  ok((docs.perfil.correntes || []).some((c) => c.t === "o sol na janela"), "a corrente fica guardada para ver quantos adicionaram");
  await p.click("[data-a=pcFechar]"); ok(!(await p.isVisible("#cpPrevia")), "fechar a folha");

  /* Percepções */
  await p.goto(base + "/#diario"); await p.waitForTimeout(500);
  await foto(p, "4-percepcoes");
  ok(await p.isVisible("h1 >> text=Percepções") && (await p.$$(".luas > span")).length === 7, "Percepções: minha semana em luz");
  ok(await p.isVisible(".padrao-box >> text=falam de trabalho"), "um padrão com os registros do mês");
  ok((await p.$$(".mural li")).length === antes.length + 1, "o mural mostra as percepções do mês");
  ok(await p.isVisible("text=Seu mês percebido"), "com 5+ registros, o mês percebido");
  await p.goto(base + "/#mes-" + MES); await p.waitForTimeout(400);
  ok(new RegExp("^" + (antes.length + 1) + "\\b").test((await p.textContent(".mes-numeros b")).trim()), "mês percebido com o número real de registros");

  /* Juntos */
  await p.goto(base + "/#juntos"); await p.waitForTimeout(700);
  await foto(p, "5-juntos");
  ok(await p.isVisible("h1 >> text=Juntos") && await p.isVisible("text=Dupla de percepção") && await p.isVisible("text=Percebi em você"), "Juntos abre");
  ok(await p.isVisible(".lista-correntes >> text=4 pessoas adicionaram"), "a corrente mostra o número real");
  await p.fill("#pcNomeDupla", "Ana"); await p.click("[data-a=pcDuplaCriar]"); await p.waitForTimeout(700);
  ok(await p.isVisible("text=/#dupla-ABCDEF"), "dupla: convite criado com o link");
  await p.fill("#pcPara", "Bia"); await p.fill("#pcElogio", "escuta sem pressa"); await p.fill("#pcDe", ""); await p.click("[data-a=pcElogioMandar]");
  ok(/Escreva para quem é/.test(await p.textContent("#estElogio")), "Percebi em você não sai sem o nome de quem manda");
  await p.fill("#pcDe", "Ana"); await p.click("[data-a=pcElogioMandar]"); await p.waitForTimeout(400);
  ok(await p.isVisible("text=Vai com o seu nome"), "Percebi em você abre a prévia com o nome");
  await p.click("[data-a=pcFechar]");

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
  ok(await p2.isVisible("text=" + PC.TEMAS7[0][1]), "desafio: o tema do dia 1 aparece no Hoje");
  await p2.fill("#textoHoje", "uma cena de almoço com calma"); await p2.click('[data-a=energia][data-n="4"]'); await p2.click("[data-a=guardar]"); await p2.waitForTimeout(800);
  const des = (docs.perfil.desafios || {}).percebendo7;
  ok(des && des.dias.length === 1 && /almoço/.test(des.dias[0].nota), "salvar o dia marca o desafio");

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
