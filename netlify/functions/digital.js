/* Academia Digital Team Yoda (teamyoda.com.br/digital/): área restrita online com trilhas de aulas em vídeo (YouTube não
   listado), treinos do catálogo com a quadra animada e o simulador de decisões.
   Quem tem acesso:
   · equipe: conta do app do treinador das unidades (token com orgId "team-yoda" ou "39-ranch");
   · aluno da unidade (Team Yoda · Cooper Tênis ou 39 Ranch): não paga. A conta fica ligada ao aluno pelo link do aluno que o
     professor enviou (o token do link prova a matrícula); vale enquanto o aluno estiver na lista da unidade;
   · assinante: mensalidade recorrente (campo `assinatura`, gravado pelo webhook do pagamento quando ele for ligado — não há
     cobrança ativa aqui);
   · cortesia: acesso liberado à mão pela coordenação.
   Dados: digitalContas/{uid}, digitalConteudo/academia (trilhas e informações de venda), digitalInteresses (lista de espera).
   As regras do Firestore não abrem estas coleções para o navegador: só esta function (Admin SDK) lê e grava.
   GET  ?vitrine=1                           → vitrine pública (títulos das trilhas, sem os vídeos) e a informação de venda
   GET  (logado)                             → conta, acesso, conteúdo (completo só com acesso) e progresso
   GET  ?catalogo=1 (logado, com acesso)     → catálogo de exercícios MTY (_exercicios-digital.json, gerado de mty/index.html)
   POST { acao: "criar", nome, email, senha } (sem login) → cria a conta
   POST { acao: "interesse", nome, email }   (sem login) → entra na lista de espera da assinatura
   POST (logado) { acao: "vincular", link: { org, id, t } } | { acao: "desvincular", org, alunoId } | { acao: "progresso", aulaId, feito }
   POST (logado) { acao: "meuLink", org, alunoId } → endereço do Meu plano daquele aluno (Área do aluno: entra com e-mail e senha
        em vez de guardar o link). Só para uma conta ligada a ele e só enquanto o link do aluno for o mesmo de quando a conta foi
        ligada: se o professor troca o link (para cortar um acesso), a conta precisa do link novo.
   POST (coordenação) { acao: "salvarConteudo", trilhas, venda } | { acao: "membros" } | { acao: "cortesia", email, sim }
   Acesso por e-mail (pedido do Richard em 17/11/2026, "Quero um acesso melhor p o aluno...sem necessidade de link"): o professor
   cadastra até 2 e-mails na ficha do aluno (`emailsAcesso`, aluno e/ou responsável). Quem entra na Área do aluno com um desses
   e-mails, CONFIRMADO (token com email_verified: criar a senha pelo e-mail do Firebase confirma), vê o aluno sem colar link.
   POST { acao: "primeiroAcesso", email } (sem login) → se o e-mail está numa ficha, garante a conta (o navegador manda em seguida
        o e-mail de criar senha do Firebase); a resposta é sempre a mesma, sem dizer se o e-mail existe.
   POST (equipe) { acao: "convidarAluno", alunoId, email } → o mesmo para o e-mail de um aluno da unidade do professor.
   POST (equipe) { acao: "linkAcessoAluno", alunoId, email } → { tipo: senha|confirmar|pronto, link } para mandar pelo WhatsApp. */
const LA = require("./_lista-alunos"); // lista de jogadores em partes (26/11/2026)
const { admin, app } = require("./_firebase-admin");
const VA = require("./ver-aluno").interno;

class Erro extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const resposta = (statusCode, corpo) => ({ statusCode, headers: { "content-type": "application/json", "cache-control": "no-store" }, body: JSON.stringify(corpo) });
const ORGS = { "team-yoda": "Team Yoda · Cooper Tênis", "39-ranch": "39 Ranch Tennis Club" };
const ID = /^[A-Za-z0-9_.:@-]{1,120}$/;
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;
const MAX_CONTAS_POR_ALUNO = 3, MAX_TRILHAS = 40, MAX_AULAS = 60;
const db = () => admin.firestore();
const marcaLink = (t) => require("crypto").createHash("sha256").update("mty-link:" + String(t)).digest("hex").slice(0, 32);
const agora = () => new Date().toISOString();
const txt = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);
const txtLongo = (v, n) => String(v == null ? "" : v).replace(/\r/g, "").trim().slice(0, n);

/* "https://youtu.be/ID", "youtube.com/watch?v=ID", "/shorts/ID", "/embed/ID" ou o próprio ID → ID do vídeo (11 caracteres) */
function idDoYoutube(v) {
  const s = String(v || "").trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  const m = /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([A-Za-z0-9_-]{11})/.exec(s);
  return m ? m[1] : "";
}
const NIVEIS = ["iniciante", "intermediario", "avancado", "todos"];
const CATEGORIAS = ["tecnica", "tatica", "mental", "geral"];
/* quiz de uma aula: até 5 perguntas de 2 a 5 opções; c = índice da certa (fica só no servidor) */
function limparQuiz(q, titulo) {
  return (Array.isArray(q) ? q : []).slice(0, 5).map((x) => {
    const op = (Array.isArray(x && x.op) ? x.op : []).map((o) => txt(o, 220)).filter(Boolean).slice(0, 5);
    const c = x && Number.isInteger(x.c) ? x.c : -1;
    if (!txt(x && x.p, 300) || op.length < 2) throw new Erro(400, "Pergunta incompleta no quiz da aula “" + txt(titulo, 60) + "” (precisa do texto e de pelo menos 2 opções).");
    if (!(c >= 0 && c < op.length)) throw new Erro(400, "Marque a resposta certa em todas as perguntas do quiz da aula “" + txt(titulo, 60) + "”.");
    return { p: txt(x.p, 300), op, c: Math.floor(c) };
  });
}
/* ilustrações das aulas: só os arquivos do próprio site (mty/assets/cursos, as fases em mty/assets/cursos/fases e as fotos mty/assets/foto-*.jpg) */
const IMAGEM = /^(assets\/(cursos\/[a-z0-9-]+\.svg|cursos\/fases\/[a-z0-9-]+\.jpg|foto-[a-z0-9-]+\.jpg)|img:[a-z0-9]{24})$/;
/* aula passo a passo: cada etapa com título, imagem (opcional, mesma regra das ilustrações), crédito, explicação,
   o que conferir (até 5) e o erro comum com a correção (ou uma lista de erros, na etapa de diagnóstico) */
const MAX_ETAPAS = 12;
function limparErro(e) { e = e || {}; const sinal = txt(e.sinal, 200), correcao = txt(e.correcao, 240); return sinal ? { sinal, correcao } : null; }
function limparEtapas(l) {
  return (Array.isArray(l) ? l : []).slice(0, MAX_ETAPAS).map((e) => {
    e = e || {};
    const o = { titulo: txt(e.titulo, 80), texto: txtLongo(e.texto, 800) }, pontos = (Array.isArray(e.pontos) ? e.pontos : []).map((x) => txt(x, 160)).filter(Boolean).slice(0, 5);
    if (pontos.length) o.pontos = pontos;
    const img = String(e.img || ""); if (IMAGEM.test(img)) { o.img = img; const cr = txt(e.credito, 160); if (cr) o.credito = cr; }
    const er = limparErro(e.erro); if (er) o.erro = er;
    const ers = (Array.isArray(e.erros) ? e.erros : []).map(limparErro).filter(Boolean).slice(0, 6); if (ers.length) o.erros = ers;
    return o;
  }).filter((e) => e.titulo && (e.texto || e.pontos || e.erros));
}
/* imagens enviadas pela coordenação (sequência das fases de uma análise de movimento): ficam em digitalImagens/{id} e são
   servidas em GET ?img={id} (id aleatório de 24 caracteres; a aula aponta para "img:{id}") */
const IMG_ID = /^[a-z0-9]{24}$/, IMG_MAX = 900000;
function novoIdImagem() { return require("crypto").randomBytes(18).toString("base64").toLowerCase().replace(/[^a-z0-9]/g, "").padEnd(24, "0").slice(0, 24); }
async function imagemCurso(claims, b) {
  if (b.autorizado !== true) throw new Erro(400, "Confirme que você tem a autorização de uso de imagem do atleta.");
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(b.dados || ""));
  if (!m) throw new Erro(400, "Imagem inválida.");
  if (m[1].length > IMG_MAX) throw new Erro(400, "Imagem grande demais.");
  const c = await lerConteudo(), t = c.trilhas.find((x) => x.id === String(b.trilhaId || "")), a = t && t.aulas.find((x) => x.id === String(b.aulaId || ""));
  if (!a) throw new Erro(404, "Não encontrei esta aula.");
  const id = novoIdImagem(), o = b.origem || {};
  await db().collection("digitalImagens").doc(id).set({ dados: m[1], tipo: "image/jpeg", titulo: txt(b.titulo, 120), trilhaId: t.id, aulaId: a.id,
    origem: { org: txt(o.org, 40), alunoId: txt(o.alunoId, 120), analiseId: txt(o.analiseId, 120), golpe: txt(o.golpe, 20) }, autorizadoPor: claims.email || claims.uid, criadoEm: agora() });
  a.imagens = ["img:" + id].concat((a.imagens || []).filter((x) => x !== "img:" + id)).slice(0, 3);
  await db().collection("digitalConteudo").doc("academia").set({ trilhas: c.trilhas, venda: c.venda, cursosMty: c.cursosMty, cursosMtyInseridos: c.cursosMtyInseridos, atualizadoEm: agora(), atualizadoPor: claims.email || claims.uid });
  return { ok: true, id, imagens: a.imagens };
}
function limparConteudo(b) {
  const trilhas = (Array.isArray(b.trilhas) ? b.trilhas : []).slice(0, MAX_TRILHAS).map((t, i) => {
    const id = ID.test(String(t.id || "")) ? String(t.id) : "tr" + Date.now().toString(36) + i;
    const aulas = (Array.isArray(t.aulas) ? t.aulas : []).slice(0, MAX_AULAS).map((a, j) => {
      const yt = idDoYoutube(a.youtube);
      if (a.youtube && !yt) throw new Erro(400, "Link do YouTube inválido na aula “" + txt(a.titulo, 60) + "”.");
      return {
        id: ID.test(String(a.id || "")) ? String(a.id) : id + "-a" + Date.now().toString(36) + j,
        titulo: txt(a.titulo, 120) || "Aula " + (j + 1), descricao: txtLongo(a.descricao, 6000), youtube: yt, quiz: limparQuiz(a.quiz, a.titulo),
        exercicios: (Array.isArray(a.exercicios) ? a.exercicios : []).map((c) => String(c).toUpperCase()).filter((c) => /^[A-Z]{2,4}\d{3}$/.test(c)).slice(0, 12),
        duracao: txt(a.duracao, 20),
        imagens: (Array.isArray(a.imagens) ? a.imagens : []).map(String).filter((x) => IMAGEM.test(x)).slice(0, 3),
        etapas: limparEtapas(a.etapas),
      };
    });
    return { id, titulo: txt(t.titulo, 120) || "Curso " + (i + 1), descricao: txtLongo(t.descricao, 1500), nivel: NIVEIS.includes(t.nivel) ? t.nivel : "todos", categoria: CATEGORIAS.includes(t.categoria) ? t.categoria : "geral", publicada: !!t.publicada, aulas };
  });
  const v = b.venda || {};
  const checkoutUrl = txt(v.checkoutUrl, 400);
  if (checkoutUrl && !/^https:\/\/[^\s]+$/.test(checkoutUrl)) throw new Erro(400, "O link de pagamento precisa começar com https://");
  return { trilhas, venda: { preco: txt(v.preco, 40), checkoutUrl, observacao: txtLongo(v.observacao, 600) } };
}
/* Os cursos da Metodologia MTY (_cursos-mty.js) entram uma vez, já publicados, e a marca cursosMty impede que voltem
   depois de a coordenação apagar um deles; trocar a VERSAO insere só os cursos novos (pelo id), completa as ilustrações
   das aulas MTY que ainda não têm nenhuma e dá as etapas (aula passo a passo) às aulas MTY que ainda não têm. */
const CMTY = require("./_cursos-mty.js");
async function lerConteudo() {
  const ref = db().collection("digitalConteudo").doc("academia");
  const s = await ref.get();
  const d = s.exists ? s.data() : {};
  let trilhas = d.trilhas || [], cursosMty = d.cursosMty || null, inseridos = d.cursosMtyInseridos || [];
  const venda = d.venda || { preco: "", checkoutUrl: "", observacao: "" };
  if (cursosMty !== CMTY.VERSAO && process.env.DIGITAL_SEM_CURSOS_MTY !== "1") {
    const ids = new Set(trilhas.map((t) => t.id)), feitos = new Set(inseridos);
    const novos = CMTY.CURSOS.filter((c) => !ids.has(c.id) && !feitos.has(c.id));
    /* aulas MTY já inseridas: sem imagem, ganham as da versão nova; com imagem (inclusive as escolhidas pela coordenação), recebem
       por cima só as imagens que as versões seguintes trouxeram (CMTY.NOVAS) — uma vez só; se a coordenação tirar, não voltam */
    const novasImg = {};
    CMTY.ORDEM.slice(CMTY.ORDEM.indexOf(cursosMty) + 1).forEach((v) => Object.entries(CMTY.NOVAS[v] || {}).forEach(([id, l]) => { novasImg[id] = (novasImg[id] || []).concat(l); }));
    const comImagens = trilhas.map((t) => ({ ...t, aulas: (t.aulas || []).map((a) => {
      if (CMTY.ETAPAS[a.id] && !(a.etapas || []).length) a = { ...a, etapas: CMTY.ETAPAS[a.id] };
      if (CMTY.IMAGENS[a.id] && !(a.imagens || []).length) return { ...a, imagens: CMTY.IMAGENS[a.id] };
      if (novasImg[a.id]) return { ...a, imagens: novasImg[a.id].filter((x) => !(a.imagens || []).includes(x)).concat(a.imagens || []).slice(0, 3) };
      return a;
    }) }));
    trilhas = limparConteudo({ trilhas: comImagens.concat(novos), venda }).trilhas;
    cursosMty = CMTY.VERSAO; inseridos = inseridos.concat(novos.map((c) => c.id));
    await ref.set({ ...d, trilhas, venda, cursosMty, cursosMtyInseridos: inseridos, atualizadoEm: agora() });
  }
  return { trilhas, venda, cursosMty, cursosMtyInseridos: inseridos };
}
/* o que um visitante vê: nome e tamanho das trilhas publicadas, nunca o vídeo nem os treinos */
function vitrine(c) {
  return { trilhas: c.trilhas.filter((t) => t.publicada).map((t) => ({ id: t.id, titulo: t.titulo, descricao: t.descricao, nivel: t.nivel, categoria: t.categoria || "geral", aulas: t.aulas.length, comVideo: t.aulas.filter((a) => a.youtube).length })), venda: c.venda };
}
/* para o aluno: só os cursos publicados, e o quiz sem a resposta certa (ela é conferida aqui no servidor) */
const publicadas = (c) => c.trilhas.filter((t) => t.publicada).map((t) => ({ ...t, aulas: t.aulas.map((a) => ({ ...a, quiz: (a.quiz || []).map((q) => ({ p: q.p, op: q.op })) })) }));
function aulaPublicada(c, aulaId) { for (const t of c.trilhas) if (t.publicada) for (const a of t.aulas) if (a.id === aulaId) return a; return null; }

async function quem(event) {
  const cab = (event.headers && (event.headers.authorization || event.headers.Authorization)) || "";
  const tk = cab.startsWith("Bearer ") ? cab.slice(7) : "";
  if (!tk) return null;
  try { return await admin.auth().verifyIdToken(tk); } catch (e) { throw new Erro(401, "Sua sessão expirou. Entre de novo."); }
}
const ehCoordenacao = (c) => !!(c && ORGS[c.orgId] && c.role === "coordenador");

async function alunosDaOrg(org) {
  try { return await LA.lerAlunos(db().collection("orgs").doc(org).collection("dados")); } catch (e) { return []; }
}
/* acesso por e-mail: os e-mails que o professor cadastrou na ficha do aluno */
const MAX_EMAILS_ACESSO = 2;
const emailLimpo = (e) => String(e || "").trim().toLowerCase();
const emailsDoAluno = (a) => (a && Array.isArray(a.emailsAcesso) ? a.emailsAcesso : []).map(emailLimpo).filter((e) => EMAIL.test(e)).slice(0, MAX_EMAILS_ACESSO);
/* e-mail confirmado de quem entrou (a conta da equipe não entra por aqui) */
const emailConfirmado = (claims) => (claims && !claims.orgId && claims.email && claims.email_verified === true ? emailLimpo(claims.email) : "");
async function alunosDoEmail(email, listas) {
  email = emailLimpo(email);
  if (!EMAIL.test(email)) return [];
  const out = [];
  for (const org of Object.keys(ORGS)) {
    const lista = await (listas && listas[org] ? listas[org] : alunosDaOrg(org));
    lista.forEach((a) => { if (a && a.id && emailsDoAluno(a).includes(email)) out.push({ org, aluno: a }); });
  }
  return out;
}
/* garante a conta de login do e-mail (sem senha conhecida: a pessoa cria a senha pelo e-mail do Firebase) */
async function garantirContaDoEmail(email) {
  let u = null;
  try { u = await admin.auth().getUserByEmail(email); }
  catch (e) { if (!(e && (e.code === "auth/user-not-found" || /no user record/i.test(String(e.message))))) throw e; }
  if (!u) {
    u = await admin.auth().createUser({ email, password: require("crypto").randomBytes(24).toString("base64") });
    await refConta(u.uid).set({ nome: "", email, criadoEm: agora(), criadaPor: "acesso-por-email", vinculos: [], vinculoChaves: [], progresso: {} });
  }
  return u;
}
async function primeiroAcesso(b) {
  const email = emailLimpo(b.email);
  if (!EMAIL.test(email)) throw new Erro(400, "E-mail inválido.");
  if ((await alunosDoEmail(email)).length) await garantirContaDoEmail(email);
  return { ok: true };
}
async function convidarAluno(claims, b) {
  if (!claims.orgId || !ORGS[claims.orgId]) throw new Erro(403, "Só a equipe da unidade convida alunos.");
  const email = emailLimpo(b.email), alunoId = String(b.alunoId || "");
  if (!EMAIL.test(email)) throw new Erro(400, "E-mail inválido.");
  const al = (await alunosDaOrg(claims.orgId)).find((a) => a && a.id === alunoId);
  if (!al) throw new Erro(404, "Não encontrei este aluno na lista da unidade. Espere salvar e tente de novo.");
  if (!emailsDoAluno(al).includes(email)) throw new Erro(409, "Este e-mail ainda não está salvo na ficha do aluno. Espere salvar e tente de novo.");
  await garantirContaDoEmail(email);
  return { ok: true };
}
/* Link de acesso sem e-mail (22/12/2026: o e-mail do Firebase não chegava para uma mãe no Yahoo): a equipe gera o link e manda pelo
   WhatsApp. Conta nunca usada (o convite cria com senha aleatória) → link para criar a senha, que também confirma o e-mail.
   Conta já usada e ainda sem confirmar → só o link de confirmar o e-mail (a equipe nunca troca a senha de quem já entrou: a mesma
   conta serve ao Percebi). Já confirmada → nada a gerar. Cada link gerado fica anotado em acessoLinks. */
async function linkAcessoAluno(claims, b) {
  if (!claims.orgId || !ORGS[claims.orgId]) throw new Erro(403, "Só a equipe da unidade gera o link de acesso.");
  const email = emailLimpo(b.email), alunoId = String(b.alunoId || "");
  if (!EMAIL.test(email)) throw new Erro(400, "E-mail inválido.");
  const al = (await alunosDaOrg(claims.orgId)).find((a) => a && a.id === alunoId);
  if (!al) throw new Erro(404, "Não encontrei este aluno na lista da unidade. Espere salvar e tente de novo.");
  if (!emailsDoAluno(al).includes(email)) throw new Erro(409, "Este e-mail ainda não está salvo na ficha do aluno. Espere salvar e tente de novo.");
  const u = await garantirContaDoEmail(email);
  if (u.emailVerified) return { ok: true, tipo: "pronto" };
  const usada = !!(u.metadata && u.metadata.lastSignInTime);
  const link = usada ? await admin.auth().generateEmailVerificationLink(email) : await admin.auth().generatePasswordResetLink(email);
  try {
    await db().collection("acessoLinks").add({ org: claims.orgId, alunoId, email, tipo: usada ? "confirmar" : "senha", por: claims.uid, porEmail: claims.email || "", em: agora() });
  } catch (e) { /* a anotação não impede o link */ }
  return { ok: true, tipo: usada ? "confirmar" : "senha", link };
}
/* acesso de quem está logado: equipe › aluno da unidade (ainda na lista) › assinante em dia › cortesia */
/* Academia Digital PAUSADA para alunos e famílias (pedido do Richard em 16/11/2026: "Desative o acesso da academia digital do Team Yoda
   por enquanto... somente deixe disponível a área de aluno"). Continuam: a Área do aluno (/minha-area/: criar conta, entrar, ligar ao
   aluno, Meu plano), a equipe das unidades (professores e coordenação, para preparar o conteúdo) e tudo o que já está guardado
   (contas, vínculos, progresso, análises e conteúdo; nada é apagado). Para reabrir: false aqui e ACADEMIA_ABERTA = true no
   mty/portal/index.html e no mty/aluno.html (a /digital/ e a /minha-area/ leem "pausada" do servidor). */
const ACADEMIA_PAUSADA = process.env.DIGITAL_PAUSADA !== "0"; // os testes antigos rodam com DIGITAL_PAUSADA=0 (Academia aberta)
function pausadaPara(claims) { return ACADEMIA_PAUSADA && !(claims && claims.orgId && ORGS[claims.orgId]); }
async function acessoDe(claims, conta) {
  if (claims.orgId && ORGS[claims.orgId]) return { tipo: "equipe", unidade: ORGS[claims.orgId] };
  for (const v of (conta && conta.vinculos) || []) {
    const lista = await alunosDaOrg(v.org);
    const al = lista.find((a) => a && a.id === v.alunoId);
    if (al) return { tipo: "unidade", unidade: ORGS[v.org] || v.org, aluno: String(al.nome || "").split(/\s+/)[0], org: v.org, alunoId: v.alunoId };
  }
  const pe = emailConfirmado(claims) ? (await alunosDoEmail(emailConfirmado(claims)))[0] : null;
  if (pe) return { tipo: "unidade", unidade: ORGS[pe.org] || pe.org, aluno: String(pe.aluno.nome || "").split(/\s+/)[0], org: pe.org, alunoId: pe.aluno.id };
  const hoje = agora().slice(0, 10), a = conta && conta.assinatura;
  if (a && a.status === "ativa" && (!a.ate || a.ate >= hoje)) return { tipo: "assinante", ate: a.ate || null };
  const c = conta && conta.cortesia;
  if (c && (!c.ate || c.ate >= hoje)) return { tipo: "cortesia", ate: c.ate || null };
  return { tipo: "nenhum" };
}
/* aluno da unidade: o resumo do plano presencial (o mesmo do link do aluno, só os números) para o painel da Academia Digital */
/* alunos ligados à conta, com o primeiro nome e se o link ainda é o mesmo (senão, a Área do aluno pede o link novo) */
async function unidadesDaConta(conta, claims) {
  const listas = {}, email = emailConfirmado(claims);
  const daLista = (org) => (listas[org] = listas[org] || alunosDaOrg(org));
  const ligados = await Promise.all((conta.vinculos || []).map(async (v) => {
    const al = (await daLista(v.org)).find((a) => a && a.id === v.alunoId);
    /* o e-mail confirmado na ficha vale no lugar do link: o aluno abre mesmo que o link tenha mudado */
    if (al && email && emailsDoAluno(al).includes(email))
      return { org: v.org, alunoId: v.alunoId, unidade: ORGS[v.org] || v.org, nome: String(al.nome || "").split(/\s+/)[0], naLista: true, linkAtual: !!al.linkToken, confirmar: false, porEmail: true };
    return { org: v.org, alunoId: v.alunoId, unidade: ORGS[v.org] || v.org, nome: al ? String(al.nome || "").split(/\s+/)[0] : "", naLista: !!al,
      linkAtual: !!(al && al.linkToken && v.marca && marcaLink(al.linkToken) === v.marca), confirmar: !v.marca };
  }));
  if (!email) return ligados;
  for (const org of Object.keys(ORGS)) daLista(org);
  const porEmail = (await alunosDoEmail(email, listas)).filter((x) => !ligados.some((l) => l.org === x.org && l.alunoId === x.aluno.id));
  return ligados.concat(porEmail.map((x) => ({ org: x.org, alunoId: x.aluno.id, unidade: ORGS[x.org] || x.org, nome: String(x.aluno.nome || "").split(/\s+/)[0],
    naLista: true, linkAtual: !!x.aluno.linkToken, confirmar: false, porEmail: true })));
}
async function resumoPresencial(ac) {
  try {
    const ctx = await VA.carregarContexto(ac.org, ac.alunoId, null, true);
    const r = await VA.responderGet(ac.org, ac.alunoId, {}, ctx);
    const d = JSON.parse(r.body || "{}");
    return {
      temPlano: !!d.temPlano, tipoPlano: d.tipoPlano || "", totalAulas: d.totalAulas || 0, aulasFeitas: d.aulasFeitas || 0,
      proximaAula: d.proximaAula || null, agora: d.aulaEmVigor ? d.aulaEmVigor.titulo || "" : "", turma: d.planoDaTurma ? d.planoDaTurma.nome : null,
    };
  } catch (e) { return null; }
}
const refConta = (uid) => db().collection("digitalContas").doc(uid);
async function lerConta(claims) {
  const r = refConta(claims.uid), s = await r.get();
  if (s.exists) return s.data();
  const nova = { nome: txt(claims.name, 80) || String(claims.email || "").split("@")[0], email: String(claims.email || "").toLowerCase(), criadoEm: agora(), vinculos: [], vinculoChaves: [], progresso: {} };
  if (!claims.orgId) await r.set(nova);
  return nova;
}

async function criarConta(b) {
  const nome = txt(b.nome, 80), email = String(b.email || "").trim().toLowerCase(), senha = String(b.senha || "");
  if (nome.length < 2) throw new Erro(400, "Escreva o seu nome.");
  if (!EMAIL.test(email)) throw new Erro(400, "E-mail inválido.");
  if (senha.length < 8) throw new Erro(400, "A senha precisa ter pelo menos 8 caracteres.");
  let u;
  try { u = await admin.auth().createUser({ email, password: senha, displayName: nome }); }
  catch (e) {
    if (e && (e.code === "auth/email-already-exists" || /already/i.test(String(e.message)))) throw new Erro(409, "Já existe uma conta com este e-mail. Entre com ela.");
    throw new Erro(400, "Não foi possível criar a conta com estes dados.");
  }
  await refConta(u.uid).set({ nome, email, criadoEm: agora(), vinculos: [], vinculoChaves: [], progresso: {} });
  return { ok: true };
}

async function vincular(claims, conta, b) {
  if (claims.orgId) throw new Erro(400, "Conta da equipe já tem acesso: não precisa ligar a um aluno.");
  const l = b.link || {};
  if (!ORGS[l.org] || !ID.test(String(l.id || "")) || !l.t) throw new Erro(400, "Link do aluno inválido.");
  await VA.carregarContexto(String(l.org), String(l.id), String(l.t)).catch(() => { throw new Erro(404, "Este link do aluno não vale mais. Peça um novo ao seu professor."); });
  const chave = l.org + ":" + l.id, marca = marcaLink(l.t);
  if (!(conta.vinculoChaves || []).includes(chave)) {
    const outras = await db().collection("digitalContas").where("vinculoChaves", "array-contains", chave).get();
    if (outras.size >= MAX_CONTAS_POR_ALUNO) throw new Erro(409, "Este aluno já tem " + MAX_CONTAS_POR_ALUNO + " contas ligadas na Academia Digital. Fale com o professor.");
    conta.vinculos = (conta.vinculos || []).concat([{ org: l.org, alunoId: String(l.id), desde: agora(), marca }]);
    conta.vinculoChaves = (conta.vinculoChaves || []).concat([chave]);
    await refConta(claims.uid).set({ vinculos: conta.vinculos, vinculoChaves: conta.vinculoChaves }, { merge: true });
  } else if ((conta.vinculos || []).some((v) => v.org + ":" + v.alunoId === chave && v.marca !== marca)) {
    conta.vinculos = conta.vinculos.map((v) => (v.org + ":" + v.alunoId === chave ? { ...v, marca } : v));
    await refConta(claims.uid).set({ vinculos: conta.vinculos }, { merge: true });
  }
  return { ok: true, acesso: await acessoDe(claims, conta) };
}

/* Área do aluno: devolve o endereço do Meu plano do aluno ligado à conta (o mesmo link que o professor manda) */
async function meuLink(claims, conta, b) {
  const org = String(b.org || ""), alunoId = String(b.alunoId || "");
  const v = (conta.vinculos || []).find((x) => x.org === org && x.alunoId === alunoId);
  const al = ORGS[org] ? (await alunosDaOrg(org)).find((a) => a && a.id === alunoId) : null;
  const email = emailConfirmado(claims);
  if (al && email && emailsDoAluno(al).includes(email)) {
    if (!al.linkToken) throw new Erro(409, "O acesso deste aluno precisa ser liberado de novo. Fale com o professor.");
    return { url: "/aluno.html?org=" + encodeURIComponent(org) + "&id=" + encodeURIComponent(alunoId) + "&t=" + encodeURIComponent(al.linkToken) };
  }
  if (!v) throw new Erro(403, "Esta conta não está ligada a este aluno.");
  if (!al) throw new Erro(404, "Não encontrei o aluno na lista da unidade. Fale com o professor.");
  if (!v.marca) throw new Erro(409, "Para abrir o plano por aqui, confirme o link do aluno uma vez: cole o link que o professor mandou.");
  if (!al.linkToken || marcaLink(al.linkToken) !== v.marca) throw new Erro(409, "O link do aluno mudou. Cole o link novo que o professor mandou para continuar.");
  return { url: "/aluno.html?org=" + encodeURIComponent(org) + "&id=" + encodeURIComponent(alunoId) + "&t=" + encodeURIComponent(al.linkToken) };
}

async function membros() {
  const s = await db().collection("digitalContas").limit(1000).get();
  const lista = [];
  for (const d of s.docs) {
    const c = d.data(), ac = await acessoDe({ uid: d.id }, c);
    lista.push({ uid: d.id, nome: c.nome || "", email: c.email || "", criadoEm: c.criadoEm || "", acesso: ac, aulasFeitas: Object.keys(c.progresso || {}).filter((k) => c.progresso[k]).length });
  }
  lista.sort((a, b) => String(b.criadoEm).localeCompare(String(a.criadoEm)));
  return { membros: lista };
}
async function cortesia(claims, b) {
  const email = String(b.email || "").trim().toLowerCase();
  if (!EMAIL.test(email)) throw new Erro(400, "E-mail inválido.");
  const s = await db().collection("digitalContas").where("email", "==", email).limit(1).get();
  if (!s.size) throw new Erro(404, "Ninguém com este e-mail criou conta na Academia Digital ainda.");
  const ref = s.docs[0].ref;
  await ref.set({ cortesia: b.sim ? { por: claims.email || claims.uid, em: agora(), ate: /^\d{4}-\d{2}-\d{2}$/.test(String(b.ate || "")) ? b.ate : null } : null }, { merge: true });
  return { ok: true };
}

exports.handler = async function (event) {
  try {
    app();
    if (event.httpMethod === "GET" && (event.queryStringParameters || {}).img) {
      const id = String(event.queryStringParameters.img);
      if (!IMG_ID.test(id)) return { statusCode: 400, headers: { "content-type": "text/plain" }, body: "imagem inválida" };
      const d = await db().collection("digitalImagens").doc(id).get();
      if (!d.exists) return { statusCode: 404, headers: { "content-type": "text/plain", "cache-control": "no-store" }, body: "não encontrada" };
      return { statusCode: 200, headers: { "content-type": d.data().tipo || "image/jpeg", "cache-control": "public, max-age=31536000, immutable" }, body: d.data().dados, isBase64Encoded: true };
    }
    const claims = await quem(event);
    if (event.httpMethod === "GET") {
      const c = await lerConteudo();
      if (!claims || (event.queryStringParameters || {}).vitrine) return resposta(200, { ...vitrine(c), pausada: ACADEMIA_PAUSADA });
      const conta = await lerConta(claims), acesso = await acessoDe(claims, conta), pausada = pausadaPara(claims);
      const liberado = acesso.tipo !== "nenhum" && !pausada;
      const qsp = event.queryStringParameters || {};
      if (qsp.movRel || qsp.movClip) {
        if (!liberado) throw new Erro(403, "Sem acesso à Academia Digital.");
        const id = String(qsp.movRel || qsp.movClip);
        if (!ID.test(id)) throw new Erro(400, "Análise inválida.");
        const d = await db().collection(qsp.movRel ? "digitalMovRel" : "digitalMovClip").doc(claims.uid + "_" + id).get();
        if (!d.exists) throw new Erro(404, "Não encontrei esta análise.");
        return resposta(200, qsp.movRel ? { relatorio: d.data().v } : { clip: d.data().v });
      }
      if ((event.queryStringParameters || {}).catalogo) {
        if (!liberado) throw new Erro(403, "Sem acesso à Academia Digital.");
        return resposta(200, { exercicios: require("./_exercicios-digital.json") });
      }
      return resposta(200, {
        conta: { nome: conta.nome, email: conta.email }, acesso, coordenacao: ehCoordenacao(claims), pausada, pausadaParaAlunos: ACADEMIA_PAUSADA,
        unidades: await unidadesDaConta(conta, claims), emailConfirmado: !!(claims.email_verified === true),
        conteudo: liberado ? { trilhas: publicadas(c) } : null, vitrine: liberado ? null : vitrine(c), venda: c.venda, progresso: conta.progresso || {},
        quiz: conta.quiz || {},
        sessoes: (conta.sessoes || []).slice(-60),
        movimentos: conta.movimentos || [],
        presencial: acesso.tipo === "unidade" && !pausada ? await resumoPresencial(acesso) : null,
      });
    }
    if (event.httpMethod !== "POST") return resposta(405, { erro: "Método não permitido." });
    let b; try { b = JSON.parse(event.body || "{}"); } catch (e) { throw new Erro(400, "Pedido inválido."); }
    if (b.acao === "criar") return resposta(200, await criarConta(b));
    if (b.acao === "primeiroAcesso") return resposta(200, await primeiroAcesso(b));
    if (b.acao === "interesse") {
      const email = String(b.email || "").trim().toLowerCase();
      if (!EMAIL.test(email)) throw new Erro(400, "E-mail inválido.");
      await db().collection("digitalInteresses").doc(email.replace(/[^a-z0-9@._-]/g, "_")).set({ email, nome: txt(b.nome, 80), em: agora() }, { merge: true });
      return resposta(200, { ok: true });
    }
    if (!claims) throw new Erro(401, "Entre com a sua conta.");
    if (b.acao === "salvarConteudo" || b.acao === "membros" || b.acao === "cortesia" || b.acao === "conteudoCompleto" || b.acao === "imagemCurso") {
      if (!ehCoordenacao(claims)) throw new Erro(403, "Só a coordenação mexe na Academia Digital.");
      if (b.acao === "imagemCurso") return resposta(200, await imagemCurso(claims, b));
      if (b.acao === "conteudoCompleto") { const c = await lerConteudo(); return resposta(200, { trilhas: c.trilhas, venda: c.venda }); }
      if (b.acao === "membros") return resposta(200, await membros());
      if (b.acao === "cortesia") return resposta(200, await cortesia(claims, b));
      const limpo = limparConteudo(b), atual = await lerConteudo();
      await db().collection("digitalConteudo").doc("academia").set({ ...limpo, cursosMty: atual.cursosMty, cursosMtyInseridos: atual.cursosMtyInseridos, atualizadoEm: agora(), atualizadoPor: claims.email || claims.uid });
      return resposta(200, { ok: true, ...limpo });
    }
    if (b.acao === "convidarAluno") return resposta(200, await convidarAluno(claims, b));
    if (b.acao === "linkAcessoAluno") return resposta(200, await linkAcessoAluno(claims, b));
    const conta = await lerConta(claims);
    if (b.acao === "vincular") return resposta(200, await vincular(claims, conta, b));
    if (b.acao === "meuLink") return resposta(200, await meuLink(claims, conta, b));
    if (b.acao === "desvincular") {
      const chave = String(b.org) + ":" + String(b.alunoId);
      await refConta(claims.uid).set({ vinculos: (conta.vinculos || []).filter((v) => v.org + ":" + v.alunoId !== chave), vinculoChaves: (conta.vinculoChaves || []).filter((k) => k !== chave) }, { merge: true });
      return resposta(200, { ok: true });
    }
    if (pausadaPara(claims) && /^(mov(Salvar|Relatorio|Clip|Remover)|sessao|quiz|progresso)$/.test(String(b.acao))) throw new Erro(403, "A Academia Digital está pausada por enquanto.");
    if (/^mov(Salvar|Relatorio|Clip|Remover)$/.test(String(b.acao))) {
      /* análise de movimento (a mesma do QuadraLab Player): roda no aparelho; aqui ficam só o resumo (histórico e evolução),
         o relatório completo e o trecho do golpe, na conta de quem analisou. A equipe pode testar, mas nada é guardado. */
      if ((await acessoDe(claims, conta)).tipo === "nenhum") throw new Erro(403, "Sem acesso à Academia Digital.");
      if (b.acao === "movSalvar") {
        const r = b.resumo || {}, tam = JSON.stringify(r).length;
        if (!ID.test(String(r.id || "")) || tam > 40000) throw new Erro(400, "Análise inválida.");
        const movimentos = (conta.movimentos || []).filter((m) => m.id !== r.id).concat([r]).slice(-40);
        if (!claims.orgId) await refConta(claims.uid).set({ movimentos }, { merge: true });
        return resposta(200, { ok: true, movimentos });
      }
      const id = String(b.id || "");
      if (!ID.test(id)) throw new Erro(400, "Análise inválida.");
      if (b.acao === "movRemover") {
        const movimentos = (conta.movimentos || []).filter((m) => m.id !== id);
        if (!claims.orgId) {
          await refConta(claims.uid).set({ movimentos }, { merge: true });
          for (const col of ["digitalMovRel", "digitalMovClip"]) { const ref = db().collection(col).doc(claims.uid + "_" + id); if (ref.delete) await ref.delete(); }
        }
        return resposta(200, { ok: true, movimentos });
      }
      const v = String(b.acao === "movRelatorio" ? b.relatorio || "" : b.clip || "");
      if (!v || v.length > 900000) throw new Erro(400, "Relatório grande demais para guardar.");
      if (!(conta.movimentos || []).some((m) => m.id === id)) throw new Erro(404, "Salve a análise antes do relatório.");
      if (!claims.orgId) await db().collection(b.acao === "movRelatorio" ? "digitalMovRel" : "digitalMovClip").doc(claims.uid + "_" + id).set({ v, em: agora() });
      return resposta(200, { ok: true });
    }
    if (b.acao === "sessao") {
      /* treino guiado feito pelo aluno: minutos, exercícios e acertos (para o painel; nada além disso) */
      if (!ID.test(String(b.sessaoId || ""))) throw new Erro(400, "Sessão inválida.");
      if ((await acessoDe(claims, conta)).tipo === "nenhum") throw new Erro(403, "Sem acesso à Academia Digital.");
      const minutos = Math.round(Number(b.minutos));
      if (!(minutos >= 1 && minutos <= 240)) throw new Erro(400, "Duração inválida.");
      const itens = (Array.isArray(b.itens) ? b.itens : []).slice(0, 8).map((x) => {
        const c = String((x && x.c) || "").toUpperCase(), t = txt(x && x.t, 80), ac = Number(x && x.acertos), te = Number(x && x.tentativas);
        if (c ? !/^[A-Z]{2,4}\d{3}$/.test(c) : !t) throw new Erro(400, "Exercício inválido.");
        const it = c ? { c, feito: !!(x && x.feito) } : { t, feito: !!(x && x.feito) };
        if (te >= 1 && te <= 200 && ac >= 0 && ac <= te) { it.acertos = Math.round(ac); it.tentativas = Math.round(te); }
        return it;
      });
      const reg = { id: String(b.sessaoId), titulo: txt(b.titulo, 80), minutos, itens, em: agora() };
      if (ID.test(String(b.analiseId || ""))) reg.analiseId = String(b.analiseId);
      const sessoes = ((conta.sessoes || []).concat([reg])).slice(-100);
      if (!claims.orgId) await refConta(claims.uid).set({ sessoes }, { merge: true });
      return resposta(200, { ok: true, sessoes });
    }
    if (b.acao === "quiz") {
      if (!ID.test(String(b.aulaId || ""))) throw new Erro(400, "Aula inválida.");
      if ((await acessoDe(claims, conta)).tipo === "nenhum") throw new Erro(403, "Sem acesso à Academia Digital.");
      const aula = aulaPublicada(await lerConteudo(), String(b.aulaId));
      if (!aula || !(aula.quiz || []).length) throw new Erro(404, "Esta aula não tem quiz.");
      const resp = Array.isArray(b.respostas) ? b.respostas : [];
      const certas = aula.quiz.map((q, i) => Number(resp[i]) === q.c);
      const r = { acertos: certas.filter(Boolean).length, total: aula.quiz.length, em: agora() };
      const quiz = { ...(conta.quiz || {}) };
      if (!quiz[aula.id] || r.acertos >= quiz[aula.id].acertos) quiz[aula.id] = r;
      if (!claims.orgId) await refConta(claims.uid).set({ quiz }, { merge: true });
      return resposta(200, { ok: true, certas, ...r, quiz });
    }
    if (b.acao === "progresso") {
      if (!ID.test(String(b.aulaId || ""))) throw new Erro(400, "Aula inválida.");
      if ((await acessoDe(claims, conta)).tipo === "nenhum") throw new Erro(403, "Sem acesso à Academia Digital.");
      const p = { ...(conta.progresso || {}) }; if (b.feito) p[b.aulaId] = agora(); else delete p[b.aulaId];
      if (!claims.orgId) await refConta(claims.uid).set({ progresso: p }, { merge: true });
      return resposta(200, { ok: true, progresso: p });
    }
    throw new Erro(400, "Ação desconhecida.");
  } catch (e) {
    if (e instanceof Erro) return resposta(e.status, { erro: e.message });
    console.error("digital:", e);
    return resposta(500, { erro: "Não foi possível agora. Tente de novo." });
  }
};
module.exports.interno = { idDoYoutube, limparConteudo, ORGS, emailsDoAluno };
