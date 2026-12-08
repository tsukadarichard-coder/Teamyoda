/* Percebi by Alvor (teamyoda.com.br/michi): regras puras, sem Firebase e sem IA (testadas em autonomo/tests/check-michi.js).

   Uso pessoal do Richard por enquanto: só entra quem está em MICHI_DONOS (ou, sem ela, FINANCEIRO_DONOS; padrão o e-mail
   do Richard). Os registros ficam em michi/{uid}/docs/{id} (fora de orgs/, então as regras do Firestore já fecham o acesso
   pelo navegador; tudo passa pela function michi.js). Os ids são os mesmos documentos da versão do Percebi no Claude:
   um por dia (AAAA-MM-DD), perfil, caminhos, experimentos, revisoes e retornos. */
const AG = require("./_central-agentes");

const IDS_FIXOS = ["perfil", "caminhos", "experimentos", "revisoes", "retornos"];
const ID_DIA = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const MAX_BYTES_DOC = 300000;
const MAX_PROMPT = 60000;
const TETO_PADRAO_USD = 5;

class Erro extends Error { constructor(status, msg) { super(msg); this.status = status; } }

function donos() {
  return String(process.env.MICHI_DONOS || process.env.FINANCEIRO_DONOS || "tsukada.richard@gmail.com")
    .split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
}
/* como o Financeiro e a Central: vale o e-mail da conta (a conta do Richard já existe, então ninguém cria outra com o mesmo e-mail);
   não exige e-mail confirmado, porque contas de e-mail e senha do Team Yoda costumam ficar sem a confirmação (30/11/2026) */
const emailDe = (token) => String((token && token.email) || "").trim().toLowerCase();
function ehDono(token) { return !!emailDe(token) && donos().includes(emailDe(token)); }
/* teste fechado (30/11/2026, "permissão para mais pessoas testarem"): além dos donos, os e-mails que o Richard libera em
   michiConfig/testadores ({ lista: [{ email, nome, em }] }); tirar da lista corta a entrada e guarda os registros */
/* teste aberto (30/11/2026, "permitir que qq pessoa possa acessar p teste usando uma conta própria"): com `aberto`, qualquer
   conta com e-mail entra (a pessoa cria a conta na entrada do Percebi); o Richard fecha no Perfil e aí só a lista entra */
function podeEntrar(token, testadores, aberto) {
  const e = emailDe(token); if (!e) return false;
  return ehDono(token) || !!aberto || (Array.isArray(testadores) ? testadores : []).some((t) => t && String(t.email).toLowerCase() === e);
}
const MAX_TESTADORES = 30;
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
function normalizarEmail(e) { const s = String(e || "").trim().toLowerCase(); if (!EMAIL.test(s) || s.length > 254) throw new Erro(400, "Este e-mail parece incompleto."); return s; }
function adicionarTestador(lista, email, nome, iso) {
  const l = (Array.isArray(lista) ? lista : []).filter((t) => t && t.email), e = normalizarEmail(email), n = String(nome || "").trim().slice(0, 80);
  const i = l.findIndex((t) => t.email === e);
  if (i >= 0) { l[i] = Object.assign({}, l[i], n ? { nome: n } : {}); return l; }
  if (donos().includes(e)) throw new Erro(400, "Este e-mail já é do dono do Percebi.");
  if (l.length >= MAX_TESTADORES) throw new Erro(400, "O teste fechado tem no máximo " + MAX_TESTADORES + " pessoas. Tire alguém antes.");
  return l.concat([{ email: e, nome: n, em: iso }]);
}
function removerTestador(lista, email) { const e = String(email || "").trim().toLowerCase(); return (Array.isArray(lista) ? lista : []).filter((t) => t && t.email !== e); }

function idValido(id) { return typeof id === "string" && (IDS_FIXOS.includes(id) || ID_DIA.test(id)); }
function validarDoc(id, valor) {
  if (!idValido(id)) throw new Erro(400, "Registro inválido.");
  if (!valor || typeof valor !== "object" || Array.isArray(valor)) throw new Erro(400, "Conteúdo inválido.");
  const txt = JSON.stringify(valor);
  if (Buffer.byteLength(txt, "utf8") > MAX_BYTES_DOC) throw new Erro(413, "Este registro ficou grande demais para guardar.");
  return JSON.parse(txt); /* tira undefined e funções */
}

const mesDe = (iso) => String(iso || new Date().toISOString()).slice(0, 7);
const TETO_TESTE_PADRAO_USD = 2;
const TETO_GERAL_PADRAO_USD = 30;
/* soma de todas as pessoas do teste no mês (o dono fica fora): MICHI_TETO_GERAL_USD, padrão US$ 30 */
function tetoGeral() { const v = process.env.MICHI_TETO_GERAL_USD, n = Number(v); return v !== undefined && v !== "" && Number.isFinite(n) && n >= 0 ? n : TETO_GERAL_PADRAO_USD; }
const abertoDe = (cfg) => !(cfg && cfg.aberto === false);
/* o dono tem MICHI_TETO_USD (padrão US$ 5) por mês; cada pessoa do teste, MICHI_TETO_TESTE_USD (padrão US$ 2) */
function teto(dono) {
  const v = dono === false ? process.env.MICHI_TETO_TESTE_USD : process.env.MICHI_TETO_USD, n = Number(v);
  return v !== undefined && v !== "" && Number.isFinite(n) && n >= 0 ? n : dono === false ? TETO_TESTE_PADRAO_USD : TETO_PADRAO_USD;
}
function dentroDoTeto(gasto, mes, dono) { return ((gasto && gasto[mes]) || 0) < teto(dono); }
function somarGasto(gasto, mes, usd) { const g = Object.assign({}, gasto || {}); g[mes] = Math.round(((g[mes] || 0) + (usd || 0)) * 1e6) / 1e6; return g; }
const custoUSD = (usage) => AG.custoUSD(usage);

/* nível pedido pela página → esforço da IA (a mesma IA da Central) */
function esforco(nivel) { return nivel === "complex" ? "medium" : "low"; }
function validarPrompt(p) {
  const s = String(p || "");
  if (!s.trim()) throw new Erro(400, "Pedido vazio.");
  if (s.length > MAX_PROMPT) throw new Erro(413, "Pedido grande demais.");
  return s;
}

/* ── lembretes no celular (michi-avisos.js, a cada 15 min; horário de São Paulo) ── */
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const HOSTS_PUSH = [/^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/, /^web\.push\.apple\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)notify\.windows\.com$/, /(^|\.)push\.apple\.com$/];
function endpointValido(e) { try { const u = new URL(String(e || "")); return u.protocol === "https:" && String(e).length <= 1000 && HOSTS_PUSH.some((h) => h.test(u.hostname)); } catch (x) { return false; } }
function inscricaoValida(i) { const k = (i && i.keys) || {}; return !!(i && endpointValido(i.endpoint) && /^[A-Za-z0-9_-]{80,100}$/.test(String(k.p256dh || "")) && /^[A-Za-z0-9_-]{16,30}$/.test(String(k.auth || ""))); }
function prefsAvisos(perfil) {
  const a = (perfil && perfil.avisos) || {};
  return { checkin: a.checkin !== false, hora: HORA.test(String(a.hora || "")) ? a.hora : "20:30", revisao: a.revisao !== false, teste: a.teste !== false,
    manha: a.manha === true, horaManha: HORA.test(String(a.horaManha || "")) ? a.horaManha : "07:00" };
}
function agoraSP(ms) {
  const p = {}; new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23" })
    .formatToParts(new Date(ms)).forEach((x) => { p[x.type] = x.value; });
  return { data: p.year + "-" + p.month + "-" + p.day, hora: p.hour + ":" + p.minute, dow: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday) };
}
const minutos = (h) => +String(h).slice(0, 2) * 60 + +String(h).slice(3, 5);
const naJanela = (agora, alvo, janela) => { const d = minutos(agora) - minutos(alvo); return d >= 0 && d < (janela || 30); };
const diasEntre = (a, b) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 864e5);
/* o que mandar agora para uma pessoa: [{ chave, aviso }] — cada chave sai uma vez só (enviados) */
/* "Bom dia do Percebi" (30/11/2026): uma frase curta tirada do que a pessoa vem escrevendo, em rodízio pelo dia; a mesma
   lista está na tela de manhã do app (michi-site/index.html, itensManha). Termina sempre sem pressa e sem tela. */
function itensManha(perfil, exp) {
  const out = [], p = perfil || {}, vs = Array.isArray(p.voltas) ? p.voltas : [], ult = vs[vs.length - 1], a = exp && exp.ativo;
  if (ult && ult.leva) out.push("Você guardou: “" + String(ult.leva).slice(0, 140) + "”");
  if (a && a.woop && a.woop.passo) out.push("Passo do seu teste: " + String(a.woop.passo).slice(0, 140));
  else if (a && a.texto) out.push("Seu teste da semana: " + String(a.texto).slice(0, 140));
  if (p.foco) out.push("Foco desta volta: " + String(p.foco).slice(0, 120));
  out.push("Antes de qualquer tela: um copo de água e três respirações.");
  out.push("Comece o dia com intenção, não com pressa.");
  return out;
}
const diaDoAno = (data) => Math.floor((Date.parse(data + "T12:00:00Z") - Date.parse(String(data).slice(0, 4) + "-01-01T12:00:00Z")) / 864e5);
function mensagemManha(perfil, exp, data) { const l = itensManha(perfil, exp); return l[diaDoAno(data) % l.length]; }
function avisosDevidos(ctx) {
  const { perfil, dias, exp, rev, agora } = ctx, enviados = ctx.enviados || {}, pr = prefsAvisos(perfil), out = [];
  const feitos = Object.keys(dias || {}).filter((k) => ID_DIA.test(k) && dias[k] && dias[k].energia);
  const add = (chave, aviso) => { if (!enviados[chave]) out.push({ chave, aviso: Object.assign({ titulo: "Percebi" }, aviso) }); };
  if (pr.manha && naJanela(agora.hora, pr.horaManha))
    add("manha:" + agora.data, { titulo: "Bom dia", corpo: mensagemManha(perfil, exp, agora.data) + " Toque para um minuto de começo de dia.", url: "/#manha", tag: "michi-manha" });
  if (pr.checkin && naJanela(agora.hora, pr.hora) && !feitos.includes(agora.data))
    add("checkin:" + agora.data, { corpo: feitos.length ? "Como foi o seu dia? Dois minutos para guardar uma cena." : "Que tal começar o seu diário hoje? Dois minutos: a energia e uma cena do dia.", url: "/", tag: "michi-checkin" });
  const revs = (rev && Array.isArray(rev.lista) ? rev.lista : []), ult = revs.length ? revs[revs.length - 1].em : "";
  if (pr.revisao && agora.dow === 0 && naJanela(agora.hora, "18:00") && feitos.length >= 3 && (!ult || diasEntre(ult, agora.data) >= 6))
    add("revisao:" + agora.data, { corpo: "Domingo de soltar a semana: três coisas boas e o que você deixa ir.", url: "/#diario", tag: "michi-revisao" });
  const a = exp && exp.ativo;
  if (pr.teste && a && a.desde && naJanela(agora.hora, "12:30")) {
    const d = diasEntre(a.desde, agora.data), passo = (a.woop && a.woop.passo) || "";
    if (d === 2) add("teste-passo:" + a.desde, { corpo: passo ? "Seu próximo passo: " + passo : "Lembrete do teste da semana: " + String(a.texto || "").slice(0, 120), url: "/#caminhos", tag: "michi-teste" });
    const rodadas = (a.rodadas || []).filter((r) => r.em >= a.desde);
    if (d >= 7 && !rodadas.length) add("teste-como:" + a.desde, { corpo: "Como foi o teste da semana? Conte como você se sentiu depois.", url: "/#teste", tag: "michi-teste" });
  }
  return out;
}
/* guarda só as 60 chaves mais recentes */
function marcarEnviados(enviados, chaves, iso) { const e = Object.assign({}, enviados || {}); chaves.forEach((c) => { e[c] = iso; }); const k = Object.keys(e).sort((x, y) => String(e[y]).localeCompare(String(e[x]))); k.slice(60).forEach((c) => delete e[c]); return e; }

/* caminho de quem chega (contadores anônimos em michiConfig/metricas): visita à apresentação, conta aceita e registros 1, 2, 3, 7, 14 e 30 */
const METRICAS = ["visita", "contas", "registros1", "registros2", "registros3", "registros7", "registros14", "registros30"];
module.exports = { METRICAS, itensManha, mensagemManha, tetoGeral, abertoDe, ehDono, MAX_TESTADORES, normalizarEmail, adicionarTestador, removerTestador, HORA, endpointValido, inscricaoValida, prefsAvisos, agoraSP, naJanela, avisosDevidos, marcarEnviados, Erro, IDS_FIXOS, ID_DIA, MAX_PROMPT, MODELO: AG.MODELO, donos, podeEntrar, idValido, validarDoc, mesDe, teto, dentroDoTeto, somarGasto, custoUSD, esforco, validarPrompt };
