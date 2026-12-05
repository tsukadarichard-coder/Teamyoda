/* Ajuda do treinador (mty/index.html inteiro, modo local, 390 px e 1280 px), com o servidor de mentira (fetch interceptado):
   · Mais › Ajuda: busca sem acento acha o guia; "Me leve lá" abre Jogadores, o passo a passo fica flutuando e o botão
     "Novo jogador" acende; fechar o guia some com ele;
   · Pergunte à Ajuda: a resposta da IA (falsa) traz o guia; "problema" oferece "Enviar ao Head Trainer", que leva o texto ao relato;
   · Relatar um problema: o chamado vai com a tela de antes e os erros anotados; aparece em Meus chamados com a resposta do Richard;
   · uma tela que quebra mostra "Algo deu errado nesta tela", com "Enviar ao Head Trainer" e "Voltar para Hoje", e o resto do app segue.
   Usa React/Babel locais (defina CDN_DIR). Rode: node tests/smoke-ajuda-treinador.js [pasta-das-capturas] */
const fs = require("fs"), path = require("path"), http = require("http"), assert = require("assert");
const CDN = process.env.CDN_DIR || "/tmp/claude-0/-home-user-Teamyoda/f36f7b1a-5380-5cd8-93be-4b9b8aa1980b/scratchpad/cdn";
if (!fs.existsSync(CDN)) { console.log("smoke-ajuda-treinador: pulado (sem React/Babel locais; defina CDN_DIR)"); process.exit(0); }
const capturas = process.argv[2] || "";
const raiz = path.join(__dirname, "..", "..", "mty");
const TW = CDN + "/tw/package/dist/index.global.js";
const EXT = {
  "unpkg.com/react@18": CDN + "/react-18.3.1/package/umd/react.development.js", "unpkg.com/react-dom@18": CDN + "/react-dom-18.3.1/package/umd/react-dom.development.js",
  "unpkg.com/prop-types": CDN + "/prop-types-15.8.1/package/prop-types.min.js", "unpkg.com/recharts": CDN + "/recharts-2.15.4/package/umd/Recharts.js", "babel.min.js": CDN + "/babel-standalone-7.29.9/package/babel.min.js",
};
let html = fs.readFileSync(path.join(raiz, "index.html"), "utf8");
const versaoNovidades = [...html.matchAll(/NOVIDADES_TY_VERSAO(?:_EQUIPE)? = "([^"]+)"/g)].map((x) => x[1]);
const troca = (de, para) => { assert(html.includes(de), "injeção: " + de.slice(0, 60)); html = html.replace(de, para); };
/* sem login no teste: libera os chamados e responde pelo servidor de mentira */
troca("const podeChamado = !!(exigeLogin && uidAtual);", "const podeChamado = true;");
troca("async function chamarAjuda(corpo) {", "async function chamarAjuda(corpo) { if (window.__servidor) return window.__servidor(corpo);");
troca("async function perguntarAjuda(pergunta, tela) {", "async function perguntarAjuda(pergunta, tela) { if (window.__ia) return window.__ia(pergunta, tela);");
/* uma tela que quebra de propósito (Quadro tático) quando o teste pede */
troca("function TelaQuadroTatico(", "function TelaQuadroTatico(p0) { if (window.__quebrar) throw new Error(\"quebrou de propósito\"); return TelaQuadroTatico0(p0); }\nfunction TelaQuadroTatico0(");

const fichaBase = { nascimento: "", lateralidade: "", backhand: "", estagio: "C", nivel: "Y5", objetivosAdulto: [], entrada: {}, plano: null, regPlano: {}, avaliacaoTecnica: {},
  objetivoFinal: "", marcos: [{ ano: "", marco: "", precisa: "" }], camadas: { tecnico: "", fisico: "", tatico: "", mental: "" }, prioridades: ["saque", "devolucao", "fundo", "rede"], armas: ["fundo"],
  inicio: "", semanas: 18, competicoes: [{ nome: "", data: "" }], historico: [], registros: [], anotacoes: [], adversarios: [], creditosReposicao: [], professorUid: "", professorNome: "", duracaoPadrao: "1h30", criteriosClassificacao: {}, cadastroConcluido: true };
const ALUNOS = [{ ...fichaBase, id: "a1", nome: "Nicolas Prado", horarios: [] }];

const srv = http.createServer((q, r) => {
  const u = q.url.split("?")[0];
  if (u === "/" || u === "/index.html") { r.writeHead(200, { "content-type": "text/html; charset=utf-8" }); return r.end(html); }
  if (u === "/mty-nuvem.js") { r.writeHead(200, { "content-type": "text/javascript" }); return r.end("/* teste: sem nuvem */"); }
  const f = path.join(raiz, decodeURIComponent(u));
  if (f.startsWith(raiz) && fs.existsSync(f) && fs.statSync(f).isFile()) { r.writeHead(200, { "content-type": f.endsWith(".js") ? "text/javascript" : f.endsWith(".css") ? "text/css" : "application/octet-stream" }); return r.end(fs.readFileSync(f)); }
  r.writeHead(404); r.end();
}).listen(0);
const base = "http://localhost:" + srv.address().port + "/";

(async () => {
  const { chromium } = require("/opt/node22/lib/node_modules/playwright");
  const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome", args: ["--no-sandbox"] });
  async function abrir(largura) {
    const ctx = await b.newContext({ viewport: { width: largura, height: 860 } });
    await ctx.route(/^https?:\/\/(?!localhost)/, (rota) => {
      const url = rota.request().url();
      if (/tailwindcss/.test(url)) return rota.fulfill({ contentType: "text/javascript", body: fs.existsSync(TW) ? fs.readFileSync(TW) : "" });
      const k = Object.keys(EXT).find((x) => url.includes(x));
      if (k) return rota.fulfill({ contentType: "text/javascript", body: fs.readFileSync(EXT[k]) });
      return rota.fulfill({ contentType: /fonts/.test(url) ? "text/css" : "text/javascript", body: "" });
    });
    await ctx.addInitScript(([a, v]) => {
      /* servidor de mentira: guarda os chamados e responde como o ajuda-treinador.js */
      window.__chamados = JSON.parse(sessionStorage.getItem("__chamados") || "[]");
      window.__servidor = async (c) => {
        const l = window.__chamados, salvar = () => sessionStorage.setItem("__chamados", JSON.stringify(l));
        if (c.acao === "chamadoCriar") { const x = { id: "c" + (l.length + 1), texto: c.texto, automatico: !!c.automatico, contexto: c.contexto, temPrint: !!c.print, status: "aberto", respostas: [], criadoEm: new Date().toISOString(), novaResposta: false }; l.push(x); salvar(); return { chamado: x }; }
        if (c.acao === "meusChamados") return { chamados: l.slice().reverse() };
        if (c.acao === "chamadoVisto") { l.forEach((x) => { if (x.id === c.id) x.novaResposta = false; }); salvar(); return { chamado: l.find((x) => x.id === c.id) }; }
        if (c.acao === "chamadoComentar") { const x = l.find((y) => y.id === c.id); x.respostas.push({ por: "professor", texto: c.texto, em: new Date().toISOString() }); x.status = "aberto"; salvar(); return { chamado: x }; }
        throw new Error("ação " + c.acao);
      };
      window.__ia = async (q, tela) => { window.__perguntas = (window.__perguntas || []).concat([{ q, tela }]); await new Promise((r) => setTimeout(r, 200));
        return /some|sumiu|não salva/i.test(q) ? { resposta: "Parece um erro do app.", guias: ["nuvem"], problema: true } : { resposta: "Toque em Jogadores e em Novo jogador.", guias: ["cadastrar-aluno"], problema: false }; };
      if (sessionStorage.getItem("__semeado")) return;
      sessionStorage.setItem("__semeado", "1");
      localStorage.setItem("local:mty:alunos:v2", JSON.stringify(a)); localStorage.setItem("shared:mty:onboardingDispensado", "true");
      [].concat(v).forEach((x) => localStorage.setItem("ql-novidades:" + x, "off"));
    }, [ALUNOS, versaoNovidades]);
    const p = await ctx.newPage(); p.erros = [];
    p.on("pageerror", (e) => p.erros.push(e.message));
    await p.goto(base);
    await p.waitForSelector("main.mty-main h1, main.mty-main [data-hoje-resumo]", { timeout: 120000 }).catch((e) => { throw new Error("o app não abriu: " + p.erros.join(" | ")); });
    return { ctx, p };
  }
  const cap = async (p, n) => { if (capturas) { fs.mkdirSync(capturas, { recursive: true }); await p.screenshot({ path: path.join(capturas, n + ".png") }); } };
  const irAjuda = async (p) => { await p.locator('.mty-bottomnav button:has-text("Mais")').click(); await p.locator('button:has-text("Ajuda")').last().click(); await p.waitForSelector("[data-tela-ajuda]"); };

  /* ── celular ── */
  let { ctx, p } = await abrir(390);
  /* vem de Jogadores: a Ajuda sabe de que tela veio */
  await p.locator('.mty-bottomnav button:has-text("Jogadores")').click(); await p.waitForTimeout(300);
  await irAjuda(p);
  const guias = p.locator("[data-ajuda-guias]");
  assert(/Os mais procurados/.test(await guias.innerText()), "sem busca: os mais procurados");
  await p.fill("[data-ajuda-busca]", "como faco reposicao de 30 minutos");
  assert.strictEqual(await guias.locator("[data-guia]").first().getAttribute("data-guia"), "reposicao-minutos", "busca sem acento");
  await p.fill("[data-ajuda-busca]", "cadastrar aluno");
  const g1 = guias.locator('[data-guia="cadastrar-aluno"]');
  await g1.locator("button").first().click();
  assert(/Novo jogador/.test(await g1.innerText()), "passos do guia");
  await cap(p, "ajuda-guia");
  await g1.locator('button:has-text("Me leve lá")').click();
  await p.waitForSelector("[data-guia-flutuante=cadastrar-aluno]");
  await p.waitForSelector('[data-acendido="cadastrar-aluno"]', { timeout: 8000 });
  assert(/^Novo jogador/.test((await p.locator('[data-acendido="cadastrar-aluno"]').innerText()).trim()), "acende o botão Novo jogador");
  assert(await p.locator("[data-acendido]").evaluate((e) => e.classList.contains("mty-acender")));
  await cap(p, "ajuda-me-leve");
  /* no celular, o guia recolhe e não cobre o botão aceso */
  const bt = await p.locator("[data-acendido]").boundingBox(), gf = await p.locator("[data-guia-flutuante]").boundingBox();
  assert(bt.y + bt.height <= gf.y || bt.y >= gf.y + gf.height, "o guia não cobre o botão aceso");
  /* o guia flutuante não cobre a barra de baixo nem cria rolagem lateral */
  const caixa = await p.locator("[data-guia-flutuante]").boundingBox(), barra = await p.locator(".mty-bottomnav").boundingBox();
  assert(caixa.y + caixa.height <= barra.y + 1, "o guia fica acima da barra de baixo");
  assert(await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth) <= 1, "sem rolagem lateral");
  await p.locator('[data-guia-flutuante] button[aria-label="Fechar o guia"]').click();
  assert.strictEqual(await p.locator("[data-guia-flutuante]").count(), 0);

  /* pergunta à IA */
  await irAjuda(p);
  await p.fill('[data-ajuda-perguntar] textarea', "como cadastro um aluno novo?");
  await p.locator('[data-ajuda-perguntar] button:has-text("Perguntar")').click();
  await p.waitForSelector("[data-ajuda-resposta]");
  assert(/Novo jogador/.test(await p.locator("[data-ajuda-resposta]").innerText()));
  assert.strictEqual(await p.locator('[data-ajuda-resposta] [data-guia="cadastrar-aluno"]').count(), 1, "o guia da resposta");
  assert.strictEqual((await p.evaluate(() => window.__perguntas))[0].tela, "alunos", "leva a tela de onde veio");
  await p.fill('[data-ajuda-perguntar] textarea', "o aluno novo sumiu ao reabrir");
  await p.locator('[data-ajuda-perguntar] button:has-text("Perguntar")').click();
  await p.waitForFunction(() => /Parece um erro/.test((document.querySelector("[data-ajuda-resposta]") || {}).innerText || ""));
  await p.locator('[data-ajuda-resposta] button:has-text("Enviar ao Head Trainer")').click();
  assert.strictEqual(await p.locator("[data-ajuda-relatar] textarea").inputValue(), "o aluno novo sumiu ao reabrir", "o texto vai para o relato");

  /* relatar: o chamado leva o contexto e aparece em Meus chamados */
  await p.evaluate(() => window.dispatchEvent(new CustomEvent("mty-erro-nuvem", { detail: { chave: "mty:alunos:v2", msg: "quota" } })));
  await p.locator('[data-ajuda-relatar] button:has-text("Enviar ao Head Trainer")').click();
  await p.waitForSelector('[data-ajuda-relatar] [role="status"]');
  const ch = (await p.evaluate(() => window.__chamados))[0];
  assert.strictEqual(ch.texto, "o aluno novo sumiu ao reabrir");
  assert.strictEqual(ch.contexto.tela, "alunos"); assert(ch.contexto.erros.some((e) => /nuvem mty:alunos:v2: quota/.test(e)), "erros anotados vão junto");
  assert.strictEqual(ch.contexto.pergunta, "o aluno novo sumiu ao reabrir"); assert(/Parece um erro/.test(ch.contexto.respostaIA));
  await p.waitForSelector('[data-meus-chamados] [data-chamado="c1"]');
  assert(/Aberto/.test(await p.locator('[data-chamado="c1"]').innerText()));
  await cap(p, "ajuda-chamado");

  /* resposta do Richard: aviso no alto do app; abrir a Ajuda mostra a resposta e marca como vista */
  await p.locator('.mty-bottomnav button:has-text("Hoje")').click(); await p.waitForTimeout(300); /* recarrega fora da Ajuda (na Ajuda, a lista já marca como vista) */
  await p.evaluate(() => { const l = window.__chamados; l[0].status = "respondido"; l[0].novaResposta = true; l[0].respostas.push({ por: "Richard", texto: "Já corrigi, atualize o app.", em: new Date().toISOString() }); sessionStorage.setItem("__chamados", JSON.stringify(l)); });
  await p.reload(); await p.waitForSelector("main.mty-main h1, main.mty-main [data-hoje-resumo]", { timeout: 120000 });
  await p.waitForSelector("[data-aviso-resposta-chamado]", { timeout: 10000 });
  await p.locator("[data-aviso-resposta-chamado]").click();
  await p.waitForSelector('[data-chamado="c1"] >> text=Já corrigi');
  assert.strictEqual((await p.evaluate(() => window.__chamados))[0].novaResposta, false, "marcou como vista");
  await p.fill('[data-chamado="c1"] textarea', "Funcionou, obrigado");
  await p.locator('[data-chamado="c1"] button:has-text("Enviar resposta")').click();
  await p.waitForFunction(() => window.__chamados[0].respostas.length === 2);

  /* tela que quebra */
  await p.evaluate(() => { window.__quebrar = true; });
  await p.locator('.mty-bottomnav button:has-text("Mais")').click(); await p.locator('button:has-text("Quadro tático")').last().click();
  await p.waitForSelector("[data-tela-erro]");
  assert(/Algo deu errado nesta tela/.test(await p.locator("[data-tela-erro]").innerText()));
  await cap(p, "ajuda-erro");
  await p.locator('[data-tela-erro] button:has-text("Enviar ao Head Trainer")').click();
  await p.waitForSelector("[data-tela-erro] >> text=Enviado");
  const auto = (await p.evaluate(() => window.__chamados)).slice(-1)[0];
  assert(auto.automatico && /quadro/.test(auto.texto) && auto.contexto.erros.some((e) => /quebrou de propósito/.test(e)), JSON.stringify(auto));
  await p.evaluate(() => { window.__quebrar = false; });
  await p.locator('[data-tela-erro] button:has-text("Voltar para Hoje")').click();
  await p.waitForSelector("[data-hoje-resumo], main.mty-main h1");
  assert.strictEqual(await p.locator("[data-tela-erro]").count(), 0, "o resto do app segue");
  const errosReais = p.erros.filter((e) => !/quebrou de propósito/.test(e));
  assert.deepStrictEqual(errosReais, [], "sem erro de página");
  await ctx.close();

  /* ── computador: o botão da Agenda acende ── */
  ({ ctx, p } = await abrir(1280));
  await p.locator('[data-menu-lateral] button:has-text("Ajuda")').last().click(); await p.waitForSelector("[data-tela-ajuda]");
  await p.fill("[data-ajuda-busca]", "agendar aula experimental");
  const g2 = p.locator('[data-ajuda-guias] [data-guia="agendar"]');
  await g2.locator("button").first().click(); await g2.locator('button:has-text("Me leve lá")').click();
  await p.waitForSelector('[data-acendido="agendar"]', { timeout: 8000 });
  assert(/\+ Agendar/.test(await p.locator('[data-acendido="agendar"]').innerText()));
  await cap(p, "ajuda-agenda-computador");
  assert.deepStrictEqual(p.erros, [], "sem erro de página no computador");
  await ctx.close();
  await b.close(); srv.close();
  console.log("smoke-ajuda-treinador: ok");
})().catch((e) => { console.error(e); process.exit(1); });
