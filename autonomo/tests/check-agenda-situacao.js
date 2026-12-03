/* Situação das aulas na Agenda (3/12/2026, pedido do Richard: "na agenda apareça com uma cor diferente ou algum tipo de marcação nas
   aulas que já foram realizadas, marcadas... para ficar visualmente mais fácil"): cada aula ganha fundo e rótulo pela mesma conta do
   Relatório de aulas (QLAulasMes.statusDaAula, Agenda e caderno): Dada, Faltou, Sem registro, Marcada, Cancelada; legenda acima da
   grade. Precisa de React/Babel locais (CDN_DIR). Rode: node autonomo/tests/check-agenda-situacao.js [pasta-das-capturas] */
const fs = require("fs"), path = require("path"), http = require("http"), assert = require("assert");
const CDN = process.env.CDN_DIR || "/tmp/claude-0/-home-user-Teamyoda/f36f7b1a-5380-5cd8-93be-4b9b8aa1980b/scratchpad/cdn";
if (!fs.existsSync(CDN + "/babel-standalone-7.29.9")) { console.log("check-agenda-situacao: pulado (sem React/Babel locais; defina CDN_DIR)"); process.exit(0); }
const capturas = process.argv[2] || "";
const m = { "/r.js": CDN + "/react-18.3.1/package/umd/react.development.js", "/d.js": CDN + "/react-dom-18.3.1/package/umd/react-dom.development.js",
  "/p.js": CDN + "/prop-types-15.8.1/package/prop-types.min.js", "/c.js": CDN + "/recharts-2.15.4/package/umd/Recharts.js", "/b.js": CDN + "/babel-standalone-7.29.9/package/babel.min.js" };
const alunos = [{ id: "a1", nome: "Ana", registros: [{ id: "r1", tipo: "sessao", data: "2026-12-02", presenca: "presente" }] }, { id: "a2", nome: "Bia", registros: [] }, { id: "a3", nome: "Caio", registros: [] }];
const oc = (id, data, hora, extra) => Object.assign({ id, origemTipo: "individual", origemId: "a2", tipo: "regular", data, horaInicio: hora, horaFim: hora.replace(/:00$/, ":30").replace(/:30$/, ":30"), status: "agendada", presencas: {}, professorNome: "Leo", quadraId: "q1" }, extra);
const ocorrencias = [
  oc("o1", "2026-12-01", "08:00", { status: "realizada", presencas: { a2: "presente" } }),          /* Dada pela Agenda */
  oc("o2", "2026-12-02", "08:00", { origemId: "a1" }),                                                 /* Dada pelo caderno */
  oc("o3", "2026-12-02", "09:00", { status: "realizada", presencas: { a2: "falta" } }),               /* Faltou */
  oc("o4", "2026-12-02", "10:00"),                                                                     /* Sem registro */
  oc("o5", "2026-12-05", "08:00"),                                                                     /* Marcada */
  oc("o6", "2026-12-05", "09:00", { status: "cancelada", motivoCancelamento: "Chuva" }),              /* Cancelada */
];
(async () => {
  const { chromium } = require("playwright");
  const b = await chromium.launch({ args: ["--no-sandbox"] });
  const raiz = path.join(__dirname, "..", "..", "mty"), html = fs.readFileSync(path.join(raiz, "index.html"), "utf8");
  const ms = [...html.matchAll(/<script type="text\/babel"[^>]*>([\s\S]*?)<\/script>/g)].map((x) => x[1]).join("\n");
  const corte = ms.indexOf('ReactDOM.createRoot(document.getElementById("root")).render(<App />);');
  assert(corte > 0);
  const tela = `(() => { const bl = construirBlocosPeriodo({ inicioISO: "2026-12-01", fimISO: "2026-12-05", alunos: ${JSON.stringify(alunos)}, turmas: [], ocorrencias: ${JSON.stringify(ocorrencias)}, reservas: [], bloqueiosAula: [], turmasAR: [], sessoesAR: [], hojeISO: "2026-12-03" });
    const dias = ["2026-12-01", "2026-12-02", "2026-12-05"];
    return <div><LegendaSituacaoAgenda /><GradeColunas colunas={dias.map((d) => ({ key: d, titulo: d, blocos: bl.filter((x) => x.data === d) }))} horasEixo={FAIXAS_MEIA_HORA.slice(0, -1).filter((h) => h >= "07:00" && h < "12:00")} aoClicarBloco={() => {}} /></div>; })()`;
  const corpo = `async function listaProfessores(){return [];} async function organizacao(){return "team-yoda";} var db=null, auth=null;
window.mtyAuth={usuario:()=>null,tokenId:async()=>""};\n` + ms.slice(0, corte) + `
ReactDOM.createRoot(document.getElementById("root")).render(<div style={{padding:12}}>{${tela}}</div>); window.__pronto = true;`;
  const pagina = `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><script src="https://cdn.tailwindcss.com"></script><div id=root></div><script src=/r.js></script><script src=/d.js></script><script src=/p.js></script><script src=/c.js></script><script src=/b.js></script><script src=/aulas-mes.js></script><script src=/planos-aluno.js></script>
<script>window.MTY={evento(){},id:()=>"x",map(){},tokenSeguro(){return ""}};</script><script src=/sync-listas.js></script><script type="text/babel">${corpo}</script>`;
  const srv = http.createServer((q, r) => { const u = q.url.split("?")[0]; if (u === "/") { r.writeHead(200, { "content-type": "text/html; charset=utf-8" }); return r.end(pagina); } if (m[u]) { r.writeHead(200, { "content-type": "text/javascript" }); return r.end(fs.readFileSync(m[u])); } const f = path.join(raiz, u); if (f.startsWith(raiz) && fs.existsSync(f) && fs.statSync(f).isFile()) { r.writeHead(200, { "content-type": "text/javascript" }); return r.end(fs.readFileSync(f)); } r.writeHead(404); r.end(); }).listen(0);
  const p = await b.newPage({ viewport: { width: 390, height: 700 } }), erros = [];
  p.on("pageerror", (e) => erros.push(e.message));
  const TW = CDN + "/tw/package/dist/index.global.js";
  await p.route(/tailwindcss/, (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: fs.existsSync(TW) ? fs.readFileSync(TW, "utf8") : "" }));
  await p.goto("http://localhost:" + srv.address().port + "/");
  await p.waitForSelector("[data-legenda-agenda]", { timeout: 90000 }).catch(() => { throw new Error("não renderizou: " + erros.join(" | ")); });
  const sit = await p.$$eval("[data-situacao]", (l) => l.map((x) => [x.getAttribute("aria-label").split(" ")[0], x.getAttribute("data-situacao"), getComputedStyle(x).backgroundColor]));
  const por = Object.fromEntries(sit.map((x) => [x[0].split("–")[0] + "@" + x[2], x[1]]));
  const s = (hora, i) => sit.filter((x) => x[0].startsWith(hora))[i];
  const lista = sit.map((x) => x[1]);
  assert.deepStrictEqual(lista.slice().sort(), ["agendada", "cancelada", "falta", "pendente", "realizada", "realizada"], JSON.stringify(sit));
  const label = await p.$$eval("[data-situacao]", (l) => l.map((x) => x.getAttribute("aria-label")));
  assert(label.some((t) => /Dada$/.test(t)) && label.some((t) => /Faltou$/.test(t)) && label.some((t) => /Sem registro$/.test(t)) && label.some((t) => /Cancelada$/.test(t)), label.join(" | "));
  assert.strictEqual(sit.find((x) => x[1] === "realizada")[2], "rgb(230, 242, 220)", "dada em verde-claro");
  assert.strictEqual(sit.find((x) => x[1] === "pendente")[2], "rgb(255, 241, 204)", "sem registro em amarelo");
  assert.strictEqual(sit.find((x) => x[1] === "agendada")[2], "rgb(255, 255, 255)", "marcada em branco");
  assert(/Dada.*Faltou.*Sem registro.*Marcada.*Cancelada/s.test(await p.innerText("[data-legenda-agenda]")), "legenda");
  void por; void s;
  if (capturas) { fs.mkdirSync(capturas, { recursive: true }); await p.screenshot({ path: path.join(capturas, "agenda-situacao.png"), fullPage: true }); }
  assert.deepStrictEqual(erros, []);
  await b.close(); srv.close();
  console.log("check-agenda-situacao: ok");
})().catch((e) => { console.error(e); process.exit(1); });
