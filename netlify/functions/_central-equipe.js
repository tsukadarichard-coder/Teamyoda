/* Central Tsukada — Equipe (5/12/2026, pedido do Richard: "Faça como for melhor p minha saúde mental... o head trainer fica com o Davi").
   Regras puras, sem Firebase. Dados em central/equipe (só pelas functions; as regras do Firestore fecham "central" ao navegador):
   · head: o Head Trainer do Team Yoda { email, nome, uid, desde } — o Richard escolhe na Central (aba Equipe) entre os professores.
     O Head Trainer entra na Central com a conta do app (papel "head") e cuida da Rotina do Head Trainer, dos agentes pedagógicos
     (Painel de segunda, Conversas, Presença à distância, Mensagem do ciclo), dos chamados da Ajuda do app (encaminha ao Richard só
     o que é erro do app ou decisão dele) e do Padrão de atendimento no painel. Nada de Financeiro, Cobrança, agenda ou negócios.
   · pausa: { ate, recado, desde } — o Richard sai de cena até uma data: nenhum aviso no celular dele, os agentes só dele não rodam,
     e o Head Trainer e o administrativo veem "O Richard está em pausa até dd/mm" com o recado e o "Quem decide o quê".
   · combinados: a lista "Quem decide o quê" (assunto → quem resolve), que os três veem e o Richard edita.
   Sem head escolhido, tudo funciona como antes (o Richard recebe o que recebia). */

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;
const DATA = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const QUEM = { head: "Head Trainer", administrativo: "Administrativo", richard: "Richard", professor: "O professor da aula", todos: "Quem estiver na academia" };
const PAUSA_MAX_DIAS = 180;
const MAX_COMBINADOS = 20;

const txt = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
function somaDias(data, n) { const d = new Date(data + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }

/* o combinado de partida: o que dá para resolver sem o Richard fica com o Head Trainer ou com o administrativo */
const COMBINADOS_PADRAO = [
  { id: "metodo", assunto: "Método, plano de aula, nível do aluno, conteúdo e avaliação", quem: "head" },
  { id: "professores", assunto: "Professor com dificuldade numa aula, com um aluno ou com uma família", quem: "head" },
  { id: "observacao", assunto: "Observação de aula, conversas com os professores e relatórios do ciclo", quem: "head" },
  { id: "app", assunto: "Dúvidas e chamados do app dos professores (só erro do app segue para o Richard)", quem: "head" },
  { id: "agenda", assunto: "Horários, reposições, aula experimental e cadastro de aluno", quem: "administrativo" },
  { id: "cobranca", assunto: "Mensalidade, cobrança e pagamento com preço que já está na tabela", quem: "administrativo" },
  { id: "viagens", assunto: "Viagens e inscrições em torneios", quem: "administrativo" },
  { id: "aula-dia", assunto: "Aula do dia (chuva, quadra, substituição de última hora)", quem: "professor" },
  { id: "emergencia", assunto: "Emergência (acidente, segurança): resolve na hora e avisa o Richard depois", quem: "todos" },
  { id: "dono", assunto: "Preço novo, desconto fora da tabela, contratar ou desligar alguém, gasto grande: espera o Richard", quem: "richard" },
];
const combinadosPadrao = () => COMBINADOS_PADRAO.map((c) => ({ ...c }));

function limparCombinados(l) {
  if (!Array.isArray(l)) return combinadosPadrao();
  const out = [], ids = {};
  l.slice(0, MAX_COMBINADOS).forEach((c, i) => {
    if (!c || typeof c !== "object") return;
    const assunto = txt(c.assunto, 200); if (!assunto) return;
    let id = txt(c.id, 40).replace(/[^\w-]/g, "") || "c" + i; while (ids[id]) id += "x"; ids[id] = 1;
    out.push({ id, assunto, quem: QUEM[c.quem] ? c.quem : "head" });
  });
  return out;
}
function limparHead(h) {
  if (!h || typeof h !== "object") return null;
  const email = txt(h.email, 254).toLowerCase(); if (!EMAIL.test(email)) return null;
  return { email, nome: txt(h.nome, 60) || email.split("@")[0], uid: txt(h.uid, 128).replace(/[^\w-]/g, ""), desde: DATA.test(String(h.desde || "")) ? h.desde : "" };
}
function limparPausa(p, hoje) {
  if (!p || typeof p !== "object" || !DATA.test(String(p.ate || ""))) return null;
  if (hoje && p.ate < hoje) return null; // pausa vencida sai sozinha
  return { ate: p.ate, recado: txt(p.recado, 300), desde: DATA.test(String(p.desde || "")) ? p.desde : "" };
}
function limpar(x, hoje) {
  const e = x && typeof x === "object" ? x : {};
  return { head: limparHead(e.head), pausa: limparPausa(e.pausa, hoje), combinados: e.combinados === undefined ? combinadosPadrao() : limparCombinados(e.combinados) };
}

const temHead = (eq) => !!(eq && eq.head && eq.head.email);
const nomeHead = (eq) => (temHead(eq) ? eq.head.nome : "");
const ehHead = (eq, email) => temHead(eq) && String(email || "").toLowerCase() === eq.head.email;
const pausaAtiva = (eq, hoje) => !!(eq && eq.pausa && DATA.test(String(eq.pausa.ate || "")) && eq.pausa.ate >= hoje);
/* quem recebe o aviso de uma inscrição do papel: com Head Trainer escolhido, ele; sem, o Richard (como antes) */
const papelPedagogico = (eq) => (temHead(eq) ? "head" : "richard");
/* o chamado vai ao Head Trainer; ao Richard quando não há Head Trainer ou quando o Head Trainer encaminhou */
const destinoChamado = (eq, chamado) => (!temHead(eq) || (chamado && chamado.encaminhado) ? "richard" : "head");

/* validação das escolhas do Richard */
function validarHead(h, professores) {
  const head = limparHead(h);
  if (!head) throw new Error("Escolha um professor com e-mail.");
  const lista = Array.isArray(professores) ? professores : [];
  const p = lista.find((x) => String(x.email || "").toLowerCase() === head.email);
  if (!p) throw new Error("Esse e-mail não é de um professor aprovado do Team Yoda.");
  return { ...head, nome: txt(p.nome, 60) || head.nome, uid: txt(p.uid, 128).replace(/[^\w-]/g, "") || head.uid };
}
function validarPausa(p, hoje) {
  const ate = String(p && p.ate || "");
  if (!DATA.test(ate)) throw new Error("Escolha até quando vai a pausa.");
  if (ate < hoje) throw new Error("A data da pausa já passou.");
  if (ate > somaDias(hoje, PAUSA_MAX_DIAS)) throw new Error("A pausa vai até " + PAUSA_MAX_DIAS + " dias; depois dá para estender.");
  return { ate, recado: txt(p.recado, 300), desde: hoje };
}

/* o que cada perfil vê: o e-mail do Head Trainer só aparece para o Richard */
function publico(eq, hoje, papel) {
  const e = eq || limpar(null, hoje);
  return {
    head: temHead(e) ? (papel === "richard" ? { ...e.head } : { nome: e.head.nome }) : null,
    pausa: pausaAtiva(e, hoje) ? { ate: e.pausa.ate, recado: e.pausa.recado } : null,
    combinados: e.combinados, quem: QUEM,
  };
}

/* professor aprovado do Team Yoda (lista do lerAcademia ou das solicitações), com o primeiro "Davi" como sugestão */
function sugestaoHead(professores, nome) {
  const alvo = String(nome || "davi").toLowerCase();
  const sem = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const l = (professores || []).filter((p) => p && EMAIL.test(String(p.email || "").toLowerCase()) && sem(p.nome).split(/\s+/)[0] === sem(alvo));
  return l.length === 1 ? { email: String(l[0].email).toLowerCase(), nome: txt(l[0].nome, 60) } : null;
}

/* leitura do documento (o único trecho com Firebase; recebe o db de quem chama) */
async function ler(db, hoje) {
  try { const d = await db.collection("central").doc("equipe").get(); return limpar(d.exists ? d.data() : null, hoje); }
  catch (e) { return limpar(null, hoje); }
}

module.exports = { ler, QUEM, PAUSA_MAX_DIAS, MAX_COMBINADOS, COMBINADOS_PADRAO, combinadosPadrao, limpar, limparCombinados, limparHead, limparPausa,
  temHead, nomeHead, ehHead, pausaAtiva, papelPedagogico, destinoChamado, validarHead, validarPausa, publico, sugestaoHead, somaDias };
