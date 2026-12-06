/* Consultoria com Richard Tsukada: a COMUNIDADE (6/12/2026, "criar uma comunidade mesmo... um esquema de trabalho que me consuma
   pouco tempo em chamadas de vídeo"; meta de 300 alunos). Um para muitos: o Richard posta uma vez e todos recebem; cada um segue
   a sua trilha em fases no próprio ritmo; o olhar individual vem a cada 6 semanas (regra em _consultoria-venda.js).

   Firestore (só pelas functions):
   · consultoriaMural/{id}     → { tipo, titulo, texto, youtube?: { id }, link?, quando? (ao vivo), situacoes?[], criadoEm, atualizadoEm, por, avisadoAoVivo? }
   · consultoriaTrilhas/{id}   → { nome, para, descricao, etapas [{ id, nome, objetivo, exercicios[], criterio }], criadoEm, atualizadoEm }
   · consultoriaConfig/comunidade → { whatsapp (link do grupo), boasVindas }
   Uma trilha escolhida (pelo cliente ou aplicada pelo Richard) vira o plano em fases do ciclo do cliente (consultoriaCiclos, o mesmo
   do acompanhamento), com origem "trilha": aí o próprio cliente marca "Passei de fase" quando cumpre o critério. */
const C = require("./_consultoria");
const K = require("./_consultoria-ciclo");
const V = require("./_consultoria-venda");
const { Erro } = C;

const TIPOS_MURAL = [["exercicio", "Exercício da semana"], ["viu", "O que eu vi esta semana"], ["tatica", "Situação de jogo"], ["aovivo", "Ao vivo"], ["aviso", "Aviso"]];
const L = { muralMax: 200, muralLista: 40, trilhasMax: 40, textoMax: 4000 };
const ID = /^[A-Za-z0-9_-]{6,80}$/;
const col = (ctx, n) => ctx.db().collection(n);
const rotuloMural = (t) => (TIPOS_MURAL.filter((x) => x[0] === t)[0] || [0, "Recado"])[1];
const primeiro = (n) => String(n || "").split(" ")[0];

/* ── regras puras ── */
function limparPost(b) {
  const tipo = TIPOS_MURAL.some((x) => x[0] === b.tipo) ? b.tipo : "";
  if (!tipo) throw new Erro(400, "Escolha o tipo do post.");
  const titulo = C.txt(b.titulo, 120).replace(/\s+/g, " "), texto = C.txt(b.texto, L.textoMax);
  if (titulo.length < 3) throw new Erro(400, "Escreva um título para o post.");
  const out = { tipo, titulo, texto, situacoes: C.limparSituacoes(b.situacoes) };
  if (b.linkVideo && String(b.linkVideo).trim()) { const id = C.idYoutube(b.linkVideo); if (!id) throw new Erro(400, "O link do vídeo não é um link do YouTube."); out.youtube = { id }; }
  const link = C.txt(b.link, 300);
  if (link && !/^https:\/\/\S+$/.test(link)) throw new Erro(400, "O link precisa começar com https://");
  if (link) out.link = link;
  if (tipo === "aovivo") {
    const q = Date.parse(b.quando || "");
    if (!q) throw new Erro(400, "Ao vivo: escolha o dia e a hora.");
    out.quando = new Date(q).toISOString();
    if (!link) throw new Erro(400, "Ao vivo: cole o link da transmissão ou da chamada.");
  }
  if (!texto && !out.youtube && !out.situacoes.length && tipo !== "aovivo") throw new Erro(400, "Escreva o texto do post ou cole um vídeo.");
  return out;
}
function postPublico(id, p) {
  return { id, tipo: p.tipo, rotulo: rotuloMural(p.tipo), titulo: p.titulo, texto: p.texto || "", youtube: p.youtube || null, link: p.link || "", quando: p.quando || null, situacoes: p.situacoes || [], criadoEm: p.criadoEm, atualizadoEm: p.atualizadoEm || p.criadoEm };
}
function limparTrilha(b) {
  const nome = C.txt(b.nome, 80).replace(/\s+/g, " ");
  if (nome.length < 3) throw new Erro(400, "Dê um nome para a trilha.");
  const etapas = K.limparEtapas(b.etapas);
  if (!etapas.length) throw new Erro(400, "A trilha precisa de pelo menos uma fase.");
  return { nome, para: C.txt(b.para, 300), descricao: C.txt(b.descricao, 1500), etapas };
}
const trilhaPublica = (id, t) => ({ id, nome: t.nome, para: t.para || "", descricao: t.descricao || "", etapas: t.etapas || [], criadoEm: t.criadoEm });
function limparConfigComunidade(b) {
  const whatsapp = C.txt(b.whatsapp, 300);
  if (whatsapp && !/^https:\/\/(chat\.whatsapp\.com|wa\.me|api\.whatsapp\.com|whatsapp\.com)\/\S*$/.test(whatsapp)) throw new Erro(400, "Cole o link de convite do grupo do WhatsApp (https://chat.whatsapp.com/…).");
  return { whatsapp, boasVindas: C.txt(b.boasVindas, 1500) };
}
/* a trilha vira o plano em fases do ciclo (ids novos, posição do começo) */
function etapasDaTrilha(t) { return K.limparEtapas((t.etapas || []).map((e) => ({ ...e, id: "" }))); }

/* ── Firestore ── */
async function lerConfigComunidade(ctx) { const s = await col(ctx, "consultoriaConfig").doc("comunidade").get(); return s.exists ? { whatsapp: "", boasVindas: "", ...s.data() } : { whatsapp: "", boasVindas: "" }; }
async function lerMural(ctx) {
  const s = await col(ctx, "consultoriaMural").get();
  return s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => String(b.criadoEm).localeCompare(String(a.criadoEm)));
}
async function lerTrilhas(ctx) {
  const s = await col(ctx, "consultoriaTrilhas").get();
  return s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => String(a.nome).localeCompare(String(b.nome), "pt-BR"));
}
async function dados(ctx) {
  const [mural, trilhas, cfg] = await Promise.all([lerMural(ctx), lerTrilhas(ctx), lerConfigComunidade(ctx)]);
  return { mural: mural.slice(0, L.muralLista).map((p) => postPublico(p.id, p)), trilhas: trilhas.map((t) => trilhaPublica(t.id, t)), whatsapp: cfg.whatsapp || "", boasVindas: cfg.boasVindas || "", tipos: TIPOS_MURAL };
}
async function cicloAtivo(ctx, uid) {
  const s = await col(ctx, "consultoriaCiclos").where("uid", "==", uid).get();
  return s.docs.map((d) => ({ id: d.id, ...d.data() })).filter((c) => c.estado === "ativo").sort((a, b) => String(b.criadoEm).localeCompare(String(a.criadoEm)))[0] || null;
}
async function lerTrilha(ctx, id) {
  if (!ID.test(String(id || ""))) throw new Erro(400, "Trilha inválida.");
  const s = await col(ctx, "consultoriaTrilhas").doc(id).get(); if (!s.exists) throw new Erro(404, "Trilha não encontrada.");
  return { id, ...s.data() };
}
/* põe a trilha no ciclo do cliente: troca as fases do ciclo em andamento ou abre um ciclo novo de 12 semanas */
async function aplicarTrilha(ctx, uid, trilha) {
  const t = ctx.agora(), etapas = etapasDaTrilha(trilha), atual = await cicloAtivo(ctx, uid);
  const pos = { etapas, etapaAtual: 0, etapasPassadas: [], planoConcluido: false, trilhaId: trilha.id, trilhaNome: trilha.nome };
  if (atual) {
    const novo = { ...atual, ...pos, atualizadoEm: t }; if (!novo.objetivo) novo.objetivo = trilha.nome; delete novo.id;
    await col(ctx, "consultoriaCiclos").doc(atual.id).set(novo);
    return { id: atual.id, ...novo };
  }
  const n = (await col(ctx, "consultoriaCiclos").where("uid", "==", uid).get()).docs.length + 1, ref = col(ctx, "consultoriaCiclos").doc();
  const novo = { uid, numero: n, inicio: K.semanaDe(), semanas: K.L.semanasPadrao, objetivo: trilha.nome, prioridades: [], metas: [], diagnostico: "", formato: null, pilares: null,
    ...pos, origem: "trilha", estado: "ativo", criadoEm: t, atualizadoEm: t };
  await ref.set(novo);
  return { id: ref.id, ...novo };
}

async function acaoRichard(ctx, a, b, claims) {
  const t = ctx.agora();
  if (a === "muralPostar") {
    const p = limparPost(b), editar = b.id && ID.test(String(b.id));
    if (editar) {
      const s = await col(ctx, "consultoriaMural").doc(b.id).get(); if (!s.exists) throw new Erro(404, "Post não encontrado.");
      const novo = { ...s.data(), ...p, atualizadoEm: t }; if (s.data().quando !== p.quando) delete novo.avisadoAoVivo;
      await col(ctx, "consultoriaMural").doc(b.id).set(novo);
      return { post: postPublico(b.id, novo) };
    }
    const ref = col(ctx, "consultoriaMural").doc(), novo = { ...p, criadoEm: t, atualizadoEm: t, por: String((claims && claims.email) || "").toLowerCase() };
    await ref.set(novo);
    const todos = await lerMural(ctx); // guarda os 200 mais novos
    for (const x of todos.slice(L.muralMax)) await col(ctx, "consultoriaMural").doc(x.id).delete();
    if (b.avisar !== false) await ctx.avisarClientes(rotuloMural(p.tipo) + ": " + p.titulo, p.tipo === "aovivo" ? "Ao vivo com o Richard " + dataHoraBR(p.quando) + "." : (p.texto || "Novo post do Richard na comunidade.").slice(0, 120), "/richard/#/comunidade");
    return { post: postPublico(ref.id, novo) };
  }
  if (a === "muralApagar") {
    if (!ID.test(String(b.id || ""))) throw new Erro(400, "Post inválido.");
    await col(ctx, "consultoriaMural").doc(b.id).delete(); return { ok: true };
  }
  if (a === "trilhaSalvar") {
    const x = limparTrilha(b);
    if (b.id && ID.test(String(b.id))) {
      const s = await col(ctx, "consultoriaTrilhas").doc(b.id).get(); if (!s.exists) throw new Erro(404, "Trilha não encontrada.");
      const novo = { ...s.data(), ...x, atualizadoEm: t }; await col(ctx, "consultoriaTrilhas").doc(b.id).set(novo);
      return { trilha: trilhaPublica(b.id, novo) };
    }
    if ((await lerTrilhas(ctx)).length >= L.trilhasMax) throw new Erro(409, "Já são " + L.trilhasMax + " trilhas. Apague uma antes de criar outra.");
    const ref = col(ctx, "consultoriaTrilhas").doc(), novo = { ...x, criadoEm: t, atualizadoEm: t }; await ref.set(novo);
    return { trilha: trilhaPublica(ref.id, novo) };
  }
  if (a === "trilhaApagar") { const tr = await lerTrilha(ctx, b.id); await col(ctx, "consultoriaTrilhas").doc(tr.id).delete(); return { ok: true }; }
  if (a === "trilhaAplicar") {
    if (!C.UID.test(String(b.uid || ""))) throw new Erro(400, "Cliente inválido.");
    const s = await col(ctx, "consultoriaClientes").doc(b.uid).get(); if (!s.exists) throw new Erro(404, "Cliente não encontrado.");
    const tr = await lerTrilha(ctx, b.trilhaId), c = await aplicarTrilha(ctx, b.uid, tr);
    await ctx.avisarCliente(b.uid, "Sua trilha: " + tr.nome, "O Richard escolheu a trilha em fases para você. Veja a primeira fase no Plano.", "/richard/#/plano");
    return { ciclo: K.cicloPublico(c.id, c) };
  }
  if (a === "comunidadeConfig") { const c = limparConfigComunidade(b); await col(ctx, "consultoriaConfig").doc("comunidade").set({ ...c, atualizadoEm: t }); return { config: c }; }
  return undefined;
}

/* o cliente escolhe a trilha (quando não tem plano montado pelo Richard) e marca quando passou de fase */
async function acaoCliente(ctx, claims, a, b, cliente) {
  if (a !== "trilhaEscolher" && a !== "trilhaFase") return undefined;
  if (!cliente || cliente.estado !== "ativo" || cliente.cadastroPendente) throw new Erro(403, "A trilha abre quando a consultoria estiver liberada.");
  if (cliente.plano === V.PLANO.id && !V.assinaturaAtiva(cliente, ctx.agora())) throw new Erro(403, V.motivoComunidade(cliente, { agora: ctx.agora() }));
  const atual = await cicloAtivo(ctx, claims.uid);
  if (a === "trilhaEscolher") {
    if (atual && atual.origem !== "trilha" && (atual.etapas || []).length) throw new Erro(409, "O Richard já montou o seu plano em fases. Siga por ele.");
    const tr = await lerTrilha(ctx, b.trilhaId), c = await aplicarTrilha(ctx, claims.uid, tr);
    return { ciclo: K.cicloPublico(c.id, c) };
  }
  if (!atual || atual.origem !== "trilha") throw new Erro(409, "Quem marca a passagem de fase neste plano é o Richard.");
  const dir = b.direcao === "voltar" ? "voltar" : "avancar", novo = { ...atual, ...K.mudarEtapa(atual, dir, ctx.agora()), atualizadoEm: ctx.agora() }; delete novo.id;
  await col(ctx, "consultoriaCiclos").doc(atual.id).set(novo);
  if (dir === "avancar" && novo.planoConcluido) await ctx.avisarRichard("Trilha concluída", primeiro(cliente.nome) + " terminou a trilha " + (atual.trilhaNome || "") + ".", "/richard/#/cliente/" + claims.uid);
  return { ciclo: K.cicloPublico(atual.id, novo) };
}

function dataHoraBR(iso) { const d = new Date(Date.parse(iso) - 3 * 3600000).toISOString(); return d.slice(8, 10) + "/" + d.slice(5, 7) + " às " + d.slice(11, 16); }
/* aviso 1 hora antes do ao vivo (chamado pelo agendador de hora em hora) */
async function avisosAoVivo(ctx) {
  const agoraMs = Date.parse(ctx.agora()); let n = 0;
  for (const p of await lerMural(ctx)) {
    if (p.tipo !== "aovivo" || p.avisadoAoVivo || !p.quando) continue;
    const q = Date.parse(p.quando);
    if (q > agoraMs && q - agoraMs <= 75 * 60000) {
      const novo = { ...p, avisadoAoVivo: ctx.agora() }; delete novo.id;
      await col(ctx, "consultoriaMural").doc(p.id).set(novo);
      await ctx.avisarClientes("Ao vivo em 1 hora", p.titulo + " · " + dataHoraBR(p.quando) + ".", "/richard/#/comunidade"); n++;
    }
  }
  return n;
}

module.exports = { TIPOS_MURAL, L, limparPost, postPublico, limparTrilha, trilhaPublica, limparConfigComunidade, etapasDaTrilha, dados, acaoRichard, acaoCliente, avisosAoVivo, lerConfigComunidade };
