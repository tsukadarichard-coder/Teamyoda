/* Consultoria: venda da Comunidade pela Eduzz, comunidade (mural, trilhas), tática (3 pontos, situações) e a IA do Richard
   (6/12/2026), com Firebase em memória:
   · regras da assinatura (32 dias por pagamento, renovação soma, reembolso tira, eventos repetidos e fora de ordem);
   · webhook: chave, teste da Eduzz, produto de outro app, conta nova ou a mesma do Team Yoda, cliente liberado e avisos;
   · olhar individual a cada 6 semanas só para o plano comunidade (dúvida não conta; clientes antigos iguais);
   · mural com aviso aos clientes, ao vivo com aviso 1 hora antes, trilhas (aluno escolhe e passa de fase; Richard aplica);
   · tática: tema com pontos obrigatórios; situações na devolutiva;
   · IA: resultado conferido, teto do mês, sem IA o ditado vai para o texto, só o Richard pede.
   Rode: node tests/check-consultoria-venda.js */
const assert = require("assert"), path = require("path");
const fx = path.join(__dirname, "../../netlify/functions/");

const store = {}; const J = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
let nDoc = 0;
function docRef(p) { return { id: p.split("/").pop(), async get() { const v = store[p]; return { exists: v !== undefined, id: p.split("/").pop(), data: () => J(v) }; }, async set(v) { store[p] = J(v); }, async delete() { delete store[p]; } }; }
function colRef(p, f = []) {
  return {
    doc: (id) => docRef(p + "/" + (id || "doc" + String(++nDoc).padStart(10, "0") + "abc")),
    where: (c, o, v) => colRef(p, f.concat([[c, v]])),
    async get() {
      const ks = Object.keys(store).filter((k) => k.startsWith(p + "/") && !k.slice(p.length + 1).includes("/")).filter((k) => f.every(([c, v]) => store[k][c] === v));
      const docs = ks.map((k) => ({ id: k.split("/").pop(), data: () => J(store[k]) }));
      return { docs, size: docs.length, empty: !docs.length, forEach: (fn) => docs.forEach(fn) };
    },
  };
}
const usuarios = { uRichard01: { uid: "uRichard01", email: "tsukada.richard@gmail.com" }, uAntigo001: { uid: "uAntigo001", email: "antigo@exemplo.com" }, uAluno0001: { uid: "uAluno0001", email: "aluno.ty@exemplo.com" } };
let nUid = 0;
const auth = {
  async createUser(d) { if (Object.values(usuarios).some((u) => u.email === d.email)) { const e = new Error("x"); e.code = "auth/email-already-exists"; throw e; } const uid = "uComp" + String(++nUid).padStart(5, "0"); usuarios[uid] = { uid, email: d.email, name: d.displayName }; return { uid }; },
  async getUserByEmail(email) { const u = Object.values(usuarios).filter((x) => x.email === email)[0]; if (!u) { const e = new Error("x"); e.code = "auth/user-not-found"; throw e; } return { uid: u.uid }; },
  async verifyIdToken(t) { if (!usuarios[t]) throw new Error("token"); return usuarios[t]; },
};
require.cache[require.resolve(fx + "_firebase-admin.js")] = { id: "a", filename: "a", loaded: true, exports: { admin: { firestore: () => ({ collection: (n) => colRef(n) }), auth: () => auth }, app: () => {} } };
const avisos = [];
require.cache[require.resolve(fx + "_push.js")] = { id: "p", filename: "p", loaded: true, exports: { avisar: async (a, filtro, aviso) => { avisos.push({ filtro, aviso }); return { enviados: 1 }; } } };

process.env.CONSULTORIA_EDUZZ_PRODUTOS = "9990001, 9990002";
process.env.CONSULTORIA_EDUZZ_SECRET = "chave-secreta-teste";
delete process.env.ANTHROPIC_API_KEY;
const V = require(fx + "_consultoria-venda.js"), C = require(fx + "_consultoria.js"), CM = require(fx + "_consultoria-comunidade.js"), IA = require(fx + "_consultoria-ia.js");
const webhook = require(fx + "consultoria-eduzz.js").handler, fn = require(fx + "consultoria.js").handler, bg = require(fx + "consultoria-ia-background.js").handler;
const chama = async (tk, corpo) => { const h = { origin: "https://teamyoda.com.br" }; if (tk) h.authorization = "Bearer " + tk; const r = await fn({ httpMethod: corpo ? "POST" : "GET", headers: h, body: corpo ? JSON.stringify(corpo) : "" }); return { s: r.statusCode, ...JSON.parse(r.body) }; };
const eduzz = async (corpo, chave) => { const r = await webhook({ httpMethod: "POST", queryStringParameters: { chave: chave === undefined ? "chave-secreta-teste" : chave }, body: JSON.stringify(corpo) }); return { s: r.statusCode, ...JSON.parse(r.body) }; };
const evento = (event, fatura, email, produto, extra) => ({ event, data: { id: fatura, buyer: { email, name: "Marina Souza" }, items: [{ productId: produto || "9990001" }], producer: extra || {} } });
const DIA = 86400000;

(async () => {
  /* ── regras puras da assinatura ── */
  const t0 = "2026-12-06T12:00:00.000Z";
  const pago = (id) => ({ faturaId: id, aprovado: true, revogar: false }), volta = (id) => ({ faturaId: id, aprovado: false, revogar: true });
  let r = V.aplicarEvento(null, pago("f1"), t0);
  assert.strictEqual(r.efeito, "paga"); assert.strictEqual(r.assinatura.ate, new Date(Date.parse(t0) + 32 * DIA).toISOString());
  assert.strictEqual(V.aplicarEvento(r.assinatura, pago("f1"), t0).efeito, "repetida", "a mesma fatura não soma de novo");
  const t1 = new Date(Date.parse(t0) + 20 * DIA).toISOString(), r2 = V.aplicarEvento(r.assinatura, pago("f2"), t1);
  assert.strictEqual(r2.efeito, "renovada"); assert.strictEqual(r2.assinatura.ate, new Date(Date.parse(t0) + 64 * DIA).toISOString(), "renovação em dia soma ao fim do período pago");
  const r3 = V.aplicarEvento(r2.assinatura, volta("f2"), t1);
  assert.strictEqual(r3.efeito, "revogada"); assert.strictEqual(r3.assinatura.ate, r.assinatura.ate, "reembolso da renovação tira só os 32 dias dela"); assert.strictEqual(r3.assinatura.estado, "ativa");
  const r4 = V.aplicarEvento(r3.assinatura, volta("f1"), t1);
  assert.strictEqual(r4.assinatura.ate, t1, "sem período sobrando, acaba na hora"); assert.strictEqual(r4.assinatura.estado, "cancelada");
  const r5 = V.aplicarEvento(null, volta("f9"), t0); assert.strictEqual(r5.efeito, "ignorada");
  assert.strictEqual(V.aplicarEvento(r5.assinatura, pago("f9"), t0).efeito, "repetida", "fatura revogada antes de chegar o pagamento não libera depois");
  const ev = V.interpretarEvento(evento("myeduzz.invoice_paid", "123", " Marina@Exemplo.com ", "9990002"));
  assert.ok(ev.aprovado && ev.email === "marina@exemplo.com" && V.ehDaComunidade(ev));
  assert.ok(!V.ehDaComunidade(V.interpretarEvento(evento("myeduzz.invoice_paid", "1", "a@b.com", "3124922"))), "produto do QuadraLab não é da comunidade");
  assert.ok(!V.ehDaComunidade(ev, []), "sem produto configurado, nada é da comunidade");
  const cli0 = { plano: "comunidade", assinatura: r.assinatura };
  assert.strictEqual(V.motivoComunidade(cli0, { agora: t0, envios: [], video: true }), "", "primeiro olhar liberado");
  const env1 = [{ tipo: "video", estado: "recebido", recebidoEm: t0 }];
  assert.ok(/próximo olhar individual do Richard abre em 17\/01/.test(V.motivoComunidade(cli0, { agora: t1, envios: env1, video: true })));
  assert.strictEqual(V.motivoComunidade(cli0, { agora: t1, envios: env1, video: false }), "", "dúvida não conta como olhar");
  assert.ok(/venceu em/.test(V.motivoComunidade(cli0, { agora: new Date(Date.parse(t0) + 40 * DIA).toISOString(), envios: [], video: false })));
  assert.strictEqual(V.motivoComunidade({ estado: "ativo" }, { video: true }), "", "cliente sem plano não muda");
  assert.strictEqual(V.olhar({ plano: "comunidade" }, env1, new Date(Date.parse(t0) + 42 * DIA).toISOString()).disponivel, true, "6 semanas depois o olhar volta");

  /* ── webhook ── */
  assert.strictEqual((await eduzz(evento("myeduzz.invoice_paid", "500", "marina@exemplo.com"), "errada")).s, 401);
  assert.ok((await eduzz(evento("myeduzz.invoice_paid", "500", "alice.johnson@example.com", "9990001", { originSecret: "x" }))).teste, "teste da Eduzz não cria nada");
  assert.ok(/não é da comunidade/.test((await eduzz(evento("myeduzz.invoice_paid", "501", "treinador@exemplo.com", "3124922"))).ignorado));
  assert.ok(!Object.values(usuarios).some((u) => u.email === "treinador@exemplo.com" || u.email === "alice.johnson@example.com"), "nenhuma conta criada para outro produto ou teste");
  const w1 = await eduzz(evento("myeduzz.invoice_paid", "500", "marina@exemplo.com"));
  assert.strictEqual(w1.efeito, "paga");
  const uM = Object.values(usuarios).filter((u) => u.email === "marina@exemplo.com")[0].uid, cM = store["consultoriaClientes/" + uM];
  assert.ok(cM.estado === "ativo" && cM.cadastroPendente && cM.plano === "comunidade" && cM.origem === "eduzz" && cM.assinatura.estado === "ativa", JSON.stringify(cM));
  assert.ok(avisos.some((a) => a.filtro.papel === "richard" && /Nova assinatura/.test(a.aviso.titulo)) && avisos.some((a) => a.filtro.uid === uM && /Bem-vindo/.test(a.aviso.titulo)));
  assert.ok((await eduzz(evento("myeduzz.invoice_paid", "500", "marina@exemplo.com"))).jaProcessado, "o mesmo evento chega duas vezes e conta uma");
  /* conta que já existia no Team Yoda (Área do aluno): é a mesma, sem conta nova */
  const antes = Object.keys(usuarios).length;
  await eduzz(evento("myeduzz.invoice_paid", "600", "aluno.ty@exemplo.com"));
  assert.strictEqual(Object.keys(usuarios).length, antes); assert.strictEqual(store["consultoriaClientes/uAluno0001"].plano, "comunidade");
  /* cliente antigo convidado pelo Richard que assina: mantém o cadastro */
  store["consultoriaClientes/uAntigo001"] = { uid: "uAntigo001", nome: "Pedro Antigo", email: "antigo@exemplo.com", nascimento: "1990-01-01", menor: false, objetivo: "x", estado: "ativo", criadoEm: t0 };
  await eduzz(evento("myeduzz.invoice_paid", "700", "antigo@exemplo.com"));
  assert.ok(store["consultoriaClientes/uAntigo001"].nome === "Pedro Antigo" && store["consultoriaClientes/uAntigo001"].plano === "comunidade" && !store["consultoriaClientes/uAntigo001"].cadastroPendente);
  /* reembolso sem conta: nada acontece */
  assert.strictEqual((await eduzz(evento("myeduzz.invoice_refunded", "800", "ninguem@exemplo.com"))).efeito, "sem-conta");

  /* ── a pessoa da comunidade entra, completa o cadastro e manda o primeiro olhar ── */
  usuarios[uM].email = "marina@exemplo.com";
  let g = await chama(uM); assert.ok(g.cliente.cadastroPendente && g.cliente.assinatura.ativa);
  assert.strictEqual((await chama(uM, { acao: "cadastro", nome: "Marina Souza", nascimento: "1988-04-02", objetivo: "Backhand mais firme" })).s, 200);
  g = await chama(uM); assert.strictEqual(g.cliente.estado, "ativo", "quem comprou não volta a pendente"); assert.strictEqual(g.motivoSemEnvio, ""); assert.ok(g.olhar.disponivel && g.comunidade);
  /* tática: sem ponto não vai; com pontos vai */
  const link = "https://youtu.be/abcdefghijk";
  assert.ok(/pelo menos 1 ponto/.test((await chama(uM, { acao: "envioLink", tema: "tatica", duvida: "Perco pontos no meu backhand", url: link })).erro));
  assert.ok(/minuto:segundo/.test((await chama(uM, { acao: "envioLink", tema: "tatica", duvida: "Perco pontos no meu backhand", url: link, pontos: [{ tempo: "um", nota: "x" }] })).erro));
  const e1 = await chama(uM, { acao: "envioLink", tema: "tatica", duvida: "Perco pontos no meu backhand", url: link, pontos: [{ tempo: "1:20", nota: "achei que dava para subir" }, { tempo: "12:05", nota: "" }, { tempo: "", nota: "" }] });
  assert.strictEqual(e1.s, 200, e1.erro); assert.deepStrictEqual(e1.envio.pontos, [{ seg: 80, nota: "achei que dava para subir" }, { seg: 725, nota: "" }]);
  /* segundo vídeo antes de 6 semanas: recusado com a data; dúvida sobre a devolutiva continua */
  const e2 = await chama(uM, { acao: "envioLink", tema: "saque", duvida: "Meu saque", url: link });
  assert.strictEqual(e2.s, 409); assert.ok(/próximo olhar/.test(e2.erro));
  g = await chama(uM); assert.ok(/próximo olhar/.test(g.motivoSemEnvio) && g.motivoSemDuvida === "" && !g.olhar.disponivel);
  /* o Richard responde com situação de jogo; a dúvida do cliente entra */
  const resp = await chama("uRichard01", { acao: "responder", envioId: e1.envio.id, viu: "Você sobe com a bola curta no meio", treinar: ["Aproximação na diagonal, 3 séries de 10"],
    situacoes: [{ codigo: "F02", nome: "Reconhecer o espaço livre", ler: "Posição de B", decidir: "Zona acessível", exercicio: "Duas zonas", indicador: "Escolhas justificadas", lixo: "x" }, { nome: "" }] });
  assert.strictEqual(resp.s, 200, resp.erro); assert.deepStrictEqual(resp.envio.devolutiva.situacoes.map((s) => s.codigo), ["F02"]); assert.ok(!("lixo" in resp.envio.devolutiva.situacoes[0]));
  assert.strictEqual((await chama(uM, { acao: "pergunta", envioId: e1.envio.id, texto: "Quando eu subo então?" })).s, 200, "dúvida não depende do olhar");
  /* cliente antigo sem plano: sem limite de 6 semanas (só o de 3 esperando) */
  store["consultoriaClientes/uAntigo002"] = { uid: "uAntigo002", nome: "Ana Antiga", email: "ana@exemplo.com", nascimento: "1990-01-01", objetivo: "", estado: "ativo", criadoEm: t0 };
  usuarios.uAntigo002 = { uid: "uAntigo002", email: "ana@exemplo.com" };
  for (let i = 0; i < 2; i++) assert.strictEqual((await chama("uAntigo002", { acao: "envioLink", tema: "saque", duvida: "Meu saque " + i, url: link })).s, 200);
  /* assinatura vencida: nem vídeo nem dúvida; tudo continua guardado */
  const cv = store["consultoriaClientes/" + uM]; cv.assinatura.ate = new Date(Date.now() - DIA).toISOString(); store["consultoriaClientes/" + uM] = cv;
  g = await chama(uM); assert.ok(/venceu em/.test(g.motivoSemEnvio) && /venceu em/.test(g.motivoSemDuvida) && g.envios.length >= 2 && !g.cliente.assinatura.ativa);
  cv.assinatura.ate = new Date(Date.now() + 10 * DIA).toISOString(); store["consultoriaClientes/" + uM] = cv;

  /* ── comunidade: mural e ao vivo ── */
  avisos.length = 0;
  assert.ok(/título/.test((await chama("uRichard01", { acao: "muralPostar", tipo: "exercicio", titulo: "", texto: "x" })).erro));
  assert.strictEqual((await chama(uM, { acao: "muralPostar", tipo: "exercicio", titulo: "Oi", texto: "x" })).s, 403, "cliente não posta");
  const p1 = await chama("uRichard01", { acao: "muralPostar", tipo: "exercicio", titulo: "Saque com alvo", texto: "3 séries de 10", linkVideo: "https://youtu.be/abcdefghijk" });
  assert.strictEqual(p1.s, 200, p1.erro); assert.ok(avisos.some((a) => a.filtro.papel === "cliente" && /Exercício da semana: Saque com alvo/.test(a.aviso.titulo)));
  assert.ok(/dia e a hora/.test((await chama("uRichard01", { acao: "muralPostar", tipo: "aovivo", titulo: "Ao vivo", link: "https://meet.google.com/x" })).erro));
  const daqui = new Date(Date.now() + 50 * 60000).toISOString();
  const p2 = await chama("uRichard01", { acao: "muralPostar", tipo: "aovivo", titulo: "Tira-dúvidas do backhand", quando: daqui, link: "https://meet.google.com/abc-defg-hij", avisar: false });
  assert.strictEqual(p2.s, 200, p2.erro);
  g = await chama(uM); assert.deepStrictEqual(g.comunidade.mural.map((p) => p.titulo).sort(), ["Saque com alvo", "Tira-dúvidas do backhand"]);
  assert.ok(g.comunidade.mural.some((p) => p.youtube && p.youtube.id === "abcdefghijk"));
  avisos.length = 0;
  const ctxAv = { db: () => ({ collection: (n) => colRef(n) }), agora: () => new Date().toISOString(), avisarClientes: async (t, c) => avisos.push({ t, c }) };
  assert.strictEqual(await CM.avisosAoVivo(ctxAv), 1); assert.strictEqual(await CM.avisosAoVivo(ctxAv), 0, "o aviso do ao vivo sai uma vez só");
  assert.strictEqual((await chama("uRichard01", { acao: "muralApagar", id: p2.post.id })).s, 200);
  assert.ok(/chat.whatsapp.com/.test((await chama("uRichard01", { acao: "comunidadeConfig", whatsapp: "https://exemplo.com/grupo" })).erro));
  await chama("uRichard01", { acao: "comunidadeConfig", whatsapp: "https://chat.whatsapp.com/AbCdEf123", boasVindas: "Bem-vindos!" });
  g = await chama(uM); assert.strictEqual(g.comunidade.whatsapp, "https://chat.whatsapp.com/AbCdEf123");

  /* ── trilhas ── */
  assert.ok(/pelo menos uma fase/.test((await chama("uRichard01", { acao: "trilhaSalvar", nome: "Backhand firme", etapas: [] })).erro));
  const tr = await chama("uRichard01", { acao: "trilhaSalvar", nome: "Backhand firme", para: "Adulto intermediário", etapas: [
    { nome: "Base", objetivo: "Contato na frente", exercicios: ["Sombra, 3x20"], criterio: "8 de 10 no alvo" }, { nome: "Direção", exercicios: "Paralela, 3x10\nCruzada, 3x10", criterio: "2 sessões seguidas" }] });
  assert.strictEqual(tr.s, 200, tr.erro); assert.deepStrictEqual(tr.trilha.etapas[1].exercicios, ["Paralela, 3x10", "Cruzada, 3x10"]);
  const esc = await chama(uM, { acao: "trilhaEscolher", trilhaId: tr.trilha.id });
  assert.strictEqual(esc.s, 200, esc.erro); assert.ok(esc.ciclo.origem === "trilha" && esc.ciclo.trilhaNome === "Backhand firme" && esc.ciclo.etapaAtual === 0 && esc.ciclo.etapas.length === 2);
  assert.notStrictEqual(esc.ciclo.etapas[0].id, tr.trilha.etapas[0].id, "o plano do aluno tem ids próprios");
  let f = await chama(uM, { acao: "trilhaFase", direcao: "avancar" }); assert.strictEqual(f.ciclo.etapaAtual, 1);
  f = await chama(uM, { acao: "trilhaFase", direcao: "avancar" }); assert.ok(f.ciclo.planoConcluido);
  assert.ok(avisos.some((a) => a.filtro && a.filtro.papel === "richard" && /Trilha concluída/.test(a.aviso.titulo)));
  /* com plano em fases montado pelo Richard, o aluno não troca nem marca fase */
  const cic = await chama("uRichard01", { acao: "cicloSalvar", uid: "uAntigo002", objetivo: "Saque", etapas: [{ nome: "Lançamento", criterio: "x" }] });
  assert.strictEqual(cic.s, 200, cic.erro);
  assert.strictEqual((await chama("uAntigo002", { acao: "trilhaEscolher", trilhaId: tr.trilha.id })).s, 409);
  assert.strictEqual((await chama("uAntigo002", { acao: "trilhaFase", direcao: "avancar" })).s, 409);
  /* o Richard aplica a trilha na ficha: troca as fases e avisa */
  avisos.length = 0;
  const ap = await chama("uRichard01", { acao: "trilhaAplicar", uid: "uAntigo002", trilhaId: tr.trilha.id });
  assert.strictEqual(ap.s, 200, ap.erro); assert.ok(ap.ciclo.trilhaNome === "Backhand firme" && ap.ciclo.objetivo === "Saque" && avisos.some((a) => a.filtro.uid === "uAntigo002"));
  const painel = await chama("uRichard01");
  assert.ok(painel.comunidade.trilhas.length === 1 && painel.venda.produtoConfigurado && painel.venda.webhookConfigurado && painel.venda.assinantes >= 2 && painel.ia.teto === 20);
  assert.strictEqual((await chama("uRichard01", { acao: "trilhaApagar", id: tr.trilha.id })).s, 200);

  /* ── IA ── */
  const ctxIA = (ia) => ({ db: () => ({ collection: (n) => colRef(n) }), agora: () => new Date().toISOString(), ia });
  const iaFalsa = (saida) => async (tipo, sis, msg) => { iaFalsa.ultima = { tipo, sis, msg }; return { texto: JSON.stringify(saida), usage: { input_tokens: 1000, output_tokens: 500 } }; };
  const dev = await IA.gerar(ctxIA(iaFalsa({ viu: "Sobe sem preparar", texto: "Boa semana", treinar: ["A", "Aproximação, 3x10"], situacoes: ["F02", "F99"] })),
    { tipo: "devolutiva", envioId: e1.envio.id, ditado: "ele sobe à rede sem bola boa", catalogo: [["F02", "Reconhecer o espaço livre"]] });
  assert.deepStrictEqual(dev.situacoes, ["F02"], "só códigos do catálogo"); assert.deepStrictEqual(dev.treinar, ["Aproximação, 3x10"]); assert.ok(!dev.semIA);
  assert.ok(/1:20 — achei que dava para subir/.test(iaFalsa.ultima.msg) && !/marina@/.test(iaFalsa.ultima.msg), "a IA recebe os pontos e não o e-mail");
  assert.ok(store["consultoriaConfig/iaGasto"].meses[new Date().toISOString().slice(0, 7)] > 0, "o gasto soma");
  const sem = await IA.gerar(ctxIA(null), { tipo: "recado", uid: uM, ditado: "parabéns pelo torneio de sábado" });
  assert.ok(sem.semIA && sem.texto === "parabéns pelo torneio de sábado");
  store["consultoriaConfig/iaGasto"] = { meses: { [new Date().toISOString().slice(0, 7)]: 20 } };
  const teto = await IA.gerar(ctxIA(iaFalsa({ tipo: "aviso", titulo: "x", texto: "y" })), { tipo: "mural", ditado: "amanhã tem ao vivo" });
  assert.ok(teto.semIA && /limite de US\$ 20/.test(teto.motivo));
  store["consultoriaConfig/iaGasto"] = { meses: {} };
  await chama(uM, { acao: "checkin", nota: 2, texto: "Semana difícil", duvida: "Dói o ombro no saque" });
  const sm = await IA.gerar(ctxIA(iaFalsa({ resumo: "Turma bem", atencao: [{ uid: uM, motivo: "Dor no ombro" }, { uid: "inventado", motivo: "x" }], respostas: [{ id: "naoexiste", sugestao: "x" }] })), { tipo: "semana" });
  assert.deepStrictEqual(sm.atencao.map((x) => x.uid), [uM], "só alunos de verdade"); assert.deepStrictEqual(sm.respostas, []);
  const smSem = await IA.gerar(ctxIA(null), { tipo: "semana" }); assert.ok(smSem.semIA && smSem.atencao.length === 1 && /nota média 2,0/.test(smSem.resumo));
  const trIA = await IA.gerar(ctxIA(iaFalsa({ nome: "Saque", para: "Iniciante", descricao: "d", etapas: [{ nome: "Lançamento", objetivo: "o", exercicios: ["x 3x10"], criterio: "c" }, { nome: "", objetivo: "", exercicios: [], criterio: "" }] })), { tipo: "trilha", pedido: "saque para iniciantes" });
  assert.strictEqual(trIA.etapas.length, 1);
  /* background: só o Richard; o resultado chega pelo iaVer */
  const nb = await bg({ httpMethod: "POST", headers: { authorization: "Bearer " + uM }, body: JSON.stringify({ jobId: "jteste01", tipo: "mural", ditado: "oi pessoal" }) });
  assert.strictEqual(nb.statusCode, 403);
  const ok = await bg({ httpMethod: "POST", headers: { authorization: "Bearer uRichard01" }, body: JSON.stringify({ jobId: "jteste02", tipo: "mural", ditado: "amanhã treino de saque" }) });
  assert.strictEqual(ok.statusCode, 202);
  const vj = await chama("uRichard01", { acao: "iaVer", jobId: "jteste02" }); assert.ok(vj.status === "pronto" && vj.resultado.semIA && vj.resultado.texto === "amanhã treino de saque");
  assert.strictEqual((await chama("uRichard01", { acao: "iaVer", jobId: "jnaoexiste" })).status, "gerando");
  assert.strictEqual((await chama(uM, { acao: "iaVer", jobId: "jteste02" })).s, 403, "cliente não lê a IA do Richard");

  /* venda configurada pelo app (sem variável no Netlify): link, código do produto e chave gerada no servidor */
  assert.throws(() => V.limparConfigVenda({ link: "https://golpe.com/x" }), /Eduzz/);
  assert.deepStrictEqual(V.limparConfigVenda({ link: "https://chk.eduzz.com/ABC123", produtos: "111, 222 111" }), { link: "https://chk.eduzz.com/ABC123", produtos: ["111", "222"] });
  delete process.env.CONSULTORIA_EDUZZ_SECRET; delete process.env.CONSULTORIA_EDUZZ_PRODUTOS; delete store["consultoriaConfig/venda"];
  assert.strictEqual((await eduzz(evento("myeduzz.invoice_paid", "F900", "nova@exemplo.com", "777"), "qualquer")).s, 500, "sem chave ainda, recusa");
  const pv0 = await fn({ httpMethod: "GET", headers: {}, queryStringParameters: { venda: "1" }, body: "" }); const jv0 = JSON.parse(pv0.body);
  assert.ok(pv0.statusCode === 200 && jv0.link === "" && /100/.test(jv0.preco), "página de venda sem login: sem link ainda");
  const pr = await chama("uRichard01"); const seg = store["consultoriaConfig/venda"].segredo;
  assert.ok(seg && seg.length >= 30 && pr.venda.webhookUrl.endsWith("?chave=" + encodeURIComponent(seg)) && /\/richard\/#\/convite$/.test(pr.venda.obrigadoUrl) && !pr.venda.produtoConfigurado, "a chave nasce quando o Richard abre o painel");
  assert.strictEqual((await chama(uM, { acao: "vendaConfig", link: "https://chk.eduzz.com/ABC", produtos: "777" })).s, 403, "só o Richard configura a venda");
  assert.ok(/Eduzz/.test((await chama("uRichard01", { acao: "vendaConfig", link: "http://chk.eduzz.com/x" })).erro));
  const vc = await chama("uRichard01", { acao: "vendaConfig", link: "https://chk.eduzz.com/ABC", produtos: "777" });
  assert.ok(vc.ok && vc.venda.produtoConfigurado && vc.venda.link === "https://chk.eduzz.com/ABC" && store["consultoriaConfig/venda"].segredo === seg, "salvar não troca a chave");
  const jv1 = JSON.parse((await fn({ httpMethod: "GET", headers: {}, queryStringParameters: { venda: "1" }, body: "" })).body);
  assert.ok(jv1.link === "https://chk.eduzz.com/ABC" && !("segredo" in jv1) && !JSON.stringify(jv1).includes(seg), "a página pública tem o link e nunca a chave");
  assert.strictEqual((await eduzz(evento("myeduzz.invoice_paid", "F901", "nova@exemplo.com", "777"), "errada")).s, 401);
  assert.strictEqual((await eduzz(evento("myeduzz.invoice_paid", "F902", "nova@exemplo.com", "9990001"), seg)).ignorado, "produto que não é da comunidade");
  const ok777 = await eduzz(evento("myeduzz.invoice_paid", "F903", "nova@exemplo.com", "777"), seg);
  assert.ok(ok777.s === 200 && ok777.efeito === "paga", JSON.stringify(ok777));

  /* o QuadraLab não foi mexido */
  assert.ok(!require("fs").readFileSync(path.join(__dirname, "../netlify/functions/webhook-eduzz.js"), "utf8").includes("consultoria-eduzz"));
  console.log("check-consultoria-venda: ok");
})().catch((e) => { console.error(e); process.exit(1); });
