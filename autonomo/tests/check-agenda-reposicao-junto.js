/* Reposição junto numa aula (1/12/2026, "fui tentar adicionar... uma aula hoje de reposição pela agenda, deu problema de conflito
   de horário"): mty/index.html inteiro, modo local. + Agendar › Reposição no horário em que o professor já dá a turma: a mensagem diz
   com qual aula bateu e oferece "Fazer a reposição junto nessa aula", que grava a reposição com juntoDe (mesmo horário, quadra e
   professor); no fechamento o professor conta uma aula só e o aluno conta a reposição. Rode: node autonomo/tests/check-agenda-reposicao-junto.js [capturas] */
const fs = require("fs"), path = require("path"), http = require("http"), assert = require("assert");
const CDN = process.env.CDN_DIR || "/tmp/claude-0/-home-user-Teamyoda/f36f7b1a-5380-5cd8-93be-4b9b8aa1980b/scratchpad/cdn";
if (!fs.existsSync(CDN)) { console.log("check-agenda-reposicao-junto: pulado (sem React/Babel locais; defina CDN_DIR)"); process.exit(0); }
const capturas = process.argv[2] || "";
const raiz = path.join(__dirname, "..", "..", "mty");
const TW = CDN + "/tw/package/dist/index.global.js";
const EXT = {
  "unpkg.com/react@18": CDN + "/react-18.3.1/package/umd/react.development.js", "unpkg.com/react-dom@18": CDN + "/react-dom-18.3.1/package/umd/react-dom.development.js",
  "unpkg.com/prop-types": CDN + "/prop-types-15.8.1/package/prop-types.min.js", "unpkg.com/recharts": CDN + "/recharts-2.15.4/package/umd/Recharts.js", "babel.min.js": CDN + "/babel-standalone-7.29.9/package/babel.min.js",
};
let html = fs.readFileSync(path.join(raiz, "index.html"), "utf8");
/* versão geral e a da equipe (quando o item novo é só do financeiro): as duas ficam dispensadas */
const versaoNovidades = [...html.matchAll(/NOVIDADES_TY_VERSAO(?:_EQUIPE)? = "([^"]+)"/g)].map((x) => x[1]);
/* perfil do teste: papel e academia pela URL (o app sem login não tem perfil) */
html = html.replace("const [papelAtual, setPapelAtual] = useState(null);", 'const [papelAtual, setPapelAtual] = useState(new URLSearchParams(location.search).get("papel") || null);')
  .replace("const [orgAtual, setOrgAtual] = useState(null);", 'const [orgAtual, setOrgAtual] = useState(new URLSearchParams(location.search).get("org") || null);');
assert(html.includes('get("papel")') && html.includes('get("org")'), "injeção do perfil");

const hoje = new Date(), iso = (d) => d.toISOString().slice(0, 10), dia = hoje.getDay();
/* jogadores com os campos que a ficha sempre tem (como novoAluno no app) */
const fichaBase = { nascimento: "", lateralidade: "", backhand: "", estagio: "C", nivel: "Y5", objetivosAdulto: [], entrada: {}, plano: null, regPlano: {}, avaliacaoTecnica: {},
  objetivoFinal: "", marcos: [{ ano: "", marco: "", precisa: "" }], camadas: { tecnico: "", fisico: "", tatico: "", mental: "" }, prioridades: ["saque", "devolucao", "fundo", "rede"], armas: ["fundo"],
  inicio: "", semanas: 18, competicoes: [{ nome: "", data: "" }], historico: [], registros: [], anotacoes: [], adversarios: [], creditosReposicao: [], professorUid: "", professorNome: "", duracaoPadrao: "1h", criteriosClassificacao: {} };
const desloca = (n) => iso(new Date(hoje.getTime() + n * 86400000));
const diaDe = (d) => new Date(d + "T00:00:00").getDay();
/* Nicolas (Prof. João) faz reposição hoje às 23:00, quando o Prof. João dá a turma Laranja na Quadra 1 */
const ALUNOS = [
  { ...fichaBase, id: "a1", nome: "Nicolas Prado", professorUid: "p1", professorNome: "Prof. João", horarios: [] },
  { ...fichaBase, id: "a2", nome: "Pedro Lima", professorUid: "p1", professorNome: "Prof. João", horarios: [] },
];
const TURMAS = [{ id: "t1", nome: "Turma Laranja", membros: ["a2"], horarios: [], professorUid: "p1", professorNome: "Prof. João", duracaoPadrao: "1h" }];
const OCORRENCIAS = [{ id: "turmaHoje", origemTipo: "turma", origemId: "t1", data: iso(new Date(hoje.getTime() - hoje.getTimezoneOffset() * 60000)), horaInicio: "23:00", horaFim: "23:59", quadraId: "q1",
  professorUid: "p1", professorNome: "Prof. João", tipo: "regular", status: "agendada", presencas: {} }];
const Q = require(path.join(raiz, "aulas-mes.js"));
const QUADRAS = [{ id: "q1", nome: "Quadra 1" }];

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
  async function contexto(largura, altura) {
    const ctx = await b.newContext({ viewport: { width: largura, height: altura || 860 } });
    await ctx.route(/^https?:\/\/(?!localhost)/, (rota) => {
      const url = rota.request().url();
      if (/tailwindcss/.test(url)) return rota.fulfill({ contentType: "text/javascript", body: fs.existsSync(TW) ? fs.readFileSync(TW) : "" });
      const k = Object.keys(EXT).find((x) => url.includes(x));
      if (k) return rota.fulfill({ contentType: "text/javascript", body: fs.readFileSync(EXT[k]) });
      if (/fonts\.googleapis|fonts\.gstatic/.test(url)) return rota.fulfill({ contentType: "text/css", body: "" });
      return rota.fulfill({ contentType: "text/javascript", body: "" });
    });
    await ctx.addInitScript((oc) => { window.__OC = oc; }, OCORRENCIAS);
    await ctx.addInitScript(([a, t, qd, v]) => {
      if (sessionStorage.getItem("__semeado")) return;
      sessionStorage.setItem("__semeado", "1");
      if (!localStorage.getItem("local:mty:alunos:v2")) {
        localStorage.setItem("local:mty:alunos:v2", JSON.stringify(a)); localStorage.setItem("shared:mty:turmas:v1", JSON.stringify(t));
        localStorage.setItem("shared:mty:quadras:v1", JSON.stringify(qd)); localStorage.setItem("shared:mty:onboardingDispensado", "true");
        localStorage.setItem("shared:mty:ocorrencias:v1", JSON.stringify(window.__OC));
        [].concat(v).forEach((x) => localStorage.setItem("ql-novidades:" + x, "off"));
      }
    }, [ALUNOS, TURMAS, QUADRAS, versaoNovidades]);
    return ctx;
  }
  async function abrir(ctx, query) {
    const p = await ctx.newPage(); p.erros = [];
    p.on("pageerror", (e) => p.erros.push(e.message));
    await p.goto(base + (query || ""));
    await p.waitForSelector("main.mty-main [data-hoje-resumo], main.mty-main h1", { timeout: 120000 });
    return p;
  }
  const cap = async (p, n) => { if (capturas) { fs.mkdirSync(capturas, { recursive: true }); await p.screenshot({ path: path.join(capturas, n + ".png") }); } };
  const semRolagemLateral = async (p, rot) => { const w = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); assert(w <= 1, rot + ": rolagem lateral de " + w + " px"); };
  const margemMain = async (p) => { await p.waitForTimeout(350); return p.evaluate(() => parseFloat(getComputedStyle(document.querySelector("main.mty-main")).marginLeft)); };
  const ativo = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s + ' [aria-current="page"]'); return e ? e.getAttribute("aria-label") || e.textContent.trim() : null; }, sel);

  const ctx = await contexto(1280, 900);
  const p = await abrir(ctx, "?papel=coordenador&org=team-yoda");
  p.on("dialog", (d) => d.accept());
  const ir = async (rotulo) => { await p.click('[data-menu-lateral] button:has-text("' + rotulo + '")'); await p.waitForTimeout(400); };
  const lerLS = (k) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) || "null"), k);

    /* + Agendar › Reposição do Nicolas no horário da turma do mesmo professor: a mensagem diz com qual aula bateu e oferece fazer junto */
  await ir("Agenda");
  await p.getByRole("button", { name: /Agendar/ }).first().evaluate((e) => e.click());
  await p.click('[aria-label="Agendar"] button:has-text("Reposição")');
  await p.selectOption('[data-escolher="individual"]', "a1");
  const horas = p.locator('[aria-label="Agendar"] input[type="time"]');
  await horas.nth(0).fill("23:00"); await horas.nth(1).fill("23:50");
  await p.click('[aria-label="Agendar"] button:has-text("Agendar reposição")');
  await p.waitForSelector("[data-reposicao-junto]", { timeout: 10000 });
  const t = await p.innerText('[aria-label="Agendar"]');
  assert(/Prof\. João já dá a Turma Laranja nesse horário \(23:00–23:59/.test(t), "mensagem com a aula do conflito: " + t.slice(0, 600));
  await cap(p, "reposicao-junto");
  await p.click('[data-reposicao-junto] button:has-text("Fazer a reposição junto nessa aula")');
  await p.waitForTimeout(700);
  const ocs = await lerLS("shared:mty:ocorrencias:v1");
  const nova = ocs.find((o) => o.origemId === "a1" && o.tipo === "reposicao");
  assert(nova && nova.juntoDe === "turmaHoje" && nova.horaInicio === "23:00" && nova.horaFim === "23:59" && nova.quadraId === "q1" && nova.professorUid === "p1", "reposição junto: " + JSON.stringify(nova));
  /* o professor conta uma aula só; o aluno conta a reposição */
  const reg = ocs.map((o) => (o.id === "turmaHoje" || o.id === nova.id ? { ...o, status: "realizada", presencas: o.id === nova.id ? { a1: "presente" } : { a2: "presente" } } : o));
  const f = Q.fechamento({ ocorrencias: reg, alunos: ALUNOS, turmas: TURMAS, mes: nova.data.slice(0, 7), hoje: nova.data });
  assert.strictEqual(f.porProfessor.find((x) => x.uid === "p1").dadas, 1, "uma aula só para o professor");
  assert.strictEqual(f.porAluno.find((x) => x.id === "a1").presencas, 1, "a reposição conta para o aluno");
  assert.deepStrictEqual(p.erros, [], "erros de JS: " + p.erros.join(" | "));
  console.log("check-agenda-reposicao-junto: ok");
  await b.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
