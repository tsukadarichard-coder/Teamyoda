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
    collection: (x) => col(k + "/" + x), delete: async () => { delete banco[k]; },
  };
}
function col(c, filtros) {
  filtros = filtros || [];
  return {
    doc: (id) => doc(c, id), where: (campo, op, v) => col(c, filtros.concat([[campo, v]])),
    get: async () => { const l = Object.keys(banco).filter((k) => k.startsWith(c + "/") && k.slice(c.length + 1).indexOf("/") < 0).map((k) => ({ id: k.slice(c.length + 1), data: () => banco[k] })).filter((d) => filtros.every(([f, v]) => d.data()[f] === v)); return { forEach: (fn) => l.forEach(fn), docs: l, size: l.length }; },
  };
}
const TOKENS = { "tk-richard": { uid: "u1", email: "tsukada.richard@gmail.com", email_verified: true }, "tk-outro": { uid: "u2", email: "outra@pessoa.com", email_verified: true } };
const adminFalso = { apps: [1], app: () => ({}), auth: () => ({ verifyIdToken: async (t) => { if (!TOKENS[t]) throw new Error("token"); return TOKENS[t]; } }), firestore: () => ({ collection: (c) => col(c) }) };
const carregar = Module._load;
Module._load = function (req, parent, isMain) { if (req === "firebase-admin") return adminFalso; return carregar.apply(this, arguments); };

delete process.env.MICHI_DONOS; delete process.env.FINANCEIRO_DONOS; delete process.env.MICHI_TETO_USD; delete process.env.MICHI_TETO_TESTE_USD; delete process.env.ANTHROPIC_API_KEY;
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

  /* function (teste fechado: só a lista; o aberto é testado no fim) */
  banco["michiConfig/testadores"] = { aberto: false };
  const ev = (tk, metodo, corpo) => ({ httpMethod: metodo, headers: tk ? { authorization: "Bearer " + tk } : {}, body: corpo ? JSON.stringify(corpo) : "" });
  const corpo = (r) => JSON.parse(r.body);
  let r = await F.handler(ev(null, "GET")); t(r.statusCode === 401, "sem login: 401");
  r = await F.handler(ev("tk-ruim", "GET")); t(r.statusCode === 401, "token inválido: 401");
  r = await F.handler(ev("tk-outro", "GET")); t(r.statusCode === 403 && /fechado/.test(corpo(r).erro), "outra conta: 403");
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

  /* ── lembretes no celular ── */
  const AG = (data, hora, dow) => ({ data, hora, dow });
  t(M.naJanela("20:30", "20:30") && M.naJanela("20:59", "20:30") && !M.naJanela("21:00", "20:30") && !M.naJanela("20:29", "20:30"), "janela de 30 minutos");
  t(JSON.stringify(M.prefsAvisos({})) === JSON.stringify({ checkin: true, hora: "20:30", revisao: true, teste: true, manha: false, horaManha: "07:00", pausaJuntos: false }) && M.prefsAvisos({ avisos: { hora: "25:00", checkin: false } }).hora === "20:30" && M.prefsAvisos({ avisos: { checkin: false } }).checkin === false, "preferências com padrão e hora validada");
  t(M.agoraSP(Date.parse("2026-11-30T23:40:00Z")).hora === "20:40" && M.agoraSP(Date.parse("2026-11-30T23:40:00Z")).data === "2026-11-30", "hora de São Paulo");
  const dias3 = { "2026-11-27": { energia: 3 }, "2026-11-28": { energia: 4 }, "2026-11-29": { energia: 2 } };
  let dv = M.avisosDevidos({ perfil: {}, dias: dias3, agora: AG("2026-11-30", "20:31", 1) });
  t(dv.length === 1 && dv[0].chave === "checkin:2026-11-30" && /como você chega agora/.test(dv[0].aviso.corpo), "check-in do dia no horário");
  t(M.avisosDevidos({ perfil: {}, dias: Object.assign({ "2026-11-30": { energia: 4 } }, dias3), agora: AG("2026-11-30", "20:31", 1) }).length === 0, "dia já registrado: sem lembrete");
  t(M.avisosDevidos({ perfil: {}, dias: dias3, agora: AG("2026-11-30", "20:31", 1), enviados: { "checkin:2026-11-30": "x" } }).length === 0, "não repete o mesmo aviso");
  t(M.avisosDevidos({ perfil: { avisos: { checkin: false } }, dias: dias3, agora: AG("2026-11-30", "20:31", 1) }).length === 0, "check-in desligado");
  t(M.avisosDevidos({ perfil: { avisos: { hora: "07:00" } }, dias: {}, agora: AG("2026-11-30", "07:10", 1) })[0].aviso.corpo.includes("começar"), "sem registros: convite para começar, na hora escolhida");
  dv = M.avisosDevidos({ perfil: {}, dias: Object.assign({ "2026-11-29": { energia: 3 } }, dias3), rev: { lista: [{ em: "2026-11-22" }] }, agora: AG("2026-11-29", "18:05", 0) });
  t(dv.some((x) => x.chave === "revisao:2026-11-29" && x.aviso.url === "/#diario"), "revisão no domingo às 18h");
  t(!M.avisosDevidos({ perfil: {}, dias: dias3, rev: { lista: [{ em: "2026-11-27" }] }, agora: AG("2026-11-29", "18:05", 0) }).some((x) => /revisao/.test(x.chave)), "revisão recente: sem aviso");
  t(!M.avisosDevidos({ perfil: {}, dias: { "2026-11-28": { energia: 3 } }, agora: AG("2026-11-29", "18:05", 0) }).some((x) => /revisao/.test(x.chave)), "menos de 3 registros: sem revisão");
  const ex = { ativo: { texto: "Conversar com alguém", desde: "2026-11-28", woop: { passo: "Quinta, 12h, mandar mensagem" }, rodadas: [] } };
  dv = M.avisosDevidos({ perfil: {}, dias: dias3, exp: ex, agora: AG("2026-11-30", "12:40", 1) });
  t(dv.length === 1 && dv[0].chave === "teste-passo:2026-11-28" && dv[0].aviso.corpo.includes("Quinta, 12h"), "próximo passo do teste no 2º dia");
  t(M.avisosDevidos({ perfil: {}, dias: dias3, exp: ex, agora: AG("2026-12-05", "12:40", 6) }).some((x) => x.chave === "teste-como:2026-11-28"), "como foi o teste a partir do 7º dia");
  t(!M.avisosDevidos({ perfil: {}, dias: dias3, exp: { ativo: Object.assign({}, ex.ativo, { rodadas: [{ em: "2026-12-01", nota: 4 }] }) }, agora: AG("2026-12-05", "12:40", 6) }).some((x) => /teste-como/.test(x.chave)), "teste já registrado: sem cobrança");
  t(M.avisosDevidos({ perfil: { avisos: { teste: false } }, dias: dias3, exp: ex, agora: AG("2026-11-30", "12:40", 1) }).length === 0, "teste desligado");
  const env = M.marcarEnviados({}, Array.from({ length: 70 }, (_, i) => "k" + i), "2026-11-30T00:00:00Z"); t(Object.keys(env).length === 60, "guarda só 60 avisos enviados");
  t(M.inscricaoValida({ endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) } }) && !M.inscricaoValida({ endpoint: "https://evil.example.com/x", keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) } }), "só serviços de push conhecidos");

  /* ações de lembrete na function (push falso) */
  const PUSH = require(FN + "_push.js"); const enviadosPush = [];
  PUSH.chavePublica = async () => "CHAVE-PUBLICA"; PUSH.avisar = async (adm, filtro, aviso) => { enviadosPush.push({ filtro, aviso }); return { enviados: 1 }; };
  const insc = { endpoint: "https://fcm.googleapis.com/fcm/send/xyz", keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) } };
  r = await F.handler(ev("tk-richard", "POST", { acao: "avisosChave" })); t(corpo(r).chave === "CHAVE-PUBLICA", "chave pública para o aparelho");
  r = await F.handler(ev("tk-richard", "POST", { acao: "avisosInscrever", inscricao: insc })); t(r.statusCode === 200, "inscreve o aparelho");
  const idI = PUSH.idDaInscricao(insc.endpoint); t(banco["pushInscricoes/" + idI].app === "michi" && banco["pushInscricoes/" + idI].uid === "u1", "inscrição gravada como app michi do Richard");
  r = await F.handler(ev("tk-richard", "POST", { acao: "avisosInscrever", inscricao: { endpoint: "https://evil.example.com/x", keys: insc.keys } })); t(r.statusCode === 400, "endereço estranho recusado");
  r = await F.handler(ev("tk-richard", "POST", { acao: "avisosEstado", endpoint: insc.endpoint })); t(corpo(r).inscrito === true, "estado: inscrito");
  r = await F.handler(ev("tk-outro", "POST", { acao: "avisosInscrever", inscricao: insc })); t(r.statusCode === 403, "outra conta não se inscreve");
  r = await F.handler(ev("tk-richard", "POST", { acao: "avisosTeste" })); t(corpo(r).enviados === 1 && enviadosPush[0].filtro.app === "michi" && enviadosPush[0].filtro.uid === "u1", "aviso de teste vai só para os aparelhos dele");

  /* agendador */
  const AV = require(FN + "michi-avisos.js"); const saidas = [];
  banco["michi/u1/docs/2026-11-28"] = { energia: 3 }; banco["michi/u1/docs/perfil"] = { avisos: { hora: "21:00" } };
  let rr = await AV._rodar({ db: adminFalso.firestore(), agoraMs: Date.parse("2026-12-01T00:10:00Z"), avisar: async (uid, aviso) => saidas.push({ uid, aviso }) });
  t(rr.pessoas === 1 && saidas.length === 1 && saidas[0].uid === "u1" && saidas[0].aviso.tag === "michi-checkin", "agendador manda o check-in às 21h10 (21h escolhido)");
  rr = await AV._rodar({ db: adminFalso.firestore(), agoraMs: Date.parse("2026-12-01T00:20:00Z"), avisar: async (uid, aviso) => saidas.push({ uid, aviso }) });
  t(saidas.length === 1 && banco["michi/u1"].avisosEnviados["checkin:2026-11-30"], "na rodada seguinte não repete");
  r = await F.handler(ev("tk-richard", "POST", { acao: "avisosCancelar", endpoint: insc.endpoint })); t(r.statusCode === 200 && !banco["pushInscricoes/" + idI], "desativar apaga a inscrição");
  rr = await AV._rodar({ db: adminFalso.firestore(), agoraMs: Date.parse("2026-12-02T00:10:00Z"), avisar: async (uid, aviso) => saidas.push({ uid, aviso }) });
  t(rr.pessoas === 0 && saidas.length === 1, "sem aparelho inscrito, nada sai");
  /* teste fechado: o Richard libera e-mails */
  t(M.podeEntrar({ email: "x@y.com" }, [{ email: "x@y.com" }]) && !M.podeEntrar({ email: "z@y.com" }, [{ email: "x@y.com" }]), "lista de teste libera só quem está nela");
  t(M.teto(false) === 2 && M.teto(true) === 5, "teto da pessoa do teste US$ 2");
  assert.throws(() => M.adicionarTestador([], "sem-arroba", "", "x"), /incompleto/); assert.throws(() => M.adicionarTestador([], "tsukada.richard@gmail.com", "", "x"), /dono/); ok += 2;
  t(M.adicionarTestador([{ email: "a@b.com", nome: "A" }], "A@B.com ", "Ana", "x").length === 1, "e-mail repetido não duplica");
  const cheia = Array.from({ length: 30 }, (_, i) => ({ email: "p" + i + "@x.com" })); assert.throws(() => M.adicionarTestador(cheia, "n@x.com", "", "x"), /máximo/); ok++;
  const criados = []; const authFalso = { getUserByEmail: async (e) => { if (e === "ja@tem.com") return { uid: "ja" }; const x = new Error("n"); x.code = "auth/user-not-found"; throw x; }, createUser: async (u) => { criados.push(u); return { uid: "novo" }; } };
  r = await F._tratar(ev("tk-outro", "POST", { acao: "testadorAdicionar", email: "outra@pessoa.com" }), { ia: null, auth: authFalso }).catch((e) => ({ statusCode: e.status }));
  t(r.statusCode === 403 && !(banco["michiConfig/testadores"].lista || []).length, "quem não é dono não libera ninguém");
  r = await F._tratar(ev("tk-richard", "POST", { acao: "testadorAdicionar", email: "Outra@Pessoa.com", nome: "Outra" }), { ia: null, auth: authFalso });
  t(r.statusCode === 200 && corpo(r).criada && criados[0].email === "outra@pessoa.com" && criados[0].password.length > 20, "liberar cria a conta (sem senha conhecida)");
  r = await F._tratar(ev("tk-richard", "POST", { acao: "testadorAdicionar", email: "ja@tem.com" }), { ia: null, auth: authFalso });
  t(corpo(r).criada === false && criados.length === 1 && corpo(r).lista.length === 2, "conta que já existe não é recriada");
  r = await F.handler(ev("tk-outro", "GET")); t(r.statusCode === 200 && corpo(r).dono === false && corpo(r).teto === 2 && corpo(r).consentiu === false, "a pessoa liberada entra (sem ser dona)");
  r = await F.handler(ev("tk-outro", "POST", { acao: "testadoresVer" })); t(r.statusCode === 403, "a pessoa do teste não vê a lista");
  r = await F.handler(ev("tk-outro", "POST", { acao: "consentir" })); t(r.statusCode === 400, "aceite sem os 18 anos é recusado");
  r = await F.handler(ev("tk-outro", "POST", { acao: "consentir", maior: true })); t(r.statusCode === 200 && corpo(await F.handler(ev("tk-outro", "GET"))).consentiu, "aceite guardado");
  await F.handler(ev("tk-outro", "POST", { acao: "gravar", id: "2026-11-30", valor: { energia: 3 } }));
  t(banco["michi/u2/docs/2026-11-30"] && !banco["michi/u1/docs/2026-11-30"], "cada pessoa grava só no seu espaço");
  r = await F.handler(ev("tk-richard", "GET")); t(!corpo(r).docs["2026-11-30"], "o Richard não vê os registros da pessoa pelo app");
  r = await F.handler(ev("tk-outro", "POST", { acao: "apagarTudo" })); t(corpo(r).apagados === 1 && !banco["michi/u2/docs/2026-11-30"] && banco["michi/u1/docs/2026-11-29"], "apagar tudo apaga só os da própria conta");
  r = await F.handler(ev("tk-richard", "POST", { acao: "testadorRemover", email: "outra@pessoa.com" })); t(corpo(r).lista.length === 1, "tirar da lista");
  r = await F.handler(ev("tk-outro", "GET")); t(r.statusCode === 403, "quem saiu da lista não entra mais");
  /* teste aberto: qualquer conta própria entra; teto somado das pessoas do teste */
  t(M.abertoDe({}) && M.abertoDe(undefined) && !M.abertoDe({ aberto: false }), "sem marcação, o teste fica aberto");
  t(M.podeEntrar({ email: "qualquer@x.com" }, [], true) && !M.podeEntrar({}, [], true), "aberto: qualquer conta com e-mail");
  r = await F.handler(ev("tk-outro", "POST", { acao: "abertoSalvar", aberto: true })); t(r.statusCode === 403, "só o dono abre o teste");
  r = await F.handler(ev("tk-richard", "POST", { acao: "abertoSalvar", aberto: true })); t(corpo(r).aberto === true, "dono abre o teste");
  r = await F.handler(ev("tk-outro", "GET")); t(r.statusCode === 200 && corpo(r).aberto === undefined, "com o teste aberto, conta própria entra (sem ver a configuração)");
  r = await F.handler(ev("tk-richard", "GET")); t(corpo(r).aberto === true && corpo(r).tetoGeral === 30 && "gastoGeral" in corpo(r), "dono vê se está aberto e o gasto de todos");
  banco["michiConfig/gasto"] = { "2026-11": 30 };
  let chamou = false; r = await F._tratar(ev("tk-outro", "POST", { acao: "ia", prompt: "x" }), { ia: async () => { chamou = true; return { texto: "", usage: {} }; }, agoraISO: () => "2026-11-30T12:00:00.000Z" });
  t(r.statusCode === 429 && !chamou, "no teto somado do teste a IA para para quem não é dono");
  r = await F._tratar(ev("tk-richard", "POST", { acao: "ia", prompt: "x" }), { ia: async () => ({ texto: "ok", usage: { input_tokens: 1, output_tokens: 1 } }), agoraISO: () => "2026-11-30T12:00:00.000Z".replace("2026-11", "2027-03") });
  t(r.statusCode === 200 && banco["michiConfig/gasto"]["2026-11"] === 30 && !banco["michiConfig/gasto"]["2027-03"], "o dono não conta no teto do teste");
  delete banco["michiConfig/gasto"];
  r = await F._tratar(ev("tk-outro", "POST", { acao: "ia", prompt: "x" }), { ia: async () => ({ texto: "ok", usage: { input_tokens: 1e5, output_tokens: 0 } }), agoraISO: () => "2026-11-30T12:00:00.000Z" });
  t(r.statusCode === 200 && Math.abs(banco["michiConfig/gasto"]["2026-11"] - 0.4) < 1e-9, "gasto da pessoa do teste soma no total");
  await F.handler(ev("tk-richard", "POST", { acao: "abertoSalvar", aberto: false }));
  r = await F.handler(ev("tk-outro", "GET")); t(r.statusCode === 403, "fechado de novo: só a lista entra");
  /* Bom dia do Michi */
  t(!M.prefsAvisos({}).manha && M.prefsAvisos({}).horaManha === "07:00", "bom dia começa desligado, às 7h");
  const perfilM = { avisos: { manha: true, horaManha: "06:30", checkin: false, revisao: false, teste: false }, voltas: [{ n: 1, leva: "Ensinar me dá energia." }], foco: "Continuar descobrindo" };
  const agM = (h) => ({ data: "2026-12-01", hora: h, dow: 2 });
  let av = M.avisosDevidos({ perfil: perfilM, dias: {}, exp: { ativo: { texto: "Almoçar com calma", woop: { passo: "Bloquear 40 min na agenda" } } }, rev: {}, agora: agM("06:35") });
  t(av.length === 1 && av[0].chave === "manha:2026-12-01" && av[0].aviso.url === "/#manha" && av[0].aviso.titulo === "Bom dia", "bom dia sai no horário escolhido e abre a tela de manhã");
  t(!M.avisosDevidos({ perfil: perfilM, dias: {}, exp: {}, rev: {}, agora: agM("07:10") }).length, "fora da janela não sai");
  t(!M.avisosDevidos({ perfil: perfilM, dias: {}, exp: {}, rev: {}, agora: agM("06:35"), enviados: { "manha:2026-12-01": "x" } }).length, "sai uma vez só por dia");
  const its = M.itensManha(perfilM, { ativo: { texto: "Almoçar com calma", woop: { passo: "Bloquear 40 min" } } });
  t(its[0].includes("Ensinar me dá energia") && its[1].includes("Bloquear 40 min") && its.some((x) => /água/.test(x)), "a frase vem do que a pessoa escreveu");
  t(M.mensagemManha({}, {}, "2026-12-01") !== M.mensagemManha({}, {}, "2026-12-02"), "a frase muda de um dia para o outro");
  /* contadores anônimos */
  delete banco["michiConfig/metricas"];
  r = await F._tratar({ httpMethod: "POST", headers: {}, body: JSON.stringify({ acao: "visita" }) }, { ia: null, agoraISO: () => "2026-12-03T10:00:00.000Z" });
  t(r.statusCode === 200 && banco["michiConfig/metricas"].total.visita === 1 && banco["michiConfig/metricas"].dias["2026-12-03"].visita === 1, "visita conta sem login");
  r = await F._tratar({ httpMethod: "POST", headers: {}, body: JSON.stringify({ acao: "semConta", chave: "semConta1" }) }, { ia: null, agoraISO: () => "2026-12-09T10:00:00.000Z" });
  t(r.statusCode === 200 && banco["michiConfig/metricas"].total.semConta1 === 1, "uso sem conta conta sem login");
  r = await F._tratar({ httpMethod: "POST", headers: {}, body: JSON.stringify({ acao: "semConta", chave: "contas" }) }, { ia: null, agoraISO: () => "2026-12-09T10:00:00.000Z" });
  t(r.statusCode === 400 && !banco["michiConfig/metricas"].total.contas, "sem login só os contadores de uso sem conta");
  r = await F.handler({ httpMethod: "POST", headers: {}, body: JSON.stringify({ acao: "gravar", id: "perfil", valor: {} }) }); t(r.statusCode === 401, "fora a visita, tudo continua pedindo login");
  await F.handler(ev("tk-richard", "POST", { acao: "abertoSalvar", aberto: true }));
  Object.keys(banco).filter((k) => k.startsWith("michi/u2")).forEach((k) => delete banco[k]);
  await F.handler(ev("tk-outro", "POST", { acao: "consentir", maior: true })); await F.handler(ev("tk-outro", "POST", { acao: "consentir", maior: true }));
  t(banco["michiConfig/metricas"].total.contas === 1, "conta aceita conta uma vez só");
  await F.handler(ev("tk-outro", "POST", { acao: "gravar", id: "2026-12-01", valor: { energia: 3 } }));
  await F.handler(ev("tk-outro", "POST", { acao: "gravar", id: "2026-12-01", valor: { energia: 4 } }));
  await F.handler(ev("tk-outro", "POST", { acao: "gravar", id: "2026-12-02", valor: { energia: 4 } }));
  const mt = banco["michiConfig/metricas"].total;
  t(mt.registros1 === 1 && mt.registros2 === 1 && !mt.registros3, "registros contam por pessoa (editar o mesmo dia não conta de novo)");
  t(!JSON.stringify(banco["michiConfig/metricas"]).includes("outra@") && !JSON.stringify(banco["michiConfig/metricas"]).includes("u2"), "contadores sem e-mail nem identificação");
  const antes = JSON.stringify(banco["michiConfig/metricas"].total); await F.handler(ev("tk-richard", "POST", { acao: "gravar", id: "2026-12-09", valor: { energia: 4 } }));
  t(JSON.stringify(banco["michiConfig/metricas"].total) === antes, "o dono não entra nos contadores");
  r = await F.handler(ev("tk-richard", "GET")); t(corpo(r).metricas && corpo(r).metricas.visita === 1, "o dono vê os contadores");
  r = await F.handler(ev("tk-outro", "GET")); t(!("metricas" in corpo(r)), "quem testa não vê os contadores");
  /* voltou no dia seguinte (12/12/2026) */
  t(M.voltasDoDia(["2026-12-01"], "2026-12-02").join() === "voltouDia,voltou1", "voltou no dia seguinte ao 1º registro: as duas contagens");
  t(M.voltasDoDia(["2026-11-28", "2026-12-01"], "2026-12-02").join() === "voltouDia" && !M.voltasDoDia(["2026-11-30"], "2026-12-02").length && M.voltasDoDia(["2026-11-30"], "2026-12-01").join() === "voltouDia,voltou1", "voltouDia só com a véspera; voltou1 só depois do 1º registro (virada de mês)");
  t(mt.voltou1 === 1 && mt.voltouDia === 1, "a function conta a volta no dia seguinte de quem testa");
  r = await F._tratar({ httpMethod: "POST", headers: {}, body: JSON.stringify({ acao: "semConta", chave: "semContaVoltouDia" }) }, { ia: null, agoraISO: () => "2026-12-10T10:00:00.000Z" });
  t(r.statusCode === 200 && banco["michiConfig/metricas"].total.semContaVoltouDia === 1, "voltar no dia seguinte sem conta também conta");
  /* endereço dos números, só de leitura, com chave (12/12/2026) */
  const numeros = (chave) => F._tratar({ httpMethod: "GET", queryStringParameters: { numeros: "1" }, headers: chave ? { authorization: "Bearer " + chave } : {}, body: "" }, { ia: null, agoraISO: () => "2026-12-12T13:00:00.000Z" });
  delete banco["michiConfig/numerosChave"];
  r = await numeros("x".repeat(43)); t(r.statusCode === 401, "números: sem chave criada, ninguém lê");
  r = await F.handler(ev("tk-outro", "POST", { acao: "numerosChave" })); t(r.statusCode === 403, "só o dono vê a chave");
  r = await F.handler(ev("tk-richard", "POST", { acao: "numerosChave" })); const ch1 = corpo(r).chave;
  t(M.CHAVE_NUMEROS.test(ch1) && (await F.handler(ev("tk-richard", "POST", { acao: "numerosChave" }))).body.includes(ch1), "a chave nasce no servidor e fica a mesma");
  r = await numeros(ch1); const nb = corpo(r);
  t(r.statusCode === 200 && nb.total.visita === 1 && nb.total.voltou1 === 1 && nb.dias["2026-12-03"].visita === 1 && r.headers["cache-control"] === "no-store", "números: totais e dias com a chave certa");
  t(!/outra@|"u2"|texto|energia|email/.test(r.body), "números: nada de pessoa nem de registro");
  r = await numeros(ch1.slice(0, -1) + (ch1.slice(-1) === "A" ? "B" : "A")); t(r.statusCode === 401, "números: chave errada, 401");
  r = await F.handler(ev("tk-richard", "POST", { acao: "numerosTrocar" })); const ch2 = corpo(r).chave;
  t(ch2 !== ch1 && (await numeros(ch1)).statusCode === 401 && (await numeros(ch2)).statusCode === 200, "trocar a chave corta a antiga na hora");
  banco["michiConfig/metricas"].dias["2026-09-01"] = { visita: 5 };
  t(!("2026-09-01" in corpo(await numeros(ch2)).dias), "números: só os últimos 60 dias");
  /* lembrete sem conta (12/12/2026) */
  const SUB = { endpoint: "https://fcm.googleapis.com/fcm/send/abc123", keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) } };
  const anonP = (c) => F._tratar({ httpMethod: "POST", headers: {}, body: JSON.stringify(c) }, { ia: null, agoraISO: () => "2026-12-12T13:00:00.000Z" });
  r = await anonP({ acao: "lembreteInscrever", inscricao: SUB, hora: "25:00" }); t(r.statusCode === 400, "lembrete: horário inválido é recusado");
  r = await anonP({ acao: "lembreteInscrever", inscricao: SUB, hora: "21:00" });
  const idA = Object.keys(banco).find((k) => k.startsWith("pushInscricoes/") && banco[k].app === "michi-anon");
  t(r.statusCode === 200 && idA && banco[idA].hora === "21:00" && !("uid" in banco[idA]), "lembrete sem conta: inscrição anônima, sem login");
  t(corpo(await anonP({ acao: "lembreteEstado", endpoint: SUB.endpoint })).inscrito === true, "lembrete: estado do aparelho");
  await anonP({ acao: "lembreteHora", endpoint: SUB.endpoint, hora: "08:00" }); t(banco[idA].hora === "08:00", "lembrete: muda o horário");
  const agA = (h, d) => ({ data: d || "2026-12-13", hora: h, dow: 0 });
  t(M.lembreteDevido(banco[idA], agA("08:10")).tag === "michi-lembrete" && !M.lembreteDevido(banco[idA], agA("07:50")) && !M.lembreteDevido(banco[idA], agA("08:40")), "lembrete: só na janela do horário");
  await anonP({ acao: "lembreteFeito", endpoint: SUB.endpoint, data: "2026-12-13" }); t(!M.lembreteDevido(banco[idA], agA("08:10")), "lembrete: não sai no dia já registrado");
  t(!/percebeu/.test(JSON.stringify(M.lembreteDevido(banco[idA], agA("08:10", "2026-12-14")))), "a frase não passa pelo servidor");
  const AV2 = require(FN + "michi-avisos.js"), anonSaidas = [];
  const rodaA = (iso, st) => AV2._rodar({ db: adminFalso.firestore(), agoraMs: Date.parse(iso), avisar: async () => {}, enviarAnon: async (insc, aviso) => { anonSaidas.push(aviso); return { status: st || 201 }; } });
  let ra = await rodaA("2026-12-14T11:10:00Z"); /* 08:10 em São Paulo */
  t(ra.semConta === 1 && anonSaidas[0].url === "/#hoje" && banco[idA].ultimoEnvio === "2026-12-14", "o agendador manda o lembrete sem conta");
  ra = await rodaA("2026-12-14T11:20:00Z"); t(ra.semConta === 0, "um lembrete por dia");
  ra = await rodaA("2026-12-15T11:10:00Z", 410); t(!banco[idA], "aparelho que saiu (410) some da lista");
  await anonP({ acao: "lembreteInscrever", inscricao: SUB, hora: "21:00" }); r = await anonP({ acao: "lembreteCancelar", endpoint: SUB.endpoint });
  t(r.statusCode === 200 && !Object.keys(banco).some((k) => k.startsWith("pushInscricoes/") && banco[k].app === "michi-anon"), "lembrete: desligar apaga a inscrição");
  const P2 = require(FN + "_push.js"), EC = "https://fcm.googleapis.com/fcm/send/conta1", idC = "pushInscricoes/" + P2.idDaInscricao(EC);
  banco[idC] = { app: "michi", uid: "u1", endpoint: EC, keys: SUB.keys };
  await anonP({ acao: "lembreteInscrever", inscricao: Object.assign({}, SUB, { endpoint: EC }), hora: "08:00" });
  t(banco[idC].app === "michi" && banco[idC].uid === "u1" && !banco[idC].hora, "o lembrete sem conta não mexe na inscrição de quem tem conta");
  /* com conta: o aviso do check-in cita a frase de ontem */
  const avC = M.avisosDevidos({ perfil: { avisos: { checkin: true, hora: "20:30" } }, dias: { "2026-12-12": { energia: 4, texto: "O café com a minha irmã me deixou leve, foi bom demais conversar sem pressa nenhuma hoje." } }, exp: {}, rev: {}, agora: { data: "2026-12-13", hora: "20:35", dow: 0 }, enviados: {} });
  t(avC.length === 1 && /^Ontem você percebeu: “O café com a minha irmã/.test(avC[0].aviso.corpo) && avC[0].aviso.corpo.length < 110, "com conta: o lembrete cita a frase de ontem");
  /* plataforma de presença (michi-site/presenca.js): teste, práticas guiadas e trilhas */
  require(path.join(__dirname, "../../michi-site/presenca.js")); const MP = globalThis.MichiPresenca;
  t(MP.PERGUNTAS.length === 20 && "ABCDE".split("").every((b) => MP.PERGUNTAS.filter((q) => q.bloco === b).length === 4), "teste: 20 frases, 4 por bloco");
  t(MP.PERGUNTAS[0].bloco === "A" && MP.PERGUNTAS[1].bloco === "B" && MP.PERGUNTAS[5].bloco === "A", "as frases se alternam entre os blocos");
  const resp = MP.PERGUNTAS.map((q) => (q.bloco === "D" ? 3 : q.bloco === "A" ? 2 : 0)), pt = MP.pontuar(resp);
  t(pt.D === 12 && pt.A === 8 && pt.B === 0, "pontuação de 0 a 12 por bloco");
  let L = MP.leitura(pt); t(L.dominante === "D" && !L.empate.length && !L.todosBaixos && MP.nivel(12) === "forte" && MP.nivel(6) === "atencao" && MP.nivel(4) === "baixo", "leitura: padrão dominante e níveis 0–4, 5–8, 9–12");
  L = MP.leitura({ A: 9, B: 9, C: 2, D: 1, E: 0 }); t(L.empate.join() === "A,B", "empate aparece");
  t(MP.leitura({ A: 2, B: 3, C: 1, D: 0, E: 4 }).todosBaixos && MP.leitura({ A: 9, B: 10, C: 11, D: 12, E: 9 }).todosAltos, "tudo baixo e tudo alto");
  t(!MP.resultadoCompleto(resp.slice(0, 19)) && MP.resultadoCompleto(resp), "o resultado só sai com as 20 respostas");
  t(MP.ESTADOS.every((e) => MP.pratica(e.principal) && e.outras.every((id) => MP.pratica(id)) && MP.pratica(e.rotina)), "cada estado tem a prática principal, as outras e a rotina");
  t(MP.PRATICAS.every((p) => MP.montarRoteiro(p).length && MP.montarRoteiro(p).every((x) => x.t && x.s > 0)), "toda prática tem roteiro com tempo");
  t(MP.PRATICAS.every((p) => MP.montarRoteiro(p).every((x) => !x.ciclo || (x.cl !== "segura" && x.cl !== "vazio") || x.s <= 4)), "respiração suave: nenhuma retenção passa de 4 segundos");
  t(MP.minutos(MP.pratica("aperta")) === 3 && MP.pratica("aperta").fim === "aperta", "o Quando aperta tem 3 minutos e a pergunta própria do fim");
  const longo = MP.montarRoteiro(MP.pratica("p46")); t(longo[1].falar !== false && longo[longo.length - 2].falar === false, "num ciclo longo a voz fala só no começo");
  t(MP.TRILHAS.presenca7.dias.length === 7 && MP.TRILHAS.trabalho21.dias.length === 21 && Object.values(MP.TRILHAS).every((tr) => tr.dias.every((x) => !x[4] || MP.pratica(x[4]))), "trilhas de 7 e 21 dias, com práticas que existem");
  t(MP.pontosRadar({ A: 12, B: 0, C: 0, D: 0, E: 0 }, 100, 100, 50)[0].join() === "100,50", "radar: 12 vai até a borda");
  console.log("check-michi: " + ok + " verificações ok");
})().catch((e) => { console.error(e); process.exit(1); });
