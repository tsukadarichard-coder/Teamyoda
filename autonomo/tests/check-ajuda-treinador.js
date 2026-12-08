/* Ajuda do treinador (5/12/2026): guias e regras (mty/ajuda-treinador.js = netlify/functions/_ajuda-treinador.js), a pergunta com
   IA falsa (teto e limite do dia), os chamados (só o Richard recebe o aviso e responde) e as ações na Central.
   Rode: node autonomo/tests/check-ajuda-treinador.js */
const path = require("path"), fs = require("fs"), assert = require("assert");
const F = (n) => path.join(__dirname, "../../netlify/functions/" + n);
const raiz = path.join(__dirname, "../..");

/* cópia idêntica */
assert.strictEqual(fs.readFileSync(path.join(raiz, "mty/ajuda-treinador.js"), "utf8"), fs.readFileSync(F("_ajuda-treinador.js"), "utf8"),
  "mty/ajuda-treinador.js e netlify/functions/_ajuda-treinador.js precisam ser iguais");
const AJ = require(path.join(raiz, "mty/ajuda-treinador.js"));

/* guias: ids únicos, passos, destino conhecido do app; os botões citados existem no app */
const html = fs.readFileSync(path.join(raiz, "mty/index.html"), "utf8");
const ids = new Set();
AJ.GUIAS.forEach((g) => {
  assert(!ids.has(g.id), "id repetido " + g.id); ids.add(g.id);
  assert(g.t && g.passos.length && g.ir && g.ir.aba, g.id);
  assert(["alunos", "aulas-hoje", "agenda", "reposicoes", "turmas", "equipes", "relatorio", "ajuda", "dashboard"].includes(g.ir.aba), g.id + " → " + g.ir.aba);
  if (g.ir.destaque) assert(html.includes(g.ir.destaque), g.id + ": botão \"" + g.ir.destaque + "\" não existe no app");
});
assert(AJ.GUIAS.length >= 20);
["Novo jogador", "Finalizar e registrar aula", "Só marcar presença", "+ Agendar", "Agendar reposição", "Montar turmas", "Gerar planejamento", "Usar este plano", "Montar o plano", "Montar a sessão", "Enviar convite", "Completar cadastro"]
  .forEach((b) => assert(html.includes(b), "o guia cita \"" + b + "\", que não está no app"));

/* busca sem acento */
const primeiro = (q) => (AJ.buscar(q, 1)[0] || {}).id;
assert.strictEqual(primeiro("como cadastrar um aluno"), "cadastrar-aluno");
assert.strictEqual(primeiro("fechar aula"), "fechar-aula");
assert.strictEqual(primeiro("REPOSICAO de 30 minutos"), "reposicao-minutos");
assert.strictEqual(primeiro("dar acesso aos pais"), "area-aluno");
assert.strictEqual(primeiro("onde vejo o crédito do aluno"), "saldo");
assert.deepStrictEqual(AJ.buscar("", 3), []);

/* esquema e resposta */
assert.deepStrictEqual(AJ.SCHEMA.required.slice().sort(), Object.keys(AJ.SCHEMA.properties).sort());
assert.strictEqual(AJ.lerResposta("nada"), null);
const lr = AJ.lerResposta('{"resposta":"Toque em Jogadores","guias":["cadastrar-aluno","inventado"],"problema":false}');
assert.deepStrictEqual(lr.guias, ["cadastrar-aluno"]);
assert(/Jogadores/.test(AJ.sistema([{ t: "Novidade X", d: "y", onde: "Hoje" }])) && /Novidade X/.test(AJ.sistema([{ t: "Novidade X" }])));

/* chamado: limpa, corta e recusa vazio */
assert.strictEqual(AJ.limparChamado({ texto: "  " }), null);
const lc = AJ.limparChamado({ texto: "não salva", contexto: { tela: "alunos", erros: ["a", "b", "c", "d", "e", "f", "g"], largura: "390.4" }, print: "data:image/png;base64,AAAA" });
assert.strictEqual(lc.contexto.erros.length, 5); assert.strictEqual(lc.contexto.largura, 390); assert(lc.print);
assert.strictEqual(AJ.limparChamado({ texto: "x", print: "javascript:alert(1)" }).print, "");
assert(AJ.limparChamado({ automatico: true, contexto: { erros: ["TypeError: x is undefined"] } }).texto);

/* ── servidor com Firestore falso ── */
const Module = require("module"), gravados = {}, enviados = [];
const doc = (c) => ({ get: async () => ({ exists: !!gravados[c], id: c.split("/").pop(), data: () => JSON.parse(JSON.stringify(gravados[c])) }), set: async (x) => { gravados[c] = JSON.parse(JSON.stringify(x)); },
  update: async (x) => { gravados[c] = { ...gravados[c], ...x }; }, delete: async () => { delete gravados[c]; } });
const consulta = (c) => { const f = []; let ord = null, lim = 1e9; const q = { where: (k, op, x) => { f.push([k, x]); return q; }, orderBy: (k, d) => { ord = [k, d]; return q; }, limit: (n) => { lim = n; return q; },
  get: async () => { let l = Object.keys(gravados).filter((k) => k.startsWith(c + "/") && k.split("/").length === 2).map((k) => ({ id: k.slice(c.length + 1), data: () => gravados[k] })).filter((d) => f.every(([k, x]) => d.data()[k] === x));
    if (ord) l.sort((a, b) => String(a.data()[ord[0]]).localeCompare(String(b.data()[ord[0]])) * (ord[1] === "desc" ? -1 : 1)); l = l.slice(0, lim); return { forEach: (fn) => l.forEach(fn), docs: l }; } }; return q; };
const col = (c) => ({ doc: (d) => (c.split("/").length % 2 ? doc(c + "/" + d) : null), where: (k, op, x) => consulta(c).where(k, op, x), orderBy: (k, d) => consulta(c).orderBy(k, d), get: () => consulta(c).get() });
const docOrg = (c) => ({ ...doc(c), collection: (s) => col(c + "/" + s) });
const fsFalso = { collection: (c) => ({ ...col(c), doc: (d) => docOrg(c + "/" + d) }), runTransaction: async (fn) => fn({ get: (ref) => ref.get(), update: (ref, x) => ref.update(x), set: (ref, x) => ref.set(x) }) };
const contas = { dono: { email: "tsukada.richard" + "@gmail.com", uid: "u-ric" }, adm: { email: "adm@x.com", uid: "u-adm" }, prof: { email: "ana@x.com", uid: "u-ana", orgId: "team-yoda", role: "treinador", name: "Ana" }, solto: { email: "z@x.com", uid: "u-z" } };
const adminFalso = { auth: () => ({ verifyIdToken: async (t) => { if (!contas[t]) throw new Error("token"); return contas[t]; } }), firestore: () => fsFalso };
adminFalso.firestore.FieldValue = { serverTimestamp: () => Date.now(), increment: (n) => n, arrayUnion: (...x) => x, delete: () => undefined };
const carregar = Module._load;
Module._load = function (pedido) { if (/_firebase-admin$/.test(pedido)) return { admin: adminFalso, app: () => {} }; return carregar.apply(this, arguments); };
gravados["financeiro/_acesso"] = { admins: ["adm@x.com"] };
gravados["pushInscricoes/p1"] = { app: "central", uid: "u-ric", papel: "richard" };
gravados["pushInscricoes/p2"] = { app: "central", uid: "u-adm", papel: "administrativo" };
const PUSH = require(F("_push.js"));
PUSH.avisar = async (ad, filtro, aviso) => { enviados.push({ filtro, aviso }); return 1; };
const AM = require(F("_ajuda-motor.js"));
const ajuda = require(F("ajuda-treinador.js"));
const fundo = require(F("ajuda-treinador-background.js"));
const central = require(F("central.js"));
const chamar = async (fn, quem, corpo) => { const r = await fn.handler({ httpMethod: "POST", headers: { authorization: "Bearer " + quem }, body: JSON.stringify(corpo) }); return { st: r.statusCode, d: JSON.parse(r.body || "{}") }; };

(async () => {
  /* pergunta com a IA falsa */
  const quem = { uid: "u-ana", nome: "Ana", orgId: "team-yoda" };
  const agoraMs = Date.parse("2026-12-05T15:00:00Z");
  let visto = null;
  const ia = async (sis, msg) => { visto = { sis, msg }; return { usage: { input_tokens: 3000, output_tokens: 300 }, texto: JSON.stringify({ resposta: "Toque em Jogadores › Novo jogador.", guias: ["cadastrar-aluno"], problema: false }) }; };
  let r = await AM.perguntar({ db: fsFalso, agoraMs, ia }, quem, { pergunta: "como cadastro um aluno?", tela: "alunos", novidades: [{ t: "Ficha rápida", d: "nova", onde: "Jogadores" }] });
  assert(/Novo jogador/.test(r.resposta) && r.guias[0] === "cadastrar-aluno" && !r.semIA);
  assert(/Ficha rápida/.test(visto.sis) && /Tela aberta agora: alunos/.test(visto.msg), "a IA recebe os guias, as novidades e a tela");
  assert(gravados["ajudaConfig/gasto"].meses["2026-12"] > 0, "soma o gasto do mês");
  assert(Object.keys(gravados).some((k) => k.startsWith("ajudaPerguntas/")), "guarda a pergunta para o Richard ver");
  /* teto: com o mês no limite, responde pelos guias sem chamar a IA */
  gravados["ajudaConfig/gasto"] = { meses: { "2026-12": 10 } }; let chamou = false;
  r = await AM.perguntar({ db: fsFalso, agoraMs, ia: async () => { chamou = true; return {}; } }, quem, { pergunta: "como fechar a aula" });
  assert(!chamou && r.semIA && r.guias[0] === "fechar-aula" && /limite do mês/.test(r.resposta));
  /* sem chave */
  r = await AM.perguntar({ db: fsFalso, agoraMs, ia: null }, quem, { pergunta: "reposição" });
  assert(r.semIA && r.guias.length);
  /* limite do dia */
  gravados["ajudaUso/u-ana"] = { dia: "2026-12-05", perguntas: AM.LIMITE_DIA.perguntas, chamados: 0 };
  r = await AM.perguntar({ db: fsFalso, agoraMs, ia }, quem, { pergunta: "turma" });
  assert(r.semIA && /perguntas hoje/.test(r.resposta));
  gravados["ajudaConfig/gasto"] = { meses: {} };
  r = await AM.perguntar({ db: fsFalso, agoraMs: agoraMs + 86400000, ia }, quem, { pergunta: "turma nova" });
  assert(!r.semIA, "no dia seguinte volta");

  /* a function em segundo plano grava o resultado no iaJobs da academia */
  gravados["ajudaConfig/gasto"] = { meses: {} };
  let x = await fundo.handler({ httpMethod: "POST", headers: { authorization: "Bearer prof" }, body: JSON.stringify({ jobId: "job-1", pergunta: "como fechar aula" }) });
  assert.strictEqual(x.statusCode, 202);
  const job = gravados["orgs/team-yoda/iaJobs/job-1"];
  assert(job && job.status === "pronto" && JSON.parse(job.texto).resposta, JSON.stringify(job));
  x = await fundo.handler({ httpMethod: "POST", headers: { authorization: "Bearer solto" }, body: JSON.stringify({ jobId: "job-2", pergunta: "x" }) });
  assert.strictEqual(x.statusCode, 403, "conta sem academia não pergunta");

  /* chamados: o professor abre, só o Richard recebe o aviso */
  enviados.length = 0;
  let c = await chamar(ajuda, "solto", { acao: "chamadoCriar", texto: "erro" });
  assert.strictEqual(c.st, 403);
  c = await chamar(ajuda, "prof", { acao: "chamadoCriar", texto: "  " });
  assert.strictEqual(c.st, 400);
  c = await chamar(ajuda, "prof", { acao: "chamadoCriar", texto: "O aluno novo some ao reabrir", contexto: { tela: "alunos", erros: ["Error: quota"], nuvem: "mty:alunos:v2 não salvou" }, print: "data:image/jpeg;base64,QUJD" });
  assert.strictEqual(c.st, 200, JSON.stringify(c.d));
  const idc = c.d.chamado.id;
  assert.strictEqual(c.d.chamado.status, "aberto");
  assert.deepStrictEqual(enviados.map((e) => e.filtro), [{ app: "central", uid: "u-ric" }], "aviso só para o Richard");
  assert(/Ana/.test(enviados[0].aviso.titulo) && /some ao reabrir/.test(enviados[0].aviso.corpo));
  assert(gravados["ajudaChamadosPrint/" + idc].print, "o print fica à parte");
  assert(!("contexto" in c.d.chamado) && !("email" in c.d.chamado), "o professor não recebe os dados internos de volta");
  /* o Richard desligou o tipo: não recebe */
  gravados["centralAvisos/u-ric"] = { tipos: { chamados: false } }; enviados.length = 0;
  await chamar(ajuda, "prof", { acao: "chamadoCriar", texto: "segundo", automatico: true, contexto: { erros: ["TypeError"] } });
  assert.strictEqual(enviados.length, 0); delete gravados["centralAvisos/u-ric"];
  c = await chamar(ajuda, "prof", { acao: "meusChamados" });
  assert.strictEqual(c.d.chamados.length, 2);

  /* Central: o administrativo também vê (8/12/2026, "acesso total da central"); o Richard vê, abre o print e responde */
  let k = await chamar(central, "adm", { acao: "chamadosVer" });
  assert.strictEqual(k.st, 200, "o administrativo vê os chamados");
  k = await chamar(central, "dono", { acao: "chamadosVer" });
  assert.strictEqual(k.st, 200, JSON.stringify(k.d));
  assert.strictEqual(k.d.chamados.length, 2); assert.strictEqual(k.d.abertos, 2);
  const ch = k.d.chamados.find((y) => y.id === idc);
  assert(ch.contexto.nuvem && ch.nome === "Ana" && ch.temPrint && ch.novoParaRichard);
  assert(k.d.perguntas.length >= 1 && k.d.tetoUSD === 10);
  k = await chamar(central, "dono", { acao: "chamadoPrint", id: idc });
  assert(/^data:image\/jpeg/.test(k.d.print));
  enviados.length = 0;
  k = await chamar(central, "dono", { acao: "chamadoResponder", id: idc, texto: "Corrigido: atualize o app." });
  assert.strictEqual(k.st, 200); assert.strictEqual(k.d.chamado.status, "respondido");
  assert.deepStrictEqual(enviados.map((e) => e.filtro), [{ app: "treinador", uid: "u-ana" }], "o professor recebe a resposta");
  k = await chamar(central, "dono", { acao: "chamadoResponder", id: idc });
  assert.strictEqual(k.st, 400, "sem texto nem mudança");
  c = await chamar(ajuda, "prof", { acao: "meusChamados" });
  const meu = c.d.chamados.find((y) => y.id === idc);
  assert(meu.novaResposta && meu.respostas[0].por === "Richard");
  c = await chamar(ajuda, "prof", { acao: "chamadoVisto", id: idc });
  assert.strictEqual(c.d.chamado.novaResposta, false);
  enviados.length = 0;
  c = await chamar(ajuda, "prof", { acao: "chamadoComentar", id: idc, texto: "Ainda acontece." });
  assert.strictEqual(c.d.chamado.status, "aberto"); assert.strictEqual(enviados[0].filtro.uid, "u-ric");
  k = await chamar(central, "dono", { acao: "chamadoResponder", id: idc, status: "resolvido" });
  assert.strictEqual(k.d.chamado.status, "resolvido");
  /* outro professor não mexe no chamado da Ana */
  contas.bia = { email: "bia@x.com", uid: "u-bia", orgId: "team-yoda" };
  c = await chamar(ajuda, "bia", { acao: "chamadoComentar", id: idc, texto: "oi" });
  assert.strictEqual(c.st, 400);
  /* aviso novo na Central: tipo "chamados" só do Richard */
  const AV = require(F("_central-avisos.js"));
  assert(AV.tiposDoPapel("richard").includes("chamados") && !AV.tiposDoPapel("administrativo").includes("chamados") && AV.ativo("chamados"));
  console.log("check-ajuda-treinador: ok");
})().catch((e) => { console.error(e); process.exit(1); });
