/* Percebi (michi-site/percebi.js + ações novas da function michi.js): semana em luz, padrão do mês, palavra do dia,
   mês percebido, jeito de perceber, links que levam o conteúdo, Pausa juntos (mesmo horário no app e no servidor),
   desafios percebendo, corrente, dupla de percepção. Firebase e push falsos.
   Rode: node autonomo/tests/check-percebi.js */
const assert = require("assert"), path = require("path"), Module = require("module");
const FN = path.join(__dirname, "../../netlify/functions/");

/* ── Firestore e Auth falsos (como no check-michi.js) ── */
const banco = {};
function doc(c, id) {
  const k = c + "/" + id;
  return {
    id, get: async () => ({ exists: k in banco, id, data: () => banco[k] }),
    set: async (v, op) => {
      const novo = JSON.parse(JSON.stringify(v));
      if (op && op.merge) { const a = banco[k] || {}; Object.keys(novo).forEach((x) => { a[x] = novo[x] && typeof novo[x] === "object" && !Array.isArray(novo[x]) && a[x] && typeof a[x] === "object" ? Object.assign({}, a[x], novo[x]) : novo[x]; }); banco[k] = a; }
      else banco[k] = novo;
    },
    collection: (x) => col(k + "/" + x), delete: async () => { delete banco[k]; },
  };
}
function col(c) {
  return {
    doc: (id) => doc(c, id), where: () => col(c),
    get: async () => { const l = Object.keys(banco).filter((k) => k.startsWith(c + "/") && k.slice(c.length + 1).indexOf("/") < 0).map((k) => ({ id: k.slice(c.length + 1), data: () => banco[k] })); return { docs: l, size: l.length, empty: !l.length, forEach: (f) => l.forEach(f) }; },
  };
}
const TOKENS = { "tk-ana": { uid: "ua", email: "ana@teste.com", email_verified: true }, "tk-bia": { uid: "ub", email: "bia@teste.com", email_verified: true }, "tk-caio": { uid: "uc", email: "caio@teste.com", email_verified: true } };
const adminFalso = { apps: [1], app: () => ({}), auth: () => ({ verifyIdToken: async (t) => { if (!TOKENS[t]) throw new Error("token"); return TOKENS[t]; } }), firestore: () => ({ collection: (c) => col(c) }) };
const carregar = Module._load;
Module._load = function (req) { if (req === "firebase-admin") return adminFalso; return carregar.apply(this, arguments); };
delete process.env.MICHI_DONOS; delete process.env.FINANCEIRO_DONOS; delete process.env.ANTHROPIC_API_KEY;

require("../../michi-site/percebi.js");
const PC = globalThis.Percebi;
const M = require(FN + "_michi.js");
const F = require(FN + "michi.js");
const PUSH = require(FN + "_push.js"); const enviados = [];
PUSH.avisar = async (adm, filtro, aviso) => { enviados.push({ filtro, aviso }); return { enviados: 1 }; };

(async () => {
  let ok = 0; const t = (c, m) => { assert.ok(c, m); ok++; };

  /* semana em luz */
  const dias = { "2026-12-07": { energia: 4, texto: "Caminhei no parque com a família." }, "2026-12-08": { energia: 2, texto: "Reunião longa no trabalho." } };
  const s = PC.semanaEmLuz(dias, "2026-12-08");
  t(s.length === 7 && s[0].k === "2026-12-07" && s[6].k === "2026-12-13" && s[0].e === 4 && s[2].futuro && !s[1].futuro, "semana de segunda a domingo, futuro marcado");
  const tx = PC.textoSemana(dias, "2026-12-08", "https://x");
  t(/Minha semana em luz/.test(tx) && /2 dias percebidos/.test(tx) && /◽/.test(tx) && tx.endsWith("https://x"), "texto da semana com número real");

  /* palavra do dia: dos registros só com 2+ vezes em dias bons; senão, dita como palavra do dia */
  const bons = { "2026-12-01": { energia: 5, texto: "Caminhada na praia" }, "2026-12-03": { energia: 4, texto: "Outra caminhada cedo" }, "2026-12-04": { energia: 1, texto: "Prazo apertado" } };
  const pd = PC.palavraDoDia(bons, "2026-12-08");
  t(pd.dosRegistros && pd.n === 2 && /caminhada/.test(pd.palavra), "palavra que volta nos dias bons");
  const pd2 = PC.palavraDoDia({}, "2026-12-08");
  t(!pd2.dosRegistros && /palavra de hoje/i.test(pd2.texto), "sem registros: não finge que veio dos registros");

  /* padrão do mês */
  const mes = {};
  ["01", "02", "03", "04"].forEach((d, i) => { mes["2026-12-" + d] = { energia: 3 + (i % 2), texto: i < 3 ? "Dia de trabalho com a equipe" + (i < 2 ? " e meu filho" : "") : "Fui à praia" }; });
  const pa = PC.padraoDoMes(mes, "2026-12");
  t(pa && pa.tema === "trabalho" && pa.n === 3 && /3 percepções falam de trabalho\. 2 delas, de família\./.test(pa.texto), "um padrão com números reais");
  t(PC.padraoDoMes({ "2026-12-01": { energia: 3, texto: "trabalho" } }, "2026-12") === null, "com menos de 3 registros não inventa padrão");

  /* mês percebido */
  const m5 = {}; for (let i = 1; i <= 5; i++) m5["2026-11-0" + i] = { energia: i, texto: "Percebi o sol da manhã " + i };
  const mp = PC.mesPercebido(m5, "2026-11");
  t(mp.n === 5 && mp.melhorDia === "2026-11-05" && mp.media === 3 && mp.luas.length > 0, "mês percebido com os números dos registros");
  t(PC.mesParaMostrar(m5, "2026-12-03") === "2026-11" && PC.mesParaMostrar(m5, "2026-12-15") === "" && PC.mesParaMostrar({}, "2026-12-02") === "", "o mês aparece só nos primeiros dias do seguinte, com 5+ registros");

  /* jeito de perceber e o resultado a dois */
  t(PC.dominanteDe({ A: 2, B: 3, C: 1, D: 0, E: 4 }) === null, "sem padrão forte: nada");
  const j = PC.meuJeito({ A: 2, B: 9, C: 1, D: 0, E: 4 });
  t(j.id === "B" && /^Sou do tipo que precisa soltar o controle/.test(j.titulo), "meu jeito pelo teste");
  const rd = PC.resultadoDupla({ n: "Ana Lima", p: { A: 9, B: 0, C: 0, D: 0, E: 0 } }, { n: "Bia", p: { A: 0, B: 0, C: 0, D: 0, E: 10 } });
  t(/^Ana volta\. Bia dá um passo\./.test(rd.titulo) && /Quando Ana trava/.test(rd.ajudam) && rd.esbarram, "resultado a dois");
  const ig = PC.resultadoDupla({ n: "Ana", p: { A: 9, B: 0, C: 0, D: 0, E: 0 } }, { n: "Bia", p: { A: 8, B: 0, C: 0, D: 0, E: 0 } });
  t(/precisam voltar/.test(ig.titulo), "mesmo padrão nos dois");

  /* links */
  const o = { de: "Ana", para: "Bia", t: "Percebi em você uma calma que contagia — ção" };
  t(JSON.stringify(PC.decodificar(PC.codificar(o))) === JSON.stringify(o) && !/[+/=]/.test(PC.codificar(o)), "ida e volta do link, com acento e sem caracteres de URL");
  t(PC.decodificar("!!!") === null, "link estragado não quebra");
  t(PC.validarElogio(o) && !PC.validarElogio({ para: "Bia", t: "Algo bom" }) && !PC.validarElogio({ de: "Ana", para: "Bia", t: "" }), "Percebi em você nunca é anônimo");
  t(PC.validarTeste({ n: "Ana", p: { A: 1, B: 2, C: 3, D: 4, E: 5 } }) && !PC.validarTeste({ p: { A: 13, B: 0, C: 0, D: 0, E: 0 } }), "teste a dois validado");
  t(PC.validarCorrente({ id: PC.novoId(), t: "Percebi o céu" }) && !PC.validarCorrente({ id: "../x", t: "a" }), "corrente validada");
  t(M.ID_CORRENTE.test(PC.novoId()), "id da corrente aceito pelo servidor");

  /* Pausa juntos: mesmo horário no app e no servidor */
  for (let i = 0; i < 60; i++) { const d = new Date(Date.UTC(2026, 11, 1) + i * 864e5).toISOString().slice(0, 10); assert.strictEqual(PC.pausaHorario(d), M.pausaHorario(d)); }
  ok++;
  const hs = new Set(); for (let i = 0; i < 60; i++) { const h = PC.pausaHorario("2026-12-" + i); hs.add(h); assert.ok(h >= "10:00" && h <= "18:45" && /:(00|15|30|45)$/.test(h)); }
  t(hs.size > 5, "horário entre 10h e 18h45, de 15 em 15, e muda de dia para dia");
  const hz = PC.pausaHorario("2026-12-08");
  const mais = (h, m) => { const x = +h.slice(0, 2) * 60 + +h.slice(3) + m; return String(Math.floor(x / 60)).padStart(2, "0") + ":" + String(x % 60).padStart(2, "0"); };
  t(PC.pausaAberta("2026-12-08", hz) && PC.pausaAberta("2026-12-08", mais(hz, 119)) && !PC.pausaAberta("2026-12-08", mais(hz, 120)) && !PC.pausaPassou("2026-12-08", mais(hz, -1)), "janela de 2 horas depois do horário");
  t(M.prefsAvisos({}).pausaJuntos === false, "Pausa juntos desligada por padrão");
  const dv = M.avisosDevidos({ perfil: { avisos: { pausaJuntos: true } }, dias: {}, agora: { data: "2026-12-08", hora: mais(hz, 5), dow: 2 } });
  t(dv.some((x) => x.chave === "pausa:2026-12-08" && x.aviso.url === "/#pausa"), "aviso da Pausa juntos no horário");
  t(!M.avisosDevidos({ perfil: {}, dias: {}, agora: { data: "2026-12-08", hora: mais(hz, 5), dow: 2 } }).some((x) => /pausa:/.test(x.chave)), "sem a preferência, sem aviso");

  /* desafios percebendo */
  t(PC.TEMAS7.length === 7 && PC.TEMAS30.length === 30, "7 e 30 temas");
  t(PC.DESAFIOS.percebendo7 && PC.DESAFIOS.percebendo30 && PC.DESAFIOS.percebendo7.percebendo, "desafios percebendo");

  /* servidor: corrente sem login, só o número */
  const ev = (tk, corpo) => ({ httpMethod: "POST", headers: tk ? { authorization: "Bearer " + tk } : {}, body: JSON.stringify(corpo) });
  const cp = (r) => JSON.parse(r.body);
  let r = await F.handler(ev(null, { acao: "corrente", id: "abcdefgh23", somar: true }));
  t(r.statusCode === 200 && cp(r).n === 1, "corrente soma sem login");
  await F.handler(ev(null, { acao: "corrente", id: "abcdefgh23", somar: true }));
  r = await F.handler(ev(null, { acao: "corrente", id: "abcdefgh23" })); t(cp(r).n === 2, "corrente lê o número real");
  r = await F.handler(ev(null, { acao: "corrente", id: "../orgs" })); t(r.statusCode === 400, "corrente com id estranho é recusada");
  t(JSON.stringify(banco["michiCorrente/abcdefgh23"]).indexOf("@") < 0, "a corrente não guarda quem é");

  /* servidor: pausa juntos (teste aberto, contas que aceitaram) */
  banco["michiConfig/testadores"] = { aberto: true };
  ["ua", "ub", "uc"].forEach((u) => { banco["michi/" + u] = { consentiuEm: "2026-12-01T00:00:00Z" }; });
  const spISO = (data, hm) => new Date(Date.parse(data + "T" + hm + ":00-03:00")).toISOString();
  const dep = (data, hm) => ({ agoraISO: () => spISO(data, hm) });
  r = await F._tratar(ev("tk-ana", { acao: "pausaEstado" }), dep("2026-12-08", mais(hz, -10)));
  t(cp(r).horario === "" && cp(r).aberta === false, "antes da hora o horário não vai para o aparelho");
  r = await F._tratar(ev("tk-ana", { acao: "pausaParei" }), dep("2026-12-08", mais(hz, -10))); t(r.statusCode === 400, "não dá para parar antes da hora");
  r = await F._tratar(ev("tk-ana", { acao: "pausaParei" }), dep("2026-12-08", mais(hz, 3)));
  t(cp(r).n === 1 && cp(r).eu && cp(r).horario === hz, "parou: conta 1");
  await F._tratar(ev("tk-ana", { acao: "pausaParei" }), dep("2026-12-08", mais(hz, 4)));
  r = await F._tratar(ev("tk-bia", { acao: "pausaParei" }), dep("2026-12-08", mais(hz, 6)));
  t(cp(r).n === 2, "cada pessoa conta uma vez por dia");

  /* servidor: dupla de percepção */
  const D8 = dep("2026-12-08", "12:00");
  r = await F._tratar(ev("tk-ana", { acao: "duplaEstado" }), D8); t(cp(r).dupla === null, "sem dupla");
  r = await F.handler(ev("tk-ana", { acao: "duplaCriar", nome: " " })); t(r.statusCode === 400 && /Escreva/.test(cp(r).erro), "dupla pede o nome");
  r = await F._tratar(ev("tk-ana", { acao: "duplaCriar", nome: "Ana" }), D8); const cod = cp(r).codigo;
  t(M.CODIGO.test(cod) && banco["michi/ua"].dupla === cod, "dupla criada com código");
  r = await F._tratar(ev("tk-ana", { acao: "duplaCriar", nome: "Ana" }), D8); t(r.statusCode === 400, "uma dupla por vez");
  r = await F._tratar(ev("tk-ana", { acao: "duplaEstado" }), D8); t(cp(r).dupla.esperando === true, "esperando a outra pessoa");
  r = await F._tratar(ev("tk-ana", { acao: "duplaToque" }), D8); t(r.statusCode === 400, "sem a outra pessoa não há toque");
  r = await F._tratar(ev("tk-bia", { acao: "duplaEntrar", codigo: "ZZZZZZ", nome: "Bia" }), D8); t(r.statusCode === 404, "convite que não existe");
  r = await F._tratar(ev("tk-bia", { acao: "duplaEntrar", codigo: cod.toLowerCase(), nome: "Bia" }), D8);
  t(cp(r).outro === "Ana" && enviados.some((x) => x.filtro.uid === "ua" && /Bia entrou/.test(x.aviso.corpo)), "a segunda pessoa entra e a primeira é avisada");
  r = await F._tratar(ev("tk-caio", { acao: "duplaEntrar", codigo: cod, nome: "Caio" }), D8); t(r.statusCode === 400 && /completa/.test(cp(r).erro), "dupla é de duas pessoas");
  banco["michi/ua/docs/2026-12-07"] = { energia: 3, texto: "segredo da Ana" }; banco["michi/ub/docs/2026-12-08"] = { energia: 4, texto: "segredo da Bia" };
  r = await F._tratar(ev("tk-bia", { acao: "duplaEstado" }), D8); const du = cp(r).dupla;
  t(du.outro === "Ana" && du.semana.length === 2 && du.semana[0].outro === true && du.semana[1].eu === true && du.semana[0].eu === false, "a semana dos dois: só se registrou");
  t(!/segredo/.test(r.body), "a dupla nunca vê o texto da outra pessoa");
  const n0 = enviados.length;
  r = await F._tratar(ev("tk-bia", { acao: "duplaToque" }), D8);
  t(cp(r).enviados === 1 && enviados[n0].filtro.uid === "ua" && /Bia te deu um toque/.test(enviados[n0].aviso.corpo), "toque avisa a outra pessoa");
  r = await F._tratar(ev("tk-bia", { acao: "duplaToque" }), D8); t(cp(r).jaHoje && enviados.length === n0 + 1, "um toque por dia");
  r = await F._tratar(ev("tk-bia", { acao: "duplaToque" }), dep("2026-12-09", "12:00")); t(cp(r).enviados === 1, "no dia seguinte, outro toque");
  r = await F._tratar(ev("tk-ana", { acao: "duplaSair" }), D8);
  t(r.statusCode === 200 && !banco["michiDuplas/" + cod] && banco["michi/ua"].dupla === "" && banco["michi/ub"].dupla === "" && banco["michi/ub/docs/2026-12-08"], "desfazer a dupla vale para os dois e não apaga registros");
  r = await F._tratar(ev("tk-caio", { acao: "duplaToque" }), D8); t(r.statusCode === 400, "sem dupla, sem toque");

  /* redesenho (8/12/2026): registro sem energia e o fio */
  t(PC.temRegistro({ chegada: "tenso" }) && PC.temRegistro({ texto: "uma frase" }) && PC.temRegistro({ energia: 3 }) && !PC.temRegistro({ texto: "  " }) && !PC.temRegistro(null), "registro: estado, frase ou energia (nenhum obrigatório)");
  t(M.temRegistro({ chegada: "tenso" }) && !M.temRegistro({ pausa: { min: 3 } }), "a mesma regra no servidor");
  t(M.avisosDevidos({ perfil: {}, dias: { "2026-12-01": { chegada: "tenso" } }, agora: { data: "2026-12-01", hora: "20:31", dow: 2 } }).length === 0, "dia só com o estado não recebe o lembrete do check-in");
  const sem = PC.semanaEmLuz({ "2026-12-07": { chegada: "tenso" } }, "2026-12-08").find((x) => x.k === "2026-12-07");
  t(sem && sem.reg && !sem.e && /○/.test(PC.textoSemana({ "2026-12-07": { chegada: "tenso" } }, "2026-12-08", "")), "semana em luz: dia registrado sem energia aparece como ○");
  const longo = "Hoje eu percebi que a pressa não me leva mais longe. Quando paro um minuto, a conversa muda de tom. Com o meu filho foi assim no jantar. Com a equipe foi assim na reunião. E à noite percebi que eu também mereço essa calma.";
  const partes = PC.dividirEmPartes(longo);
  t(partes.length >= 2 && partes.length <= 6 && partes.every((x) => x.length <= 140) && partes.join(" ") === longo, "dividir em fio: frases inteiras, até 140 letras, nada se perde");
  t(PC.dividirEmPartes("curta").length === 1 && PC.dividirEmPartes("").length === 0, "texto curto fica numa parte só");
  t(PC.dividirEmPartes(Array(20).fill("Uma frase com algumas palavras aqui.").join(" ")).length === 6, "no máximo 6 partes");

  console.log("check-percebi: " + ok + " verificações ok");
})().catch((e) => { console.error("FALHA:", e.message); process.exit(1); });
