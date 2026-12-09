/* Alto rendimento (mty/alto-rendimento.js, cópia idêntica em netlify/functions/_alto-rendimento.js):
   periodização pelo calendário com prioridade, plano individual, marcador (a semana segue a data; quem volta recupera só os
   essenciais), registros e carga (CT + viagem), teto do dia, sessão do dia montada a partir de quem está presente,
   fechamento, avaliações e metas, migração das equipes. Rode: node tests/check-alto-rendimento.js */
const assert = require("assert"), fs = require("fs"), path = require("path");
const mty = path.join(__dirname, "../../mty/alto-rendimento.js"), srv = path.join(__dirname, "../../netlify/functions/_alto-rendimento.js");
assert.strictEqual(fs.readFileSync(mty, "utf8"), fs.readFileSync(srv, "utf8"), "a cópia do servidor é idêntica");
const A = require(mty);

/* catálogo mínimo, no formato do app */
const cat = [
  { c: "IP001", n: "Saque e devolução com a bola seguinte", f: "IP", e: ["G", "A", "C"], m: "saque devolução" },
  { c: "IP021", n: "Iniciar o ponto com intenção", f: "IP", e: ["A", "C"], m: "saque", tl: "ler" },
  { c: "PDS001", n: "Saque aberto", f: "PDS", e: ["A", "C"], m: "saque" },
  { c: "DT031", n: "Manter a bola disponível", f: "DT", e: ["A", "C"], m: "troca", tl: "ler" },
  { c: "DC001", n: "Cruzado profundo", f: "DC", e: ["A", "C"], m: "cruzado profundidade" },
  { c: "CF001", n: "Força com elástico", f: "CF", e: ["A", "C"], m: "força elástico" },
  { c: "CF002", n: "Sprints de reação", f: "CF", e: ["A", "C"], m: "velocidade sprint" },
  { c: "MV001", n: "Split e recuperação", f: "MV", e: ["A", "C"], m: "split agilidade" },
  { c: "MV101", n: "Movimentação em X", f: "MV", e: ["A", "C"], m: "treinador lança bolas profundas e curtas" },
  { c: "MV102", n: "Movimentação em V Ofensivo", f: "MV", e: ["A", "C"], m: "bolas curtas, avança em diagonal" },
  { c: "MV112", n: "Corrida FH - Cruzada", f: "MV", e: ["A", "C"], m: "simula BH e recebe FH na corrida" },
  { c: "CO001", n: "Escada imaginária", f: "CO", e: ["A", "C"], m: "agilidade", semBola: true },
  { c: "DM001", n: "Rotina dos 20 segundos", f: "DM", e: ["A", "C"], m: "rotina respiração" },
  { c: "JA001", n: "Sets com regra", f: "JA", e: ["A", "C"], m: "placar" },
  { c: "PT001", n: "Puxa e inverte", f: "PT", e: ["A", "C"], m: "padrão" },
];
const cal = [
  { id: "t1", nome: "Copa Preparatória", inicio: "2026-11-23", fim: "2026-11-29", prioridade: "preparatorio" },
  { id: "t2", nome: "Estadual", inicio: "2026-12-14", fim: "2026-12-20", prioridade: "secundario" },
  { id: "t3", nome: "Brasileiro", inicio: "2027-01-11", fim: "2027-01-17", prioridade: "principal" },
];

/* 1. fases */
const L = A.fasesDoCalendario(cal, "2026-11-11", 12);
assert.strictEqual(L[0].inicio, "2026-11-09", "começa na segunda");
assert.deepStrictEqual(L.map((s) => s.fase), ["base", "especifica", "preparatoria", "ponte", "precompetitiva", "competicao", "especifica", "precompetitiva", "precompetitiva", "competicao", "transicao", "base"]);

/* 2. plano */
const plano = A.gerarPlano({ calendario: cal, inicio: "2026-11-11", semanas: 12, minutosSemana: 600, prioridades: ["fundo", "saque"], estagio: "C", catalogo: cat });
const sems = A.semanasDoPlano(plano);
assert.strictEqual(sems.length, 12);
assert(plano.blocos.length >= 8 && plano.fases.length >= 8, "blocos e fases");
assert.strictEqual(sems[0].semana.cargaAlvo.ua, 3000, "base: 600 min × PSE 5");
assert.strictEqual(sems[9].semana.cargaAlvo.minutos, 300, "competição: metade do volume");
assert(sems[0].semana.conteudos.some((c) => c.tema === "tec:fundo" && c.essencial), "a 1ª prioridade da ficha vira conteúdo essencial da base");
assert(sems[9].semana.conteudos.some((c) => c.tipo === "fora_do_ct" && c.tema === "jogo:torneio"), "semana de torneio tem os jogos (fora do CT)");
assert(sems.every((x) => x.semana.conteudos.every((c) => c.id && c.pilar && c.titulo)));
assert(sems[1].semana.conteudos.find((c) => c.tema === "ip:inicio").codigoExercicio, "exercício do catálogo escolhido");

/* 3. marcador: semana segue a data; atrasados só os essenciais */
const ar = { ativo: true, calendario: cal, plano, progresso: { cumpridos: {} }, cargaSemanas: {} };
let m = A.marcador(ar, "2026-11-11");
assert.strictEqual(m.semanaN, 1); assert.strictEqual(m.fase, "base"); assert.strictEqual(m.pct, 0);
m = A.marcador(ar, "2026-11-18");
assert.strictEqual(m.semanaN, 2, "atleta que ficou fora: a semana segue a data");
const essS1 = sems[0].semana.conteudos.filter((c) => c.essencial && c.tipo !== "fora_do_ct").map((c) => c.id);
const naoEssS1 = sems[0].semana.conteudos.filter((c) => !c.essencial).map((c) => c.id);
assert.deepStrictEqual(m.atrasados.map((c) => c.id).sort(), essS1.sort(), "voltam só os essenciais da semana perdida");
assert(!A.pendentes(ar, "2026-11-18").some((p) => naoEssS1.includes(p.id)), "os não essenciais expiram");

/* 4. registros e carga */
const r1 = A.normalizarRegistro({ data: "2026-11-11", origem: "viagem", tipo: "treino", minutos: 90, pse: 6, conteudosFeitos: [essS1[0]], autor: "atleta" });
assert.strictEqual(r1.ua, 540); assert.strictEqual(r1.confirmado, false, "registro do atleta chega a confirmar");
let x = A.aplicarRegistro(ar, r1, "2026-11-11");
assert.strictEqual(x.progresso.cumpridos[essS1[0]].vezes, 1); assert.strictEqual(x.progresso.cumpridos[essS1[0]].onde, "viagem");
assert.deepStrictEqual(x.cargaSemanas["2026-11-09"], { minutos: 90, ua: 540, sessoes: 1, jogos: 0, viagem: 540 });
const ar2 = { ...ar, ...x };
const r2 = A.normalizarRegistro({ data: "2026-11-12", origem: "ct", tipo: "jogo", minutos: 100, pse: 8, jogo: { adversario: "João", placar: "6/4 6/3", resultado: "vitoria" } });
x = A.aplicarRegistro(ar2, r2, "2026-11-12");
assert.strictEqual(x.cargaSemanas["2026-11-09"].ua, 1340); assert.strictEqual(x.cargaSemanas["2026-11-09"].jogos, 1);
const rec = A.recalcular(ar, [r2, r1], "2026-11-12");
assert.deepStrictEqual(rec.cargaSemanas, x.cargaSemanas, "recalcular a partir dos registros dá o mesmo");
assert.strictEqual(A.cargaSemanaAtual({ ...ar, ...x }, "2026-11-12").pct, 45, "1340 de 3000 UA");
assert(A.normalizarRegistro({ minutos: 9999, pse: 50 }).minutos === 600 && A.normalizarRegistro({ pse: 50 }).pse === 10, "limites");

/* 5. teto do dia */
const jogos = [{ tipo: "jogo", data: "2026-11-29" }, { tipo: "jogo", data: "2026-11-30" }];
assert.strictEqual(A.tetoDoDia(ar, jogos, "2026-12-01").v, "regenerativo");
assert.strictEqual(A.tetoDoDia(ar, [], "2027-01-09").v, "reduzido", "afinação para o principal");
assert.strictEqual(A.tetoDoDia(ar, [], "2026-11-11").v, "normal");
assert.strictEqual(A.tetoDoDia({ ...ar, cargaSemanas: { "2026-11-09": { ua: 4000 } } }, [], "2026-11-12").v, "reduzido", "carga acima de 120%");

/* 6. status pelo calendário */
assert.strictEqual(A.statusAtleta(ar, "2026-11-25").v, "torneio");
assert.strictEqual(A.statusAtleta(ar, "2026-11-22").v, "torneio", "véspera conta como viagem");
assert.strictEqual(A.statusAtleta(ar, "2026-12-01").v, "voltou");
assert.strictEqual(A.statusAtleta(ar, "2026-12-05").v, "ct");

/* 7. sessão do dia: três presentes, um voltou de torneio, outro com prioridades diferentes */
const planoB = A.gerarPlano({ calendario: [], inicio: "2026-11-11", semanas: 8, minutosSemana: 600, prioridades: ["fundo", "rede"], estagio: "C", catalogo: cat });
const planoC = A.gerarPlano({ calendario: [], inicio: "2026-11-11", semanas: 8, minutosSemana: 600, prioridades: ["rede", "saque"], estagio: "C", catalogo: cat });
const atletas = [
  { id: "a", nome: "Ana", ar, registros: [] },
  { id: "b", nome: "Bia", ar: { ativo: true, plano: planoB, progresso: { cumpridos: {} } }, registros: [] },
  { id: "c", nome: "Caio", ar: { ativo: true, plano: planoC, progresso: { cumpridos: {} } }, registros: [{ tipo: "jogo", data: "2026-11-10" }, { tipo: "jogo", data: "2026-11-11" }] },
];
const s = A.montarSessao({ atletas, hoje: "2026-11-12", duracaoMin: 120, catalogo: cat, estagio: "C" });
assert.deepStrictEqual(s.presentes, ["a", "b", "c"]);
assert.strictEqual(s.blocos.reduce((t, b) => t + b.minutos, 0), 120, "os blocos somam a duração");
/* estrutura da sessão (25/11/2026): aquecimento primeiro, parte geral no meio, saque e devolução no fim */
assert.strictEqual(s.blocos[0].tema, "entrada"); assert.strictEqual(s.blocos[0].titulo, "Aquecimento");
assert.strictEqual(s.blocos[s.blocos.length - 1].tema, "ip:inicio"); assert.strictEqual(s.blocos[s.blocos.length - 1].titulo, "Saque e devolução");
assert.strictEqual(s.blocos[s.blocos.length - 2].tema, "jogo");
const fundo = s.blocos.find((b) => b.tema === "tec:fundo");
assert(fundo && fundo.tipo === "coletivo" && fundo.atletas.sort().join() === "a,b", "Ana e Bia têm fundo pendente: bloco coletivo das duas");
assert.strictEqual(s.atletas.find((a) => a.id === "c").teto.v, "regenerativo");
assert.strictEqual(s.blocos.find((b) => b.tema === "ip:inicio").dose.c, "leve", "dose por atleta no bloco coletivo");
assert(!s.blocos.find((b) => b.tema === "jogo").atletas.includes("c"), "regenerativo fica fora do jogo aplicado");
/* sessão em grupo (9/12/2026): nenhum bloco de estações; o resto do plano de cada um entra como foco num exercício do grupo */
assert(!s.blocos.some((b) => b.tipo === "individual" || b.tarefas), "sem estações individuais");
assert(s.blocos.every((b) => b.codigoExercicio !== "CF001" && b.codigoExercicio !== "CF002" && b.codigoExercicio !== "CO001"), "sem físico sem bola");
const movB = s.blocos.find((b) => b.tema === "mov:quadra");
assert(movB && movB.tipo === "coletivo" && ["MV101", "MV102"].includes(movB.codigoExercicio) && movB.atletas.length === 3, "movimentação em V ou X, com bola, para todos");
assert(s.blocos.some((b) => b.foco && Object.keys(b.foco).length), "foco por atleta dentro do exercício do grupo");
const geraisS = s.blocos.filter((b) => !["entrada", "tecnica", "mov:quadra", "jogo", "ip:inicio"].includes(b.tema));
assert(["a", "b"].every((id) => geraisS.some((b) => b.atletas.includes(id))), "ninguém ativo fica fora da parte geral");
const prev = A.conteudosDaSessao(s, "a");
assert(prev.length >= 2 && prev.every((c) => c.id && c.titulo), "conteúdos previstos para Ana");
/* com o aquecimento da lista fechada e a técnica específica de cada um (o app manda): a técnica entra logo depois do aquecimento,
   num exercício só para o grupo (o do golpe de quem chegou primeiro no empate) com o golpe de cada um como foco, e não conta
   como conteúdo do plano; o golpe volta como foco na movimentação, no jogo e no saque e devolução */
const comTec = A.montarSessao({ atletas, hoje: "2026-11-12", duracaoMin: 120, catalogo: cat, estagio: "C",
  aquecimento: [{ c: "AQ001", n: "Minitênis de ativação" }], tecnica: { a: { golpe: "forehand", rotulo: "Forehand", c: "TE001", n: "FH isolado" }, b: { golpe: "voleioFH", rotulo: "Voleio de forehand", c: "TE015", n: "Voleio FH isolado" } } });
assert.strictEqual(comTec.blocos[0].codigoExercicio, "AQ001", "aquecimento da lista fechada");
assert.strictEqual(comTec.blocos[1].tema, "tecnica"); assert.strictEqual(comTec.blocos[1].titulo, "Técnica específica");
assert.deepStrictEqual(comTec.blocos[1].atletas.sort(), ["a", "b"]); assert.strictEqual(comTec.blocos[1].tipo, "coletivo");
assert.strictEqual(comTec.blocos[1].codigoExercicio, "TE001", "um exercício para o grupo");
assert.strictEqual(comTec.blocos[1].foco.a[0].codigoExercicio, "TE001"); assert.strictEqual(comTec.blocos[1].foco.b[0].golpe, "voleioFH", "o golpe de cada um como foco");
assert.strictEqual(comTec.blocos[2].tema, "mov:quadra", "movimentação logo depois da técnica");
assert(/forehand/i.test(comTec.blocos[2].foco.a[0].titulo), "na movimentação, a Ana bate de forehand");
assert(/forehand/i.test(comTec.blocos.find((b) => b.tema === "jogo").foco.a[0].titulo), "no jogo, a regra da Ana usa o forehand");
assert(/voleio de forehand/i.test(comTec.blocos.find((b) => b.tema === "ip:inicio").foco.b[0].titulo), "no saque e devolução, a bola seguinte da Bia é o voleio");
assert.strictEqual(comTec.blocos[comTec.blocos.length - 1].tema, "ip:inicio");
assert.strictEqual(comTec.blocos.reduce((t, b) => t + b.minutos, 0), 120, "com a técnica, os blocos ainda somam a duração");
assert(!A.conteudosDaSessao(comTec, "a").some((c) => /^te-/.test(c.id)), "técnica específica não vira conteúdo do plano no fechamento");
/* sozinho no CT: a sessão ainda sai, sem bloco de tema em comum */
const solo = A.montarSessao({ atletas: [atletas[1]], hoje: "2026-11-12", duracaoMin: 90, catalogo: cat, estagio: "C" });
assert(!solo.blocos.some((b) => b.tipo === "individual"), "sozinho, a sessão ainda sai sem estações");
assert(solo.blocos.filter((b) => !["entrada", "mov:quadra", "ip:inicio", "jogo"].includes(b.tema)).length >= 1 && solo.blocos.reduce((t, b) => t + b.minutos, 0) === 90, "sozinho: parte geral com o plano dele");

/* 8. fechamento */
s.id = "ses1";
const regs = A.registrosDoFechamento(s, { a: { pse: 7 }, b: { pse: 6, minutos: 90, feitos: [prev[0].id] }, c: { presente: false } });
assert.strictEqual(regs.length, 2, "quem não treinou não gera registro");
const ra = regs.find((r) => r.conteudosFeitos.length === prev.length);
assert(ra && ra.minutos === 120 && ra.ua === 840 && ra.origem === "ct" && ra.sessaoId === "ses1");

/* 9. avaliações e metas */
const avs = [{ testeId: "t-agil", data: "2026-09-01", valor: 5.2 }, { testeId: "t-agil", data: "2026-11-01", valor: 4.9 }, { testeId: "t-salto", data: "2026-11-01", valor: 40 }];
const ev = A.evolucaoTestes(avs);
const agil = ev.find((e) => e.teste.id === "t-agil");
assert.strictEqual(agil.diferenca, -0.3); assert.strictEqual(agil.melhorou, true, "menos tempo é melhor");
assert.strictEqual(ev.find((e) => e.teste.id === "t-salto").melhorou, null, "uma medida só: ainda sem comparação");
assert.deepStrictEqual(A.situacaoMeta({ testeId: "t-agil", alvo: 4.8 }, avs), { atual: 4.9, atingida: false });
assert.deepStrictEqual(A.situacaoMeta({ testeId: "t-agil", alvo: 5 }, avs), { atual: 4.9, atingida: true });

/* 10. ajuste semanal */
const ajs = A.ajusteSemanal({ ...ar, cargaSemanas: { "2026-11-09": { ua: 1000 } } }, "2026-11-18");
assert(ajs.some((a) => a.tipo === "carga_baixa"), "semana anterior com 33% do alvo");

/* 11. migração das equipes */
const alunos = [{ id: "a1" }, { id: "a2", altoRendimento: { ativo: true } }, { id: "a3" }];
assert.deepStrictEqual(A.atletasDasEquipes([{ membros: ["a1", "a2"] }], alunos).map((a) => a.id), ["a1"]);

/* 12. plano pela IA: o calendário decide fases e carga; a IA escolhe conteúdos e exercícios */
const esq = A.esqueleto(plano);
assert.strictEqual(esq.length, 12); assert.strictEqual(esq[9].faseNome, "Competição"); assert(esq[0].modelo.length && esq[0].cargaAlvo.ua === 3000);
const resp = { prioridade: "Devolução agressiva antes do Brasileiro", observacao: [{ t: "a · scout", d: "devolução abaixo de 55%" }], semanas: [
  { n: 1, foco: "Construção", conteudos: [{ tema: "tec:fundo", ex: "DC001", vezes: 2, essencial: true, criterio: "75% além da linha de saque" }, { tema: "tat:situacao", ex: "dt031", vezes: 1 }, { tema: "fis:forca", ex: "CF001", vezes: 2, tipo: "individual" }] },
  { n: 10, foco: "Torneio", conteudos: [{ tema: "men:rotina", ex: "DM001", vezes: 1 }] },
] };
const pIA = A.aplicarIA(plano, resp, cat);
const s1 = A.semanasDoPlano(pIA)[0].semana, s10 = A.semanasDoPlano(pIA)[9].semana;
assert.strictEqual(pIA.origem, "ia"); assert.strictEqual(pIA.semanasIA, 2); assert.strictEqual(pIA.prioridade, "Devolução agressiva antes do Brasileiro");
assert.deepStrictEqual(s1.conteudos.map((c) => c.codigoExercicio), ["DC001", "DT031"], "códigos normalizados; o físico sem bola (CF001, força) sai");
assert.strictEqual(s1.conteudos[0].nomeExercicio, "Cruzado profundo"); assert.strictEqual(s1.foco, "Construção");
assert.deepStrictEqual(s1.cargaAlvo, sems[0].semana.cargaAlvo, "a carga continua a do calendário");
assert(s10.conteudos.some((c) => c.tema === "jogo:torneio" && c.tipo === "fora_do_ct"), "semana de torneio sempre com os jogos");
assert.deepStrictEqual(A.semanasDoPlano(pIA)[1].semana.conteudos, sems[1].semana.conteudos, "semana que a IA não mandou fica com o modelo");
assert.throws(() => A.aplicarIA(plano, { semanas: [{ n: 1, conteudos: [{ tema: "tec:fundo", ex: "XX999" }] }] }, cat), /XX999/, "código inventado derruba");
assert.throws(() => A.aplicarIA(plano, { semanas: [] }, cat), /semanas/);
/* sessão com plano da IA: o bloco coletivo usa o exercício mais comum */
const pA = A.aplicarIA(planoB, { semanas: [{ n: 1, conteudos: [{ tema: "tec:fundo", ex: "DC001", vezes: 1, essencial: true }] }] }, cat);
const pB = A.aplicarIA(planoC, { semanas: [{ n: 1, conteudos: [{ tema: "tec:fundo", ex: "DC001", vezes: 1, essencial: true }] }] }, cat);
const pC = A.aplicarIA(planoC, { semanas: [{ n: 1, conteudos: [{ tema: "tec:fundo", ex: "DT031", vezes: 1, essencial: true }] }] }, cat);
const sIA = A.montarSessao({ atletas: [{ id: "x", ar: { plano: pA } }, { id: "y", ar: { plano: pB } }, { id: "z", ar: { plano: pC } }], hoje: "2026-11-12", duracaoMin: 120, catalogo: cat, estagio: "C" });
assert.strictEqual(sIA.blocos.find((b) => b.tema === "tec:fundo").codigoExercicio, "DC001");

/* físico sem bola (9/12/2026): o modelo não tem mais força, resistência nem regenerativo; tem a movimentação com bola */
assert(Object.values(A.MODELO).every((l) => l.every((m) => !/^fis:/.test(m[0]))), "modelo sem os temas físicos antigos");
assert(A.MODELO.base.some((m) => m[0] === "mov:quadra"), "base com a movimentação em V e X");
assert(["MV101", "MV102"].includes(sems[0].semana.conteudos.find((c) => c.tema === "mov:quadra").codigoExercicio), "o plano escolhe V ou X");
/* plano antigo com fis:*: velocidade vira movimentação com bola; força some do marcador e da sessão */
{
  const velho = JSON.parse(JSON.stringify(planoB));
  velho.blocos[0].semanas[0].conteudos = [{ id: "v1", tema: "fis:forca", pilar: "fisico", titulo: "Força", tipo: "individual", vezesAlvo: 2, essencial: true, codigoExercicio: "CF001" },
    { id: "v2", tema: "fis:velocidade", pilar: "fisico", titulo: "Velocidade", tipo: "coletivo", vezesAlvo: 1, essencial: false, codigoExercicio: "MV001" },
    { id: "v3", tema: "tec:fundo", pilar: "tecnico", titulo: "Fundo", tipo: "coletivo", vezesAlvo: 1, essencial: true, codigoExercicio: "DC001" }];
  const pend = A.pendentes({ plano: velho, progresso: {} }, "2026-11-12");
  assert(!pend.some((c) => c.id === "v1") && pend.find((c) => c.id === "v2").tema === "mov:quadra", "força sai; velocidade vira movimentação");
  assert.strictEqual(A.marcador({ plano: velho, progresso: {} }, "2026-11-12").alvo, 2, "marcador sem a força");
  const sv = A.montarSessao({ atletas: [{ id: "v", ar: { plano: velho } }], hoje: "2026-11-12", duracaoMin: 90, catalogo: cat, estagio: "C" });
  assert.strictEqual(sv.blocos.find((b) => b.tema === "mov:quadra").conteudoPorAtleta.v.id, "v2", "a velocidade antiga conta na movimentação");
  assert(!A.conteudosDaSessao(sv, "v").some((c) => c.id === "v1"));
}
/* IA com tema antigo ou exercício sem bola: o conteúdo sai, o resto fica */
{
  const r = A.aplicarIA(plano, { semanas: [{ n: 1, conteudos: [{ tema: "fis:velocidade", ex: "MV101" }, { tema: "fis:regenerativo", ex: "MV001" }, { tema: "tat:situacao", ex: "CO001" }, { tema: "tec:fundo", ex: "DC001" }] }] }, cat);
  assert.deepStrictEqual(A.semanasDoPlano(r)[0].semana.conteudos.map((c) => c.tema + ":" + c.codigoExercicio), ["mov:quadra:MV101", "tec:fundo:DC001"]);
}
/* movimentação só em V ou X (9/12/2026, "entrou um treino de corrida"): a IA que pendura outro MV na movimentação é trocada;
   o plano já gravado com corrida na movimentação não leva a corrida para a sessão */
{
  const r = A.aplicarIA(plano, { semanas: [{ n: 1, conteudos: [{ tema: "mov:quadra", ex: "MV112" }, { tema: "fis:velocidade", ex: "MV001" }] }] }, cat);
  const cs = A.semanasDoPlano(r)[0].semana.conteudos;
  assert(cs.length === 2 && cs.every((c) => c.tema === "mov:quadra" && ["MV101", "MV102"].includes(c.codigoExercicio)), "IA: movimentação vira V ou X");
  const velho = JSON.parse(JSON.stringify(plano));
  A.semanasDoPlano(velho).forEach((x) => x.semana.conteudos.forEach((c) => { if (c.tema === "mov:quadra") { c.codigoExercicio = "MV112"; c.nomeExercicio = "Corrida FH - Cruzada"; } }));
  const sv = A.montarSessao({ atletas: [{ id: "v", ar: { plano: velho } }], hoje: "2026-11-12", duracaoMin: 90, catalogo: cat, estagio: "C" });
  const mb = sv.blocos.find((b) => b.tema === "mov:quadra");
  assert(mb && ["MV101", "MV102"].includes(mb.codigoExercicio), "sessão: a corrida do plano antigo não entra na movimentação");
  assert(sv.blocos.every((b) => b.codigoExercicio !== "MV112"), "a corrida não aparece em bloco nenhum");
  /* estágio sem V/X no catálogo: continua V ou X, nunca outro MV */
  const ex = A.montarSessao({ atletas: [{ id: "v", ar: { plano: velho } }], hoje: "2026-11-12", duracaoMin: 90, catalogo: cat, estagio: "V" });
  assert(["MV101", "MV102"].includes(ex.blocos.find((b) => b.tema === "mov:quadra").codigoExercicio), "sem V/X para o estágio: usa V ou X mesmo assim");
  assert(A.ehMovimentacaoVX(cat.find((e) => e.c === "MV101")) && !A.ehMovimentacaoVX(cat.find((e) => e.c === "MV112")));
}

/* dois turnos (9/12/2026): manhã técnica, tarde jogo; a tarde não repete o que foi para a manhã */
{
  const tecT = { a: { golpe: "forehand", rotulo: "Forehand", c: "TE001", n: "FH isolado" }, b: { golpe: "voleioFH", rotulo: "Voleio de forehand", c: "TE015", n: "Voleio FH" } };
  const dois = atletas.slice(0, 2);
  const man = A.montarSessao({ atletas: dois, hoje: "2026-11-12", duracaoMin: 120, catalogo: cat, estagio: "C", tecnica: tecT, turno: "manha" });
  man.id = "m1";
  assert.strictEqual(man.turno, "manha"); assert.strictEqual(man.blocos.reduce((t, b) => t + b.minutos, 0), 120);
  const temasM = man.blocos.map((b) => b.tema);
  assert(temasM.includes("tecnica") && temasM.includes("mov:quadra") && !temasM.includes("jogo"), "manhã: técnica e movimentação, sem jogo");
  assert.strictEqual(man.blocos[man.blocos.length - 1].titulo, "Saque");
  assert(man.blocos.filter((b) => b.tema !== "entrada").every((b) => Object.values(b.conteudoPorAtleta || {}).concat(...Object.values(b.foco || {})).every((c) => !c.id || !/tat:|men:/.test(((A.pendentes(dois.find((x) => x.id === "a").ar, "2026-11-12").concat(A.pendentes(dois[1].ar, "2026-11-12")).find((p) => p.id === c.id) || {}).tema) || ""))), "manhã sem conteúdo tático do plano");
  const ja = A.jaNoDia([man], "2026-11-12", null);
  const tar = A.montarSessao({ atletas: dois, hoje: "2026-11-12", duracaoMin: 120, catalogo: cat, estagio: "C", tecnica: tecT, turno: "tarde", jaNoDia: ja });
  const temasT = tar.blocos.map((b) => b.tema);
  assert(temasT.includes("jogo") && !temasT.includes("tecnica") && !temasT.includes("mov:quadra"), "tarde: jogo, sem técnica nem movimentação");
  assert.strictEqual(tar.blocos[tar.blocos.length - 1].titulo, "Saque e devolução"); assert.strictEqual(tar.blocos.reduce((t, b) => t + b.minutos, 0), 120);
  ["a", "b"].forEach((id) => { const m = A.conteudosDaSessao(man, id).map((c) => c.id), t = A.conteudosDaSessao(tar, id).map((c) => c.id);
    assert(!t.some((x) => m.includes(x)), "a tarde não repete o conteúdo da manhã de " + id); });
  assert(/forehand/i.test(tar.blocos.find((b) => b.tema === "jogo").foco.a[0].titulo), "o golpe da manhã volta como foco no jogo da tarde");
  const turma = { horarios: [{ dia: 4, hora: "08:00" }, { dia: 4, hora: "14:30" }, { dia: 5, hora: "15:00" }], duracaoMin: 120 };
  assert.deepStrictEqual([A.turnoDoHorario(turma, 4, "08:00"), A.turnoDoHorario(turma, 4, "14:30"), A.turnoDoHorario(turma, 5, "15:00")], ["manha", "tarde", null], "turno só no dia de dois treinos");
  assert.strictEqual(A.minutosSemanaTurma(turma), 360, "os dois turnos contam na semana");
  const lista = [{ ...man, turmaId: "tu" }, { ...tar, id: "t1", turmaId: "tu" }];
  assert.strictEqual(A.sessaoDoTurno(lista, "tu", "2026-11-12", "tarde").id, "t1"); assert.strictEqual(A.sessaoDoTurno(lista, "tu", "2026-11-12", "manha").id, "m1");
  assert.strictEqual(A.sessaoDoTurno(lista, "tu", "2026-11-13", "tarde"), null);
}

/* rotina de treino respondida antes do plano (9/12/2026) */
{
  const r = { turnos: 2, dias: [5, 1, 3, 3, 9], diasDois: [1, 2], minutosTurno: 90 };
  assert.deepStrictEqual(A.limparRotina(r), { turnos: 2, dias: [1, 3, 5], diasDois: [1], minutosTurno: 90 }, "dias limpos; dois turnos só em dia de treino");
  assert.strictEqual(A.limparRotina({ turnos: 2, dias: [1], diasDois: [] }).turnos, 1, "dois turnos sem dia de dois treinos vira um turno");
  assert.strictEqual(A.limparRotina({}), null);
  assert.strictEqual(A.minutosDaRotina({ turnos: 2, dias: [1, 2, 3, 4, 5], diasDois: [1, 3, 5], minutosTurno: 120 }), 960);
  const um = A.gerarPlano({ calendario: [], inicio: "2026-12-14", semanas: 2, catalogo: cat, estagio: "C", rotina: { turnos: 1, dias: [1, 3, 5] } });
  const dois = A.gerarPlano({ calendario: [], inicio: "2026-12-14", semanas: 2, catalogo: cat, estagio: "C", rotina: { turnos: 2, dias: [1, 2, 3, 4, 5], diasDois: [1, 3, 5] } });
  const vz = (pl, t) => pl.blocos[0].semanas[0].conteudos.find((c) => c.tema === t).vezesAlvo;
  assert(vz(dois, "mov:quadra") > vz(um, "mov:quadra") && vz(dois, "tat:situacao") > vz(um, "tat:situacao"), "dois turnos: mais vezes de movimentação e situação");
  assert.strictEqual(vz(dois, "men:rotina"), vz(um, "men:rotina"));
  assert.deepStrictEqual(dois.rotina.diasDois, [1, 3, 5], "o plano guarda a rotina");
  assert.deepStrictEqual(A.rotinaDaTurma([{ horarios: [{ dia: 1, hora: "08:00" }, { dia: 1, hora: "14:00" }, { dia: 3, hora: "14:00" }], duracaoMin: 90 }]), { turnos: 2, dias: [1, 3], diasDois: [1], minutosTurno: 90 });
}

/* ── turmas do alto rendimento: grupo salvo e controle de presença pelas sessões fechadas ── */
{
  const turma = A.limparTurma({ id: "tu1", nome: "  Juvenil A  ", membros: ["a", "b", "b", "x", "c"], professorUid: "p1", professorNome: "Carlos", horario: "seg, qua e sex às 14h" }, ["a", "b", "c"]);
  assert.deepStrictEqual([turma.nome, turma.membros, turma.horario], ["Juvenil A", ["a", "b", "c"], "seg, qua e sex às 14h"], "nome limpo, sem repetido e sem quem não é do alto rendimento");
  const ses = [
    { id: "s1", turmaId: "tu1", status: "fechada", data: "2026-11-02", convocados: ["a", "b", "c"], presentes: ["a", "b"], realizado: { a: { presente: true }, b: { presente: true } } },
    { id: "s2", turmaId: "tu1", status: "fechada", data: "2026-11-04", convocados: ["a", "b", "c"], presentes: ["a", "b", "c", "z"], realizado: { a: { presente: true }, b: { presente: false }, c: { presente: true }, z: { presente: true } } },
    { id: "s3", turmaId: "tu1", status: "fechada", data: "2026-11-06", convocados: ["a", "b"], presentes: ["a"], realizado: { a: { presente: true } } },
    { id: "s4", turmaId: "tu1", status: "rascunho", data: "2026-11-09", convocados: ["a", "b", "c"], presentes: ["a"] },
    { id: "s5", turmaId: "outra", status: "fechada", data: "2026-11-05", convocados: ["a"], presentes: ["a"] },
    { id: "s6", status: "fechada", data: "2026-11-05", presentes: ["a", "b", "c"] },
  ];
  /* horários fixos (para a Agenda): só os válidos, sem repetir, de segunda a domingo; duração com padrão de 120 min */
  assert.deepStrictEqual([turma.horarios, turma.duracaoMin], [[], 120], "turma antiga, sem horário fixo, continua valendo");
  const comHorario = A.limparTurma({ id: "tu2", nome: "B", membros: ["a"], duracaoMin: 90, horarios: [{ dia: 0, hora: "09:00" }, { dia: 3, hora: "14:00", quadraId: "q1" }, { dia: 1, hora: "14:00" }, { dia: 1, hora: "14:00" }, { dia: 9, hora: "10:00" }, { dia: 2, hora: "25:00" }, null] });
  assert.deepStrictEqual(comHorario.horarios, [{ dia: 1, hora: "14:00", quadraId: "" }, { dia: 3, hora: "14:00", quadraId: "q1" }, { dia: 0, hora: "09:00", quadraId: "" }]);
  assert.strictEqual(comHorario.duracaoMin, 90);
  assert.strictEqual(A.limparTurma({ duracaoMin: 5 }).duracaoMin, 120);
  const P = A.presencaDaTurma(turma, ses);
  assert.deepStrictEqual(P.sessoes.map((x) => x.id), ["s3", "s2", "s1"], "só as fechadas desta turma, da mais recente para a mais antiga");
  assert.deepStrictEqual([P.sessoes[1].presentes, P.sessoes[1].ausentes, P.sessoes[1].convidados], [["a", "c"], ["b"], ["z"]], "quem saiu no fechamento conta como ausente; atleta de fora é convidado");
  assert.deepStrictEqual(P.porAtleta.a, { sessoes: 3, presencas: 3, faltas: 0, pct: 100, ultimaFalta: null });
  assert.deepStrictEqual(P.porAtleta.b, { sessoes: 3, presencas: 1, faltas: 2, pct: 33, ultimaFalta: "2026-11-06" });
  assert.deepStrictEqual(P.porAtleta.c, { sessoes: 2, presencas: 1, faltas: 1, pct: 50, ultimaFalta: "2026-11-02" }, "quem não era da turma no dia não leva falta");
  assert.deepStrictEqual(A.presencaDaTurma(turma, []).porAtleta.a, { sessoes: 0, presencas: 0, faltas: 0, pct: null, ultimaFalta: null }, "turma sem sessão");
}

console.log("check-alto-rendimento: ok");
