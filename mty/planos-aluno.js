/* Plano do aluno: aulas e cobrança por modalidade (1/12/2026, pedido do Richard: "se na ficha dele entrar, tem que aparecer
   quais aulas ele faz e como é o sistema de cobrança, qual o valor daquela aula... na aula individual é tanto, você tem tantos
   créditos, tá pago, não tá pago... Nas suas aulas em grupo é tanto, nas suas aulas em dupla"; decisões dele: valores só para ele
   e o administrativo, dupla = turma de 2, créditos por modalidade).

   Um aluno tem uma lista de planos, um por modalidade:
     { id, tipo: "individual" | "turma", turmaId (turma ou dupla), valor (do mês), aulasMes (quantas aulas o mês cobre; vazio =
       todas, sem a conta de crédito), desde ("AAAA-MM"), obs }
   Os valores ficam no Financeiro (financeiro/{org}.config.planos[alunoId]), fechados para o navegador. A parte sem dinheiro
   (id, tipo, turmaId, aulasMes, desde) é copiada na ficha do aluno (aluno.planosAulas) para o app contar créditos por
   modalidade sem mostrar valor ao professor.
   Quem ainda não tem plano continua com o que havia antes: a mensalidade de cada turma com preço (com o desconto dele) e o
   pacote individual viram planos "legado", com as mesmas chaves de recebido de antes (m:turma:aluno, p:aluno).
   Este arquivo é igual em mty/planos-aluno.js e netlify/functions/_planos-aluno.js. Navegador: window.QLPlanos. */
(function (raiz) {
  const num = (v) => (isFinite(Number(v)) ? Number(v) : 0);
  const r2 = (v) => Math.round(v * 100) / 100;
  const txt = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);
  const idOk = (v) => /^[A-Za-z0-9_-]{1,40}$/.test(String(v || ""));
  const MAX_PLANOS = 8;

  function turmaPorId(turmas, id) { return (turmas || []).find((t) => t && t.id === id) || null; }
  function tipoDaTurma(t) { return t && t.dupla ? "dupla" : "grupo"; }
  /* "Aulas individuais", "Dupla · Ana e Bia", "Grupo · Turma Laranja" */
  function rotuloPlano(p, turmas) {
    if (!p) return "";
    if (p.tipo === "individual") return "Aulas individuais";
    const t = turmaPorId(turmas, p.turmaId);
    if (!t) return "Turma removida";
    return (t.dupla ? "Dupla · " : "Grupo · ") + (t.nome || "Turma");
  }
  function modalidade(p, turmas) { return !p ? "" : p.tipo === "individual" ? "individual" : tipoDaTurma(turmaPorId(turmas, p.turmaId)); }

  /* limpa um plano vindo de fora (servidor e tela) */
  function limparPlano(p) {
    if (!p || typeof p !== "object" || !idOk(p.id)) return null;
    const tipo = p.tipo === "turma" ? "turma" : p.tipo === "individual" ? "individual" : null;
    if (!tipo || (tipo === "turma" && !idOk(p.turmaId))) return null;
    const n = Math.round(num(p.aulasMes));
    return {
      id: String(p.id), tipo, ...(tipo === "turma" ? { turmaId: String(p.turmaId) } : {}),
      valor: Math.max(0, r2(num(p.valor))), ...(n >= 1 && n <= 31 ? { aulasMes: n } : {}),
      ...(/^\d{4}-\d{2}$/.test(String(p.desde || "")) ? { desde: p.desde } : {}), ...(p.obs ? { obs: txt(p.obs, 160) } : {}),
    };
  }
  function limparPlanos(lista) {
    const vistos = new Set(), out = [];
    (Array.isArray(lista) ? lista : []).forEach((p) => {
      const l = limparPlano(p); if (!l) return;
      const k = l.tipo === "turma" ? "t:" + l.turmaId : "individual";
      if (vistos.has(l.id) || vistos.has(k)) return; /* uma linha por modalidade: uma individual, uma por turma */
      vistos.add(l.id); vistos.add(k); out.push(l);
    });
    return out.slice(0, MAX_PLANOS);
  }
  /* a parte sem dinheiro, que vai para a ficha do aluno */
  function semValores(planos) { return limparPlanos(planos).map((p) => { const o = { ...p }; delete o.valor; delete o.obs; return o; }); }

  /* planos de cada aluno: os do Financeiro; sem eles, o que havia antes (turma com preço e pacote individual) */
  function planosEfetivos(config, alunos, turmas) {
    const c = config || {}, cfgT = c.turmas || {}, cfgD = c.descontos || {}, cfgP = c.pacotes || {}, explicitos = c.planos || {};
    const out = {};
    (alunos || []).forEach((a) => {
      if (!a || !a.id) return;
      const lista = limparPlanos(explicitos[a.id]);
      if (lista.length) { out[a.id] = lista.map((p) => ({ ...p, chave: "pl:" + a.id + ":" + p.id, origem: "plano" })); return; }
      const leg = [];
      (turmas || []).forEach((t) => {
        if (!t || !(t.membros || []).includes(a.id)) return;
        const preco = num(cfgT[t.id] && cfgT[t.id].preco); if (!preco) return;
        const d = cfgD[t.id + ":" + a.id], desc = !d ? 0 : d.tipo === "pct" ? preco * Math.min(100, num(d.valor)) / 100 : Math.min(preco, num(d.valor));
        leg.push({ id: "t-" + t.id, tipo: "turma", turmaId: t.id, valor: r2(preco - desc), bruto: preco, desconto: r2(desc), chave: "m:" + t.id + ":" + a.id, origem: "legado" });
      });
      const pac = num(cfgP[a.id] && cfgP[a.id].preco);
      if (pac) leg.push({ id: "ind", tipo: "individual", valor: r2(pac), chave: "p:" + a.id, origem: "legado" });
      if (leg.length) out[a.id] = leg;
    });
    return out;
  }
  /* a lista de planos de um aluno para a tela de edição: os do Financeiro ou, sem eles, os do legado (sem as chaves) */
  function planosParaEditar(config, aluno, turmas) {
    const ef = planosEfetivos(config, [aluno], turmas)[aluno.id] || [];
    const aulas = {};
    (aluno.planosAulas || []).forEach((p) => { if (p && p.id) aulas[p.id] = p; });
    return ef.map((p) => ({ id: p.origem === "legado" ? (p.tipo === "individual" ? "ind" : "t-" + p.turmaId) : p.id, tipo: p.tipo, ...(p.turmaId ? { turmaId: p.turmaId } : {}),
      valor: p.valor, ...(p.aulasMes ? { aulasMes: p.aulasMes } : aulas[p.id] && aulas[p.id].aulasMes ? { aulasMes: aulas[p.id].aulasMes } : {}),
      ...(p.desde ? { desde: p.desde } : {}), ...(p.obs ? { obs: p.obs } : {}) }));
  }

  /* ── Aulas que o mês tem no horário do plano (2/12/2026, pedido do Richard: "aparecer se o mês tem 5 sexta-feiras ou não...
     para não ter esse tipo de erro"). Conta os dias da semana dos horários fixos (o individual pelos horários do aluno, a turma
     pelos dela) dentro do mês; não desconta feriado. Mensalidade de N: o que passa de N, se ele fizer todas, vira crédito. ── */
  const DIAS_PLURAL = ["domingos", "segundas", "terças", "quartas", "quintas", "sextas", "sábados"];
  const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const OPCOES_AULAS_MES = [3, 4]; /* o que o editor oferece além de "todas as aulas" */
  function diasDaSemana(horarios) {
    const v = new Set();
    (horarios || []).forEach((h) => { const d = Number(h && h.dia); if (Number.isInteger(d) && d >= 0 && d <= 6) v.add(d); });
    return [...v].sort((a, b) => a - b);
  }
  /* dias da semana do plano: individual = horários do aluno; turma/dupla = horários da turma; "todas" = os dois */
  function diasDoPlano(p, aluno, turmas) {
    if (!p) return [];
    if (p.tipo === "individual") return diasDaSemana(aluno && aluno.horarios);
    if (p.tipo === "turma") return diasDaSemana((turmaPorId(turmas, p.turmaId) || {}).horarios);
    const todos = [].concat((aluno && aluno.horarios) || []);
    (turmas || []).forEach((t) => { if (t && aluno && (t.membros || []).includes(aluno.id)) todos.push(...(t.horarios || [])); });
    return diasDaSemana(todos);
  }
  function somarMesP(mes, n) { const [a, m] = mes.split("-").map(Number), d = new Date(Date.UTC(a, m - 1 + n, 1)); return d.toISOString().slice(0, 7); }
  function juntarE(l) { return l.length <= 1 ? l.join("") : l.slice(0, -1).join(", ") + " e " + l[l.length - 1]; }
  function aulasDoMes(mes, dias, aulasMes) {
    if (!/^\d{4}-\d{2}$/.test(String(mes || "")) || !dias || !dias.length) return null;
    const [a, m] = mes.split("-").map(Number), porDia = {};
    for (let d = new Date(Date.UTC(a, m - 1, 1)); d.getUTCMonth() === m - 1; d.setUTCDate(d.getUTCDate() + 1)) {
      const w = d.getUTCDay(); if (dias.indexOf(w) < 0) continue;
      (porDia[w] = porDia[w] || []).push(d.getUTCDate());
    }
    const lista = dias.filter((w) => porDia[w]).map((w) => ({ dia: w, n: porDia[w].length, datas: porDia[w] }));
    const total = lista.reduce((t, x) => t + x.n, 0), nomeMes = MESES[m - 1];
    const texto = lista.length === 1
      ? nomeMes + " tem " + total + " " + DIAS_PLURAL[lista[0].dia] + " (" + juntarE(lista[0].datas.map(String)) + ")"
      : nomeMes + " tem " + total + " aulas: " + juntarE(lista.map((x) => x.n + " " + DIAS_PLURAL[x.dia]));
    const n = Number(aulasMes) || 0, aMais = n ? total - n : 0;
    const credito = !n ? "" : aMais > 0 ? "mensalidade de " + n + " · se fizer todas, " + aMais + (aMais === 1 ? " vira crédito" : " viram crédito")
      : aMais < 0 ? "mensalidade de " + n + " · o horário tem só " + total + " no mês" : "mensalidade de " + n + " · o mês tem exatamente as " + n;
    return { mes, nomeMes, total, porDia: lista, aulasMes: n, aMais, texto, credito, cinco: lista.some((x) => x.n === 5) };
  }
  /* o mês e o seguinte, para o editor e as telas ("dezembro tem 4 sextas · janeiro tem 5 sextas") */
  function aulasDoPlanoNoMes(p, aluno, turmas, mes) { return aulasDoMes(mes, diasDoPlano(p, aluno, turmas), p && p.aulasMes); }

  const api = { MAX_PLANOS, OPCOES_AULAS_MES, rotuloPlano, modalidade, tipoDaTurma, limparPlano, limparPlanos, semValores, planosEfetivos, planosParaEditar,
    diasDaSemana, diasDoPlano, aulasDoMes, aulasDoPlanoNoMes, somarMes: somarMesP };
  if (typeof module === "object" && module.exports) module.exports = api;
  else raiz.QLPlanos = api;
})(typeof window !== "undefined" ? window : this);
