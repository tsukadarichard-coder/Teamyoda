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

module.exports = { Erro, IDS_FIXOS, ID_DIA, MAX_PROMPT, MODELO: AG.MODELO, donos, podeEntrar, idValido, validarDoc, mesDe, teto, dentroDoTeto, somarGasto, custoUSD, esforco, validarPrompt };
