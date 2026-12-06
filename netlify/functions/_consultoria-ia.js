/* Consultoria com Richard Tsukada: a IA que ajuda o Richard (6/12/2026, "A IA tem que me ajudar nesse processo todo"; teto de
   US$ 20 por mês escolhido por ele). Só o Richard pede; nada vai ao cliente sem ele revisar e tocar em enviar/publicar.

   Pedidos (tipo):
   · devolutiva  { envioId, ditado, catalogo? }  → { viu, texto, treinar[], situacoes[códigos] }  (o Richard fala o que viu no vídeo)
   · recado      { uid, ditado }                 → { titulo, texto, treinar[] }                     (feedback para uma pessoa)
   · mural       { ditado, tipo? }               → { tipo, titulo, texto }                          (post da comunidade)
   · trilha      { pedido }                      → { nome, para, descricao, etapas[] }               (trilha pronta em fases)
   · semana      {}                              → { resumo, atencao[{ uid, motivo }], respostas[{ id, sugestao }] } (check-ins da semana)
   Resultado em consultoriaIA/{jobId} { status: "gerando" | "pronto" | "erro", tipo, resultado, semIA?, motivo?, criadoEm }; o app
   acompanha pela ação "iaVer". Gasto em consultoriaConfig/iaGasto { meses: { "AAAA-MM": US$ } }, teto CONSULTORIA_IA_TETO_USD
   (padrão US$ 20). Sem chave, no teto ou com falha, o resultado sai sem IA (o ditado vai direto para o campo de texto). */
const C = require("./_consultoria");
const K = require("./_consultoria-ciclo");
const CM = require("./_consultoria-comunidade");
const AG = require("./_central-agentes");

const TIPOS = ["devolutiva", "recado", "mural", "trilha", "semana"];
const tetoUSD = () => { const t = Number(process.env.CONSULTORIA_IA_TETO_USD); return isFinite(t) && t >= 0 ? t : 20; };
const DITADO_MAX = 8000;
const ARR = (items) => ({ type: "array", items });
const S = { type: "string" };
const SCHEMAS = {
  devolutiva: { type: "object", additionalProperties: false, required: ["viu", "texto", "treinar", "situacoes"], properties: { viu: S, texto: S, treinar: ARR(S), situacoes: ARR(S) } },
  recado: { type: "object", additionalProperties: false, required: ["titulo", "texto", "treinar"], properties: { titulo: S, texto: S, treinar: ARR(S) } },
  mural: { type: "object", additionalProperties: false, required: ["tipo", "titulo", "texto"], properties: { tipo: { type: "string", enum: CM.TIPOS_MURAL.map((x) => x[0]) }, titulo: S, texto: S } },
  trilha: { type: "object", additionalProperties: false, required: ["nome", "para", "descricao", "etapas"], properties: { nome: S, para: S, descricao: S,
    etapas: ARR({ type: "object", additionalProperties: false, required: ["nome", "objetivo", "exercicios", "criterio"], properties: { nome: S, objetivo: S, exercicios: ARR(S), criterio: S } }) } },
  semana: { type: "object", additionalProperties: false, required: ["resumo", "atencao", "respostas"], properties: { resumo: S,
    atencao: ARR({ type: "object", additionalProperties: false, required: ["uid", "motivo"], properties: { uid: S, motivo: S } }),
    respostas: ARR({ type: "object", additionalProperties: false, required: ["id", "sugestao"], properties: { id: S, sugestao: S } }) } },
};

const BASE = "Você ajuda o Richard Tsukada, head trainer do Team Yoda, a acompanhar alunos de tênis online. A ideia central do trabalho dele: " +
  "a maior parte da evolução acontece quando o aluno pratica sozinho; o olhar do treinador mostra o que está certo e o que mudar, e o exercício certo " +
  "faz o resto (\"basta eu ver, não preciso orientar o tempo todo\"). Escreva em português do Brasil, direto, curto e caloroso, na voz do Richard " +
  "(primeira pessoa, tratando o aluno por você). Nada de promessa de resultado, diagnóstico médico ou número inventado. Use só o que o Richard disse; " +
  "se ele não falou de algo, não invente. Exercício sempre com o que fazer e quantas vezes (ex.: \"lançamento com alvo, 3 séries de 10\").";

function sistema(tipo) {
  if (tipo === "devolutiva") return BASE + "\n\nTarefa: transformar o que o Richard falou em voz alta sobre o vídeo do aluno numa devolutiva: \"viu\" (o que ele viu, 1 a 4 frases), " +
    "\"texto\" (o recado para o aluno, curto), \"treinar\" (2 a 4 exercícios, um por item, até 160 caracteres) e \"situacoes\" (códigos do catálogo de situações de jogo " +
    "que combinam com o que ele falou, no máximo 2; vazio se não houver catálogo ou se nenhuma servir).";
  if (tipo === "recado") return BASE + "\n\nTarefa: transformar o que o Richard ditou num feedback para uma pessoa: \"titulo\" (assunto curto), \"texto\" (a mensagem) e \"treinar\" (0 a 4 exercícios, se ele falou de algum).";
  if (tipo === "mural") return BASE + "\n\nTarefa: transformar o que o Richard ditou num post para o mural da comunidade (todos os alunos leem). Escolha o \"tipo\" (exercicio = exercício da semana, " +
    "viu = o que eu vi esta semana nos vídeos, tatica = situação de jogo, aovivo = encontro ao vivo, aviso = aviso), um \"titulo\" curto e o \"texto\" (até umas 12 linhas, com o exercício passo a passo quando houver). Sem nome de aluno.";
  if (tipo === "trilha") return BASE + "\n\nTarefa: montar uma trilha pronta em fases (2 a 5 fases) para alunos com o perfil pedido. Cada fase: \"nome\", \"objetivo\", \"exercicios\" " +
    "(3 a 6, que o aluno faz sozinho ou com um parceiro, com quantidade) e \"criterio\" (o que precisa acontecer, de forma observável, para passar de fase; ex.: \"8 de 10 bolas no alvo, duas sessões seguidas\"). " +
    "\"para\" diz para quem é a trilha numa frase; \"descricao\" explica em 2 frases.";
  return BASE + "\n\nTarefa: ler os check-ins da semana dos alunos (nota de 1 a 5, como foi, dúvida) e ajudar o Richard a gastar pouco tempo: \"resumo\" (3 a 6 frases: como a turma está, temas que se repetem, " +
    "uma ideia de post para o mural), \"atencao\" (alunos que pedem um olhar dele: nota baixa, desânimo, dor, dúvida importante; uid e o motivo em uma frase) e \"respostas\" " +
    "(para cada check-in com dúvida ou nota até 2, uma sugestão de resposta curta, com o id do check-in).";
}

const linhas = (l) => (Array.isArray(l) ? l : []).map((x) => C.txt(x, 160).replace(/\s+/g, " ")).filter((x) => x.length >= 2).slice(0, 8);
function limparCatalogo(l) { return (Array.isArray(l) ? l : []).slice(0, 140).map((x) => (Array.isArray(x) ? [C.txt(x[0], 12), C.txt(x[1], 120)] : null)).filter((x) => x && x[0] && x[1]); }
function fmt(seg) { return Math.floor(seg / 60) + ":" + ("0" + (seg % 60)).slice(-2); }

/* mensagem do usuário: só o que a IA precisa (sem e-mail, sem dado do responsável) */
function mensagem(tipo, d) {
  if (tipo === "devolutiva") {
    const e = d.envio || {}, c = d.cliente || {};
    return "Aluno: " + (String(c.nome || "").split(" ")[0] || "aluno") + (c.idade != null ? ", " + c.idade + " anos" : "") + (c.objetivo ? ". Objetivo: " + c.objetivo : "") +
      "\nTema do vídeo: " + C.rotuloTema(e.tema) + "\nDúvida do aluno: " + (e.duvida || "") +
      ((e.pontos || []).length ? "\nPontos marcados pelo aluno:\n" + e.pontos.map((p, i) => (i + 1) + ". " + fmt(p.seg) + " — " + (p.nota || "")).join("\n") : "") +
      (d.catalogo && d.catalogo.length ? "\n\nCatálogo de situações de jogo (código — nome):\n" + d.catalogo.map((x) => x[0] + " — " + x[1]).join("\n") : "") +
      "\n\nO que o Richard falou:\n" + d.ditado;
  }
  if (tipo === "recado") return "Aluno: " + (String((d.cliente || {}).nome || "").split(" ")[0] || "aluno") + "\n\nO que o Richard ditou:\n" + d.ditado;
  if (tipo === "mural") return (d.tipo ? "Tipo sugerido pelo Richard: " + d.tipo + "\n\n" : "") + "O que o Richard ditou:\n" + d.ditado;
  if (tipo === "trilha") return "Pedido do Richard:\n" + d.pedido;
  return "Check-ins da semana " + d.semana + ":\n" + (d.checkins || []).map((c) => "[" + c.id + "] uid " + c.uid + " · " + (String(c.nome || "").split(" ")[0]) + " · nota " + c.nota +
    (c.texto ? " · como foi: " + c.texto.slice(0, 400) : "") + (c.duvida ? " · dúvida: " + c.duvida.slice(0, 400) : "")).join("\n");
}

/* confere a saída da IA contra o que existe (códigos do catálogo, uids e ids dos check-ins) */
function limparResultado(tipo, r, d) {
  r = r || {};
  if (tipo === "devolutiva") { const cods = (d.catalogo || []).map((x) => x[0]); return { viu: C.txt(r.viu, 5000), texto: C.txt(r.texto, 5000), treinar: linhas(r.treinar), situacoes: (Array.isArray(r.situacoes) ? r.situacoes : []).filter((x) => cods.includes(x)).slice(0, 2) }; }
  if (tipo === "recado") return { titulo: C.txt(r.titulo, 120) || "Recado", texto: C.txt(r.texto, 5000), treinar: linhas(r.treinar) };
  if (tipo === "mural") return { tipo: CM.TIPOS_MURAL.some((x) => x[0] === r.tipo) ? r.tipo : "aviso", titulo: C.txt(r.titulo, 120), texto: C.txt(r.texto, 4000) };
  if (tipo === "trilha") return { nome: C.txt(r.nome, 80), para: C.txt(r.para, 300), descricao: C.txt(r.descricao, 1500), etapas: K.limparEtapas(r.etapas).map((e) => ({ nome: e.nome, objetivo: e.objetivo, exercicios: e.exercicios, criterio: e.criterio })) };
  const uids = {}, ids = {}; (d.checkins || []).forEach((c) => { uids[c.uid] = c.nome; ids[c.id] = 1; });
  return { resumo: C.txt(r.resumo, 3000), atencao: (r.atencao || []).filter((x) => x && uids[x.uid] !== undefined).slice(0, 20).map((x) => ({ uid: x.uid, nome: uids[x.uid], motivo: C.txt(x.motivo, 300) })),
    respostas: (r.respostas || []).filter((x) => x && ids[x.id]).slice(0, 40).map((x) => ({ id: x.id, sugestao: C.txt(x.sugestao, 1500) })) };
}

/* sem IA: o ditado vai direto para o campo de texto; a semana sai com os números */
function semIA(tipo, d, motivo) {
  let r;
  if (tipo === "devolutiva") r = { viu: "", texto: d.ditado || "", treinar: [], situacoes: [] };
  else if (tipo === "recado") r = { titulo: "Recado", texto: d.ditado || "", treinar: [] };
  else if (tipo === "mural") r = { tipo: d.tipo || "aviso", titulo: "", texto: d.ditado || "" };
  else if (tipo === "trilha") r = { nome: "", para: "", descricao: "", etapas: [] };
  else {
    const l = d.checkins || [], media = l.length ? l.reduce((s, c) => s + c.nota, 0) / l.length : 0;
    r = { resumo: l.length ? l.length + " check-ins nesta semana, nota média " + media.toFixed(1).replace(".", ",") + "." : "Nenhum check-in nesta semana ainda.",
      atencao: l.filter((c) => c.nota <= 2 || c.duvida).map((c) => ({ uid: c.uid, nome: c.nome, motivo: c.nota <= 2 ? "Nota " + c.nota + " na semana." : "Deixou uma dúvida." })), respostas: [] };
  }
  return { ...r, semIA: true, motivo };
}

async function iaPadrao(tipo, sistemaTxt, msg) {
  const mod = require("@anthropic-ai/sdk"), Anthropic = mod.default || mod.Anthropic || mod;
  const client = new Anthropic();
  const r = await client.beta.messages.create({
    model: AG.MODELO, max_tokens: tipo === "trilha" || tipo === "semana" ? 6000 : 3000, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
    output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMAS[tipo] } },
    system: [{ type: "text", text: sistemaTxt, cache_control: { type: "ephemeral" } }], messages: [{ role: "user", content: msg }],
  });
  if (r.stop_reason === "refusal") return { recusa: true, usage: r.usage };
  return { texto: r.content.filter((b) => b.type === "text").map((b) => b.text).join("\n").trim(), usage: r.usage, cortado: r.stop_reason === "max_tokens" };
}

/* junta o que o pedido precisa do Firestore (o envio e o cliente, ou os check-ins da semana) */
async function contexto(ctx, b) {
  const tipo = b.tipo, d = { ditado: C.txt(b.ditado, DITADO_MAX), pedido: C.txt(b.pedido, 3000), tipo: C.txt(b.tipoPost, 20) };
  const lerCli = async (uid) => { if (!C.UID.test(String(uid || ""))) throw new C.Erro(400, "Cliente inválido."); const s = await ctx.db().collection("consultoriaClientes").doc(uid).get(); if (!s.exists) throw new C.Erro(404, "Cliente não encontrado."); return s.data(); };
  if (tipo === "devolutiva") {
    if (!C.ID.test(String(b.envioId || ""))) throw new C.Erro(400, "Envio inválido.");
    const s = await ctx.db().collection("consultoriaEnvios").doc(b.envioId).get(); if (!s.exists) throw new C.Erro(404, "Envio não encontrado.");
    d.envio = s.data(); const c = await lerCli(d.envio.uid);
    d.cliente = { nome: c.nome, objetivo: c.objetivo || "", idade: C.idade(c.nascimento, K.hojeBR()) }; d.catalogo = limparCatalogo(b.catalogo);
    if (d.ditado.length < 5) throw new C.Erro(400, "Fale ou escreva o que você viu no vídeo.");
  } else if (tipo === "recado") {
    const c = await lerCli(b.uid); d.cliente = { nome: c.nome };
    if (d.ditado.length < 5) throw new C.Erro(400, "Fale ou escreva o feedback.");
  } else if (tipo === "mural") { if (d.ditado.length < 5) throw new C.Erro(400, "Fale ou escreva o que vai no post."); }
  else if (tipo === "trilha") { if (d.pedido.length < 5) throw new C.Erro(400, "Conte para quem é a trilha e o que ela resolve."); }
  else if (tipo === "semana") {
    d.semana = K.semanaDe();
    const s = await ctx.db().collection("consultoriaCheckins").where("semana", "==", d.semana).get(), cli = await ctx.db().collection("consultoriaClientes").get(), nomes = {};
    cli.docs.forEach((x) => { nomes[x.id] = x.data().nome; });
    d.checkins = s.docs.map((x) => ({ id: x.id, ...x.data() })).filter((c) => nomes[c.uid]).map((c) => ({ id: c.id, uid: c.uid, nome: nomes[c.uid], nota: c.nota, texto: c.texto || "", duvida: c.duvida || "" })).slice(0, 300);
  } else throw new C.Erro(400, "Pedido desconhecido.");
  return d;
}

/* ctx: { db, agora(), ia? } — devolve o resultado (com semIA quando não houve IA) */
async function gerar(ctx, b) {
  const tipo = b.tipo; if (!TIPOS.includes(tipo)) throw new C.Erro(400, "Pedido desconhecido.");
  const d = await contexto(ctx, b), mes = ctx.agora().slice(0, 7);
  if (tipo === "semana" && !d.checkins.length) return semIA(tipo, d, "");
  const gastoRef = ctx.db().collection("consultoriaConfig").doc("iaGasto"), gd = await gastoRef.get(), meses = (gd.exists && gd.data().meses) || {};
  const ia = ctx.ia === undefined ? (process.env.ANTHROPIC_API_KEY ? iaPadrao : null) : ctx.ia;
  let motivo = "", r = null, custo = 0;
  if (!ia) motivo = "A IA não está ligada agora.";
  else if ((meses[mes] || 0) >= tetoUSD()) motivo = "A IA da consultoria chegou ao limite de US$ " + tetoUSD() + " do mês.";
  else {
    try {
      const x = await ia(tipo, sistema(tipo), mensagem(tipo, d));
      custo = AG.custoUSD(x.usage);
      if (!x.recusa && x.texto && !x.cortado) { try { r = limparResultado(tipo, JSON.parse(x.texto), d); } catch (e) { r = null; } }
      if (!r) motivo = "A IA não respondeu agora.";
    } catch (e) { motivo = "A IA falhou agora."; console.error("consultoria IA:", e && e.message); }
  }
  if (custo) { const g = await gastoRef.get(), m = (g.exists && g.data().meses) || {}; m[mes] = Math.round(((m[mes] || 0) + custo) * 1e6) / 1e6; await gastoRef.set({ meses: m }); }
  return r || semIA(tipo, d, motivo);
}
async function gastoDoMes(ctx) { const g = await ctx.db().collection("consultoriaConfig").doc("iaGasto").get(), mes = ctx.agora().slice(0, 7); return { usd: Math.round((((g.exists && g.data().meses) || {})[mes] || 0) * 100) / 100, teto: tetoUSD() }; }

module.exports = { TIPOS, SCHEMAS, tetoUSD, sistema, mensagem, limparResultado, semIA, gerar, gastoDoMes, limparCatalogo };
