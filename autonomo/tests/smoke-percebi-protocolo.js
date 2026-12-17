/* Protocolo de 28 dias no Percebi (17/12/2026): o caderno simples dentro de Práticas (michi-site/protocolo.js + telas no index.html).
   Entrada de 1 minuto, o dia com a prática e "Você fez o que queria?", o cartão no Hoje, a preparação guiada que marca o dia,
   os 28 dias, o resultado do dia 29 e fechar a volta. Sem conta (registros no aparelho). FOTOS=<pasta> tira fotos (iPhone 13). */
const http = require("http"), fs = require("fs"), path = require("path");
const { chromium, devices } = require("playwright");
const RAIZ = path.join(__dirname, "..", "..", "michi-site");
const FB = `window.firebase={apps:[],initializeApp(c){this.apps.push(c)},auth(){return window.__auth}};window.__auth={_u:null,onAuthStateChanged(cb){setTimeout(()=>cb(null),0)},async signOut(){},async sendPasswordResetEmail(){}};`;
let falhas = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FALHA ") + m); if (!c) falhas++; };
const FOTOS = process.env.FOTOS || "";
const k = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };

/* regras puras */
global.window = globalThis; require(path.join(RAIZ, "presenca.js")); require(path.join(RAIZ, "protocolo.js"));
const MP = window.MichiPresenca, MZ = window.MichiProtocolo;
ok(MZ.CAL.length === 21 + 7 && MZ.LETRAS.every((l) => (MZ.CAL.match(new RegExp(l, "g")) || []).length === 7), "calendário: cada preparação 7 vezes");
ok([...MZ.CAL].every((c, i) => i === 0 || c !== MZ.CAL[i - 1]), "calendário: nunca duas iguais seguidas");
ok(MZ.LETRAS.every((l) => Math.abs(MP.duracaoSeg(MZ.preparacao(l, "no jantar", "ouvir")) - 250) <= 10), "preparações com cerca de 4 minutos");
ok(MZ.preparacao("C", "no jantar em casa", "guardar o celular").partes[1].roteiro.some((x) => x[0] === "Imagine pelos seus olhos: no jantar em casa."), "a imaginação usa a situação da pessoa");
ok(MZ.fraseDe("quando eu errar", "anotar o fato") === "Quando eu errar, vou anotar o fato." && MZ.fraseDe("alguém me pede algo", "respirar") === "Quando acontecer alguém me pede algo, vou respirar.", "frase sem repetir quando");
ok(MZ.BASE.every((b) => MP.pratica(b[2])), "semana 1: toda prática existe no Percebi");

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
  const mudar = (fn) => p.evaluate((src) => { const x = JSON.parse(localStorage.getItem("percebi:aparelho")); (0, eval)("(" + src + ")")(x); localStorage.setItem("percebi:aparelho", JSON.stringify(x)); }, fn.toString());

  /* 1. Práticas › Programa */
  await p.goto(base + "/#praticas"); await p.waitForTimeout(800);
  ok(await p.isVisible(".desafio-card >> text=Protocolo Zanshin") && !(await p.isVisible(".desafio-card >> text=Decisões Aprendidas")), "Práticas: o Protocolo no Programa, sem Decisões para quem não começou");
  await p.click(".desafio-card >> text=Começar · 1 minuto"); await p.waitForTimeout(400);
  ok(/#protocolo$/.test(p.url()) && await p.isVisible("h1 >> text=Protocolo Zanshin") && await p.isVisible("text=Semanas 2 a 4"), "entrada com o como funciona");
  await foto(p, "z1-entrada");
  await p.click("[data-a=zpComecar]"); await p.waitForTimeout(200);
  ok(await p.isVisible("#estZp >> text=Escolha a frase"), "não começa sem a frase");
  await p.click('[data-a=zpDom][data-v="C"]'); await p.waitForTimeout(200);
  await p.click("[data-a=zpExemplo]"); await p.waitForTimeout(200);
  ok(await p.inputValue("#zp-oport") === "no primeiro café ou refeição do dia" && (await p.textContent("#zpPrevia")) === "No primeiro café ou refeição do dia, vou comer sem tela e notar três coisas do momento.", "Usar o exemplo preenche e mostra a frase");
  await p.fill("#zp-acao", "comer sem tela"); 
  ok((await p.textContent("#zpPrevia")) === "No primeiro café ou refeição do dia, vou comer sem tela.", "a frase acompanha o que se digita");
  await p.click("[data-a=zpComecar]"); await p.waitForTimeout(600);
  let pr = (await dados()).perfil.protocolo;
  ok(pr && pr.inicio === k(0) && pr.dom === "C" && pr.acao === "comer sem tela", "guardado em perfil.protocolo");
  ok(await p.isVisible("text=Dia 1 de 28") && await p.isVisible(".passo-dia >> text=O primeiro respiro"), "dia 1: a prática da base");
  await foto(p, "z2-dia1");

  /* 2. Hoje: os dois toques ali mesmo */
  await p.goto(base + "/#hoje"); await p.waitForTimeout(600);
  ok(await p.isVisible(".prot-hoje >> text=Protocolo · dia 1 de 28") && await p.isVisible(".prot-hoje >> text=Começar · 1 min"), "Hoje: cartão do protocolo");
  await foto(p, "z3-hoje");
  await p.click('.prot-hoje [data-a=zpSit][data-v="fiz"]'); await p.waitForTimeout(400);
  ok((await dados()).perfil.protocolo.dias[1].sit === "fiz", "Hoje: Fiz registra o dia");
  await p.click(".prot-hoje [data-a=zpFeito]"); await p.waitForTimeout(400);
  ok(await p.isVisible(".jornada-linha >> text=✓ Hoje feito"), "Hoje: feito os dois, vira uma linha");

  /* 3. dia 9: a preparação guiada com a situação, e ela marca o dia ao terminar */
  await mudar((x) => { x.perfil.protocolo.inicio = (() => { const d = new Date(); d.setDate(d.getDate() - 8); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); })(); });
  await p.clock.install(); await p.goto(base + "/#protocolo"); await p.waitForTimeout(800);
  ok(await p.isVisible("text=Dia 9 de 28") && await p.isVisible(".passo-dia >> text=D · Combinação"), "dia 9: preparação D · Combinação");
  await p.click(".passo-dia [data-a=zpPrep]"); await p.waitForTimeout(400);
  ok(await p.isVisible("#guiado") && (await p.textContent("#guiNome")) === "D · Combinação" && (await p.textContent("#guiParte")) === "Respiração lenta", "abre o guia com as partes");
  await p.clock.runFor(260000); await p.waitForTimeout(300);
  ok(await p.isVisible("#guiFimBox >> text=Como você está agora?"), "o guia chega ao fim");
  ok((await dados()).perfil.protocolo.dias[9].feito === 1, "a preparação feita marca o dia 9");
  await p.click('#guiFimBox [data-g="leve"]'); await p.waitForTimeout(500);
  ok(await p.isVisible(".passo-dia >> text=✓ Feita."), "a tela do dia mostra feita");
  await foto(p, "z4-dia9");

  /* 4. os 28 dias e um dia antigo */
  await p.goto(base + "/#protocolo-dias"); await p.waitForTimeout(400);
  ok(await p.isVisible("text=Semana 1 · sem preparação") && await p.isVisible('a[href="#protocolo-d3"]') && !(await p.isVisible('a[href="#protocolo-d10"]')), "Os 28 dias: passados com link, futuros sem");
  await p.click('a[href="#protocolo-d3"]'); await p.waitForTimeout(400);
  ok(await p.isVisible(".passo-dia >> text=Deixar passar"), "dia 3 abre para completar");
  await p.click("summary >> text=Anotar mais"); await p.fill("textarea[data-zpf]", "Tomei o café olhando a janela."); await p.clock.runFor(1500); await p.waitForTimeout(300);
  ok((await dados()).perfil.protocolo.dias[3].fato === "Tomei o café olhando a janela.", "Anotar mais guarda sozinho");

  /* 5. dia 29: resultado e fechar a volta */
  await mudar((x) => { const P = x.perfil.protocolo; const d = new Date(); d.setDate(d.getDate() - 28); P.inicio = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); for (let n = 1; n <= 28; n++) P.dias[n] = { feito: 1, sit: n <= 7 ? (n % 2 ? "fiz" : "nao") : "fiz" }; });
  await p.goto(base + "/#protocolo"); await p.waitForTimeout(600);
  ok(await p.isVisible("h1 >> text=Seus 28 dias") && await p.isVisible("text=Com a preparação você agiu bem mais vezes"), "dia 29: o resultado com a leitura");
  await foto(p, "z5-resultado");
  await p.fill("#zp-leva", "A respiração antes do café."); await p.click("[data-a=zpFechar]"); await p.waitForTimeout(600);
  const fim = (await dados()).perfil;
  ok(!fim.protocolo && fim.protocolosAntes.length === 1 && fim.protocolosAntes[0].leva === "A respiração antes do café.", "fechar guarda a volta em protocolosAntes");
  ok(await p.isVisible("text=Voltas anteriores") && await p.isVisible('[data-a=zpDom][data-v="C"][aria-pressed="true"]'), "nova entrada com a volta anterior e o mesmo estado");

  ok(!erros.length, "sem erros na página" + (erros.length ? ": " + erros.join(" | ") : ""));
  await b.close(); srv.close();
  console.log(falhas ? falhas + " falha(s)" : "tudo certo"); process.exit(falhas ? 1 : 0);
})();
