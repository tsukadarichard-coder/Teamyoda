/* Plano do aluno na tela (1/12/2026, pedido do Richard): Cobrança agrupada por aluno (total do mês, os planos dentro, "tudo
   pago"), o editor do plano (individual, dupla, grupo; valor e aulas que o mês cobre), a marca "É uma dupla" na turma e o
   cartão da ficha (aulas que faz e créditos por modalidade; valor só para o Richard e o administrativo). Usa a function de
   verdade sobre um Firebase falso. Precisa de React/Babel locais (CDN_DIR). Rode: node autonomo/tests/check-planos-aluno-tela.js [pasta-das-capturas] */
const fs = require("fs"), path = require("path"), http = require("http"), assert = require("assert"), Module = require("module");
const CDN = process.env.CDN_DIR || "/tmp/claude-0/-home-user-Teamyoda/f36f7b1a-5380-5cd8-93be-4b9b8aa1980b/scratchpad/cdn";
if (!fs.existsSync(CDN + "/babel-standalone-7.29.9")) { console.log("check-planos-aluno-tela: pulado (sem React/Babel locais; defina CDN_DIR)"); process.exit(0); }
const capturas = process.argv[2] || "";
const MES = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 7);

const banco = {
  "orgs/team-yoda/dados/mty:alunos:v2": { value: JSON.stringify([
    { id: "a1", nome: "Ana Souza", telefoneResponsavel: "(11) 98888-7777", registros: [], horarios: [{ dia: 5, hora: "17:00" }] },
    { id: "a2", nome: "Bia Lima", registros: [] },
  ]) },
  "orgs/team-yoda/dados/mty:turmas:v1": { value: JSON.stringify([
    { id: "t1", nome: "Sub-12", membros: ["a1", "a2"], professorUid: "p1", professorNome: "Leo", horarios: [{ dia: 1, hora: "18:00" }] },
    { id: "t2", nome: "Ana e Bia", dupla: true, membros: ["a1", "a2"], professorUid: "p1", professorNome: "Leo", horarios: [] },
  ]) },
  "financeiro/team-yoda": { config: { turmas: { t1: { preco: 400 }, t2: { preco: 300 } }, pacotes: { a1: { preco: 500 } }, cobranca: { a1: { venc: 28 } } } },
  "financeiro/_acesso": { admins: ["adm@x.com"] },
};
const doc = (c) => ({ caminho: c, get: async () => ({ exists: !!banco[c], data: () => banco[c] }), set: async (v) => { banco[c] = v; }, delete: async () => { delete banco[c]; }, collection: (x) => col(c + "/" + x) });
const col = (c) => ({ doc: (d) => doc(c + "/" + d), where: () => ({ get: async () => [] }) });
const EMAILS = { dono: "tsukada.richard@gmail.com", adm: "adm@x.com", prof: "prof@x.com" };
const adminFalso = {
  auth: () => ({ verifyIdToken: async (t) => (EMAILS[t] ? { email: EMAILS[t] } : Promise.reject(new Error("token"))) }),
  firestore: () => ({ collection: (c) => col(c), runTransaction: async (fn) => { const pend = []; const r0 = await fn({ get: (r) => r.get(), set: (r, v) => pend.push(["s", r, v]), delete: (r) => pend.push(["d", r]) }); for (const [k, r, v] of pend) { if (k === "s") await r.set(v); else await r.delete(); } return r0; } }),
};
const carregar = Module._load;
Module._load = function (pedido) { if (/_firebase-admin$/.test(pedido)) return { admin: adminFalso, app: () => {} }; return carregar.apply(this, arguments); };
const fin = require(path.join(__dirname, "../../netlify/functions/financeiro.js"));
const posts = [];
const alunosDoBanco = () => { const b = "orgs/team-yoda/dados/", pr = banco[b + "mty:alunos:v3"]; if (!pr) return JSON.parse(banco[b + "mty:alunos:v2"].value); let t = ""; for (let i = 1; i <= pr.partes; i++) t += banco[b + "mty:alunos:v3~" + i].texto; return JSON.parse(t); };
const cfg = () => banco["financeiro/team-yoda"].config;

const m = { "/r.js": CDN + "/react-18.3.1/package/umd/react.development.js", "/d.js": CDN + "/react-dom-18.3.1/package/umd/react-dom.development.js",
  "/p.js": CDN + "/prop-types-15.8.1/package/prop-types.min.js", "/c.js": CDN + "/recharts-2.15.4/package/umd/Recharts.js", "/b.js": CDN + "/babel-standalone-7.29.9/package/babel.min.js" };
(async () => {
  const { chromium } = require("playwright");
  const b = await chromium.launch({ args: ["--no-sandbox"] });
  const raiz = path.join(__dirname, "..", "..", "mty"), html = fs.readFileSync(path.join(raiz, "index.html"), "utf8");
  const ms = [...html.matchAll(/<script type="text\/babel"[^>]*>([\s\S]*?)<\/script>/g)].map((x) => x[1]).join("\n");
  const corte = ms.indexOf('ReactDOM.createRoot(document.getElementById("root")).render(<App />);');
  assert(corte > 0, "achou o ponto de montagem do app");

  async function abrir(quem, larg, tela) {
    const corpo = `async function listaProfessores(){return [];} async function organizacao(){return "team-yoda";} var db=null, auth=null;
window.mtyAuth={usuario:()=>({uid:"u-${quem}",email:${JSON.stringify(EMAILS[quem])}}),tokenId:async()=>${JSON.stringify(quem)}};\n` + ms.slice(0, corte) + `
papelFinanceiro().then((p) => { window.__papel = p; });
ReactDOM.createRoot(document.getElementById("root")).render(<div style={{padding:12}}>${tela}</div>);`;
    const pagina = `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><script src="https://cdn.tailwindcss.com"></script><div id=root></div><script src=/r.js></script><script src=/d.js></script><script src=/p.js></script><script src=/c.js></script><script src=/b.js></script><script src=/aulas-mes.js></script><script src=/planos-aluno.js></script>
<script>window.MTY={evento(){},id:()=>"x",map(){},tokenSeguro(){return ""}};</script><script src=/sync-listas.js></script><script type="text/babel">${corpo}</script>`;
    const srv = http.createServer((q, r) => { const u = q.url.split("?")[0]; if (u === "/") { r.writeHead(200, { "content-type": "text/html; charset=utf-8" }); return r.end(pagina); } if (m[u]) { r.writeHead(200, { "content-type": "text/javascript" }); return r.end(fs.readFileSync(m[u])); } const f = path.join(raiz, u); if (f.startsWith(raiz) && fs.existsSync(f) && fs.statSync(f).isFile()) { r.writeHead(200, { "content-type": "text/javascript" }); return r.end(fs.readFileSync(f)); } r.writeHead(404); r.end(); }).listen(0);
    const p = await b.newPage({ viewport: { width: larg, height: 900 } }), erros = [];
    p.on("pageerror", (e) => erros.push(e.message));
    p.on("dialog", (d) => d.accept());
    const TW = CDN + "/tw/package/dist/index.global.js";
    await p.route(/tailwindcss/, (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: fs.existsSync(TW) ? fs.readFileSync(TW, "utf8") : "" }));
    await p.route(/\.netlify\/functions\/financeiro/, async (rt) => {
      const q = rt.request(), url = new URL(q.url());
      if (q.method() === "POST") posts.push(JSON.parse(q.postData()));
      const r = await fin.handler({ httpMethod: q.method(), headers: q.headers(), queryStringParameters: Object.fromEntries(url.searchParams), body: q.postData() });
      await rt.fulfill({ status: r.statusCode, contentType: "application/json", body: r.body });
    });
    await p.goto("http://localhost:" + srv.address().port + "/");
    await p.waitForFunction(() => window.__papel !== undefined, null, { timeout: 90000 }).catch(() => { throw new Error("não renderizou: " + erros.join(" | ")); });
    return { p, erros, fechar: async () => { await p.close(); srv.close(); } };
  }
  const texto = (p) => p.evaluate(() => document.body.innerText);
  const esperar = (p, re, ms) => p.waitForFunction((s) => new RegExp(s).test(document.body.innerText), re.source, { timeout: ms || 20000 });

  /* ── administrativo: Cobrança agrupada e o editor do plano ── */
  {
    const { p, erros, fechar } = await abrir("adm", 390, "<TelaCobranca />");
    assert.strictEqual(await p.evaluate(() => window.__papel), "admin");
    await p.waitForSelector('[data-cobranca-aluno="a1"]', { timeout: 30000 });
    const ana = p.locator('[data-cobranca-aluno="a1"]');
    let t = await ana.innerText();
    assert(/Ana Souza/.test(t) && /3 planos/.test(t) && /R\$\s*1\.200,00/.test(t), "Ana: 3 planos e o total do mês: " + t);
    assert.strictEqual(await ana.locator("[data-linha-cobranca]").count(), 0, "os planos ficam fechados até tocar");
    await ana.locator("button", { hasText: "Ana Souza" }).click();
    t = await ana.innerText();
    assert(/Aulas individuais/.test(t) && /Dupla · Ana e Bia/.test(t) && /Grupo · Sub-12/.test(t), t);
    assert.strictEqual(await ana.locator("[data-linha-cobranca]").count(), 3);
    assert(/tem [45] sextas/.test(await ana.locator('[data-linha-cobranca="p:a1"]').innerText()), "Cobrança: o individual mostra as sextas do mês");
    assert(!/Individual/.test(await ana.locator('[data-linha-cobranca="m:t1:a1"]').innerText()), "a linha do grupo não mostra a conta do individual");
    if (capturas) { fs.mkdirSync(capturas, { recursive: true }); await p.waitForTimeout(300); await p.screenshot({ path: path.join(capturas, "cobranca-agrupada.png"), fullPage: true }); }

    /* editor: o pacote individual vira 450 com 3 aulas por mês */
    await ana.locator('[data-abrir-plano="a1"]').click();
    await p.waitForSelector("[data-editor-plano]");
    assert.strictEqual(await p.locator("[data-plano-linha]").count(), 3, "o plano começa com o que havia (turmas com preço e pacote)");
    const ind = p.locator('[data-plano-linha="ind"]');
    await ind.locator("[data-plano-valor]").fill("450");
    /* 2/12/2026: botões Todas / 3 / 4 no lugar do número, e quantas aulas o horário tem no mês */
    assert.deepStrictEqual(await ind.locator("[data-aulas-opcao]").evaluateAll((b) => b.map((x) => x.getAttribute("data-aulas-opcao"))), ["todas", "3", "4"]);
    assert(/tem [45] sextas \(/.test(await ind.locator("[data-plano-mes]").innerText()), "o mês e o próximo com as sextas do horário");
    assert(/tem [45] segundas/.test(await p.locator('[data-plano-linha="t-t1"] [data-plano-mes]').innerText()), "a turma pelos horários dela");
    assert(/Sem horário fixo/.test(await p.locator('[data-plano-linha="t-t2"] [data-plano-mes]').innerText()), "a dupla sem horário avisa");
    await ind.locator('[data-aulas-opcao="3"]').click();
    assert.strictEqual(await ind.locator('[data-aulas-opcao="3"]').getAttribute("aria-checked"), "true");
    assert(/mensalidade de 3 · (se fizer todas, [12] vira|o mês tem exatamente)/.test(await ind.locator("[data-plano-mes]").innerText()), "o que passa de 3 vira crédito");
    assert(/R\$\s*1\.150,00/.test(await p.locator("[data-plano-total]").innerText()), "total do editor");
    if (capturas) await p.screenshot({ path: path.join(capturas, "editor-plano.png"), fullPage: true });
    await p.click('button:text-is("Salvar plano")');
    await p.waitForSelector("[data-editor-plano]", { state: "detached", timeout: 20000 });
    const ult = posts[posts.length - 1];
    assert.strictEqual(ult.acao, "planoSalvar"); assert.strictEqual(ult.alunoId, "a1");
    assert.deepStrictEqual(cfg().planos.a1.map((x) => [x.id, x.tipo, x.turmaId || "", x.valor, x.aulasMes || 0]),
      [["t-t1", "turma", "t1", 400, 0], ["t-t2", "turma", "t2", 300, 0], ["ind", "individual", "", 450, 3]]);
    assert.deepStrictEqual(alunosDoBanco().find((a) => a.id === "a1").planosAulas.find((x) => x.id === "ind"), { id: "ind", tipo: "individual", aulasMes: 3 }, "a ficha recebe só as aulas por mês");
    await esperar(p, /R\$\s*1\.150,00/);

    /* tudo pago de uma vez */
    await p.locator('[data-cobranca-aluno="a1"] input[aria-label="Tudo pago de Ana Souza"]').click();
    await p.waitForSelector('[data-cobranca-aluno="a1"]', { state: "detached", timeout: 20000 }); /* pago: sai da lista "Em aberto" */
    await p.click('button:text-is("Todos")');
    await p.waitForFunction(() => { const e = document.querySelector('[data-cobranca-aluno="a1"] input[aria-label="Tudo pago de Ana Souza"]'); return e && e.checked; }, null, { timeout: 20000 });
    assert.deepStrictEqual(Object.keys(cfg().meses[MES].recebidos).sort(), ["pl:a1:ind", "pl:a1:t-t1", "pl:a1:t-t2"]);
    assert.deepStrictEqual(erros, []);
    await fechar();
  }

  /* ── ficha: o Richard vê valores e o pago; o professor vê as aulas e os créditos, sem valor ── */
  const alunosJS = JSON.stringify(alunosDoBanco()), turmasJS = banco["orgs/team-yoda/dados/mty:turmas:v1"].value;
  const ficha = (pode) => `<CardSaldoAulas aluno={${alunosJS}[0]} alunos={${alunosJS}} turmas={${turmasJS}} ocorrencias={[]} orgAtual="team-yoda" podeValores={${pode}} />`;
  {
    const { p, erros, fechar } = await abrir("dono", 390, ficha("true"));
    await p.waitForSelector("[data-planos-aulas]");
    let t = await p.locator("[data-planos-aulas]").innerText();
    assert(/Aulas individuais · 3\/mês/.test(t) && /Grupo · Sub-12/.test(t) && /Dupla · Ana e Bia/.test(t), t);
    assert.strictEqual(await p.locator('[data-saldo-plano="individual"]').count(), 1, "conta de crédito só do plano com aulas por mês");
    assert(/tem [45] sextas \(.*mensalidade de 3/.test(await p.locator('[data-saldo-plano="individual"] [data-aulas-do-mes]').innerText()), "ficha: sextas do mês e a mensalidade");
    assert(/tem [45] segundas/.test(await p.locator('[data-plano-sem-conta] [data-aulas-do-mes]').first().innerText()), "ficha: plano sem conta também mostra o mês");
    await p.waitForFunction(() => /Pago/.test((document.querySelector("[data-plano-cobranca]") || {}).innerText || ""), null, { timeout: 20000 });
    t = await p.locator("[data-plano-cobranca]").innerText();
    assert(/R\$\s*450,00/.test(t) && /Total do mês: R\$\s*1\.150,00/.test(t), t);
    if (capturas) { await p.waitForTimeout(300); await p.screenshot({ path: path.join(capturas, "ficha-plano-dono.png"), fullPage: true }); }
    assert.deepStrictEqual(erros, []);
    await fechar();
  }
  {
    const { p, erros, fechar } = await abrir("prof", 390, ficha("false"));
    await p.waitForSelector("[data-planos-aulas]");
    await p.waitForTimeout(500);
    const t = await texto(p);
    assert(!/R\$/.test(t), "o professor não vê valor: " + t);
    assert.strictEqual(await p.locator("[data-plano-cobranca]").count(), 0);
    assert.deepStrictEqual(erros, []);
    await fechar();
  }

  /* ── turma: "É uma dupla" ── */
  {
    const { p, erros, fechar } = await abrir("dono", 390, `<EditarTurma turma={{ id: "t9", nome: "Teste", membros: [], horarios: [] }} podeEditar quadras={[]} setTurmas={(f) => { window.__turmas = f([{ id: "t9", nome: "Teste", membros: [], horarios: [] }]); }} />`);
    await p.click('button:has-text("Editar turma")');
    await p.locator("[data-turma-dupla] input").click();
    await p.click('button:text-is("Salvar alterações")');
    assert.strictEqual(await p.evaluate(() => window.__turmas[0].dupla), true);
    assert.deepStrictEqual(erros, []);
    await fechar();
  }
  await b.close();
  console.log("check-planos-aluno-tela: ok");
})().catch((e) => { console.error(e); process.exit(1); });
