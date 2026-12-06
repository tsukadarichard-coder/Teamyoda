/* Consultoria com Richard Tsukada: a venda da comunidade pela Eduzz (6/12/2026, "Construa isso tudo na minha página de consultoria e
   prepare para a venda via Eduzz"; decisões dele: a consultoria é a venda testada no congelamento, um plano só, "Comunidade" a
   R$ 100 por mês, liberação automática pela Eduzz, teto da IA de US$ 20 por mês). Regras puras, sem Firestore (o webhook está em
   consultoria-eduzz.js; o resto da consultoria chama motivoComunidade e assinaturaPublica).

   O que o plano dá: a comunidade (mural do Richard, grupo de WhatsApp, trilhas prontas em fases, check-in da semana) e UM olhar
   individual do Richard a cada 6 semanas (um vídeo do golpe ou 3 pontos de jogo, com devolutiva). Dúvidas sobre uma devolutiva
   não contam como olhar. Clientes de antes (convidados, sem "plano") continuam exatamente como estavam.

   consultoriaClientes/{uid} ganha (só quem compra):
     plano: "comunidade", origem: "eduzz",
     assinatura: { plano, ate (ISO), estado: "ativa" | "cancelada", faturas: { <id>: "paga" | "revogada" }, ultimoPagamentoEm, inicioEm }
   Cada pagamento dá 32 dias a partir do fim do período já pago (renovação em dia não perde dias). Reembolso, cancelamento ou
   chargeback de uma fatura paga tira os 32 dias dela; se o que sobra já passou, o acesso acaba na hora. Nada é apagado.

   Na Eduzz: produto de assinatura mensal de R$ 100; o código do produto vai em CONSULTORIA_EDUZZ_PRODUTOS (vários separados por
   vírgula) e a chave do webhook em CONSULTORIA_EDUZZ_SECRET, as duas nas variáveis do site do Team Yoda no Netlify. */

const PLANO = { id: "comunidade", nome: "Team Yoda Academy", precoMes: 100, diasPorPagamento: 32, olharDias: 42 };
const EVENTOS_APROVADO = ["myeduzz.invoice_paid"];
const EVENTOS_REVOGAR = ["myeduzz.invoice_canceled", "myeduzz.invoice_refunded", "myeduzz.invoice_chargeback"];
const DIA = 86400000;

function produtos() { return String(process.env.CONSULTORIA_EDUZZ_PRODUTOS || "").split(",").map((x) => x.trim()).filter(Boolean); }

/* o mesmo formato do webhook do QuadraLab (Developer Hub da Eduzz, JSON) */
function interpretarEvento(corpo) {
  const dados = (corpo && corpo.data) || {};
  const eventoBruto = String((corpo && corpo.event) || "").trim();
  const primeiroItem = (dados.items || [])[0] || {};
  return {
    faturaId: String(dados.id || "").trim(),
    email: String((dados.buyer || {}).email || "").trim().toLowerCase(),
    nome: String((dados.buyer || {}).name || "").trim().slice(0, 80),
    produtoCod: String(primeiroItem.productId || "").trim(),
    produtosCod: (dados.items || []).map((i) => String((i && i.productId) || "").trim()).filter(Boolean),
    eventoBruto, ehTeste: !!((dados.producer || {}).originSecret),
    aprovado: EVENTOS_APROVADO.includes(eventoBruto), revogar: EVENTOS_REVOGAR.includes(eventoBruto),
  };
}
const ehDaComunidade = (ev, lista) => { const p = lista || produtos(); return !!p.length && (ev.produtosCod || [ev.produtoCod]).some((c) => p.includes(c)); };

/* aplica um evento da Eduzz na assinatura do cliente: devolve a assinatura nova e o que aconteceu ("paga", "renovada", "revogada",
   "repetida" quando a fatura já tinha sido aplicada, "ignorada") */
function aplicarEvento(assinaturaAtual, ev, agora) {
  const a = assinaturaAtual && typeof assinaturaAtual === "object" ? JSON.parse(JSON.stringify(assinaturaAtual)) : null;
  const ass = a || { plano: PLANO.id, ate: null, estado: "cancelada", faturas: {} };
  ass.faturas = ass.faturas || {};
  const t = Date.parse(agora), ja = ass.faturas[ev.faturaId], periodo = PLANO.diasPorPagamento * DIA;
  if (ev.aprovado) {
    if (ja) return { assinatura: ass, efeito: "repetida" };
    const base = Math.max(t, Date.parse(ass.ate || 0) || 0);
    const primeira = !Object.keys(ass.faturas).some((k) => ass.faturas[k] === "paga");
    ass.ate = new Date(base + periodo).toISOString();
    ass.estado = "ativa"; ass.faturas[ev.faturaId] = "paga"; ass.ultimoPagamentoEm = agora;
    if (!ass.inicioEm) ass.inicioEm = agora;
    return { assinatura: ass, efeito: primeira ? "paga" : "renovada" };
  }
  if (ev.revogar) {
    if (ja === "revogada") return { assinatura: ass, efeito: "repetida" };
    if (ja === "paga") {
      const sobra = (Date.parse(ass.ate || 0) || t) - periodo;
      ass.ate = new Date(sobra > t ? sobra : t).toISOString();
      if (sobra <= t) ass.estado = "cancelada";
    }
    ass.faturas[ev.faturaId] = "revogada"; // revogada antes de paga (eventos fora de ordem): o pagamento dela não libera depois
    return { assinatura: ass, efeito: ja === "paga" ? "revogada" : "ignorada" };
  }
  return { assinatura: ass, efeito: "ignorada" };
}

function assinaturaAtiva(cliente, agora) {
  const a = cliente && cliente.assinatura;
  return !!(a && a.ate && Date.parse(a.ate) > Date.parse(agora || new Date().toISOString()));
}
const dataBR = (iso) => { const d = new Date(Date.parse(iso) - 3 * 3600000).toISOString(); return d.slice(8, 10) + "/" + d.slice(5, 7); };

/* o olhar individual a cada 6 semanas: conta do último vídeo mandado (link ou arquivo, já recebido) */
function olhar(cliente, envios, agora) {
  if (!cliente || cliente.plano !== PLANO.id) return null;
  const t = Date.parse(agora || new Date().toISOString());
  const videos = (envios || []).filter((e) => e && e.tipo === "video" && e.estado !== "enviando").map((e) => Date.parse(e.recebidoEm || e.criadoEm)).filter(Boolean).sort((x, y) => y - x);
  const ultimo = videos[0] || null, proximo = ultimo ? ultimo + PLANO.olharDias * DIA : null;
  return { dias: PLANO.olharDias, ultimoEm: ultimo ? new Date(ultimo).toISOString() : null, proximoEm: proximo ? new Date(proximo).toISOString() : null, disponivel: !proximo || t >= proximo, feitos: videos.length };
}

/* só para quem está no plano comunidade: assinatura em dia e, para vídeo novo, o olhar das 6 semanas */
function motivoComunidade(cliente, extra) {
  if (!cliente || cliente.plano !== PLANO.id) return "";
  const x = extra || {}, agora = x.agora || new Date().toISOString();
  if (!assinaturaAtiva(cliente, agora)) {
    const a = cliente.assinatura;
    return a && a.ate ? "A sua assinatura da Team Yoda Academy venceu em " + dataBR(a.ate) + ". Renove para voltar a mandar vídeos e dúvidas." : "A sua assinatura da Team Yoda Academy ainda não foi confirmada. Assim que a Eduzz confirmar o pagamento, o acesso abre sozinho.";
  }
  if (x.video) {
    const o = olhar(cliente, x.envios, agora);
    if (o && !o.disponivel) return "O seu próximo olhar individual do Richard abre em " + dataBR(o.proximoEm) + " (um a cada 6 semanas). Até lá, siga a sua trilha, o mural e o check-in da semana.";
  }
  return "";
}

function assinaturaPublica(cliente, agora) {
  if (!cliente || cliente.plano !== PLANO.id) return null;
  const a = cliente.assinatura || {}, t = Date.parse(agora || new Date().toISOString()), ate = a.ate ? Date.parse(a.ate) : null;
  return { plano: PLANO.id, nome: PLANO.nome, ate: a.ate || null, ativa: !!(ate && ate > t), diasRestantes: ate ? Math.max(0, Math.ceil((ate - t) / DIA)) : 0, inicioEm: a.inicioEm || null };
}


/* configuração da venda guardada no Firestore (consultoriaConfig/venda), editada pelo Richard na aba Comunidade (6/12/2026):
   link do checkout da Eduzz e códigos do produto; a chave do webhook é gerada pelo servidor. As variáveis do Netlify, se existirem, somam. */
const LINK_EDUZZ = /^https:\/\/([a-z0-9-]+\.)*eduzz\.com(\/\S*)?$/i;
function limparConfigVenda(b) {
  const link = String((b && b.link) || "").trim();
  if (link && !LINK_EDUZZ.test(link)) throw Object.assign(new Error("O link do checkout precisa ser da Eduzz (https://…eduzz.com/…)."), { status: 400 });
  const brutos = Array.isArray(b && b.produtos) ? b.produtos : String((b && b.produtos) || "").split(/[\s,;]+/);
  const produtos = [];
  brutos.map((x) => String(x || "").trim()).filter(Boolean).forEach((x) => {
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(x)) throw Object.assign(new Error("Código do produto inválido: " + x.slice(0, 40)), { status: 400 });
    if (!produtos.includes(x) && produtos.length < 5) produtos.push(x);
  });
  return { link, produtos };
}
function produtosDe(cfg) { const l = produtos().slice(); ((cfg && cfg.produtos) || []).forEach((x) => { if (!l.includes(x)) l.push(x); }); return l; }
function segredoDe(cfg) { return process.env.CONSULTORIA_EDUZZ_SECRET || (cfg && cfg.segredo) || ""; }

module.exports = { LINK_EDUZZ, limparConfigVenda, produtosDe, segredoDe, PLANO, EVENTOS_APROVADO, EVENTOS_REVOGAR, produtos, interpretarEvento, ehDaComunidade, aplicarEvento, assinaturaAtiva, olhar, motivoComunidade, assinaturaPublica, dataBR };
