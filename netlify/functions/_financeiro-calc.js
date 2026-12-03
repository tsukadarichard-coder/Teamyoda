/* Financeiro (só controle) · cálculo do mês de uma academia a partir do que o app já registra e da tabela de preços que
   o dono preenche. Nada aqui cobra, gera link ou fala com banco/Eduzz: só soma.

   dados  = { alunos, turmas, ocorrencias, quadras, reservas, torneios, eventos, professores: [{ uid, nome }] }
   config = {
     turmas:      { [turmaId]: { preco } }                      mensalidade por aluno da turma
     descontos:   { [turmaId + ":" + alunoId]: { tipo: "pct" | "valor", valor } }
     pacotes:     { [alunoId]: { preco } }                       pacote mensal de aulas individuais
     planos:      { [alunoId]: [{ id, tipo, turmaId, valor, aulasMes, desde, obs }] }   plano do aluno por modalidade
                  (quando existe, vale no lugar do preço da turma/desconto/pacote daquele aluno; _planos-aluno.js)
     torneios:    { [torneioId]: { inscricao } }
     eventos:     { [eventoId]: { porPessoa } }
     professores: { [chave]: { forma: "aula" | "hora" | "fixo" | "fixoExtra" | "pct", individual, turma, horaIndividual, horaTurma, fixo, fixoHoras, pct, auxiliarHora } }
                  hora: horas dadas × R$/h (individual e turma); fixoExtra: o fixo cobre `fixoHoras` no mês e o que passar vai por R$/h
                  (as aulas do mês em ordem); auxiliarHora: R$/h das aulas em que ele foi auxiliar, em qualquer forma (3/12/2026)
     despesas:    [{ id, nome, categoria: "aluguel" | "manutencao" | "materiais" | "outros", valor }]
     impostoPct, inicio: "AAAA-MM",
     meses: { "AAAA-MM": { recebidos: { chave: true }, pagos: { chave: true }, valores: { despesaId: n }, manuais: [{ id, tipo, descricao, valor }] } }
   }
   calcularMes(dados, config, "AAAA-MM") → resumo com entradas, saídas, resultado e o controle do que foi recebido/pago. */
const QA = require("./_aulas-mes");
const QP = require("./_planos-aluno");
const CATEGORIAS_DESPESA = { aluguel: "Aluguel", manutencao: "Manutenção", materiais: "Materiais", outros: "Outras" };

function num(v) { const n = Number(v); return isFinite(n) ? n : 0; }
function r2(v) { return Math.round(v * 100) / 100; }
function noMes(data, mes) { return typeof data === "string" && data.slice(0, 7) === mes; }
function chaveProfessor(uid, nome) { return uid ? "u:" + uid : "n:" + (nome || ""); }

/* aulas dadas no mês: as marcadas como realizada na Agenda e as registradas no caderno (a mesma aula conta uma vez só),
   para quem de fato deu (o substituto marcado, senão o titular). "Aluno faltou" não entra. Mesma conta do Relatório do mês
   do app (_aulas-mes.js é cópia de mty/aulas-mes.js). */
function aulasDoMes(alunos, turmas, mes, ocorrencias) {
  const { inicio, fim } = QA.periodoDoMes(mes);
  return QA.aulasDoPeriodo({ ocorrencias: ocorrencias || [], alunos: alunos || [], turmas: turmas || [], inicio, fim, hoje: "9999-12-31" })
    /* reposição feita junto numa aula: o professor deu uma aula só (1/12/2026); a reposição a mais em minutos (extensão, 3/12/2026)
       é tempo a mais de verdade: entra só nas horas (forma por hora), nunca como outra aula */
    .filter((a) => a.status === "realizada" && (!a.junto || a.extensao))
    .map((a) => ({ tipo: a.origemTipo === "turma" ? "turma" : "individual", data: a.data, hora: a.horaInicio || "", alunoId: a.origemTipo === "turma" ? null : a.origemId,
      turmaId: a.origemTipo === "turma" ? a.origemId : null, aulaTipo: a.tipo, quemUid: a.deu.uid || "", quemNome: a.deu.nome || "Professor não definido",
      minutos: Math.max(0, Number(a.minutos) || 0), extensao: !!(a.junto && a.extensao),
      auxUid: a.auxiliar && a.auxiliar.uid && a.auxiliar.uid !== a.deu.uid ? a.auxiliar.uid : "", auxNome: (a.auxiliar && a.auxiliar.nome) || "" }));
}

/* preço da quadra numa hora (primeira faixa que cobre, igual ao app) */
function precoNaHora(quadra, hora) {
  const f = ((quadra && quadra.faixasPreco) || []).find((x) => x.inicio <= hora && hora < x.fim && x.preco !== "" && x.preco != null && !isNaN(Number(x.preco)));
  return f ? Number(f.preco) : null;
}
function maisMeiaHora(h) { let [a, b] = h.split(":").map(Number); b += 30; if (b >= 60) { b -= 60; a += 1; } return String(a).padStart(2, "0") + ":" + String(b).padStart(2, "0"); }

/* hoje (AAAA-MM-DD, horário de Brasília) serve para saber o que já passou do vencimento */
function hojeBR() { return new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10); }
function atrasado(venc, mes, hoje) {
  if (!venc) return false;
  const mesHoje = hoje.slice(0, 7);
  return mes < mesHoje || (mes === mesHoje && Number(venc) < Number(hoje.slice(8, 10)));
}

function calcularMes(dados, config, mes, hoje) {
  QA.definirMarco((dados && dados.marco) || ""); /* marco zero da academia (26/11/2026): aulas de antes não contam */
  dados = dados || {}; config = config || {}; hoje = hoje || hojeBR();
  const cobranca = config.cobranca || {}, cob = (id) => cobranca[id] || {};
  const alunos = dados.alunos || [], turmas = dados.turmas || [], doMes = (config.meses || {})[mes] || {};
  const recebidos = doMes.recebidos || {}, pagos = doMes.pagos || {}, valores = doMes.valores || {};
  const alunoPorId = new Map(alunos.map((a) => [a.id, a]));
  const cfgT = config.turmas || {};

  /* ── entradas ── */
  /* mensalidades e aulas individuais saem dos planos de cada aluno (1/12/2026, _planos-aluno.js): o plano do Financeiro
     ou, sem ele, o que havia antes (preço da turma com o desconto e pacote individual, com as mesmas chaves de recebido) */
  const planos = QP.planosEfetivos(config, alunos, turmas);
  const turmaPorId = new Map(turmas.map((t) => [t.id, t]));
  const vale = (p) => !p.desde || p.desde <= mes;
  const mensalidades = { total: 0, turmas: [], semPreco: [] };
  const porTurma = new Map();
  alunos.forEach((a) => (planos[a.id] || []).forEach((p) => {
    if (p.tipo !== "turma" || !vale(p) || !(p.valor > 0)) return;
    const t = turmaPorId.get(p.turmaId) || { id: p.turmaId, nome: "Turma removida" };
    const e = porTurma.get(t.id) || { id: t.id, nome: t.nome || "Turma", dupla: !!t.dupla, preco: num(cfgT[t.id] && cfgT[t.id].preco), professorUid: t.professorUid || "", professorNome: t.professorNome || "", alunos: [], total: 0 };
    e.alunos.push({ chave: p.chave, alunoId: a.id, nome: a.nome || "Sem nome", bruto: p.bruto != null ? p.bruto : p.valor, desconto: p.desconto || 0, valor: p.valor,
      planoId: p.id, tipo: "turma", turmaId: t.id, rotulo: QP.rotuloPlano(p, turmas), ...(p.aulasMes ? { aulasMes: p.aulasMes } : {}), recebido: !!recebidos[p.chave], venc: cob(a.id).venc || null, forma: cob(a.id).forma || "" });
    e.total = r2(e.total + p.valor); porTurma.set(t.id, e);
  }));
  turmas.forEach((t) => {
    const e = porTurma.get(t.id);
    if (e) { const ordem = t.membros || []; e.alunos.sort((x, y) => ordem.indexOf(x.alunoId) - ordem.indexOf(y.alunoId)); mensalidades.turmas.push(e); mensalidades.total += e.total; return; }
    const membros = (t.membros || []).filter((id) => alunoPorId.has(id));
    if (membros.length) mensalidades.semPreco.push({ id: t.id, nome: t.nome || "Turma", alunos: membros.length });
  });
  porTurma.forEach((e, id) => { if (!turmaPorId.has(id)) { mensalidades.turmas.push(e); mensalidades.total += e.total; } });
  mensalidades.total = r2(mensalidades.total);

  const aulas = aulasDoMes(alunos, turmas, mes, dados.ocorrencias);
  const pacotes = { total: 0, alunos: [] };
  alunos.forEach((a) => (planos[a.id] || []).forEach((p) => {
    if (p.tipo !== "individual" || !vale(p) || !(p.valor > 0)) return;
    pacotes.alunos.push({ chave: p.chave, alunoId: a.id, nome: a.nome || "Sem nome", professorUid: a.professorUid || "", valor: p.valor,
      planoId: p.id, tipo: "individual", rotulo: QP.rotuloPlano(p, turmas), ...(p.aulasMes ? { aulasMes: p.aulasMes } : {}),
      aulasNoMes: aulas.filter((x) => x.tipo === "individual" && x.alunoId === a.id && !x.extensao).length, recebido: !!recebidos[p.chave], venc: cob(a.id).venc || null, forma: cob(a.id).forma || "" });
    pacotes.total += p.valor;
  }));
  pacotes.total = r2(pacotes.total);

  const quadras = { total: 0, reservas: 0, horasSemPreco: 0, porQuadra: [] };
  const quadraPorId = new Map((dados.quadras || []).map((q) => [q.id, q]));
  const porQ = new Map();
  (dados.reservas || []).forEach((r) => {
    if (!noMes(r.data, mes) || !r.horaInicio || !r.horaFim || r.status === "cancelada") return;
    const q = quadraPorId.get(r.quadraId); let v = 0, semPreco = 0;
    for (let h = r.horaInicio; h < r.horaFim; h = maisMeiaHora(h)) { const p = precoNaHora(q, h); if (p == null) semPreco += 0.5; else v += p / 2; }
    const k = r.quadraId || "?", e = porQ.get(k) || { id: k, nome: (q && q.nome) || "Quadra", reservas: 0, total: 0, horasSemPreco: 0 };
    e.reservas++; e.total += v; e.horasSemPreco += semPreco; porQ.set(k, e);
    quadras.reservas++; quadras.total += v; quadras.horasSemPreco += semPreco;
  });
  quadras.porQuadra = [...porQ.values()].map((e) => ({ ...e, total: r2(e.total) }));
  quadras.total = r2(quadras.total);

  const torneios = { total: 0, lista: [] };
  (dados.torneios || []).forEach((t) => {
    if (!noMes(t.dataInicio || (t.criadoEm || "").slice(0, 10), mes)) return;
    const inscritos = (t.categorias || []).reduce((s, c) => s + (c.inscritos || []).length, 0), preco = num((config.torneios || {})[t.id] && config.torneios[t.id].inscricao);
    torneios.lista.push({ id: t.id, nome: t.nome || "Torneio", inscritos, preco, total: r2(inscritos * preco) });
    torneios.total += inscritos * preco;
  });
  torneios.total = r2(torneios.total);

  const eventos = { total: 0, lista: [] };
  (dados.eventos || []).forEach((ev) => {
    if (!noMes(ev.data, mes)) return;
    const confirmados = (ev.convidados || []).filter((c) => (c.status || "confirmado") === "confirmado").length, preco = num((config.eventos || {})[ev.id] && config.eventos[ev.id].porPessoa);
    eventos.lista.push({ id: ev.id, nome: ev.nome || "Evento", confirmados, preco, total: r2(confirmados * preco) });
    eventos.total += confirmados * preco;
  });
  eventos.total = r2(eventos.total);

  const manuais = (doMes.manuais || []).map((m) => ({ id: m.id, tipo: m.tipo === "saida" ? "saida" : "entrada", descricao: m.descricao || "", valor: r2(num(m.valor)) }));
  const manuaisEntrada = r2(manuais.filter((m) => m.tipo === "entrada").reduce((s, m) => s + m.valor, 0));
  const manuaisSaida = r2(manuais.filter((m) => m.tipo === "saida").reduce((s, m) => s + m.valor, 0));
  const entradas = r2(mensalidades.total + pacotes.total + quadras.total + torneios.total + eventos.total + manuaisEntrada);

  /* ── saídas ── */
  const profs = new Map();
  (dados.professores || []).forEach((p) => profs.set(chaveProfessor(p.uid, p.nome), { chave: chaveProfessor(p.uid, p.nome), uid: p.uid || "", nome: p.nome || "Professor" }));
  aulas.forEach((x) => {
    const k = x.quemUid && profs.has("u:" + x.quemUid) ? "u:" + x.quemUid : chaveProfessor(x.quemUid, x.quemNome);
    if (!profs.has(k)) profs.set(k, { chave: k, uid: x.quemUid || "", nome: x.quemNome });
    x.chave = k;
    if (x.auxUid) { const ka = "u:" + x.auxUid; if (!profs.has(ka)) profs.set(ka, { chave: ka, uid: x.auxUid, nome: x.auxNome || "Professor" }); x.chaveAux = ka; }
  });
  const professores = { total: 0, lista: [] };
  profs.forEach((p) => {
    const cfg = (config.professores || {})[p.chave] || {}, forma = cfg.forma || "aula";
    const dele = aulas.filter((x) => x.chave === p.chave);
    const ind = dele.filter((x) => x.tipo === "individual" && !x.extensao).length, tur = dele.filter((x) => x.tipo === "turma").length;
    const h = (l) => r2(l.reduce((t, x) => t + x.minutos, 0) / 60);
    const horasInd = h(dele.filter((x) => x.tipo === "individual")), horasTur = h(dele.filter((x) => x.tipo === "turma"));
    const horasAux = h(aulas.filter((x) => x.chaveAux === p.chave && !x.extensao)), valorAux = r2(horasAux * num(cfg.auxiliarHora));
    /* fixo + extra: as aulas do mês em ordem enchem as horas do fixo; o que passa vai pelo R$/h de cada tipo */
    let horasExtra = 0, valorExtra = 0;
    if (forma === "fixoExtra") {
      let cobre = Math.max(0, num(cfg.fixoHoras)) * 60;
      dele.slice().sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora)).forEach((x) => {
        const usa = Math.min(cobre, x.minutos), sobra = x.minutos - usa; cobre -= usa;
        if (sobra > 0) { horasExtra += sobra / 60; valorExtra += (sobra / 60) * num(x.tipo === "turma" ? cfg.horaTurma : cfg.horaIndividual); }
      });
      horasExtra = r2(horasExtra); valorExtra = r2(valorExtra);
    }
    const gerada = r2(mensalidades.turmas.filter((t) => p.uid && t.professorUid === p.uid).reduce((s, t) => s + t.total, 0) +
      pacotes.alunos.filter((a) => p.uid && a.professorUid === p.uid).reduce((s, a) => s + a.valor, 0));
    const base = r2(forma === "fixo" ? num(cfg.fixo) : forma === "fixoExtra" ? num(cfg.fixo) + valorExtra : forma === "pct" ? gerada * num(cfg.pct) / 100
      : forma === "hora" ? horasInd * num(cfg.horaIndividual) + horasTur * num(cfg.horaTurma) : ind * num(cfg.individual) + tur * num(cfg.turma));
    const valor = r2(base + valorAux);
    const chave = "prof:" + p.chave;
    professores.lista.push({ chave, professor: p.chave, nome: p.nome, forma, aulasIndividuais: ind, aulasTurma: tur, horasIndividuais: horasInd, horasTurma: horasTur,
      horasAuxiliar: horasAux, valorAuxiliar: valorAux, horasExtra, valorExtra, valorBase: base, receitaGerada: gerada, valor, configurado: !!(config.professores || {})[p.chave], pago: !!pagos[chave] });
    professores.total += valor;
  });
  professores.lista.sort((a, b) => b.valor - a.valor || a.nome.localeCompare(b.nome));
  professores.total = r2(professores.total);

  const fixas = { total: 0, lista: [] };
  (config.despesas || []).forEach((d) => {
    const valor = r2(num(valores[d.id] != null ? valores[d.id] : d.valor)), chave = "d:" + d.id;
    fixas.lista.push({ chave, id: d.id, nome: d.nome || "Despesa", categoria: CATEGORIAS_DESPESA[d.categoria] ? d.categoria : "outros", valor, pago: !!pagos[chave] });
    fixas.total += valor;
  });
  fixas.total = r2(fixas.total);

  const impostoPct = num(config.impostoPct), imposto = { pct: impostoPct, valor: r2(entradas * impostoPct / 100), pago: !!pagos.imposto };
  const saidas = r2(professores.total + fixas.total + imposto.valor + manuaisSaida);

  /* ── controle: o que entrou e o que saiu de fato ── */
  const aReceber = mensalidades.turmas.flatMap((t) => t.alunos).concat(pacotes.alunos);
  const recebido = r2(aReceber.filter((l) => l.recebido).reduce((s, l) => s + l.valor, 0));
  const emAberto = aReceber.filter((l) => !l.recebido && l.valor > 0);
  const atrasados = emAberto.filter((l) => atrasado(l.venc, mes, hoje));
  /* dívidas de antes do controle no app (vindas do Let's Play na migração) */
  const pendAbertas = (Array.isArray(config.pendencias) ? config.pendencias : []).filter((p) => p && !p.quitada)
    .map((p) => ({ id: p.id, alunoId: p.alunoId || "", nome: p.nome || "Sem nome", mes: p.mes || "", valor: r2(num(p.valor)), venc: p.venc || "", obs: p.obs || "" }));
  const aPagar = professores.lista.map((p) => ({ chave: p.chave, valor: p.valor, pago: p.pago })).concat(fixas.lista, [{ chave: "imposto", valor: imposto.valor, pago: imposto.pago }]);
  const pago = r2(aPagar.filter((l) => l.pago).reduce((s, l) => s + l.valor, 0));

  return {
    mes, entradas, saidas, resultado: r2(entradas - saidas), margem: entradas ? Math.round((entradas - saidas) / entradas * 1000) / 10 : null,
    receitas: { mensalidades, pacotes, quadras, torneios, eventos, manuais: manuaisEntrada },
    despesas: { professores, fixas, imposto, manuais: manuaisSaida },
    manuais,
    pendencias: { abertas: pendAbertas, total: r2(pendAbertas.reduce((s, p) => s + p.valor, 0)) },
    controle: { recebido, aReceber: r2(aReceber.reduce((s, l) => s + l.valor, 0)), emAberto: emAberto.map((l) => ({ chave: l.chave, nome: l.nome, valor: l.valor, venc: l.venc, forma: l.forma })),
      atrasados: atrasados.length, valorAtrasado: r2(atrasados.reduce((s, l) => s + l.valor, 0)),
      pago, aPagar: r2(aPagar.reduce((s, l) => s + l.valor, 0)), pendentesPagar: aPagar.filter((l) => !l.pago && l.valor > 0).length },
  };
}

/* soma de várias academias no mesmo mês (visão geral) */
function somarMeses(lista) {
  const s = { entradas: 0, saidas: 0, resultado: 0, recebido: 0, aReceber: 0, pago: 0, aPagar: 0, porTipo: { mensalidades: 0, pacotes: 0, quadras: 0, torneios: 0, eventos: 0, manuaisEntrada: 0, professores: 0, fixas: 0, imposto: 0, manuaisSaida: 0 } };
  lista.forEach((m) => {
    s.entradas += m.entradas; s.saidas += m.saidas; s.resultado += m.resultado;
    s.recebido += m.controle.recebido; s.aReceber += m.controle.aReceber; s.pago += m.controle.pago; s.aPagar += m.controle.aPagar;
    const t = s.porTipo;
    t.mensalidades += m.receitas.mensalidades.total; t.pacotes += m.receitas.pacotes.total; t.quadras += m.receitas.quadras.total;
    t.torneios += m.receitas.torneios.total; t.eventos += m.receitas.eventos.total; t.manuaisEntrada += m.receitas.manuais;
    t.professores += m.despesas.professores.total; t.fixas += m.despesas.fixas.total; t.imposto += m.despesas.imposto.valor; t.manuaisSaida += m.despesas.manuais;
  });
  Object.keys(s).forEach((k) => { if (typeof s[k] === "number") s[k] = r2(s[k]); });
  Object.keys(s.porTipo).forEach((k) => { s.porTipo[k] = r2(s.porTipo[k]); });
  s.margem = s.entradas ? Math.round(s.resultado / s.entradas * 1000) / 10 : null;
  return s;
}

/* meses anteriores para comparar (AAAA-MM, do mais antigo ao atual) */
function mesesAte(mes, n) {
  const [a, m] = mes.split("-").map(Number), l = [];
  for (let k = n - 1; k >= 0; k--) { const d = new Date(Date.UTC(a, m - 1 - k, 1)); l.push(d.toISOString().slice(0, 7)); }
  return l;
}

module.exports = { calcularMes, somarMeses, mesesAte, aulasDoMes, chaveProfessor, CATEGORIAS_DESPESA, hojeBR, atrasado };
