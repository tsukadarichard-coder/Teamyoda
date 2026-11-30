/* Michi by Alvor (teamyoda.com.br/michi): regras de _michi.js e a function michi.js com Firebase e IA falsos.
   Rode: node autonomo/tests/check-michi.js */
const assert = require("assert"), path = require("path"), Module = require("module");
const FN = path.join(__dirname, "../../netlify/functions/");

/* ── Firestore e Auth falsos ── */
const banco = {};
function doc(c, id) {
  const k = c + "/" + id;
  return {
    id, get: async () => ({ exists: k in banco, id, data: () => banco[k] }),
    set: async (v, op) => { if (JSON.stringify(v).includes("undefined")) throw new Error("valor undefined"); banco[k] = op && op.merge ? Object.assign({}, banco[k] || {}, JSON.parse(JSON.stringify(v))) : JSON.parse(JSON.stringify(v)); },
    collection: (x) => col(k + "/" + x),
  };
}
function col(c) {
  return {
    doc: (id) => doc(c, id),
    get: async () => { const l = Object.keys(banco).filter((k) => k.startsWith(c + "/") && k.slice(c.length + 1).indexOf("/") < 0).map((k) => ({ id: k.slice(c.length + 1), data: () => banco[k] })); return { forEach: (fn) => l.forEach(fn), docs: l, size: l.length }; },
  };
}
const TOKENS = { "tk-richard": { uid: "u1", email: "tsukada.richard@gmail.com", email_verified: true }, "tk-outro": { uid: "u2", email: "outra@pessoa.com", email_verified: true } };
const adminFalso = { apps: [1], app: () => ({}), auth: () => ({ verifyIdToken: async (t) => { if (!TOKENS[t]) throw new Error("token"); return TOKENS[t]; } }), firestore: () => ({ collection: (c) => col(c) }) };
const carregar = Module._load;
Module._load = function (req, parent, isMain) { if (req === "firebase-admin") return adminFalso; return carregar.apply(this, arguments); };

delete process.env.MICHI_DONOS; delete process.env.FINANCEIRO_DONOS; delete process.env.MICHI_TETO_USD; delete process.env.ANTHROPIC_API_KEY;
const M = require(FN + "_michi.js");
const F = require(FN + "michi.js");

(async () => {
  let ok = 0; const t = (c, m) => { assert.ok(c, m); ok++; };
  /* regras puras */
  t(M.podeEntrar({ email: "Tsukada.Richard@gmail.com", email_verified: true }), "o Richard entra (padrão)");
  t(!M.podeEntrar({ email: "outra@pessoa.com" }), "outra conta não entra");
  t(M.podeEntrar({ email: "tsukada.richard@gmail.com", email_verified: false }), "e-mail sem confirmação entra (como no Financeiro)");
  process.env.MICHI_DONOS = "a@b.com, c@d.com"; t(M.podeEntrar({ email: "c@d.com" }) && !M.podeEntrar({ email: "tsukada.richard@gmail.com" }), "MICHI_DONOS manda na lista"); delete process.env.MICHI_DONOS;
  t(M.idValido("2026-11-29") && M.idValido("perfil") && M.idValido("retornos"), "ids aceitos");
  t(!M.idValido("2026-13-01") && !M.idValido("../x") && !M.idValido("orgs") && !M.idValido(""), "ids recusados");
  assert.throws(() => M.validarDoc("perfil", []), /inválido/); assert.throws(() => M.validarDoc("perfil", { t: "x".repeat(400000) }), /grande/); ok += 2;
  t(M.validarDoc("perfil", { a: 1, b: undefined }).b === undefined && !("b" in M.validarDoc("perfil", { a: 1, b: undefined })), "undefined some do documento");
  t(M.esforco("complex") === "medium" && M.esforco("quick") === "low" && M.esforco() === "low", "esforço por nível");
  t(M.teto() === 5, "teto padrão US$ 5"); process.env.MICHI_TETO_USD = "2"; t(M.teto() === 2, "teto configurável"); delete process.env.MICHI_TETO_USD;
  t(M.dentroDoTeto({ "2026-11": 4.99 }, "2026-11") && !M.dentroDoTeto({ "2026-11": 5 }, "2026-11") && M.dentroDoTeto({ "2026-10": 9 }, "2026-11"), "teto por mês");
  t(Math.abs(M.somarGasto({ "2026-11": 1 }, "2026-11", 0.25)["2026-11"] - 1.25) < 1e-9, "soma o gasto");
  t(Math.abs(M.custoUSD({ input_tokens: 1e6, output_tokens: 1e5 }) - (4 + 2)) < 1e-6, "custo pelo preço da Central");
  assert.throws(() => M.validarPrompt("  "), /vazio/); assert.throws(() => M.validarPrompt("x".repeat(60001)), /grande/); ok += 2;

  /* function */
  const ev = (tk, metodo, corpo) => ({ httpMethod: metodo, headers: tk ? { authorization: "Bearer " + tk } : {}, body: corpo ? JSON.stringify(corpo) : "" });
  const corpo = (r) => JSON.parse(r.body);
  let r = await F.handler(ev(null, "GET")); t(r.statusCode === 401, "sem login: 401");
  r = await F.handler(ev("tk-ruim", "GET")); t(r.statusCode === 401, "token inválido: 401");
  r = await F.handler(ev("tk-outro", "GET")); t(r.statusCode === 403 && /pessoal/.test(corpo(r).erro), "outra conta: 403");
  r = await F.handler(ev("tk-richard", "GET")); t(r.statusCode === 200 && Object.keys(corpo(r).docs).length === 0 && corpo(r).ia === false, "Richard abre o diário vazio, sem IA");
  r = await F.handler(ev("tk-richard", "POST", { acao: "gravar", id: "2026-11-29", valor: { energia: 4, texto: "Caminhei cedo." } })); t(r.statusCode === 200, "grava o dia");
  r = await F.handler(ev("tk-richard", "POST", { acao: "gravar", id: "perfil", valor: { sobre: "x", paz: { custo: "12000" } } })); t(r.statusCode === 200, "grava o perfil");
  r = await F.handler(ev("tk-richard", "POST", { acao: "gravar", id: "../orgs/team-yoda", valor: { a: 1 } })); t(r.statusCode === 400, "id fora da lista é recusado");
  t(banco["michi/u1/docs/2026-11-29"].energia === 4 && !Object.keys(banco).some((k) => k.startsWith("michi/u2")), "dados ficam só no uid do Richard");
  r = await F.handler(ev("tk-outro", "POST", { acao: "gravar", id: "perfil", valor: { a: 1 } })); t(r.statusCode === 403 && !banco["michi/u2/docs/perfil"], "outra conta não grava");
  r = await F.handler(ev("tk-richard", "GET")); t(corpo(r).docs["2026-11-29"].texto === "Caminhei cedo." && corpo(r).docs.perfil.paz.custo === "12000", "lê o que gravou");
  r = await F.handler(ev("tk-richard", "POST", { acao: "ia", prompt: "oi" })); t(r.statusCode === 503 && corpo(r).codigo === "sem_ia", "sem chave: IA indisponível");

  /* IA falsa pelo _tratar */
  let chamadas = [];
  const ia = async (p, nivel) => { chamadas.push(nivel); return { texto: '{"pergunta":"Teste?"}', usage: { input_tokens: 500000, output_tokens: 0 } }; };
  const agora = () => "2026-11-29T12:00:00.000Z";
  r = await F._tratar(ev("tk-richard", "POST", { acao: "ia", prompt: "escolha uma pergunta", nivel: "quick" }), { ia, agoraISO: agora });
  t(r.statusCode === 200 && corpo(r).texto.includes("Teste?") && chamadas[0] === "quick", "IA responde");
  t(Math.abs(banco["michi/u1"].gasto["2026-11"] - 2) < 1e-9, "gasto do mês somado (US$ 2)");
  await F._tratar(ev("tk-richard", "POST", { acao: "ia", prompt: "de novo" }), { ia, agoraISO: agora });
  await F._tratar(ev("tk-richard", "POST", { acao: "ia", prompt: "de novo" }), { ia, agoraISO: agora });
  r = await F._tratar(ev("tk-richard", "POST", { acao: "ia", prompt: "mais uma" }), { ia, agoraISO: agora });
  t(r.statusCode === 429 && corpo(r).codigo === "teto" && chamadas.length === 3, "no teto do mês a IA para (sem chamar)");
  r = await F._tratar(ev("tk-richard", "POST", { acao: "ia", prompt: "novo mês" }), { ia, agoraISO: () => "2026-12-01T12:00:00.000Z" });
  t(r.statusCode === 200, "no mês seguinte volta");
  r = await F._tratar(ev("tk-richard", "POST", { acao: "ia", prompt: "recusa" }), { ia: async () => ({ recusa: true, usage: { input_tokens: 10, output_tokens: 0 } }), agoraISO: () => "2026-12-02T12:00:00.000Z" });
  t(r.statusCode === 422 && corpo(r).codigo === "recusa", "recusa da IA vira aviso");
  const n = chamadas.length; let recusou = false;
  try { await F._tratar(ev("tk-outro", "POST", { acao: "ia", prompt: "x" }), { ia, agoraISO: agora }); } catch (e) { recusou = e.status === 403; }
  t(recusou && chamadas.length === n, "outra conta não usa a IA");
  r = await F.handler(ev("tk-richard", "DELETE")); t(r.statusCode === 405, "método errado");
  console.log("check-michi: " + ok + " verificações ok");
})().catch((e) => { console.error(e); process.exit(1); });
