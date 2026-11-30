/* Michi by Alvor (teamyoda.com.br/michi): regras puras, sem Firebase e sem IA (testadas em autonomo/tests/check-michi.js).

   Uso pessoal do Richard por enquanto: só entra quem está em MICHI_DONOS (ou, sem ela, FINANCEIRO_DONOS; padrão o e-mail
   do Richard). Os registros ficam em michi/{uid}/docs/{id} (fora de orgs/, então as regras do Firestore já fecham o acesso
   pelo navegador; tudo passa pela function michi.js). Os ids são os mesmos documentos da versão do Michi no Claude:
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
function podeEntrar(token) { return !!(token && token.email && donos().includes(String(token.email).toLowerCase())); }

function idValido(id) { return typeof id === "string" && (IDS_FIXOS.includes(id) || ID_DIA.test(id)); }
function validarDoc(id, valor) {
  if (!idValido(id)) throw new Erro(400, "Registro inválido.");
  if (!valor || typeof valor !== "object" || Array.isArray(valor)) throw new Erro(400, "Conteúdo inválido.");
  const txt = JSON.stringify(valor);
  if (Buffer.byteLength(txt, "utf8") > MAX_BYTES_DOC) throw new Erro(413, "Este registro ficou grande demais para guardar.");
  return JSON.parse(txt); /* tira undefined e funções */
}

const mesDe = (iso) => String(iso || new Date().toISOString()).slice(0, 7);
function teto() { const n = Number(process.env.MICHI_TETO_USD); return Number.isFinite(n) && n >= 0 ? n : TETO_PADRAO_USD; }
function dentroDoTeto(gasto, mes) { return ((gasto && gasto[mes]) || 0) < teto(); }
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
  return { checkin: a.checkin !== false, hora: HORA.test(String(a.hora || "")) ? a.hora : "20:30", revisao: a.revisao !== false, teste: a.teste !== false };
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
function avisosDevidos(ctx) {
  const { perfil, dias, exp, rev, agora } = ctx, enviados = ctx.enviados || {}, pr = prefsAvisos(perfil), out = [];
  const feitos = Object.keys(dias || {}).filter((k) => ID_DIA.test(k) && dias[k] && dias[k].energia);
  const add = (chave, aviso) => { if (!enviados[chave]) out.push({ chave, aviso: Object.assign({ titulo: "Michi" }, aviso) }); };
  if (pr.checkin && naJanela(agora.hora, pr.hora) && !feitos.includes(agora.data))
    add("checkin:" + agora.data, { corpo: feitos.length ? "Como foi o seu dia? Dois minutos para guardar uma cena." : "Que tal começar o seu diário hoje? Dois minutos: a energia e uma cena do dia.", url: "/", tag: "michi-checkin" });
  const revs = (rev && Array.isArray(rev.lista) ? rev.lista : []), ult = revs.length ? revs[revs.length - 1].em : "";
  if (pr.revisao && agora.dow === 0 && naJanela(agora.hora, "18:00") && feitos.length >= 3 && (!ult || diasEntre(ult, agora.data) >= 6))
    add("revisao:" + agora.data, { corpo: "Hora da revisão da semana: três coisas boas e o que você aprendeu sobre você.", url: "/#diario", tag: "michi-revisao" });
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

module.exports = { HORA, endpointValido, inscricaoValida, prefsAvisos, agoraSP, naJanela, avisosDevidos, marcarEnviados, Erro, IDS_FIXOS, ID_DIA, MAX_PROMPT, MODELO: AG.MODELO, donos, podeEntrar, idValido, validarDoc, mesDe, teto, dentroDoTeto, somarGasto, custoUSD, esforco, validarPrompt };
