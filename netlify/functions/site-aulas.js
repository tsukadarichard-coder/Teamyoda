/* Aulas no site do Team Yoda (12/12/2026). Pública, sem login, só para as duas unidades (team-yoda e 39-ranch).
   GET  ?org=…  → as turmas marcadas "Mostrar no site" na gestão, com vagas e as próximas datas para a aula experimental.
                  Nunca sai nome de aluno, telefone, valor ou o nome interno da turma (regras em _site-aulas.js).
   POST { org, tipo, nome, telefone, … } → um pedido (experimental, individual, matrícula, lista de espera ou turma nova),
                  conferido de novo aqui com as turmas de agora e guardado em orgs/{org}/dados/mty:pedidosSite:v1 numa
                  transação; avisa no celular quem cuida da gestão (Team Yoda: Richard e administrativo pela Central;
                  39 Ranch: a coordenação). Nada é cobrado: a gestão fala com a pessoa pelo WhatsApp. */
const { admin, app } = require("./_firebase-admin");
const S = require("./_site-aulas");
const P = require("./_push");

class ErroPublico extends Error { constructor(status, mensagem, campo) { super(mensagem); this.status = status; this.campo = campo; } }

const CHAVE_TURMAS = "mty:turmas:v1";
const CHAVE_OCORRENCIAS = "mty:ocorrencias:v1";

function agoraSP() { return new Date(Date.now() - 3 * 3600000); }
function hojeSP() { return agoraSP().toISOString().slice(0, 10); }

exports.handler = async function (event) {
  try {
    app();
    if (event.httpMethod === "GET") return await handleGet(event);
    if (event.httpMethod === "POST") return await handlePost(event);
    return resposta(405, { erro: "Método não permitido." });
  } catch (e) {
    if (e instanceof ErroPublico) return resposta(e.status, { erro: e.message, ...(e.campo ? { campo: e.campo } : {}) });
    console.error("site-aulas:", e);
    return resposta(500, { erro: "Não foi possível agora. Tente de novo em instantes." });
  }
};

function confereOrg(org) {
  if (!S.UNIDADES[org]) throw new ErroPublico(404, "Unidade não encontrada.");
}
function lerLista(snap) {
  if (!snap || !snap.exists) return [];
  try { const l = JSON.parse(snap.data().value || "[]"); return Array.isArray(l) ? l : []; } catch (e) { return []; }
}
async function turmasDoSite(db, org) {
  const dados = db.collection("orgs").doc(org).collection("dados");
  const [st, so] = await Promise.all([dados.doc(CHAVE_TURMAS).get(), dados.doc(CHAVE_OCORRENCIAS).get()]);
  return S.turmasPublicas(lerLista(st), { hojeISO: hojeSP(), ocorrencias: lerLista(so) });
}

async function handleGet(event) {
  const org = (event.queryStringParameters || {}).org;
  confereOrg(org);
  const turmas = await turmasDoSite(admin.firestore(), org);
  return resposta(200, { unidade: S.UNIDADES[org].nome, turmas });
}

async function handlePost(event) {
  let body;
  try { body = JSON.parse(event.body || "{}"); } catch (e) { throw new ErroPublico(400, "Pedido inválido."); }
  if (String(event.body || "").length > 8000) throw new ErroPublico(413, "Pedido grande demais.");
  confereOrg(body.org);
  /* campo escondido que pessoa nenhuma preenche: robô recebe "ok" e nada é guardado */
  if (body.site) return resposta(200, { ok: true });
  const db = admin.firestore(), org = body.org;
  const publicas = await turmasDoSite(db, org);
  const v = S.validarPedido(body, { publicas, hojeISO: hojeSP(), agoraISO: new Date().toISOString() });
  if (!v.ok) throw new ErroPublico(400, v.erro, v.campo);
  const ref = db.collection("orgs").doc(org).collection("dados").doc(S.CHAVE);
  let novo = true;
  await db.runTransaction(async (tx) => {
    const lista = lerLista(await tx.get(ref));
    if (S.repetido(lista, v.pedido, Date.now())) { novo = false; return; }
    tx.set(ref, { value: JSON.stringify(S.juntarPedido(lista, v.pedido)), atualizado: Date.now() });
  });
  if (novo) await avisar(org, v.pedido);
  return resposta(200, { ok: true, tipo: v.pedido.tipo });
}

/* aviso no celular: é extra; se falhar, o pedido continua guardado */
async function avisar(org, p) {
  const aviso = {
    titulo: "Pedido do site · " + (S.TIPOS[p.tipo] || "aula"),
    corpo: (p.paraQuem === "filho" ? p.alunoNome + " (responsável: " + p.nome + ")" : p.nome) + (p.turmaTitulo ? " · " + p.turmaTitulo : "") + (p.data ? " · " + S.dataCurta(p.data) + " " + p.hora : ""),
    tag: "site-aulas-" + p.id,
  };
  try {
    if (org === "team-yoda") {
      const AV = require("./_central-avisos"), uids = {};
      const snap = await admin.firestore().collection(P.COLECAO).where("app", "==", "central").get();
      snap.forEach((d) => { const x = d.data(); if (x.uid && (x.papel === "richard" || x.papel === "administrativo")) uids[x.uid] = x.papel; });
      for (const uid of Object.keys(uids)) {
        const pd = await admin.firestore().collection("centralAvisos").doc(uid).get(), prefs = AV.prefsDe(pd.exists ? pd.data() : null, uids[uid]);
        if (!prefs.tipos.inscricoes || AV.emSilencio(prefs, Date.now())) continue;
        await P.avisar(admin, { app: "central", uid }, { ...aviso, url: "/ty/gestao?academia=team-yoda&aba=pedidos-site" });
      }
    } else {
      await P.avisar(admin, { app: "treinador", orgId: org, papel: "coordenador" }, { ...aviso, url: "/gestao?aba=pedidos-site" });
    }
  } catch (e) { console.error("site-aulas aviso:", e && e.message); }
}

function resposta(statusCode, corpo) {
  return { statusCode, headers: { "content-type": "application/json", "cache-control": "no-store", "x-robots-tag": "noindex", "referrer-policy": "no-referrer" }, body: JSON.stringify(corpo) };
}
