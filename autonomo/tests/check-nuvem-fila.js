/* Gravação das listas da academia na nuvem (1/12/2026, print do Richard: "A última mudança em mty:ocorrencias:v1 não foi salva
   na nuvem · the stored version ... does not match the required base version"): cada lista grava uma vez de cada vez (as
   gravações que chegam enquanto outra está no ar viram uma só, com a versão mais nova), o choque de versão é tentado de novo
   sozinho e só depois de 4 tentativas vira aviso. O aviso fala "Agenda" e o "Tentar de novo" grava a lista certa.
   Lê o bloco de junção do próprio mty/index.html. Rode: node autonomo/tests/check-nuvem-fila.js */
const fs = require("fs"), path = require("path"), assert = require("assert"), vm = require("vm");
const raiz = path.join(__dirname, "..", "..");
const html = fs.readFileSync(path.join(raiz, "mty/index.html"), "utf8");
const pegar = (inicio) => { const i = html.indexOf(inicio); assert(i >= 0, "não achei " + inicio); let n = 0, j = html.indexOf("{", i);
  for (; j < html.length; j++) { if (html[j] === "{") n++; else if (html[j] === "}" && --n === 0) break; } return html.slice(i, j + 1); };

function montar(falhas) {
  const guardado = {}, estado = { transacoes: 0, noAr: 0, maxNoAr: 0, erros: [] };
  const ref = (k) => ({ k });
  const colecao = { doc: (k) => ref(k), collection: () => colecao };
  const db = {
    collection: () => ({ doc: () => ({ collection: () => colecao }) }),
    runTransaction: async (fn) => {
      estado.transacoes++; estado.noAr++; estado.maxNoAr = Math.max(estado.maxNoAr, estado.noAr);
      try {
        await new Promise((ok) => setTimeout(ok, 15));
        if (falhas() ) throw new Error("the stored version (1796147653385272) does not match the required base version (1796147629498405)");
        const escritas = [];
        await fn({ get: async (r) => ({ exists: r.k in guardado, data: () => guardado[r.k] }), set: (r, v) => escritas.push([r.k, v]), delete: () => {} });
        escritas.forEach(([k, v]) => { guardado[k] = v; });
      } finally { estado.noAr--; }
    },
  };
  const ctx = { console: { error: () => {}, log: console.log }, setTimeout, Promise, JSON, Math, Date, String, Array, Set, Map, Error, window: {},
    db, organizacao: async () => "team-yoda", LISTAS_EM_PARTES: {}, LIMITE_TRANSACAO_NUVEM: 9e6, bytesTexto: (t) => String(t).length,
    lerPartesNuvem: async () => ({ texto: null }), escreverPartesNuvem: () => {},
    anotarErroNuvem: (k, v, e) => estado.erros.push(k + ": " + e.message) };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(raiz, "mty/sync-listas.js"), "utf8"), ctx);
  vm.runInContext([pegar("function semAulaRepetida("), "const SINC = { listas: new Set([\"mty:ocorrencias:v1\", \"mty:alunos:v2\"]), base: {}, aoMudar: {}, local: {}, pronto: {}, depois: { \"mty:ocorrencias:v1\": semAulaRepetida } };",
    "const depoisDaJuncao = (key, l) => (SINC.depois[key] ? SINC.depois[key](l) : l);",
    "const storageFirestore = { get: async () => null, set: async () => ({ ok: true }) };",
    pegar("if (db && window.MTYSync) {"), "this.storage = storageFirestore;"].join("\n"), ctx);
  return { storage: ctx.storage, guardado, estado };
}
const aula = (id) => ({ id, origemTipo: "individual", origemId: "a1", data: "2026-12-03", horaInicio: "08:00", status: "agendada", presencas: {} });

(async () => {
  /* 1. choque de versão duas vezes: a terceira tentativa grava, sem aviso */
  let n = 0;
  let m = montar(() => ++n <= 2);
  let r = await m.storage.set("mty:ocorrencias:v1", JSON.stringify([aula("o1")]), true);
  assert(r && JSON.parse(m.guardado["mty:ocorrencias:v1"].value).some((o) => o.id === "o1"), "gravou depois do choque");
  assert.deepStrictEqual(m.estado.erros, [], "sem aviso quando a nova tentativa dá certo");
  assert.strictEqual(m.estado.transacoes, 3);

  /* 2. cinco gravações seguidas da mesma lista: uma de cada vez, e as que esperam viram uma só (a mais nova) */
  m = montar(() => false);
  const ps = [1, 2, 3, 4, 5].map((k) => m.storage.set("mty:ocorrencias:v1", JSON.stringify([1, 2, 3, 4, 5].slice(0, k).map((i) => aula("o" + i))), true));
  const rs = await Promise.all(ps);
  assert(rs.every(Boolean), "todas respondem gravado");
  assert.strictEqual(m.estado.maxNoAr, 1, "nunca duas gravações da mesma lista ao mesmo tempo");
  assert(m.estado.transacoes <= 2, "as que esperavam viraram uma: " + m.estado.transacoes);
  assert.deepStrictEqual(JSON.parse(m.guardado["mty:ocorrencias:v1"].value).map((o) => o.id), ["o1", "o2", "o3", "o4", "o5"], "fica a versão mais nova");
  /* listas diferentes não esperam uma pela outra */
  await Promise.all([m.storage.set("mty:alunos:v2", JSON.stringify([{ id: "a1" }])), m.storage.set("mty:ocorrencias:v1", JSON.stringify([aula("o9")]), true)]);
  assert.strictEqual(m.estado.maxNoAr, 2);

  /* 3. choque que não passa: depois de 4 tentativas vira aviso (com o motivo) e responde não gravado */
  m = montar(() => true);
  r = await m.storage.set("mty:ocorrencias:v1", JSON.stringify([aula("o1")]), true);
  assert.strictEqual(r, null);
  assert.strictEqual(m.estado.transacoes, 4);
  assert.strictEqual(m.estado.erros.length, 1);
  assert(/^mty:ocorrencias:v1: the stored version/.test(m.estado.erros[0]));

  /* 4. tela: o aviso diz "Agenda" e o Tentar de novo grava a lista do aviso */
  assert(/"mty:ocorrencias:v1": "Agenda"/.test(html), "nome amigável da Agenda no aviso");
  assert(/k === "mty:ocorrencias:v1"\) gravarLista\(k, ocorrencias, true\)/.test(html), "Tentar de novo grava a Agenda");
  assert(/gravarLista\("mty:ocorrencias:v1", ocorrencias, true\)/.test(html), "gravar a Agenda limpa o aviso quando dá certo");
  console.log("check-nuvem-fila: ok");
})().catch((e) => { console.error(e); process.exit(1); });
