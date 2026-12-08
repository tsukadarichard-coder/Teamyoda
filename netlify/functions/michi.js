/* Percebi by Alvor (teamyoda.com.br/michi), uso pessoal do Richard: guarda os registros e chama a IA. Regras em _michi.js.

   Login: a mesma conta do Team Yoda (Firebase Auth do projeto), e só os e-mails de MICHI_DONOS (padrão: FINANCEIRO_DONOS).
   GET                                   → { docs: { id: valor }, ia: bool, gastoMes, teto }
   POST { acao: "gravar", id, valor }    → { ok }      (um documento: dia AAAA-MM-DD, perfil, caminhos, experimentos, revisoes, retornos)
   POST { acao: "ia", prompt, nivel }    → { texto }   (a mesma IA da Central; teto mensal em MICHI_TETO_USD, padrão US$ 5)
   Lembretes no celular (Web Push de _push.js; envio em michi-avisos.js; o que avisar fica em perfil.avisos):
   POST { acao: "avisosChave" }                       → { chave }     (chave pública VAPID)
   POST { acao: "avisosInscrever", inscricao }        → { ok }        (pushInscricoes, app "michi", uid)
   POST { acao: "avisosCancelar" | "avisosEstado", endpoint } → { ok } | { inscrito }
   POST { acao: "avisosTeste" }                       → { enviados }  (manda um aviso agora para os aparelhos da pessoa)
   Teste fechado (só o dono): lista em michiConfig/testadores; a conta Firebase nasce sem senha usável e a pessoa cria a senha
   pelo e-mail de nova senha (a página manda pelo navegador).
   POST { acao: "testadoresVer" }                     → { lista }
   POST { acao: "testadorAdicionar", email, nome }    → { lista, criada }
   POST { acao: "testadorRemover", email }            → { lista }     (os registros da pessoa ficam guardados)
   POST { acao: "consentir", maior: true }           → { ok }        (a pessoa do teste aceitou como o teste funciona e tem 18+)
   POST { acao: "abertoSalvar", aberto }              → { aberto }    (só o dono: qualquer pessoa pode criar conta, ou só a lista)
   POST { acao: "apagarTudo" }                        → { apagados }  (apaga todos os registros da própria conta) */
const { admin, app } = require("./_firebase-admin");
const M = require("./_michi");
const P = require("./_push");

const resposta = (statusCode, corpo) => ({ statusCode, headers: { "content-type": "application/json", "cache-control": "no-store" }, body: JSON.stringify(corpo) });
const raiz = (uid) => admin.firestore().collection("michi").doc(uid);
const refTestadores = () => admin.firestore().collection("michiConfig").doc("testadores");
const refGastoGeral = () => admin.firestore().collection("michiConfig").doc("gasto");
async function lerConfig() { const d = await refTestadores().get(), v = d.exists ? d.data() : {}; return { lista: Array.isArray(v.lista) ? v.lista : [], aberto: M.abertoDe(v) }; }
async function lerTestadores() { return (await lerConfig()).lista; }

async function quem(event) {
  const cab = (event.headers && (event.headers.authorization || event.headers.Authorization)) || "";
  const tk = cab.startsWith("Bearer ") ? cab.slice(7) : "";
  if (!tk) throw new M.Erro(401, "Entre com a sua conta.");
  let t; try { t = await admin.auth().verifyIdToken(tk); } catch (e) { throw new M.Erro(401, "Sua sessão expirou. Entre de novo."); }
  t.dono = M.ehDono(t);
  if (!t.dono) { const cfg = await lerConfig(); if (!M.podeEntrar(t, cfg.lista, cfg.aberto)) throw new M.Erro(403, "O teste do Percebi está fechado para contas novas agora. Peça o acesso a quem te convidou."); }
  return t;
}

/* a IA de verdade: SDK oficial, o mesmo modelo da Central, com o modelo reserva do servidor em caso de recusa */
async function iaClaude(prompt, nivel) {
  const mod = require("@anthropic-ai/sdk"), Anthropic = mod.default || mod.Anthropic || mod;
  const client = new Anthropic();
  const r = await client.beta.messages.create({
    model: M.MODELO, max_tokens: 8000, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
    output_config: { effort: M.esforco(nivel) }, messages: [{ role: "user", content: prompt }],
  });
  if (r.stop_reason === "refusal") return { recusa: true, usage: r.usage };
  return { texto: r.content.filter((b) => b.type === "text").map((b) => b.text).join("\n").trim(), usage: r.usage };
}

/* contadores anônimos do caminho (3/12/2026): só números, nunca texto nem quem é a pessoa; o dono não conta */
const refMetricas = () => admin.firestore().collection("michiConfig").doc("metricas");
async function contar(chave, agoraISO) {
  if (!M.METRICAS.includes(chave)) return;
  const ref = refMetricas(), dia = String(agoraISO()).slice(0, 10), FV = admin.firestore.FieldValue;
  if (FV && FV.increment) return ref.set({ total: { [chave]: FV.increment(1) }, dias: { [dia]: { [chave]: FV.increment(1) } } }, { merge: true });
  const d = await ref.get(), v = d.exists ? d.data() : {}, tot = Object.assign({}, v.total || {}), dias = Object.assign({}, v.dias || {});
  tot[chave] = (tot[chave] || 0) + 1; dias[dia] = Object.assign({}, dias[dia] || {}, { [chave]: ((dias[dia] || {})[chave] || 0) + 1 });
  await ref.set({ total: tot, dias }, { merge: true });
}
async function tratar(event, deps) {
  const ia = deps.ia, agoraISO = deps.agoraISO || (() => new Date().toISOString());
  /* a página de apresentação conta a visita sem login (uma vez por aparelho, controlada na página) */
  if (event.httpMethod === "POST" && /"acao"\s*:\s*"visita"/.test(event.body || "")) { await contar("visita", agoraISO); return resposta(200, { ok: true }); }
  const t = await quem(event), r = raiz(t.uid);
  if (event.httpMethod === "GET") {
    const [snap, meta] = await Promise.all([r.collection("docs").get(), r.get()]);
    const docs = {}; snap.forEach((d) => { if (M.idValido(d.id)) docs[d.id] = d.data(); });
    const gasto = (meta.exists && meta.data().gasto) || {};
    const extra = {};
    if (t.dono) { const [cfg, g, mt] = await Promise.all([lerConfig(), refGastoGeral().get(), refMetricas().get()]); extra.aberto = cfg.aberto; extra.gastoGeral = (g.exists && g.data()[M.mesDe(agoraISO())]) || 0; extra.tetoGeral = M.tetoGeral(); extra.metricas = (mt.exists && mt.data().total) || {}; }
    return resposta(200, Object.assign({ docs, ia: !!ia, gastoMes: gasto[M.mesDe(agoraISO())] || 0, teto: M.teto(t.dono), dono: t.dono, consentiu: !!(meta.exists && meta.data().consentiuEm) }, extra));
  }
  if (event.httpMethod !== "POST") return resposta(405, { erro: "Método não aceito." });
  let b; try { b = JSON.parse(event.body || "{}"); } catch (e) { return resposta(400, { erro: "Pedido inválido." }); }
  if (b.acao === "gravar") {
    const valor = M.validarDoc(b.id, b.valor), ref = r.collection("docs").doc(b.id);
    const novoDia = !t.dono && M.ID_DIA.test(b.id) && valor.energia && !(await ref.get()).exists;
    await ref.set(valor);
    if (novoDia) {
      const snap = await r.collection("docs").get(); let n = 0; snap.forEach((d) => { if (M.ID_DIA.test(d.id) && d.data() && d.data().energia) n++; });
      if (M.METRICAS.includes("registros" + n)) await contar("registros" + n, agoraISO);
    }
    return resposta(200, { ok: true });
  }
  if (b.acao === "ia") {
    const prompt = M.validarPrompt(b.prompt);
    if (!ia) return resposta(503, { erro: "A IA não está configurada no servidor.", codigo: "sem_ia" });
    const meta = await r.get(), gasto = (meta.exists && meta.data().gasto) || {}, mes = M.mesDe(agoraISO());
    if (!M.dentroDoTeto(gasto, mes, t.dono)) return resposta(429, { erro: "O teto de gasto com IA deste mês foi atingido.", codigo: "teto" });
    if (!t.dono) { const g = await refGastoGeral().get(); if (((g.exists && g.data()[mes]) || 0) >= M.tetoGeral()) return resposta(429, { erro: "A IA do teste chegou ao limite deste mês.", codigo: "teto" }); }
    const out = await ia(prompt, b.nivel);
    const custo = M.custoUSD(out.usage);
    await r.set({ gasto: M.somarGasto(gasto, mes, custo), atualizadoEm: agoraISO() }, { merge: true });
    if (!t.dono) await refGastoGeral().set({ [mes]: admin.firestore.FieldValue ? admin.firestore.FieldValue.increment(custo) : custo }, { merge: true });
    if (out.recusa) return resposta(422, { erro: "A IA não respondeu a este pedido.", codigo: "recusa" });
    return resposta(200, { texto: out.texto || "" });
  }
  if (b.acao === "abertoSalvar") {
    if (!t.dono) return resposta(403, { erro: "Só o dono do Percebi abre ou fecha o teste." });
    await refTestadores().set({ aberto: b.aberto !== false, atualizadoEm: agoraISO() }, { merge: true });
    return resposta(200, { aberto: b.aberto !== false });
  }
  if (b.acao === "consentir") {
    if (!t.dono && b.maior !== true) return resposta(400, { erro: "O teste do Percebi é para quem tem 18 anos ou mais." });
    if (!t.dono) { const m0 = await r.get(); if (!(m0.exists && m0.data().consentiuEm)) await contar("contas", agoraISO); } await r.set({ consentiuEm: agoraISO(), email: t.email || "" }, { merge: true }); return resposta(200, { ok: true }); }
  if (b.acao === "apagarTudo") {
    const snap = await r.collection("docs").get(), ids = []; snap.forEach((d) => ids.push(d.id));
    for (const id of ids) await r.collection("docs").doc(id).delete();
    return resposta(200, { apagados: ids.length });
  }
  if (String(b.acao || "").startsWith("testador")) {
    if (!t.dono) return resposta(403, { erro: "Só o dono do Percebi libera pessoas para o teste." });
    const ref = refTestadores(), lista = await lerTestadores();
    if (b.acao === "testadoresVer") return resposta(200, { lista });
    if (b.acao === "testadorAdicionar") {
      const email = M.normalizarEmail(b.email), nova = M.adicionarTestador(lista, email, b.nome, agoraISO());
      let criada = false, au = deps.auth || admin.auth();
      try { await au.getUserByEmail(email); } catch (e) {
        if (e && e.code !== "auth/user-not-found") throw e;
        await au.createUser({ email, password: require("crypto").randomBytes(24).toString("base64url"), displayName: String(b.nome || "").trim().slice(0, 80) || undefined });
        criada = true;
      }
      await ref.set({ lista: nova, atualizadoEm: agoraISO() }, { merge: true });
      return resposta(200, { lista: nova, criada });
    }
    if (b.acao === "testadorRemover") { const nova = M.removerTestador(lista, b.email); await ref.set({ lista: nova, atualizadoEm: agoraISO() }, { merge: true }); return resposta(200, { lista: nova }); }
  }
  if (String(b.acao || "").startsWith("avisos")) {
    const col = admin.firestore().collection(P.COLECAO), agora = agoraISO();
    if (b.acao === "avisosChave") return resposta(200, { chave: await P.chavePublica(admin) });
    if (b.acao === "avisosInscrever") {
      if (!M.inscricaoValida(b.inscricao)) return resposta(400, { erro: "Inscrição inválida." });
      const ref = col.doc(P.idDaInscricao(b.inscricao.endpoint)), antes = await ref.get();
      await ref.set({ app: "michi", uid: t.uid, url: "/", endpoint: b.inscricao.endpoint, keys: { p256dh: b.inscricao.keys.p256dh, auth: b.inscricao.keys.auth }, criadoEm: antes.exists ? antes.data().criadoEm || agora : agora, atualizadoEm: agora });
      return resposta(200, { ok: true });
    }
    if (b.acao === "avisosCancelar" || b.acao === "avisosEstado") {
      if (!M.endpointValido(b.endpoint)) return resposta(400, { erro: "Endereço inválido." });
      const ref = col.doc(P.idDaInscricao(b.endpoint)), d = await ref.get(), meu = d.exists && d.data().app === "michi" && d.data().uid === t.uid;
      if (b.acao === "avisosEstado") return resposta(200, { inscrito: meu });
      if (meu) await ref.delete();
      return resposta(200, { ok: true });
    }
    if (b.acao === "avisosTeste") {
      const r = await P.avisar(admin, { app: "michi", uid: t.uid }, { titulo: "Percebi", corpo: "Os lembretes estão funcionando neste aparelho.", url: "/", tag: "michi-teste" });
      return resposta(200, { enviados: (r && r.enviados) || 0 });
    }
  }
  return resposta(400, { erro: "Ação desconhecida." });
}

exports.handler = async (event) => {
  try {
    app();
    return await tratar(event, { ia: process.env.ANTHROPIC_API_KEY ? iaClaude : null });
  } catch (e) {
    if (e instanceof M.Erro) return resposta(e.status, { erro: e.message });
    console.error("michi:", e);
    return resposta(500, { erro: "Algo deu errado no servidor. Tente de novo." });
  }
};
exports._tratar = tratar;
