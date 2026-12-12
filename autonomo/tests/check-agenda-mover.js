/* Mover aula na Agenda (10/12/2026, pedido do Richard: arrastar a aula para outro horário, sem abrir menu; segurar e arrastar no
   celular, mais o botão "Mover"; o professor move só as aulas dele; "Choveu hoje" em lote; "Avisar no WhatsApp").
   Parte 1: regras puras (mty/agenda-mover.js) e a projeção de próximas aulas do aluno (ver-aluno.js).
   Parte 2: TelaAgenda com React/Babel locais (defina CDN_DIR): arrastar com o mouse (sombra verde/vermelha, cartão com motivo,
   Desfazer, aviso no WhatsApp), segurar no celular, botão Mover, professor só nas dele, Choveu hoje (passar e cancelar).
   Rode: node autonomo/tests/check-agenda-mover.js [pasta-de-capturas] */
const fs = require("fs"), path = require("path"), http = require("http"), assert = require("assert");
const raiz = path.join(__dirname, "../../mty");
const QM = require(path.join(raiz, "agenda-mover.js"));

/* ── Parte 1: regras ─────────────────────────────────────────────── */
const H = "2030-03-04", A = "2030-03-05"; // segunda e terça
const base = { id: "o1", origemTipo: "individual", origemId: "a1", recorrenciaChave: "individual:a1:1:10:00", data: H, horaInicio: "10:00", horaFim: "11:00",
  quadraId: "q1", professorUid: "p1", professorNome: "Carlos", tipo: "regular", status: "agendada", presencas: {} };
assert.ok(QM.podeMover(base, { uid: "p1" }).ok, "o professor move a aula dele");
assert.ok(!QM.podeMover(base, { uid: "p2" }).ok, "outro professor não move");
assert.ok(QM.podeMover({ ...base, substitutoUid: "p2" }, { uid: "p2" }).ok, "o substituto move");
assert.ok(QM.podeMover(base, { gestao: true }).ok && QM.podeMover(base, { semLogin: true }).ok, "gestão e app sem login movem");
assert.ok(!QM.podeMover({ ...base, status: "realizada" }, { gestao: true }).ok, "aula dada não move");
assert.ok(!QM.podeMover({ ...base, presencas: { a1: "presente" } }, { gestao: true }).ok, "aula com presença não move");
assert.ok(!QM.podeMover({ ...base, tipo: "locacao" }, { gestao: true }).ok, "locação não move");
assert.ok(!QM.podeMover({ ...base, juntoDe: "x" }, { gestao: true }).ok, "reposição junto não move sozinha");
const d1 = QM.destino(base, { data: A, horaInicio: "17:30" });
assert.deepStrictEqual(d1, { data: A, horaInicio: "17:30", horaFim: "18:30", quadraId: "q1" }, "mesma duração e quadra");
assert.strictEqual(QM.destino(base, { data: A, horaInicio: "17:30", quadraId: "" }).quadraId, "", "sem quadra");
assert.ok(QM.avaliar(base, QM.destino(base, {}), { hojeISO: H }).mesmo, "mesmo lugar");
assert.ok(QM.avaliar(base, d1, { hojeISO: A, agoraHHMM: "18:00" }).passado, "não move para o passado");
let av = QM.avaliar(base, d1, { hojeISO: H, checar: () => [{ tipo: "quadra", texto: "Quadra 1 já tem…" }] });
assert.ok(!av.ok && av.soQuadra && av.texto === "Quadra 1 já tem…", "conflito só de quadra");
av = QM.avaliar(base, d1, { hojeISO: H, checar: () => [{ tipo: "quadra", texto: "q" }, { tipo: "aluno", texto: "a" }] });
assert.ok(!av.ok && !av.soQuadra, "conflito do aluno não é só quadra");
const ap = QM.aplicar([base, { id: "o2" }], [{ id: "o1", ...d1 }], { motivo: "chuva", por: "p1", agoraISO: "2030-03-04T12:00:00Z" });
const m1 = ap.ocorrencias[0];
assert.ok(m1.data === A && m1.horaInicio === "17:30" && m1.remarcadaDe.data === H && m1.remarcadaDe.horaInicio === "10:00" && m1.motivoRemarcacao === "chuva" && m1.status === "agendada", "aula movida guarda de onde veio");
assert.deepStrictEqual(ap.excluidas, [{ origemTipo: "individual", origemId: "a1", chave: H + "|10:00" }], "o lugar antigo da aula fixa fica de fora");
assert.strictEqual(ap.antes[0], base, "antes para o Desfazer");
const ap2 = QM.aplicar(ap.ocorrencias, [{ id: "o1", ...QM.destino(m1, { horaInicio: "19:00" }) }], { motivo: "aluno" });
assert.strictEqual(ap2.ocorrencias[0].remarcadaDe.data, H, "mover de novo mantém a primeira origem");
assert.strictEqual(ap2.excluidas.length, 0, "a segunda vez não anota o lugar antigo de novo");
const ap3 = QM.aplicar(ap.ocorrencias, [{ id: "o1", ...QM.destino(m1, { data: H, horaInicio: "10:00" }) }], {});
assert.ok(!ap3.ocorrencias[0].remarcadaDe && !("motivoRemarcacao" in ap3.ocorrencias[0]), "voltar ao lugar de antes tira a marca");
const des = QM.desfazer(ap.ocorrencias, ap.antes, "2030-03-04T12:01:00Z");
assert.ok(des[0].data === H && des[0].horaInicio === "10:00" && !des[0].remarcadaDe && des[0].atualizadoEm === "2030-03-04T12:01:00Z", "Desfazer");
/* Choveu hoje */
const quadras = [{ id: "q1", cobertura: "descoberta" }, { id: "q2", cobertura: "coberta" }];
const ocs = [base, { ...base, id: "o2", origemId: "a2", recorrenciaChave: null, quadraId: "q2", professorUid: "p2" }, { ...base, id: "o3", origemId: "a3", quadraId: "", professorUid: "p3", horaInicio: "07:00", horaFim: "08:00" },
  { ...base, id: "o4", origemId: "a4", professorUid: "p4", status: "realizada" }, { ...base, id: "o5", origemId: "a5", professorUid: "p5", horaInicio: "06:00", horaFim: "07:00" }];
const ch = QM.aulasDaChuva(ocs, quadras, { data: H, agoraHHMM: "07:30", quem: { gestao: true } });
assert.deepStrictEqual(ch.descobertas.map((o) => o.id), ["o3", "o1"], "descobertas e sem quadra (sem a dada e sem a que já acabou)");
assert.deepStrictEqual(ch.cobertas.map((o) => o.id), ["o2"], "coberta à parte");
assert.deepStrictEqual(QM.aulasDaChuva(ocs, quadras, { data: H, quem: { uid: "p3" } }).descobertas.map((o) => o.id), ["o3"], "professor vê só as dele");
const ocupada = { ...base, id: "amanha", origemId: "a9", professorUid: "p9", data: A };
const lote = QM.planoLote([...ocs, ocupada], [ocs[0], ocs[2]], { dataDestino: A, hojeISO: H, checar: (c, lista) => lista.filter((o) => o.id !== c.id && o.data === c.data && o.quadraId && o.quadraId === c.quadraId && o.horaInicio < c.horaFim && o.horaFim > c.horaInicio).map(() => ({ tipo: "quadra", texto: "ocupada" })) });
assert.deepStrictEqual(lote.mover.map((x) => x.oc.id), ["o3"], "o3 (sem quadra) passa");
assert.deepStrictEqual(lote.naoCabem.map((x) => x.oc.id + ":" + x.texto), ["o1:ocupada"], "o1 bate na quadra ocupada amanhã");
const msg = QM.textoAviso({ nome: "Ana Souza", de: { data: H, horaInicio: "10:00" }, para: { data: A, horaInicio: "10:00" }, motivo: "chuva" });
assert.strictEqual(msg, "Olá, Ana! Por causa da chuva, a aula de segunda (04/03) às 10:00 passou para terça (05/03) às 10:00. Qualquer dúvida, é só responder por aqui.");
assert.strictEqual(QM.motivoParaGuardar("outro", "  Quadra em reforma "), "Quadra em reforma");
assert.strictEqual(QM.rotuloMotivo("chuva"), "Chuva");
assert.strictEqual(QM.rotuloMotivo("Quadra em reforma"), "Quadra em reforma");
/* Próximas aulas do aluno: aula fixa movida não volta no dia antigo */
const modAdmin = path.join(__dirname, "../../netlify/functions/_firebase-admin.js");
require.cache[require.resolve(modAdmin)] = { id: modAdmin, filename: modAdmin, loaded: true, exports: { admin: { firestore: () => ({}) }, app: () => {} } };
const VA = require(path.join(__dirname, "../../netlify/functions/ver-aluno.js")).interno;
const hojeAluno = "2030-03-04";
const alunoA = { id: "a1", horarios: [{ dia: 1, hora: "10:00" }], duracaoPadrao: "1h", agendaExcluidas: [hojeAluno + "|10:00"] };
const prox = VA.proximasAulasDoAluno({ aluno: alunoA, turmasDoAluno: [], ocorrencias: [m1], arTurmas: [], quadras: [], hoje: hojeAluno, dias: 7 });
assert.ok(!prox.some((x) => x.data === hojeAluno && x.horaInicio === "10:00"), "o horário antigo não volta: " + JSON.stringify(prox));
const movida = prox.find((x) => x.data === A && x.horaInicio === "17:30");
assert.ok(movida && movida.remarcada && movida.remarcada.data === H && movida.remarcada.chuva, "a aula nova aparece como remarcada");
/* sem a marca na ficha, a aula movida também segura o dia antigo pelo remarcadaDe */
const prox2 = VA.proximasAulasDoAluno({ aluno: { ...alunoA, agendaExcluidas: [] }, turmasDoAluno: [], ocorrencias: [m1], arTurmas: [], quadras: [], hoje: hojeAluno, dias: 7 });
assert.ok(!prox2.some((x) => x.data === hojeAluno && x.horaInicio === "10:00"), "remarcadaDe segura o dia antigo");
console.log("check-agenda-mover (regras): ok");

/* ── Parte 2: tela ───────────────────────────────────────────────── */
const CDN = process.env.CDN_DIR || "/tmp/claude-0/-home-user-Teamyoda/f36f7b1a-5380-5cd8-93be-4b9b8aa1980b/scratchpad/cdn";
if (!fs.existsSync(CDN)) { console.log("check-agenda-mover (tela): pulado (sem React/Babel locais; defina CDN_DIR)"); process.exit(0); }
const capturas = process.argv[2] || "";
const { chromium } = require("playwright");
const html = fs.readFileSync(path.join(raiz, "index.html"), "utf8");
const ms = [...html.matchAll(/<script type="text\/babel"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join("\n");
const corte = ms.indexOf('ReactDOM.createRoot(document.getElementById("root")).render(<App />);');
const corpo = `async function listaProfessores(){return [{uid:"p1",nome:"Carlos"},{uid:"p2",nome:"Bia"}];} async function organizacao(){return null;} var db=null, auth=null;
window.storage = { async get(k){ return null; }, async set(k, v){ return { key: k, value: v }; } };
` + ms.slice(0, corte) + `
function Host() {
  const [ocorrencias, setOcorrencias] = useState(window.__OC);
  const [alunos, setAlunos] = useState(window.__AL);
  const [turmas, setTurmas] = useState(window.__TU);
  window.__estado = { ocorrencias, alunos, turmas };
  return <TelaAgenda alunos={alunos} setAlunos={setAlunos} turmas={turmas} setTurmas={setTurmas} ocorrencias={ocorrencias} setOcorrencias={setOcorrencias}
    quadras={[{ id: "q1", nome: "Quadra 1", ativa: true, cobertura: "descoberta" }, { id: "q2", nome: "Quadra 2", ativa: true, cobertura: "coberta" }]}
    reservas={[]} setReservas={() => {}} bloqueiosAula={[]} orgAtual="team-yoda" mostraQuadras={true} uidAtual={window.__uid} papelAtual={window.__papel} exigeLogin={true}
    regrasReposicao={{}} setAba={() => {}} podeGestao={window.__gestao} dataAlvo={window.__data} visualizacaoAlvo={window.__vis} aoConsumirAlvo={() => {}}
    irParaSessaoAluno={() => {}} irParaSessaoTurma={() => {}} irParaTurmaAR={() => {}} />;
}
ReactDOM.createRoot(document.getElementById("root")).render(<div style={{ padding: 12 }}><Host /></div>);`;
const pagina = `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><div id=root></div><script src=/r.js></script><script src=/d.js></script><script src=/p.js></script><script src=/c.js></script><script src=/b.js></script><script src=/aulas-mes.js></script><script src=/agenda-mover.js></script>
<script>window.MTY={evento(){},id:()=>"x",map(){},tokenSeguro(){return ""}};</script><script src=/alto-rendimento.js></script><script type="text/babel">${corpo}</script>`;
const arq = { "/aulas-mes.js": path.join(raiz, "aulas-mes.js"), "/agenda-mover.js": path.join(raiz, "agenda-mover.js"), "/alto-rendimento.js": path.join(raiz, "alto-rendimento.js"),
  "/r.js": CDN + "/react-18.3.1/package/umd/react.development.js", "/d.js": CDN + "/react-dom-18.3.1/package/umd/react-dom.development.js", "/p.js": CDN + "/prop-types-15.8.1/package/prop-types.min.js",
  "/c.js": CDN + "/recharts-2.15.4/package/umd/Recharts.js", "/b.js": CDN + "/babel-standalone-7.29.9/package/babel.min.js" };
const srv = http.createServer((q, r) => { const u = q.url.split("?")[0]; if (u === "/") { r.writeHead(200, { "content-type": "text/html; charset=utf-8" }); return r.end(pagina); } if (arq[u]) { r.writeHead(200, { "content-type": "text/javascript" }); return r.end(fs.readFileSync(arq[u])); } r.writeHead(404); r.end(); }).listen(0);

const iso = (d) => d.toISOString().slice(0, 10);
const soma = (s, n) => { const d = new Date(s + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const hoje = iso(new Date());
/* D e D+1 na mesma semana (segunda a domingo), a partir de amanhã */
let D = soma(hoje, 1); if (new Date(D + "T12:00:00Z").getUTCDay() === 0) D = soma(D, 1);
const D1 = soma(D, 1), diaD = new Date(D + "T12:00:00Z").getUTCDay();
const fichaBase = { creditosReposicao: [], horarios: [], professorUid: "p1", professorNome: "Carlos", duracaoPadrao: "1h", telefone: "", telefoneResponsavel: "" };
const AL = [
  { ...fichaBase, id: "a1", nome: "Ana Souza", telefoneResponsavel: "(11) 98888-1111", horarios: [{ dia: diaD, hora: "10:00", quadraId: "q1" }] },
  { ...fichaBase, id: "a2", nome: "Bruno Lima", professorUid: "p2", professorNome: "Bia" },
  { ...fichaBase, id: "a3", nome: "Caio Reis", telefone: "11 97777-2222" },
  { ...fichaBase, id: "a4", nome: "Duda Prado", professorUid: "p2", professorNome: "Bia" },
];
const TU = [{ id: "t1", nome: "Turma Laranja", membros: ["a2"], horarios: [], professorUid: "p2", professorNome: "Bia", duracaoPadrao: "1h" }];
const oc = (o) => ({ tipo: "regular", status: "agendada", presencas: {}, recorrenciaChave: null, ...o });
const OC = [
  oc({ id: "o1", origemTipo: "individual", origemId: "a1", recorrenciaChave: "individual:a1:" + diaD + ":10:00", data: D, horaInicio: "10:00", horaFim: "11:00", quadraId: "q1", professorUid: "p1", professorNome: "Carlos" }),
  oc({ id: "o2", origemTipo: "turma", origemId: "t1", data: D1, horaInicio: "10:00", horaFim: "11:00", quadraId: "q1", professorUid: "p2", professorNome: "Bia" }),
  oc({ id: "o3", origemTipo: "individual", origemId: "a2", data: D, horaInicio: "15:00", horaFim: "16:00", quadraId: "q2", professorUid: "p2", professorNome: "Bia" }),
  /* hoje, 23h: Choveu hoje */
  oc({ id: "h1", origemTipo: "individual", origemId: "a3", data: hoje, horaInicio: "23:00", horaFim: "23:59", quadraId: "", professorUid: "p1", professorNome: "Carlos" }),
  oc({ id: "h2", origemTipo: "individual", origemId: "a4", data: hoje, horaInicio: "23:00", horaFim: "23:59", quadraId: "q1", professorUid: "p2", professorNome: "Bia" }),
  oc({ id: "h3", origemTipo: "turma", origemId: "t1", data: hoje, horaInicio: "21:00", horaFim: "23:30", quadraId: "q2", professorUid: "p2", professorNome: "Bia" }),
  oc({ id: "amanha", origemTipo: "individual", origemId: "a2", data: soma(hoje, 1), horaInicio: "23:00", horaFim: "23:59", quadraId: "q1", professorUid: "p9", professorNome: "Outro" }),
];

(async () => {
  const b = await chromium.launch({ args: ["--no-sandbox"] }), erros = [];
  const cap = async (p, n) => { if (capturas) { fs.mkdirSync(capturas, { recursive: true }); await p.screenshot({ path: path.join(capturas, n + ".png") }); } };
  async function abrir({ uid, gestao, vis, data, mobile }) {
    const ctx = await b.newContext(mobile ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 900 } });
    await ctx.addInitScript((x) => { Object.assign(window, x); }, { __uid: uid, __gestao: gestao, __papel: gestao ? "coordenador" : "treinador", __vis: vis, __data: data, __OC: OC, __AL: AL, __TU: TU });
    await ctx.route(/tailwindcss/, (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: "" }));
    const p = await ctx.newPage(); p.on("pageerror", (e) => erros.push(e.message));
    await p.goto("http://localhost:" + srv.address().port + "/");
    await p.waitForSelector("[data-grade-agenda]", { timeout: 120000 });
    await p.click("button:has-text('Filtros')"); await p.click("button:has-text('Toda a academia')"); await p.waitForTimeout(150);
    return { p, ctx };
  }
  const estado = (p) => p.evaluate(() => JSON.parse(JSON.stringify(window.__estado)));
  const achar = (e, id) => e.ocorrencias.find((o) => o.id === id);
  /* ponto (x, y) da coluna no horário */
  async function ponto(p, colKey, hora, semRolar) {
    return p.evaluate(([k, h, semRolar]) => {
      const col = document.querySelector('[data-col-key="' + k + '"]'), slot = col.querySelector('[data-slot="' + h + '"]');
      if (!semRolar) slot.scrollIntoView({ block: "center" });
      const r = slot.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 4 };
    }, [String(colKey), hora, !!semRolar]);
  }
  async function centro(p, blocoId) {
    return p.evaluate((id) => { const e = document.querySelector('[data-bloco-id="' + id + '"]'); e.scrollIntoView({ block: "center" }); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 4 }; }, blocoId);
  }
  async function arrastarMouse(p, blocoId, colKey, hora, verSombra) {
    const de = await centro(p, blocoId);
    await p.mouse.move(de.x, de.y); await p.mouse.down();
    const para = await ponto(p, colKey, hora);
    await p.mouse.move(de.x + 8, de.y + 8, { steps: 2 });
    await p.mouse.move(para.x, para.y, { steps: 8 });
    const sombra = await p.evaluate(() => { const s = document.querySelector("[data-sombra-mover]"); return s ? { tipo: s.getAttribute("data-sombra-mover"), texto: s.innerText } : null; });
    if (verSombra) await verSombra(sombra);
    await p.mouse.up();
    await p.waitForTimeout(250);
    return sombra;
  }

  /* 1) gestão, computador, Semana: arrastar com o mouse */
  let { p, ctx } = await abrir({ uid: "g1", gestao: true, vis: "semana", data: D });
  const colD1 = new Date(D1 + "T12:00:00Z").getUTCDay();
  const dica = await p.innerText("[data-dica-arrastar]");
  assert(/arraste a aula/.test(dica), "dica de arrastar: " + dica);
  /* em cima da turma da Bia na Quadra 1: vermelho, e o cartão oferece mover sem quadra */
  let s = await arrastarMouse(p, "oc:o1", colD1, "10:00", async (x) => { await cap(p, "1-sombra-conflito"); });
  assert(s && s.tipo === "conflito" && /Quadra 1 já tem a Turma Laranja/.test(s.texto), "sombra vermelha com o conflito: " + JSON.stringify(s));
  await p.waitForSelector("[data-cartao-mover] [data-conflito-mover]");
  assert(await p.isVisible("[data-mover-sem-quadra]"), "oferece mover sem quadra: " + (await p.innerText("[data-cartao-mover]")));
  assert(!(await p.isVisible("[data-confirmar-mover]")), "sem Confirmar enquanto há conflito");
  await p.click("[data-cartao-mover] button:has-text('Voltar')");
  assert.strictEqual(achar(await estado(p), "o1").data, D, "Voltar não mexe");
  /* horário livre: verde, motivo chuva, Confirmar */
  s = await arrastarMouse(p, "oc:o1", colD1, "14:00");
  assert(s && s.tipo === "livre", "sombra verde: " + JSON.stringify(s));
  await p.waitForSelector("[data-cartao-mover]");
  const dePara = await p.innerText("[data-de-para]");
  assert(/10:00/.test(dePara) && /14:00–15:00/.test(dePara), "de → para: " + dePara);
  await p.click('[data-motivo="chuva"]'); await cap(p, "2-cartao-mover");
  await p.click("[data-confirmar-mover]");
  await p.waitForSelector("[data-aviso-mover]");
  let e = await estado(p), m = achar(e, "o1");
  assert(m.data === D1 && m.horaInicio === "14:00" && m.horaFim === "15:00" && m.quadraId === "q1" && m.remarcadaDe.data === D && m.remarcadaDe.horaInicio === "10:00" && m.motivoRemarcacao === "chuva" && m.status === "agendada", "aula movida: " + JSON.stringify(m));
  assert((e.alunos.find((a) => a.id === "a1").agendaExcluidas || []).includes(D + "|10:00"), "o lugar antigo da aula fixa fica marcado na ficha");
  /* a Agenda pode gerar o horário fixo de outro dia da semana atual (ex.: num sábado, a segunda que passou); fora isso, nenhuma aula nova */
  const novas = e.ocorrencias.filter((o) => !OC.some((x) => x.id === o.id));
  assert(novas.every((o) => o.tipo === "regular" && o.recorrenciaChave && o.data !== D && o.data !== D1), "nenhuma aula nova (não vira falta nem reposição): " + JSON.stringify(novas));
  const linha = await p.innerText('[data-bloco-id="oc:o1"]');
  assert(/remarcada \(chuva\)/.test(linha), "o bloco diz que foi remarcada: " + linha);
  await cap(p, "3-aviso-desfazer");
  /* Avisar no WhatsApp */
  await p.click("[data-avisar-whatsapp]");
  await p.waitForSelector("[data-avisar-remarcacao]");
  const href = await p.getAttribute("[data-zap-remarcacao]", "href");
  assert(href.startsWith("https://wa.me/5511988881111?text=") && /Por causa da chuva/.test(decodeURIComponent(href)) && /passou para/.test(decodeURIComponent(href)), "link do WhatsApp: " + href);
  await cap(p, "4-avisar-whatsapp");
  await p.click('[data-avisar-remarcacao] button[aria-label="Fechar"]');
  /* mover de novo e Desfazer */
  await arrastarMouse(p, "oc:o1", colD1, "16:00");
  await p.click("[data-confirmar-mover]");
  await p.waitForSelector("[data-desfazer-mover]");
  assert.strictEqual(achar(await estado(p), "o1").horaInicio, "16:00");
  await p.click("[data-desfazer-mover]");
  await p.waitForTimeout(200);
  m = achar(await estado(p), "o1");
  assert(m.horaInicio === "14:00" && m.data === D1 && m.remarcadaDe.data === D, "Desfazer volta ao lugar de antes: " + JSON.stringify(m));
  /* trocar de semana gera as aulas que faltam: a aula fixa não volta no lugar antigo */
  await p.click("button:has-text('Próximo →')"); await p.waitForTimeout(150); await p.click("button:has-text('← Anterior')"); await p.waitForTimeout(250);
  e = await estado(p);
  assert(!e.ocorrencias.some((o) => o.origemId === "a1" && o.data === D && o.horaInicio === "10:00"), "a série não recria a aula movida");
  /* clique sem arrastar continua abrindo a aula */
  await p.click('[data-bloco-id="oc:o3"]');
  await p.waitForSelector("[data-mover-aula]");
  await ctx.close();

  /* 2) professor Carlos (p1), celular, Dia: segurar e arrastar; aula da Bia não arrasta */
  ({ p, ctx } = await abrir({ uid: "p1", gestao: false, vis: "dia", data: D, mobile: true }));
  assert.strictEqual(await p.getAttribute('[data-bloco-id="oc:o3"]', "data-arrastavel"), null, "a aula da Bia não é dele");
  assert.strictEqual(await p.getAttribute('[data-bloco-id="oc:o1"]', "data-arrastavel"), "1", "a aula dele arrasta");
  const cdp = await ctx.newCDPSession(p);
  const de = await centro(p, "oc:o1");
  const para = await ponto(p, D, "12:00", true);
  const toque = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });
  await toque("touchStart", de.x, de.y);
  await p.waitForTimeout(650); // segurar
  for (let i = 1; i <= 8; i++) await toque("touchMove", de.x, de.y + ((para.y - de.y) * i) / 8);
  const sombraToque = await p.evaluate(() => { const s = document.querySelector("[data-sombra-mover]"); return s && s.getAttribute("data-sombra-mover"); });
  await toque("touchEnd", 0, 0);
  await p.waitForSelector("[data-cartao-mover]", { timeout: 5000 });
  assert.strictEqual(sombraToque, "livre", "sombra no celular");
  await cap(p, "5-celular-cartao");
  await p.click("[data-confirmar-mover]");
  m = achar(await estado(p), "o1");
  assert(m.data === D && m.horaInicio === "12:00" && !m.motivoRemarcacao, "segurar e arrastar no celular: " + JSON.stringify(m));
  /* botão Mover: abre a aula, Mover, "amanhã, mesmo horário" */
  await p.waitForTimeout(400); // logo depois de soltar, o toque não abre a aula (evita abrir sem querer)
  await p.click('[data-bloco-id="oc:o1"]');
  await p.waitForSelector("[data-mover-aula]", { timeout: 4000 }).catch(async () => { await p.screenshot({ path: "/tmp/claude-0/-home-user-Teamyoda/f36f7b1a-5380-5cd8-93be-4b9b8aa1980b/scratchpad/mover/dbg.png" }); throw new Error("sem Mover: " + (await p.evaluate(() => document.body.innerText)).slice(0, 900)); });
  await p.click("[data-mover-aula]");
  await p.waitForSelector("[data-modo-mover]"); await cap(p, "6-modo-mover");
  await p.click("[data-mover-amanha]");
  await p.waitForSelector("[data-cartao-mover]");
  await p.click('[data-motivo="professor"]');
  await p.click("[data-confirmar-mover]");
  m = achar(await estado(p), "o1");
  assert(m.data === D1 && m.horaInicio === "12:00" && m.motivoRemarcacao === "professor" && m.remarcadaDe.data === D && m.remarcadaDe.horaInicio === "10:00", "botão Mover: " + JSON.stringify(m));
  /* modo Mover tocando num horário vazio */
  await p.click('[data-bloco-id="oc:o3"]').catch(() => {});
  await p.keyboard.press("Escape");
  await ctx.close();

  /* 3) Choveu hoje (gestão): passar para amanhã; a da Quadra 1 bate com outra aula amanhã */
  ({ p, ctx } = await abrir({ uid: "g1", gestao: true, vis: "dia", data: hoje }));
  await p.click("[data-choveu-hoje]");
  await p.waitForSelector("[data-chuva-hoje]");
  const marcadas = await p.evaluate(() => [...document.querySelectorAll("[data-chuva-aula]")].map((i) => i.getAttribute("data-chuva-aula") + ":" + (i.checked ? 1 : 0)));
  assert.deepStrictEqual(marcadas, ["h1:1", "h2:1", "h3:0"], "descobertas marcadas, coberta não: " + marcadas);
  await cap(p, "7-choveu-hoje");
  await p.click("[data-chuva-passar]");
  await p.waitForSelector("[data-chuva-resultado]");
  const res = await p.innerText("[data-chuva-hoje]");
  assert(/1 aula passou/.test(res) && /Não couberam/.test(res) && /Duda Prado/.test(res), "resultado da chuva: " + res);
  e = await estado(p);
  assert(achar(e, "h1").data === soma(hoje, 1) && achar(e, "h1").motivoRemarcacao === "chuva", "h1 passou para amanhã");
  assert(achar(e, "h2").data === hoje && achar(e, "h3").data === hoje, "h2 (conflito) e h3 (coberta) ficam");
  await cap(p, "8-chuva-resultado");
  await p.click("[data-chuva-hoje] button:has-text('Fechar')");
  /* cancelar por chuva a que sobrou */
  await p.click("[data-choveu-hoje]");
  await p.waitForSelector("[data-chuva-hoje]");
  await p.click("[data-chuva-cancelar]");
  await p.click("[data-chuva-confirmar-cancelar]");
  await p.waitForTimeout(200);
  e = await estado(p);
  const h2 = achar(e, "h2");
  assert(h2.status === "cancelada" && h2.motivoCancelamento === "Chuva" && (h2.membrosNaAula || []).includes("a4"), "cancelada por chuva: " + JSON.stringify(h2));
  assert((e.alunos.find((a) => a.id === "a4").creditosReposicao || []).some((c) => c.origemOcorrenciaId === "h2"), "chuva dá crédito de reposição (regra padrão)");
  assert.strictEqual(achar(e, "h3").status, "agendada", "a coberta não foi cancelada");
  await ctx.close();

  assert.deepStrictEqual(erros, [], erros.join(" | "));
  console.log("check-agenda-mover (tela): ok");
  await b.close(); srv.close();
})().catch((e) => { console.error(e.message || e); process.exit(1); });
