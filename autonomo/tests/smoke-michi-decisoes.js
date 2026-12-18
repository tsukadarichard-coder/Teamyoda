/* Michi · programa Decisões Aprendidas (michi-site/decisoes.js + telas no index.html) no navegador, com login e servidor falsos:
   começar a observação, anotar e desfazer, a semana que abre depois de 7 dias, a ficha guardada e concluída, o próximo passo do Hoje,
   a prática do programa, o retorno de 30 dias e o selo. Também confere as regras puras do decisoes.js.
   Rode: node autonomo/tests/smoke-michi-decisoes.js (precisa do Playwright) */
const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const { chromium } = require("playwright");
const RAIZ = path.join(__dirname, "../../michi-site"), MTY = path.join(__dirname, "../../mty");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".webp": "image/webp", ".jpg": "image/jpeg", ".png": "image/png", ".svg": "image/svg+xml" };
const FB = `window.firebase={apps:[],initializeApp(c){this.apps.push(c)},auth(){return window.__auth}};window.__auth={_u:{email:"teste@exemplo.com",getIdToken:async()=>"tk"},onAuthStateChanged(cb){setTimeout(()=>cb(this._u),0)},async signOut(){}};`;
const k = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };

/* regras puras */
global.window = globalThis; require(path.join(RAIZ, "presenca.js")); require(path.join(RAIZ, "decisoes.js"));
const M = globalThis.MichiDecisoes;
{
  let d = M.novo("2026-12-01", "pedido extra", "olhar a agenda");
  assert.strictEqual(M.estado(d, "2026-12-03").fase, "observacao");
  assert.strictEqual(M.estado(d, "2026-12-08").fase, "semana");
  d = M.marcar(d, "2026-12-02", "nada"); d = M.marcar(d, "2026-12-02", "nada"); assert.strictEqual(d.marcas.length, 1, "não apareceu: uma vez por dia");
  d = M.marcar(d, "2026-12-02", "antigo"); assert.deepStrictEqual(d.marcas.map((x) => x.t), ["antigo"], "a situação apareceu tira o não apareceu do dia");
  d = M.marcar(d, "2026-12-03", "fiz"); d = M.marcar(d, "2026-12-04", "desvio");
  const c = M.periodos(d, "2026-12-09")[0].c; assert.strictEqual(M.fracao(c), "1 de 3"); assert.strictEqual(c.desvio, 1);
  d = M.responder(d, 1, { filme: "a cena", inventado: "x" }, true, "2026-12-09");
  assert.deepStrictEqual(d.semanas[1].resp, { filme: "a cena" }, "só os campos da semana");
  assert.strictEqual(M.estado(d, "2026-12-10").fase, "espera", "a semana 2 espera 7 dias depois de a 1 abrir");
  assert.strictEqual(M.estado(d, "2026-12-15").n, 2);
  d = M.responder(d, 1, { filme: "" }, false, "2026-12-10"); assert.deepStrictEqual(d.semanas[1].resp, {}, "campo apagado sai");
  d = M.responder(d, 3, { crenca: 150, confirmou: "Talvez" }, false, "2026-12-10"); assert.deepStrictEqual(d.semanas[3].resp, {}, "número fora de 0 a 100 e opção inventada não entram");
  for (let n = 2; n <= 6; n++) d = M.responder(d, n, {}, true, "2026-12-20");
  assert.ok(M.concluido(d)); assert.strictEqual(M.estado(d, "2026-12-25").fase, "depois"); assert.strictEqual(M.estado(d, "2027-01-19").fase, "retorno");
  d = M.responderRetorno(d, { mudanca: "falo do preço sem pedir desculpa" }, true, "2027-01-19"); assert.strictEqual(M.estado(d, "2027-01-20").fase, "fim");
  assert.ok(globalThis.MichiPresenca.pratica("dtransicao"), "as práticas do programa entram nas Práticas");
  ["dancora", "dpausa", "dtransicao"].forEach((id) => assert.ok(/^[a-z0-9]+$/.test(id), "id cabe na rota #pratica-"));
}

(async () => {
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split("?")[0]); if (p.endsWith("/")) p += "index.html";
    const f = p === "/mty-nuvem.js" ? path.join(MTY, "mty-nuvem.js") : path.join(RAIZ, p); if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "content-type": TIPOS[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res);
  }).listen(0);
  const base = "http://localhost:" + srv.address().port, log = [], erros = [];
  const ok = (c, m) => log.push((c ? "OK   " : "FALHA ") + m);
  const docs = { perfil: { guiaVisto: true, inicio: k(20), consentiuEm: k(20) } };
  docs.revisoes = { lista: [{ em: k(0), boas: ["a"] }] }; /* revisão da semana feita: senão domingo e segunda ela vem antes no Hoje */
  docs[k(1)] = { energia: 3, texto: "Dia corrido." }; docs[k(2)] = { energia: 4, texto: "Treino cedo." }; docs[k(3)] = { energia: 3, texto: "Chuva." };
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  { const nc = b.newContext.bind(b); b.newContext = async (o) => { const c = await nc(o); await c.addInitScript(() => { try { localStorage.setItem("percebi:jogo", "1"); } catch (e) {} }); return c; }; } /* estes testes cobrem a camada de jogo, escondida no Percebi enxuto */
  await ctx.addInitScript(() => { try { localStorage.setItem("percebi:jogo", "1"); } catch (e) {} });
  await ctx.route("https://www.gstatic.com/firebasejs/**/firebase-app-compat.js", (r) => r.fulfill({ contentType: "text/javascript", body: FB }));
  await ctx.route("https://www.gstatic.com/firebasejs/**/firebase-auth-compat.js", (r) => r.fulfill({ contentType: "text/javascript", body: "" }));
  await ctx.route("**/api/michi", async (r) => {
    const q = r.request(); if (q.method() === "GET") return r.fulfill({ contentType: "application/json", body: JSON.stringify({ docs, ia: false, dono: false, consentiu: true }) });
    const c = JSON.parse(q.postData() || "{}"); if (c.acao === "gravar") docs[c.id] = JSON.parse(JSON.stringify(c.valor));
    return r.fulfill({ contentType: "application/json", body: '{"ok":true}' });
  });
  const p = await ctx.newPage(); p.on("pageerror", (e) => erros.push(e.message)); p.on("dialog", (d) => d.accept());
  const abrir = async (rota) => { await p.goto(base + "/?v=" + Date.now() + "#" + rota); await p.waitForSelector("#tela h1, #tela h2", { timeout: 8000 }); await p.waitForTimeout(250); };
  const txt = () => p.textContent("#tela");

  /* 1. conhecer e começar */
  /* desde 17/12/2026 o Programa de Práticas é o Protocolo de 28 dias; Decisões aparece lá só para quem já começou, e o endereço continua */
  await abrir("praticas");
  ok(!(await txt()).includes("Decisões Aprendidas") && (await txt()).includes("Protocolo Zanshin"), "Práticas mostra o Protocolo e não oferece Decisões a quem não começou");
  await abrir("decisoes");
  ok((await txt()).includes("Os 7 dias de observação") || (await txt()).includes("Observar a situação"), "tela do programa explica as etapas");
  ok((await txt()).includes("CVV 188"), "aviso de cuidado com o CVV");
  await p.click('[data-a="dComecar"]'); await p.waitForTimeout(200);
  ok((await p.textContent("#estDec")).includes("Escreva"), "pede a situação antes de começar");
  await p.fill("#dOport", "alguém me pede trabalho fora do horário"); await p.fill("#dAcao", "olhar a agenda antes de responder");
  await p.click('[data-a="dComecar"]'); await p.waitForTimeout(400);
  ok(docs.perfil.decisoes && docs.perfil.decisoes.inicio === k(0) && docs.perfil.decisoes.oportunidade.includes("fora do horário"), "começar grava perfil.decisoes");
  ok((await txt()).includes("Observação · dia 1 de 7"), "observação, dia 1");

  /* 2. anotar e desfazer */
  await p.click('[data-a="dMarcar"][data-t="antigo"]'); await p.waitForTimeout(350);
  ok(docs.perfil.decisoes.marcas.length === 1 && docs.perfil.decisoes.marcas[0].t === "antigo", "anotar uma vez");
  ok((await txt()).includes("Hoje: como sempre"), "mostra o que foi anotado hoje");
  await p.click('[data-a="dDesfazer"]'); await p.waitForTimeout(350);
  ok(docs.perfil.decisoes.marcas.length === 0, "desfazer a última");
  await p.click('[data-a="dMarcar"][data-t="fiz"]'); await p.waitForTimeout(350);

  /* 3. Hoje: no dia com anotação, o passo da observação não aparece; numa semana aberta sem resposta, aparece */
  docs.perfil.decisoes = Object.assign(docs.perfil.decisoes, { inicio: k(8), marcas: [{ em: k(7), t: "antigo" }, { em: k(6), t: "fiz" }, { em: k(5), t: "nada" }, { em: k(2), t: "desvio" }] });
  docs[k(0)] = { energia: 4, texto: "Dia bom." }; /* o próximo passo do Hoje aparece depois do check-in do dia */
  await abrir("hoje");
  ok((await txt()).includes("Decisões Aprendidas · semana 1 de 6"), "Hoje mostra a semana 1 como próximo passo");
  await abrir("decisoes");
  ok((await txt()).includes("1 de 3"), "números da observação: 1 de 3 (o de propósito conta como vez)");
  ok((await txt()).includes("1 de propósito"), "conta o de propósito à parte");

  /* 4. a ficha da semana 1 */
  await abrir("decisoes-s1");
  ok((await txt()).includes("Uma decisão real e uma exceção") && (await txt()).includes("Atenção com âncora"), "semana 1 com a prática da semana");
  await p.fill("#dc-filme", "Sexta, 17h, a gerente pediu o relatório."); await p.waitForTimeout(2600);
  ok(docs.perfil.decisoes.semanas && docs.perfil.decisoes.semanas[1] && docs.perfil.decisoes.semanas[1].resp.filme.includes("gerente"), "guarda sozinho enquanto escreve");
  await p.fill("#dc-regra", "Nunca diga não a quem paga."); await p.click('[data-a="dConcluir"]'); await p.waitForTimeout(500);
  ok(docs.perfil.decisoes.semanas[1].concluida === k(0) && docs.perfil.decisoes.semanas[1].resp.regra, "concluir a semana 1");
  ok(p.url().endsWith("#decisoes") && (await txt()).includes("A semana 2 abre"), "volta ao programa e diz quando abre a semana 2");
  await abrir("decisoes-s2");
  ok((await txt()).includes("A semana 2 abre"), "semana fechada não abre pelo endereço");

  /* 5. semana 3: número e opção */
  const S = docs.perfil.decisoes; S.inicio = k(30); S.semanas = { 1: { concluida: k(22), resp: {} }, 2: { concluida: k(15), resp: {} } };
  await abrir("decisoes-s3");
  ok((await txt()).includes("Depois do teste"), "semana 3 tem o depois do teste");
  await p.fill("#dc-crenca", "80"); await p.click('[data-a="dOpcao"][data-v="Em parte"]'); await p.click('[data-a="dGuardar"]'); await p.waitForTimeout(400);
  ok(docs.perfil.decisoes.semanas[3].resp.crenca === 80 && docs.perfil.decisoes.semanas[3].resp.confirmou === "Em parte", "guarda número e opção");

  /* 6. prática do programa */
  await abrir("pratica-dpausa");
  ok((await txt()).includes("Pausa antes da decisão"), "a prática do programa abre como as outras");

  /* 7. retorno de 30 dias e selo */
  const T = docs.perfil.decisoes; T.inicio = k(90); T.semanas = {}; [1, 2, 3, 4, 5, 6].forEach((n) => { T.semanas[n] = { concluida: k(80 - n * 7), resp: {} }; });
  await abrir("hoje");
  ok((await txt()).includes("30 dias depois"), "Hoje chama o retorno de 30 dias");
  await abrir("decisoes-retorno");
  await p.fill("#dc-mudanca", "Respondo depois de olhar a agenda."); await p.click('[data-a="dRetConcluir"]'); await p.waitForTimeout(900);
  ok(docs.perfil.decisoes.retorno && docs.perfil.decisoes.retorno.concluido === k(0), "concluir o retorno");
  ok(docs.perfil.selos && docs.perfil.selos.decisoes, "selo Decisões Aprendidas");

  /* 8. recomeçar guarda o anterior */
  await abrir("decisoes"); await p.click('[data-a="dRecomecar"]'); await p.waitForTimeout(400);
  ok(!docs.perfil.decisoes && docs.perfil.decisoesAntes && docs.perfil.decisoesAntes.length === 1, "recomeçar guarda o programa anterior");

  ok(!erros.length, "sem erros na página" + (erros.length ? ": " + erros.join(" | ") : ""));
  await b.close(); srv.close();
  console.log(log.join("\n"));
  if (log.some((l) => l.startsWith("FALHA"))) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
