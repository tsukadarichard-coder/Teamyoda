/* Aulas no site (12/12/2026, pedido do Richard: "Veja o site Dtenis.com.br. Quero algo assim para o Team Yoda"; decisões dele:
   pode fazer, sem preço, sem pagamento no site, Team Yoda e 39 Ranch).
   Regras puras, iguais no app (window.QLSiteAulas) e no servidor (netlify/functions/_site-aulas.js, cópia idêntica conferida
   no teste check-site-aulas.js):
   - a turma marcada "Mostrar no site" (turma.site) vira um cartão público: título público (nunca o nome da turma, que pode ter
     nome de aluno), para quem é, nível, dias e horários, primeiro nome do professor, vagas (total que a gestão define × alunos da
     turma) e as próximas datas para a aula experimental;
   - o pedido que chega do site (aula experimental em turma, experimental individual, matrícula, lista de espera de uma turma
     lotada ou aviso de turma nova) é conferido aqui e guardado em orgs/{org}/dados/mty:pedidosSite:v1; a gestão fala com a
     pessoa pelo WhatsApp. Nada é cobrado e nenhum preço aparece. */
(function (raiz, fabrica) {
  if (typeof module === "object" && module.exports) module.exports = fabrica();
  else raiz.QLSiteAulas = fabrica();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const CHAVE = "mty:pedidosSite:v1";
  const UNIDADES = {
    "team-yoda": { nome: "Team Yoda · Cooper Tênis", curto: "Cooper Tênis" },
    "39-ranch": { nome: "39 Ranch Tennis Club", curto: "39 Ranch" },
  };
  const PUBLICOS = [
    { v: "adultos", r: "Adultos" },
    { v: "juvenil", r: "Juvenil (13 a 17 anos)" },
    { v: "kids", r: "Kids (até 12 anos)" },
  ];
  const NIVEIS = [
    { v: "iniciante", r: "Iniciante" },
    { v: "intermediario", r: "Intermediário" },
    { v: "avancado", r: "Avançado" },
    { v: "todos", r: "Todos os níveis" },
  ];
  const TIPOS = {
    experimental: "Aula experimental em turma",
    individual: "Aula experimental individual",
    matricula: "Quer se matricular na turma",
    espera: "Lista de espera da turma",
    novaTurma: "Avisar quando abrir turma nova",
  };
  const STATUS = [
    { v: "novo", r: "Novo" },
    { v: "contato", r: "Em conversa" },
    { v: "agendado", r: "Aula marcada" },
    { v: "aluno", r: "Virou aluno" },
    { v: "arquivado", r: "Arquivado" },
  ];
  const NIVEL_JOGO = { nunca: "Nunca jogou", comecando: "Está começando", joga: "Já joga" };
  const PERIODOS = { manha: "Manhã", tarde: "Tarde", noite: "Noite" };
  const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
  const DIAS_LONGOS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
  const LIMITE_LISTA = 600;
  const DIAS_A_FRENTE = 21;
  const MAX_DATAS = 6;

  const texto = (v, max) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, max);
  const rotulo = (lista, v) => (lista.find((x) => x.v === v) || {}).r || "";
  function minutos(h) { const [a, b] = String(h || "0:0").split(":").map(Number); return (a || 0) * 60 + (b || 0); }
  function hora(m) { m = ((m % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); }
  function somaDias(iso, n) { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function diaSemana(iso) { return new Date(iso + "T12:00:00Z").getUTCDay(); }
  function dataCurta(iso) { return DIAS[diaSemana(iso)] + " " + iso.slice(8, 10) + "/" + iso.slice(5, 7); }
  function duracaoMin(t) { return { "1h": 60, "1h30": 90, "2h": 120 }[t && t.duracaoPadrao] || 60; }
  function primeiroNome(n) { return texto(n, 60).split(" ")[0] || ""; }
  function soDigitos(t) { return String(t || "").replace(/\D/g, ""); }

  /* configuração "no site" da turma, gravada em turma.site pela gestão */
  function limparConfig(c) {
    c = c && typeof c === "object" ? c : {};
    const vagas = Math.round(Number(c.vagas));
    return {
      mostrar: c.mostrar === true,
      titulo: texto(c.titulo, 60),
      publico: PUBLICOS.some((p) => p.v === c.publico) ? c.publico : "adultos",
      nivel: NIVEIS.some((p) => p.v === c.nivel) ? c.nivel : "todos",
      vagas: vagas >= 1 && vagas <= 30 ? vagas : 6,
      experimental: c.experimental !== false,
      obs: texto(c.obs, 160),
    };
  }
  function tituloPublico(cfg) {
    if (cfg.titulo) return cfg.titulo;
    const p = { adultos: "Adultos", juvenil: "Juvenil", kids: "Kids" }[cfg.publico] || "Turma";
    return p + (cfg.nivel && cfg.nivel !== "todos" ? " · " + rotulo(NIVEIS, cfg.nivel).toLowerCase() : "");
  }
  function ocupadas(t) { return (Array.isArray(t.membros) ? t.membros : []).filter(Boolean).length; }

  /* próximas datas da turma (a partir de amanhã, até 21 dias), sem as datas tiradas da Agenda (agendaExcluidas) nem as aulas
     canceladas; no máximo 2 por horário e 6 no total */
  function proximasDatas(t, { hojeISO, ocorrencias } = {}) {
    const fora = new Set(Array.isArray(t.agendaExcluidas) ? t.agendaExcluidas : []);
    const canceladas = new Set((ocorrencias || []).filter((o) => o && o.origemTipo === "turma" && o.origemId === t.id && o.status === "cancelada").map((o) => o.data + "|" + o.horaInicio));
    const out = [];
    (t.horarios || []).forEach((h) => {
      let n = 0;
      for (let i = 1; i <= DIAS_A_FRENTE && n < 2; i++) {
        const d = somaDias(hojeISO, i);
        if (diaSemana(d) !== Number(h.dia)) continue;
        const k = d + "|" + h.hora;
        if (fora.has(k) || canceladas.has(k)) continue;
        out.push({ data: d, hora: h.hora, horaFim: hora(minutos(h.hora) + duracaoMin(t)), rotulo: dataCurta(d) + " · " + h.hora });
        n++;
      }
    });
    return out.sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora)).slice(0, MAX_DATAS);
  }

  /* o que o site mostra de cada turma: nada de nome de aluno, telefone ou valor */
  function turmaPublica(t, op) {
    const cfg = limparConfig(t.site);
    const ocup = ocupadas(t), livres = Math.max(0, cfg.vagas - ocup);
    const dur = duracaoMin(t);
    const horarios = (t.horarios || []).filter((h) => h && h.hora).map((h) => ({ dia: Number(h.dia), hora: h.hora, horaFim: hora(minutos(h.hora) + dur), texto: DIAS[Number(h.dia)] + " · " + h.hora + " às " + hora(minutos(h.hora) + dur) }))
      .sort((a, b) => ((a.dia + 6) % 7) - ((b.dia + 6) % 7) || a.hora.localeCompare(b.hora));
    return {
      id: t.id, titulo: tituloPublico(cfg), publico: cfg.publico, publicoTexto: rotulo(PUBLICOS, cfg.publico), nivel: cfg.nivel, nivelTexto: rotulo(NIVEIS, cfg.nivel),
      professor: primeiroNome(t.professorNome), horarios, duracaoMin: dur, vagas: cfg.vagas, ocupadas: Math.min(ocup, cfg.vagas), livres, lotada: livres === 0,
      experimental: cfg.experimental && livres > 0, datas: cfg.experimental && livres > 0 ? proximasDatas(t, op) : [], obs: cfg.obs, dupla: !!t.dupla,
    };
  }
  function turmasPublicas(turmas, op = {}) {
    return (turmas || []).filter((t) => t && t.id && !t.apagada && !t.arquivada && t.site && t.site.mostrar === true && (t.horarios || []).length)
      .map((t) => turmaPublica(t, op))
      .sort((a, b) => ["kids", "juvenil", "adultos"].indexOf(a.publico) - ["kids", "juvenil", "adultos"].indexOf(b.publico) || (a.horarios[0] ? (a.horarios[0].dia + 6) % 7 : 9) - (b.horarios[0] ? (b.horarios[0].dia + 6) % 7 : 9) || String(a.horarios[0] && a.horarios[0].hora).localeCompare(String(b.horarios[0] && b.horarios[0].hora)));
  }

  /* ── pedido do site ── */
  function idade(nasc, hojeISO) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(nasc || "")) return null;
    const [a, m, d] = nasc.split("-").map(Number), [ha, hm, hd] = hojeISO.split("-").map(Number);
    return ha - a - (hm < m || (hm === m && hd < d) ? 1 : 0);
  }
  /* devolve { ok, pedido } ou { ok: false, erro, campo } — `publicas` são as turmas do site neste momento */
  function validarPedido(b, { publicas, hojeISO, agoraISO }) {
    b = b && typeof b === "object" ? b : {};
    const erro = (e, campo) => ({ ok: false, erro: e, campo });
    const tipo = TIPOS[b.tipo] ? b.tipo : "";
    if (!tipo) return erro("Escolha o que você quer pedir.");
    const nome = texto(b.nome, 80), telefone = texto(b.telefone, 30), email = texto(b.email, 120).toLowerCase();
    if (nome.length < 2) return erro("Escreva o seu nome.", "nome");
    if (soDigitos(telefone).length < 10) return erro("Confira o WhatsApp, com o DDD.", "telefone");
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return erro("Confira o e-mail.", "email");
    const paraQuem = b.paraQuem === "filho" ? "filho" : "eu";
    const alunoNome = paraQuem === "filho" ? texto(b.alunoNome, 80) : nome;
    if (paraQuem === "filho" && alunoNome.length < 2) return erro("Escreva o nome de quem vai fazer a aula.", "alunoNome");
    const nascimento = /^\d{4}-\d{2}-\d{2}$/.test(b.nascimento || "") ? b.nascimento : "";
    const id0 = nascimento ? idade(nascimento, hojeISO) : null;
    if (nascimento && (id0 == null || id0 < 3 || id0 > 99)) return erro("Confira a data de nascimento.", "nascimento");
    if (paraQuem === "filho" && b.autorizacao !== true) return erro("Marque a autorização do responsável para enviar.", "autorizacao");
    const pedido = {
      id: "ps-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7),
      tipo, status: "novo", origem: "site", criadoEm: agoraISO,
      nome, telefone, ...(email ? { email } : {}), paraQuem, alunoNome, ...(nascimento ? { nascimento } : {}),
      nivelJogo: NIVEL_JOGO[b.nivelJogo] ? b.nivelJogo : "",
      obs: texto(b.obs, 500),
      ...(paraQuem === "filho" ? { autorizacaoEm: agoraISO } : {}),
      historico: [],
    };
    if (tipo === "individual" || tipo === "novaTurma") {
      const periodos = (Array.isArray(b.periodos) ? b.periodos : []).filter((p) => PERIODOS[p]);
      const dias = [...new Set((Array.isArray(b.dias) ? b.dias : []).map(Number).filter((d) => d >= 0 && d <= 6))].sort();
      if (tipo === "individual" && !periodos.length) return erro("Escolha pelo menos um período (manhã, tarde ou noite).", "periodos");
      pedido.preferencia = { periodos, dias };
      if (tipo === "novaTurma") pedido.publico = PUBLICOS.some((p) => p.v === b.publico) ? b.publico : "";
      return { ok: true, pedido };
    }
    const t = (publicas || []).find((x) => x.id === b.turmaId);
    if (!t) return erro("Essa turma não está mais no site. Atualize a página.");
    pedido.turmaId = t.id; pedido.turmaTitulo = t.titulo; pedido.turmaHorarios = t.horarios.map((h) => h.texto).join(" · ");
    if (tipo === "experimental") {
      if (!t.experimental) return erro("Essa turma está sem vaga agora. Entre na lista de espera.");
      const d = t.datas.find((x) => x.data === b.data && x.hora === b.hora);
      if (!d) return erro("Escolha uma das datas da turma.", "data");
      pedido.data = d.data; pedido.hora = d.hora; pedido.horaFim = d.horaFim;
    }
    if (tipo === "matricula" && t.lotada) return erro("Essa turma lotou. Entre na lista de espera.");
    return { ok: true, pedido };
  }

  /* mesmo telefone pedindo a mesma coisa nos últimos 30 minutos: não repete (clique duplo, voltar e enviar de novo) */
  function repetido(lista, p, agoraMs) {
    const tel = soDigitos(p.telefone);
    return (lista || []).find((x) => x && soDigitos(x.telefone) === tel && x.tipo === p.tipo && (x.turmaId || "") === (p.turmaId || "") &&
      (x.data || "") === (p.data || "") && agoraMs - Date.parse(x.criadoEm || 0) < 30 * 60000) || null;
  }
  /* guarda o pedido e mantém a lista no limite: saem primeiro os arquivados mais antigos, depois os fechados (virou aluno) */
  function juntarPedido(lista, p) {
    let l = [...(Array.isArray(lista) ? lista : []), p];
    if (l.length > LIMITE_LISTA) {
      const ordem = (x) => (x.status === "arquivado" ? 0 : x.status === "aluno" ? 1 : 2);
      const fora = new Set(l.slice().sort((a, b) => ordem(a) - ordem(b) || String(a.criadoEm).localeCompare(String(b.criadoEm))).slice(0, l.length - LIMITE_LISTA).map((x) => x.id));
      l = l.filter((x) => !fora.has(x.id));
    }
    return l;
  }

  function descricaoPedido(p) {
    const partes = [TIPOS[p.tipo] || "Pedido"];
    if (p.turmaTitulo) partes.push(p.turmaTitulo);
    if (p.data) partes.push(DIAS_LONGOS[diaSemana(p.data)] + ", " + p.data.slice(8, 10) + "/" + p.data.slice(5, 7) + " às " + p.hora);
    if (p.preferencia && (p.preferencia.periodos || []).length) partes.push(p.preferencia.periodos.map((x) => PERIODOS[x].toLowerCase()).join(", ") + ((p.preferencia.dias || []).length ? " · " + p.preferencia.dias.map((d) => DIAS[d]).join(", ") : ""));
    return partes.join(" · ");
  }
  function textoWhats(p, org) {
    const u = (UNIDADES[org] || {}).nome || "Team Yoda";
    const quem = p.paraQuem === "filho" ? (p.alunoNome || "seu filho(a)") : "você";
    const pn = primeiroNome(p.nome) || "tudo bem";
    if (p.tipo === "experimental") return "Olá, " + pn + "! Aqui é do " + u + ". Recebemos o pedido de aula experimental para " + quem + " na turma " + p.turmaTitulo + ", " + DIAS_LONGOS[diaSemana(p.data)] + " (" + p.data.slice(8, 10) + "/" + p.data.slice(5, 7) + ") às " + p.hora + ". Podemos confirmar?";
    if (p.tipo === "individual") return "Olá, " + pn + "! Aqui é do " + u + ". Recebemos o pedido de aula experimental individual para " + quem + ". Vamos combinar o melhor dia e horário?";
    if (p.tipo === "matricula") return "Olá, " + pn + "! Aqui é do " + u + ". Recebemos o pedido de matrícula de " + quem + " na turma " + p.turmaTitulo + ". Vamos combinar os detalhes?";
    if (p.tipo === "espera") return "Olá, " + pn + "! Aqui é do " + u + ". Abriu uma vaga na turma " + p.turmaTitulo + ", que " + (p.paraQuem === "filho" ? quem : "você") + " pediu. Ainda tem interesse?";
    return "Olá, " + pn + "! Aqui é do " + u + ". Você pediu para avisar quando abrisse uma turma nova. Temos novidade: podemos conversar?";
  }
  function linkWhats(p, org) {
    let n = soDigitos(p.telefone);
    if (n.length === 10 || n.length === 11) n = "55" + n;
    return n.length >= 12 ? "https://wa.me/" + n + "?text=" + encodeURIComponent(textoWhats(p, org)) : "";
  }
  function contar(lista) {
    const c = { novo: 0, contato: 0, agendado: 0, aluno: 0, arquivado: 0, abertos: 0 };
    (lista || []).forEach((p) => { if (c[p.status] != null) c[p.status]++; if (p.status === "novo" || p.status === "contato" || p.status === "agendado") c.abertos++; });
    return c;
  }
  /* muda o status e anota quem e quando (histórico curto) */
  function mudarStatus(p, status, { por, emISO, nota } = {}) {
    if (!STATUS.some((s) => s.v === status)) return p;
    const h = [...(p.historico || []), { status, por: texto(por, 60), em: emISO, ...(nota ? { nota: texto(nota, 200) } : {}) }].slice(-20);
    return { ...p, status, historico: h, atualizadoEm: emISO };
  }

  return { CHAVE, UNIDADES, PUBLICOS, NIVEIS, TIPOS, STATUS, NIVEL_JOGO, PERIODOS, DIAS, DIAS_A_FRENTE,
    limparConfig, tituloPublico, ocupadas, proximasDatas, turmaPublica, turmasPublicas,
    validarPedido, repetido, juntarPedido, descricaoPedido, textoWhats, linkWhats, contar, mudarStatus, idade, dataCurta };
});
