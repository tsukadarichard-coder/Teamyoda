/* Aulas do mês (Team Yoda): junta as duas fontes que registram uma aula — a ocorrência da Agenda (realizada, cancelada,
   presença) e o registro de sessão do caderno (aluno.registros, tipo "sessao") — numa lista única por aula, e dela tira o
   fechamento do mês: por aluno (presenças, faltas, canceladas, reposições, o que falta remarcar) e por professor (aulas
   dadas, minutos, substituições, faltas de aluno). Só conta: nada aqui grava dado nem calcula valor em dinheiro.
   Uma aula com registro no caderno vale como realizada mesmo que ninguém tenha marcado a ocorrência na Agenda.
   Navegador: window.QLAulasMes; Node (testes): module.exports. */
(function (raiz) {
  const TIPOS_AULA = { regular: 1, experimental: 1, reposicao: 1 };
  const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const ROTULO = {
    realizada: "Realizada", falta: "Aluno faltou", cancelada: "Cancelada", pendente: "Sem registro",
    hoje: "Hoje", agendada: "Agendada", ignorada: "Não era aula",
  };
  /* motivos de um toque ao cancelar; `reposicao` = sugestão inicial de dar crédito aos alunos (a regra da unidade manda) */
  const MOTIVOS = [
    { v: "Chuva", reposicao: true }, { v: "Professor não pôde", reposicao: true }, { v: "Feriado", reposicao: true },
    { v: "Aluno avisou", reposicao: true }, { v: "Aluno faltou sem avisar", reposicao: false }, { v: "Outro", reposicao: false },
  ];
  const MOTIVO_IGNORAR = "Não era aula";

  const dataBR = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || "")); return m ? m[3] + "/" + m[2] : ""; };
  const diaSemanaCurto = (iso) => ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"][new Date(iso + "T12:00:00Z").getUTCDay()];
  function minutos(h1, h2) {
    if (!h1 || !h2) return 0;
    const [a, b] = h1.split(":").map(Number), [c, d] = h2.split(":").map(Number);
    return Math.max(0, c * 60 + d - (a * 60 + b));
  }
  function duracaoTexto(d) {
    if (typeof d === "number") return d;
    const m = { "1h": 60, "1h30": 90, "2h": 120, "30min": 30 }[d];
    return m || 0;
  }
  function periodoDoMes(mes) {
    const [a, m] = mes.split("-").map(Number);
    const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
    return { inicio: mes + "-01", fim: mes + "-" + String(ultimo).padStart(2, "0") };
  }
  function nomeDoMes(mes) { const [a, m] = mes.split("-").map(Number); return MESES[m - 1] + " de " + a; }
  function somarMes(mes, n) {
    const [a, m] = mes.split("-").map(Number);
    const d = new Date(Date.UTC(a, m - 1 + n, 1));
    return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0");
  }
  /* quando o aluno/turma passou a existir: ids nascem com Date.now() ("a1730…", "turma-1730…"); sem isso, nada se presume */
  function criadoEmISO(ent) {
    if (!ent) return "";
    if (ent.criadoEm) return String(ent.criadoEm).slice(0, 10);
    const m = /(\d{13})/.exec(String(ent.id || ""));
    return m ? new Date(Number(m[1])).toISOString().slice(0, 10) : "";
  }

  /* registros de sessão indexados por "turma:<id>|data" ou "individual:<alunoId>|data" (a sessão de turma guarda o NOME).
     Com as ocorrências (3/12/2026, pedido do Richard: "eu marquei uma aula de ontem da turma das 18... finalizei... aparece para o
     aluno como se ele tivesse feito 2 aulas"): o registro com `ocorrenciaId` vale para aquela aula da Agenda, e o registro antigo
     feito num dia sem aula daquele aluno/turma (finalizado no dia seguinte, ou depois das 21h pelo relógio UTC) é juntado à aula
     da Agenda mais próxima dos 3 dias anteriores — vira a mesma aula, não uma aula a mais. */
  const JANELA_REGISTRO_ATRASADO = 3;
  function indiceRegistros(alunos, turmas, ocorrencias) {
    const porNome = new Map((turmas || []).map((t) => [t.nome, t]));
    const ocs = (ocorrencias || []).filter((o) => o && o.id && o.status !== "cancelada" && TIPOS_AULA[o.tipo || "regular"] && !o.extensao);
    const ocPorId = new Map(ocs.map((o) => [o.id, o]));
    const canceladas = new Set((ocorrencias || []).filter((o) => o && o.id && o.status === "cancelada").map((o) => o.id));
    const idx = new Map();
    const juntar = (chave, data, turmaNome, alunoId, item) => {
      let g = idx.get(chave);
      if (!g) { g = { chave, data, turmaNome, alunoId, regs: [] }; idx.set(chave, g); }
      g.regs.push(item);
    };
    (alunos || []).forEach((a) => (a.registros || []).forEach((r) => {
      if (!r || r.tipo !== "sessao" || !r.data || r.aulaCancelada || (r.ocorrenciaId && canceladas.has(r.ocorrenciaId))) return;
      const oc = r.ocorrenciaId ? ocPorId.get(r.ocorrenciaId) : null;
      if (oc) { juntar(chaveDaOcorrencia(oc), oc.data, r.turma || "", r.turma ? null : a.id, { alunoId: a.id, r }); return; }
      const data = String(r.data).slice(0, 10);
      let chave;
      if (r.turma) { const t = porNome.get(r.turma); chave = (t ? "turma:" + t.id : "turmanome:" + r.turma) + "|" + data; }
      else chave = "individual:" + a.id + "|" + data;
      juntar(chave, data, r.turma || "", r.turma ? null : a.id, { alunoId: a.id, r });
    }));
    if (!ocs.length) return idx;
    /* registro num dia sem aula daquela turma/aluno na Agenda: é a aula dos dias anteriores, registrada depois */
    const chavesOc = new Set(ocs.map(chaveDaOcorrencia));
    const porEnt = new Map();
    ocs.forEach((o) => { const e = o.origemTipo + ":" + o.origemId; if (!porEnt.has(e)) porEnt.set(e, []); porEnt.get(e).push(o); });
    [...idx.values()].forEach((g) => {
      if (chavesOc.has(g.chave) || g.chave.startsWith("turmanome:")) return;
      const ent = g.chave.split("|")[0], lista = porEnt.get(ent) || [];
      const alvo = lista.filter((o) => o.data < g.data && o.data >= somaDias(g.data, -JANELA_REGISTRO_ATRASADO))
        .sort((x, y) => (y.data + (y.horaInicio || "")).localeCompare(x.data + (x.horaInicio || "")))[0];
      if (!alvo) return;
      const ch = chaveDaOcorrencia(alvo);
      idx.delete(g.chave);
      const h = idx.get(ch);
      if (h) h.regs = h.regs.concat(g.regs.filter((x) => !h.regs.some((y) => y.alunoId === x.alunoId)));
      else idx.set(ch, { ...g, chave: ch, data: alvo.data, atrasado: true });
    });
    return idx;
  }
  function chaveDaOcorrencia(oc) { return oc.origemTipo + ":" + oc.origemId + "|" + oc.data; }

  /* ── Um fluxo só para fechar a aula (3/12/2026, pedido do Richard: "eu tenho que finalizar a aula e ainda tenho que marcar como
     registrado ou não... precisa ser um fluxo só"). O "Finalizar e registrar aula" da sessão escolhe a aula da Agenda que está
     sendo registrada (a de hoje; sem aula hoje, a mais recente dos últimos dias), grava o registro na data DELA com `ocorrenciaId`
     e fecha a aula na Agenda (realizada, com a presença de cada um). ── */
  function aulasParaRegistro({ ocorrencias, origemTipo, origemId, hoje, dias }) {
    const ini = somaDias(hoje, -(dias || 7));
    return (ocorrencias || []).filter((o) => o && o.id && o.origemTipo === origemTipo && o.origemId === origemId && o.status !== "cancelada"
      && TIPOS_AULA[o.tipo || "regular"] && !o.extensao && o.data <= hoje && o.data >= ini && (!marcoAtual || o.data >= marcoAtual))
      .sort((x, y) => (x.data === hoje ? 0 : 1) - (y.data === hoje ? 0 : 1) || (y.data + (y.horaInicio || "")).localeCompare(x.data + (x.horaInicio || "")));
  }
  /* a sugerida: a de hoje; senão a mais recente ainda sem fechar; senão a mais recente */
  function aulaSugeridaParaRegistro(o) {
    const l = aulasParaRegistro(o);
    return l.find((x) => x.data === o.hoje) || l.find((x) => x.status === "agendada") || l[0] || null;
  }
  /* aulas da Agenda ainda "agendadas" que já têm registro no caderno: o que mudar nelas para ficarem fechadas (realizada, com a
     presença do registro). O app aplica sozinho, então a aula registrada sai de "sem registro" em todo lugar. */
  function fecharPeloRegistro({ ocorrencias, alunos, turmas, hoje }) {
    const idx = indiceRegistros(alunos, turmas, ocorrencias), out = new Map();
    (ocorrencias || []).forEach((o) => {
      if (!o || o.status !== "agendada" || !TIPOS_AULA[o.tipo || "regular"] || !o.data || o.data > hoje || (marcoAtual && o.data < marcoAtual)) return;
      const g = idx.get(chaveDaOcorrencia(o)); if (!g) return;
      const presencas = { ...(o.presencas || {}) };
      g.regs.forEach((x) => { if (!presencas[x.alunoId]) presencas[x.alunoId] = x.r.presenca === "ausente" ? "falta" : "presente"; });
      const membros = membrosDaAula({ ...o, presencas }, turmas);
      out.set(o.id, { status: "realizada", presencas, membrosNaAula: membros, fechadaPeloRegistro: true });
    });
    return out;
  }

  function membrosAtuais(oc, turmas) {
    if (oc.origemTipo === "individual") return oc.origemId ? [oc.origemId] : [];
    if (oc.origemTipo === "turma") { const t = (turmas || []).find((x) => x.id === oc.origemId); return t ? (t.membros || []).slice() : []; }
    return [];
  }
  /* quem estava na aula: a foto tirada ao marcar (membrosNaAula) vale mais que a turma de hoje; presença marcada também entra */
  function membrosDaAula(oc, turmas) {
    const base = Array.isArray(oc.membrosNaAula) && oc.membrosNaAula.length ? oc.membrosNaAula.slice() : membrosAtuais(oc, turmas);
    Object.keys(oc.presencas || {}).forEach((id) => { if (oc.presencas[id] && !base.includes(id)) base.push(id); });
    return base;
  }

  function statusDaAula(oc, reg, hoje) {
    if (oc.excluirDoRelatorio) return "ignorada";
    if (oc.status === "cancelada") return "cancelada";
    const individualFaltou = (pres) => oc.origemTipo === "individual" && pres === "falta";
    if (oc.status === "realizada") return individualFaltou((oc.presencas || {})[oc.origemId]) ? "falta" : "realizada";
    if (reg) {
      if (oc.origemTipo === "individual" && reg.regs.every((x) => x.r.presenca === "ausente")) return "falta";
      return "realizada";
    }
    if (oc.data < hoje) return "pendente";
    if (oc.data === hoje) return "hoje";
    return "agendada";
  }

  /* presença de um aluno numa aula: "presente" | "falta" | "cancelada" | "pendente" | "agendada" */
  function presencaNaAula(aula, alunoId) {
    if (aula.status === "cancelada") return "cancelada";
    if (aula.status === "pendente" || aula.status === "hoje" || aula.status === "agendada") return aula.status === "pendente" ? "pendente" : "agendada";
    if (aula.status === "ignorada") return "ignorada";
    const p = (aula.presencas || {})[alunoId];
    if (p === "falta" || p === "ausente") return "falta";
    if (p === "presente") return "presente";
    if (aula.registro) {
      const r = aula.registro.regs.find((x) => x.alunoId === alunoId);
      if (r) return r.r.presenca === "ausente" ? "falta" : "presente";
    }
    return aula.status === "falta" ? "falta" : "presente";
  }

  function nomeDe(lista, id, padrao) { const x = (lista || []).find((y) => y.id === id); return x ? x.nome || padrao : padrao; }

  /* Lista única de aulas do período. `extras` são ocorrências ainda não gravadas (as que a grade de horários já previa e
     ninguém abriu na Agenda) — entram como qualquer outra, com `virtual: true`. Locação e bloqueio não são aula. */
  /* Marco zero (26/11/2026, pedido do Richard: "Pode fazer o Marco zero... as reposições zeram"): a contagem de aulas, faltas,
     canceladas, pendências e reposições da academia começa nesta data. O que veio antes fica guardado (agenda, registros,
     planejamentos), só não entra mais em nenhuma conta. O app e o servidor chamam definirMarco(marcoDe(org)) antes de contar. */
  const MARCOS_ZERO = { "team-yoda": "2026-12-01" };
  let marcoAtual = "";
  function marcoDe(org) { return MARCOS_ZERO[org] || ""; }
  /* o marco só passa a valer no próprio dia (até lá, a contagem segue como antes); hoje = AAAA-MM-DD em São Paulo */
  function marcoVigente(org, hoje) { const m = marcoDe(org); return m && hoje && hoje >= m ? m : ""; }
  function hojeSP(ms) { return new Date((ms == null ? Date.now() : ms) - 3 * 3600000).toISOString().slice(0, 10); }
  function definirMarco(d) { marcoAtual = /^\d{4}-\d{2}-\d{2}$/.test(String(d || "")) ? d : ""; return marcoAtual; }
  function marco() { return marcoAtual; }
  /* zera as reposições de antes do marco, sem apagar nada: créditos ainda não usados viram "cancelado" e pedidos pendentes
     viram "arquivado", com o motivo. Créditos já marcados numa aula (reservado/utilizado) ficam como estão. Só vale a partir
     do dia do marco (antes disso, devolve a mesma lista). Devolve { alunos, mudou, creditos, pedidos }. */
  function aplicarMarcoZero(alunos, m, hoje, agoraISO) {
    const lista = Array.isArray(alunos) ? alunos : [];
    if (!m || !hoje || hoje < m) return { alunos: lista, mudou: false, creditos: 0, pedidos: 0 };
    const motivo = "Marco zero (" + dataBR(m) + "/" + m.slice(0, 4) + "): reposições de antes zeradas";
    let creditos = 0, pedidos = 0;
    const nova = lista.map((a) => {
      if (!a) return a;
      let mud = false;
      const cs = (a.creditosReposicao || []).map((c) => {
        if (!c || (c.status !== "disponivel" && c.status !== "pendente_aprovacao") || c.ocorrenciaReposicaoId) return c;
        if (String(c.criadoEm || "").slice(0, 10) >= m) return c;
        mud = true; creditos++;
        return { ...c, status: "cancelado", canceladoEm: agoraISO || "", motivoCancelamento: motivo, marcoZero: m };
      });
      const ps = (a.pedidosReposicao || []).map((p) => {
        if (!p || p.status !== "pendente") return p;
        if (String(p.em || p.criadoEm || p.data || "").slice(0, 10) >= m) return p;
        mud = true; pedidos++;
        return { ...p, status: "arquivado", arquivadoEm: agoraISO || "", motivoArquivado: motivo, marcoZero: m };
      });
      return mud ? { ...a, creditosReposicao: cs, pedidosReposicao: ps } : a;
    });
    return { alunos: creditos + pedidos ? nova : lista, mudou: creditos + pedidos > 0, creditos, pedidos };
  }

  const MINUTOS_REPOSICAO = [30, 45, 60];
  function valeAulasDe(oc) {
    const m = Number(oc && oc.minutosReposicao);
    return oc && oc.tipo === "reposicao" && m > 0 ? Math.round((m / 60) * 100) / 100 : 1;
  }
  const r2 = (v) => Math.round(v * 100) / 100;
  /* "1,5 aula (1h30)", "0,5 aula (30 min)", "2 aulas (2h)" */
  function horasDeAulas(x) {
    const min = Math.round(Math.abs(x) * 60), h = Math.floor(min / 60), m = min % 60;
    return h && m ? h + "h" + String(m).padStart(2, "0") : h ? h + "h" : m + " min";
  }
  function numAulas(x) { return String(r2(x)).replace(".", ","); }
  function textoAulas(x, semHoras) {
    const v = r2(x);
    return numAulas(v) + (Math.abs(v) <= 1 ? " aula" : " aulas") + (semHoras ? "" : " (" + horasDeAulas(v) + ")");
  }
  function aulasDoPeriodo({ ocorrencias, alunos, turmas, inicio, fim, hoje, extras }) {
    if (marcoAtual && inicio < marcoAtual) inicio = marcoAtual; /* antes do marco zero nada conta */
    const todas = (ocorrencias || []).concat((extras || []).map((o) => ({ ...o, virtual: true })));
    const idx = indiceRegistros(alunos, turmas, todas);
    const usados = new Set();
    const aulas = [];
    todas.filter((o) => o && TIPOS_AULA[o.tipo || "regular"] && o.data >= inicio && o.data <= fim)
      .sort((a, b) => (a.data + a.horaInicio).localeCompare(b.data + b.horaInicio))
      .forEach((oc) => {
        const chave = chaveDaOcorrencia(oc);
        const reg = !usados.has(chave) && oc.status !== "cancelada" ? idx.get(chave) || null : null;
        if (reg) usados.add(chave);
        const status = statusDaAula(oc, reg, hoje);
        /* quem deu: o substituto marcado (na Agenda ou ao registrar a sessão), senão o titular; sem titular, quem registrou */
        const regSub = reg ? reg.regs.map((x) => x.r).find((r) => r.substitutoUid || r.substitutoNome) : null;
        const regAutor = reg ? reg.regs.map((x) => x.r).find((r) => r.registradoPorUid || r.registradoPorNome) : null;
        const deuUid = oc.substitutoUid || (regSub && regSub.substitutoUid) || oc.professorUid || (regAutor && regAutor.registradoPorUid) || "";
        const deuNome = (oc.substitutoUid || oc.substitutoNome ? oc.substitutoNome : regSub ? regSub.substitutoNome : "") || oc.professorNome || (regAutor && regAutor.registradoPorNome) || "";
        aulas.push({
          id: oc.id, ocorrenciaId: oc.virtual ? null : oc.id, virtual: !!oc.virtual, ocorrencia: oc,
          data: oc.data, horaInicio: oc.horaInicio || "", horaFim: oc.horaFim || "",
          tipo: oc.tipo || "regular", origemTipo: oc.origemTipo, origemId: oc.origemId,
          nome: oc.origemTipo === "turma" ? nomeDe(turmas, oc.origemId, "Turma removida") : nomeDe(alunos, oc.origemId, "Jogador removido"),
          status, motivo: oc.status === "cancelada" ? oc.motivoCancelamento || "" : "",
          fonte: oc.status === "realizada" || oc.status === "cancelada" ? "agenda" : reg ? "caderno" : "agenda",
          registro: reg, presencas: oc.presencas || {}, membros: membrosDaAula(oc, turmas),
          titular: { uid: oc.professorUid || "", nome: oc.professorNome || "" },
          auxiliar: { uid: oc.professorAuxiliarUid || "", nome: oc.professorAuxiliarNome || "" },
          deu: { uid: deuUid, nome: deuNome || "Professor não definido" },
          substituicao: !!(oc.substitutoUid || oc.substitutoNome || regSub),
          /* reposição feita junto numa aula que já existe (1/12/2026): conta para o aluno, não como outra aula do professor */
          junto: !!oc.juntoDe,
          /* reposição a mais em minutos (3/12/2026, pedido do Richard: "30 minutos a mais... entrariam como reposição... uma aula é
             equivalente a uma hora de treino"): só a reposição com `minutosReposicao` conta pelo tempo (30 min = 0,5 aula); o resto vale 1 */
          valeAulas: valeAulasDe(oc), extensao: !!oc.extensao,
          minutos: oc.status === "realizada" && oc.duracaoEfetivaMin ? oc.duracaoEfetivaMin : minutos(oc.horaInicio, oc.horaFim),
        });
      });
    /* aula registrada no caderno sem ocorrência na Agenda (jogador sem horário fixo, aula avulsa) */
    idx.forEach((g) => {
      if (usados.has(g.chave) || g.data < inicio || g.data > fim) return;
      const turma = g.turmaNome ? (turmas || []).find((t) => t.nome === g.turmaNome) : null;
      const r0 = g.regs[0].r;
      const individual = !g.turmaNome;
      const dono = individual ? (alunos || []).find((a) => a.id === g.alunoId) : null;
      const titular = individual ? { uid: (dono && dono.professorUid) || "", nome: (dono && dono.professorNome) || "" }
        : { uid: (turma && turma.professorUid) || "", nome: (turma && turma.professorNome) || "" };
      const deuUid = r0.substitutoUid || titular.uid || r0.registradoPorUid || "";
      const deuNome = (r0.substitutoUid || r0.substitutoNome ? r0.substitutoNome : "") || titular.nome || r0.registradoPorNome || "";
      const presencas = {};
      g.regs.forEach((x) => { presencas[x.alunoId] = x.r.presenca === "ausente" ? "falta" : "presente"; });
      aulas.push({
        id: "reg:" + g.chave, ocorrenciaId: null, virtual: false, ocorrencia: null, data: g.data, horaInicio: "", horaFim: "",
        tipo: "regular", valeAulas: 1, origemTipo: individual ? "individual" : "turma", origemId: individual ? g.alunoId : turma ? turma.id : null,
        nome: individual ? (dono ? dono.nome || "Sem nome" : "Jogador removido") : g.turmaNome,
        status: individual && r0.presenca === "ausente" ? "falta" : "realizada", motivo: "", fonte: "caderno",
        registro: g, presencas, membros: g.regs.map((x) => x.alunoId), titular, auxiliar: { uid: "", nome: "" },
        deu: { uid: deuUid, nome: deuNome || "Professor não definido" },
        substituicao: !!(r0.substitutoUid || r0.substitutoNome),
        minutos: duracaoTexto(r0.duracao) || 60,
      });
    });
    return aulas.sort((a, b) => (a.data + (a.horaInicio || "99")).localeCompare(b.data + (b.horaInicio || "99")));
  }

  /* ── Mensalidade de N aulas (26/11/2026, pedido do Richard: "a mensalidade ser referente a 3 aulas ao invés de 4... tem mês
     que nós temos 5 aulas. Essas aulas excedentes ficam como crédito para eventuais reposições"). Por aluno: aluno.aulasPagasMes
     (N, vazio = como sempre foi) a partir de aluno.aulasPagasDesde ("AAAA-MM"; o marco zero manda se for depois). Cada mês o
     aluno tem N aulas pagas; toda aula dada a ele (presente, inclusive reposição; experimental não) passa a contar. Saldo do mês:
       feitas ≥ N → feitas − N (aulas a mais = crédito da academia com o aluno);
       feitas < N → o que ainda dá para fazer no mês (agendadas, sem registro e os horários fixos que a Agenda ainda não abriu)
                    entra antes: só fica negativo (aulas a repor) o que não cabe mais.
     O saldo acumula de um mês para o outro e a falta é abatida sozinha do crédito (decisões do Richard em 26/11/2026).
     Só conta: nada aqui grava nem muda valor de mensalidade. ── */
  function aulasPagas(al) { const n = Math.round(Number(al && al.aulasPagasMes)); return n >= 1 && n <= 31 ? n : 0; }
  function inicioDasAulasPagas(al) {
    let d = /^\d{4}-\d{2}/.test(String((al && al.aulasPagasDesde) || "")) ? String(al.aulasPagasDesde).slice(0, 7) : "";
    if (marcoAtual && (!d || d < marcoAtual.slice(0, 7))) d = marcoAtual.slice(0, 7);
    return d;
  }
  /* Créditos por modalidade (1/12/2026, Plano do aluno): com aluno.planosAulas (a parte sem valores do plano, gravada pelo
     Financeiro), cada plano com "aulas que o mês cobre" tem a sua conta: o individual conta as aulas individuais do aluno, a
     turma/dupla conta as aulas daquela turma; a reposição conta para o plano da aula que ela repõe. Crédito de um plano não
     paga falta de outro (decisão do Richard). Sem planosAulas, vale aluno.aulasPagasMes para todas as aulas, como antes. */
  function contasDoAluno(al) {
    if (!al) return [];
    const pl = Array.isArray(al.planosAulas) ? al.planosAulas.filter((p) => p && (p.tipo === "individual" || (p.tipo === "turma" && p.turmaId))) : [];
    if (pl.length) {
      return pl.map((p) => ({ n: aulasPagas({ aulasPagasMes: p.aulasMes }), p })).filter((x) => x.n).map(({ n, p }) => ({
        planoId: p.id || "", tipo: p.tipo, turmaId: p.tipo === "turma" ? p.turmaId : "", n,
        desde: inicioDasAulasPagas({ aulasPagasDesde: p.desde || al.aulasPagasDesde }),
      }));
    }
    const n = aulasPagas(al);
    return n ? [{ planoId: "", tipo: "todas", turmaId: "", n, desde: inicioDasAulasPagas(al) }] : [];
  }
  /* de que modalidade é a aula para este aluno (a reposição herda a da aula que ela repõe) */
  function origemParaConta(a, ocPorId) {
    const o = a.ocorrencia;
    if (a.tipo === "reposicao" && o && o.repoeAulaId && ocPorId) {
      const orig = ocPorId.get(o.repoeAulaId);
      if (orig && orig.origemTipo) return { tipo: orig.origemTipo, id: orig.origemId };
    }
    /* reposição a mais numa aula, sem falta escolhida: conta para o plano da aula em que foi feita */
    if (a.tipo === "reposicao" && o && o.extensao && o.juntoDe && ocPorId) {
      const base = ocPorId.get(o.juntoDe);
      if (base && base.origemTipo) return { tipo: base.origemTipo, id: base.origemId };
    }
    return { tipo: a.origemTipo, id: a.origemId };
  }
  function aulaDaConta(a, conta, alunoId, ocPorId) {
    if (conta.tipo === "todas") return true;
    const o = origemParaConta(a, ocPorId);
    return conta.tipo === "individual" ? o.tipo === "individual" && o.id === alunoId : o.tipo === "turma" && o.id === conta.turmaId;
  }
  /* ── Aulas a repor de antes (3/12/2026, pedido do Richard: "com essa migração de dados vão vir muitos alunos com aulas a serem
     repostas antes do dia 1º de dezembro. Eu precisaria ter dentro de cada aluno um campo para acrescentar créditos de aula").
     aluno.aulasARepor = [{ id, aulas (meia em meia), planoId (modalidade, opcional), obs, em }]. Cada aula vira uma pendência de
     reposição ("ini:<id>:<n>"; a fração final fica numa só) que a reposição com repoeAulaId paga (em minutos também); no saldo
     dos planos de N aulas o total entra como aulas para repor da modalidade (sem plano escolhido: o individual, senão o primeiro). ── */
  function limparAulasARepor(lista) {
    return (Array.isArray(lista) ? lista : []).map((e) => {
      const a = Math.round(Number(e && e.aulas) * 2) / 2;
      if (!e || !e.id || !(a > 0) || a > 100) return null;
      return { id: String(e.id).slice(0, 40), aulas: a, ...(e.planoId ? { planoId: String(e.planoId).slice(0, 40) } : {}), ...(e.obs ? { obs: String(e.obs).slice(0, 160) } : {}), ...(e.em ? { em: String(e.em).slice(0, 10) } : {}), ...(e.por ? { por: String(e.por).slice(0, 80) } : {}), ...(e.origem ? { origem: String(e.origem).slice(0, 20) } : {}) };
    }).filter(Boolean).slice(0, 50);
  }
  function origemDaEntrada(al, e) {
    const pl = (al.planosAulas || []).find((x) => x && x.id === e.planoId);
    return pl && pl.tipo === "turma" && pl.turmaId ? { origemTipo: "turma", origemId: pl.turmaId } : { origemTipo: "individual", origemId: al.id };
  }
  /* as pendências de antes de um aluno, com o que já foi reposto em cada uma */
  function aulasAntesDoAluno(al, ocorrencias) {
    if (!al) return [];
    const repos = (ocorrencias || []).filter((o) => reposicaoValida(o) && String(o.repoeAulaId || "").startsWith("ini:"));
    const out = [];
    limparAulasARepor(al.aulasARepor).forEach((e) => {
      const orig = origemDaEntrada(al, e), inteiras = Math.floor(e.aulas), frac = r2(e.aulas - inteiras);
      const partes = Array.from({ length: inteiras }, () => 1).concat(frac > 0 ? [frac] : []);
      partes.forEach((vale, k) => {
        const id = "ini:" + e.id + ":" + (k + 1);
        const reposto = r2(repos.filter((r) => r.repoeAulaId === id).reduce((t, r) => t + valeAulasDe(r), 0));
        out.push({ id, entradaId: e.id, aulas: vale, reposto, coberta: reposto >= vale, dispensada: (al.repoDispensadas || []).includes(id),
          origemTipo: orig.origemTipo, origemId: orig.origemId, planoId: e.planoId || "", obs: e.obs || "", em: e.em || "" });
      });
    });
    return out;
  }
  /* para a conta de modalidade: a pendência de antes "é" de que aula (individual do aluno ou a turma do plano) */
  function anotarAntesNoMapa(mapa, alunos, ocorrencias) {
    (alunos || []).forEach((al) => { if (al && al.aulasARepor && al.aulasARepor.length) aulasAntesDoAluno(al, ocorrencias).forEach((it) => mapa.set(it.id, { id: it.id, origemTipo: it.origemTipo, origemId: it.origemId })); });
    return mapa;
  }
  function contaDaEntrada(e, contas) {
    if (!contas.length) return null;
    if (contas[0].tipo === "todas") return contas[0];
    return contas.find((c) => e.planoId && c.planoId === e.planoId) || contas.find((c) => c.tipo === "individual") || contas[0];
  }
  function saldosDeAulas({ ocorrencias, alunos, turmas, hoje, ids, extras }) {
    hoje = hoje || isoUTC(new Date());
    const mesHoje = hoje.slice(0, 7), out = {};
    const alvo = (alunos || []).filter((a) => a && (!ids || ids.includes(a.id))).map((a) => ({ al: a, contas: contasDoAluno(a) })).filter((x) => x.contas.length);
    if (!alvo.length) return out;
    const comeco = (c) => c.desde || mesHoje;
    const desde = alvo.flatMap((x) => x.contas.map(comeco)).sort()[0];
    const fimMes = periodoDoMes(mesHoje).fim;
    const aulas = desde > mesHoje ? [] : aulasDoPeriodo({ ocorrencias, alunos, turmas, inicio: periodoDoMes(desde).inicio, fim: fimMes, hoje, extras })
      .filter((a) => a.status !== "ignorada" && a.tipo !== "experimental");
    const ocPorId = anotarAntesNoMapa(new Map((ocorrencias || []).filter((o) => o && o.id).map((o) => [o.id, o])), alvo.map((x) => x.al), ocorrencias);
    alvo.forEach(({ al, contas }) => {
      const antes = limparAulasARepor(al.aulasARepor);
      const partes = contas.map((conta) => {
        const n = conta.n, ini = comeco(conta), meses = [];
        if (ini <= mesHoje) for (let m = ini; m <= mesHoje; m = somarMes(m, 1)) meses.push(m);
        const porMes = new Map(meses.map((m) => [m, { mes: m, rotulo: nomeDoMes(m), pagas: n, feitas: 0, reposicoes: 0, faltas: 0, canceladas: 0, semRegistro: 0, aFazer: 0, saldo: 0 }]));
        const chaves = new Set();
        aulas.forEach((a) => {
          if (!a.membros.includes(al.id) || !aulaDaConta(a, conta, al.id, ocPorId)) return;
          const l = porMes.get(a.data.slice(0, 7)); if (!l) return;
          chaves.add(a.origemTipo + ":" + a.origemId + "|" + a.data);
          const p = presencaNaAula(a, al.id);
          if (p === "presente") { l.feitas = r2(l.feitas + (a.valeAulas || 1)); if (a.tipo === "reposicao") l.reposicoes++; }
          else if (p === "falta") l.faltas++;
          else if (p === "cancelada") l.canceladas++;
          else if (p === "pendente") l.semRegistro++;
          else if (p === "agendada") l.aFazer++;
        });
        /* horários fixos (do jogador e das turmas dele) em dias sem aula na Agenda: antes de hoje contam como "sem registro" e de
           hoje em diante como "a fazer" — nos dois casos ainda podem virar aula, então nunca criam dívida sozinhos */
        const fixos = [];
        if (conta.tipo !== "turma") (al.horarios || []).forEach((h) => fixos.push({ k: "individual:" + al.id, dia: Number(h.dia) }));
        (turmas || []).forEach((t) => {
          if (!t || !(t.membros || []).includes(al.id) || (conta.tipo === "individual") || (conta.tipo === "turma" && t.id !== conta.turmaId)) return;
          (t.horarios || []).forEach((h) => fixos.push({ k: "turma:" + t.id, dia: Number(h.dia) }));
        });
        if (fixos.length && meses.length) {
          for (let d = periodoDoMes(meses[0]).inicio; d <= fimMes; d = somaDias(d, 1)) {
            if (marcoAtual && d < marcoAtual) continue;
            const sem = new Date(d + "T12:00:00Z").getUTCDay(), l = porMes.get(d.slice(0, 7));
            fixos.forEach((f) => { if (f.dia === sem && !chaves.has(f.k + "|" + d)) { chaves.add(f.k + "|" + d); if (d < hoje) l.semRegistro++; else l.aFazer++; } });
          }
        }
        const atual = porMes.get(mesHoje);
        let saldo = 0, feitas = 0;
        const lista = meses.map((m) => porMes.get(m)).map((l) => {
          l.saldo = r2(l.feitas >= n ? l.feitas - n : Math.min(0, l.feitas + l.semRegistro + l.aFazer - n));
          saldo = r2(saldo + l.saldo); feitas = r2(feitas + l.feitas);
          return l;
        });
        /* aulas a repor de antes do marco: entram como devidas desta modalidade */
        const inicial = r2(antes.filter((e) => contaDaEntrada(e, contas) === conta).reduce((t, e) => t + e.aulas, 0));
        saldo = r2(saldo - inicial);
        return {
          alunoId: al.id, planoId: conta.planoId, tipo: conta.tipo, turmaId: conta.turmaId, pagasMes: n, desde: ini, meses: lista, feitas,
          feitasNoMes: atual ? atual.feitas : 0, aFazerNoMes: atual ? atual.aFazer + atual.semRegistro : 0,
          ...(inicial ? { inicial } : {}), saldo, credito: Math.max(0, saldo), aRepor: Math.max(0, -saldo),
        };
      });
      if (partes.length === 1 && partes[0].tipo === "todas") { out[al.id] = { ...partes[0], porPlano: partes }; return; }
      /* vários planos: o total soma crédito e aulas a repor de cada um, sem um pagar o outro */
      const meses = new Map();
      partes.forEach((pt) => pt.meses.forEach((l) => {
        const m = meses.get(l.mes) || { mes: l.mes, rotulo: l.rotulo, pagas: 0, feitas: 0, reposicoes: 0, faltas: 0, canceladas: 0, semRegistro: 0, aFazer: 0, saldo: 0 };
        ["pagas", "feitas", "reposicoes", "faltas", "canceladas", "semRegistro", "aFazer", "saldo"].forEach((k) => { m[k] = r2(m[k] + l[k]); });
        meses.set(l.mes, m);
      }));
      const soma = (k) => r2(partes.reduce((s, pt) => s + (pt[k] || 0), 0));
      const credito = soma("credito"), aRepor = soma("aRepor");
      out[al.id] = {
        alunoId: al.id, tipo: "planos", pagasMes: soma("pagasMes"), desde: partes.map((pt) => pt.desde).sort()[0],
        meses: [...meses.values()].sort((x, y) => x.mes.localeCompare(y.mes)), feitas: soma("feitas"), feitasNoMes: soma("feitasNoMes"),
        aFazerNoMes: soma("aFazerNoMes"), saldo: r2(credito - aRepor), credito, aRepor, porPlano: partes, ...(soma("inicial") ? { inicial: soma("inicial") } : {}),
      };
    });
    return out;
  }
  function saldoDeAulas(o) { return saldosDeAulas({ ...o, ids: [o.alunoId] })[o.alunoId] || null; }
  function textoUmSaldo(s) {
    return (s.credito ? textoAulas(s.credito) + " de crédito" : s.aRepor ? textoAulas(s.aRepor) + " para repor" : "em dia");
  }
  function textoSaldo(s, turmas) {
    if (!s) return "";
    if (s.tipo === "planos") {
      return s.porPlano.map((pt) => (pt.tipo === "individual" ? "Individual" : (() => { const t = (turmas || []).find((x) => x.id === pt.turmaId); return t ? (t.dupla ? "Dupla " : "Turma ") + (t.nome || "") : "Turma"; })()) +
        " (" + pt.pagasMes + "/mês): " + textoUmSaldo(pt)).join(" · ");
    }
    return "Mensalidade de " + s.pagasMes + (s.pagasMes === 1 ? " aula" : " aulas") + " por mês · " +
      (s.credito ? textoAulas(s.credito) + " de crédito da academia" : s.aRepor ? textoAulas(s.aRepor) + " para repor" : "em dia");
  }

  function creditoVivo(c) { return c && c.status !== "cancelado" && c.status !== "vencido"; }

  /* Fechamento do mês. `soProfessor` (uid) restringe ao que é dele: aulas em que foi titular, auxiliar ou quem deu. */
  function fechamento({ ocorrencias, alunos, turmas, mes, hoje, extras, soProfessor, inicio: ini, fim: fi, rotulo }) {
    const { inicio, fim } = ini && fi ? { inicio: ini, fim: fi } : periodoDoMes(mes);
    let aulas = aulasDoPeriodo({ ocorrencias, alunos, turmas, inicio, fim, hoje, extras }).filter((a) => a.status !== "ignorada");
    if (soProfessor) aulas = aulas.filter((a) => [a.titular.uid, a.auxiliar.uid, a.deu.uid].includes(soProfessor));
    const passadas = aulas.filter((a) => a.status !== "agendada" && a.status !== "hoje");
    const totais = {
      aulas: passadas.length,
      realizadas: passadas.filter((a) => a.status === "realizada").length,
      faltasIndividuais: passadas.filter((a) => a.status === "falta").length,
      canceladas: passadas.filter((a) => a.status === "cancelada").length,
      pendentes: passadas.filter((a) => a.status === "pendente").length,
      reposicoes: passadas.filter((a) => a.tipo === "reposicao" && (a.status === "realizada" || a.status === "falta")).length,
      futuras: aulas.length - passadas.length,
      faltasAlunos: 0, aRemarcar: 0,
    };
    const motivos = {};
    passadas.filter((a) => a.status === "cancelada").forEach((a) => { const m = a.motivo || "Sem motivo"; motivos[m] = (motivos[m] || 0) + 1; });

    /* ── por aluno ── */
    const porAlunoMap = new Map();
    function linhaAluno(id) {
      if (!porAlunoMap.has(id)) {
        const al = (alunos || []).find((a) => a.id === id);
        const creditos = ((al && al.creditosReposicao) || []);
        porAlunoMap.set(id, {
          id, nome: al ? al.nome || "Sem nome" : "Jogador removido", existe: !!al,
          presencas: 0, faltas: 0, canceladas: 0, pendentes: 0, futuras: 0, reposicoesFeitas: 0,
          aulas: [], perdidas: [],
          creditos: {
            aguardando: creditos.filter((c) => c.status === "pendente_aprovacao").length,
            disponiveis: creditos.filter((c) => c.status === "disponivel" && !(c.validoAte && c.validoAte < hoje)).length,
            reservados: creditos.filter((c) => c.status === "reservado").length,
          },
        });
      }
      return porAlunoMap.get(id);
    }
    aulas.forEach((a) => a.membros.forEach((id) => {
      const l = linhaAluno(id);
      const p = presencaNaAula(a, id);
      l.aulas.push({ aula: a, presenca: p });
      if (p === "presente") { l.presencas++; if (a.tipo === "reposicao") l.reposicoesFeitas++; }
      else if (p === "falta") l.faltas++;
      else if (p === "cancelada") l.canceladas++;
      else if (p === "pendente") l.pendentes++;
      else if (p === "agendada") l.futuras++;
      /* perdeu a aula (falta ou cancelamento de aula normal) e ainda não tem crédito/reposição ligado a ela */
      if ((p === "falta" || p === "cancelada") && a.tipo !== "reposicao") {
        const al = (alunos || []).find((x) => x.id === id);
        const temCredito = ((al && al.creditosReposicao) || []).some((c) => creditoVivo(c) && (c.origemOcorrenciaId === a.id || (a.ocorrenciaId && c.origemOcorrenciaId === a.ocorrenciaId)));
        /* sugerida: cancelamento por motivo que costuma dar reposição; falta fica a critério de quem fecha o mês */
        const sugerida = p === "cancelada" && a.motivo !== "Aluno faltou sem avisar";
        l.perdidas.push({ aula: a, presenca: p, temCredito, sugerida });
      }
    }));
    /* quem tem aulas a repor de antes do marco aparece mesmo sem aula no período (do marco em diante) */
    if (!marcoAtual || fim >= marcoAtual) (alunos || []).forEach((al) => { if (al && al.nome && limparAulasARepor(al.aulasARepor).length) linhaAluno(al.id); });
    const porAluno = [...porAlunoMap.values()].sort((x, y) => x.nome.localeCompare(y.nome));
    const saldos = saldosDeAulas({ ocorrencias, alunos, turmas, hoje, ids: porAluno.map((l) => l.id) });
    const ocFech = new Map((ocorrencias || []).filter((o) => o && o.id).map((o) => [o.id, o]));
    porAluno.forEach((l) => {
      l.aRemarcar = l.perdidas.filter((p) => p.sugerida && !p.temCredito).length + l.creditos.aguardando + l.creditos.disponiveis;
      l.faltasSemReposicao = l.perdidas.filter((p) => !p.sugerida && !p.temCredito).length;
      /* mensalidade de N aulas: a falta é abatida das aulas a mais; a remarcar fica só o que o saldo deve */
      l.saldoAulas = saldos[l.id] || null;
      if (l.saldoAulas) {
        /* as perdidas de aulas que um plano com N aulas cobre saem da conta: fica o que o saldo deve; as outras seguem como antes */
        const contas = l.saldoAulas.porPlano || [];
        const fora = l.perdidas.filter((p) => !contas.some((c) => aulaDaConta(p.aula, c, l.id, ocFech)));
        l.aRemarcar = l.saldoAulas.aRepor + fora.filter((p) => p.sugerida && !p.temCredito).length;
        l.faltasSemReposicao = fora.filter((p) => !p.sugerida && !p.temCredito).length;
      }
      /* aulas a repor de antes do marco (sem plano de N aulas; com plano, já estão no saldo) */
      if (!l.saldoAulas) {
        const al = (alunos || []).find((x) => x.id === l.id);
        const antes = r2(aulasAntesDoAluno(al, ocorrencias).filter((it) => !it.coberta && !it.dispensada).reduce((t, it) => t + r2(it.aulas - it.reposto), 0));
        if (antes) { l.aulasAntes = antes; l.aRemarcar = r2(l.aRemarcar + antes); }
      }
      totais.faltasAlunos += l.faltas;
      totais.aRemarcar = r2(totais.aRemarcar + l.aRemarcar);
    });

    /* ── por professor: quem DEU a aula (substituto ou quem registrou, senão o titular) ── */
    const porProfMap = new Map();
    function linhaProf(uid, nome) {
      const chave = uid ? "u:" + uid : "n:" + (nome || "");
      if (!porProfMap.has(chave)) porProfMap.set(chave, {
        chave, uid, nome: nome || "Professor não definido", dadas: 0, minutos: 0, individuais: 0, turma: 0, reposicoes: 0,
        experimentais: 0, substituicoes: 0, comFaltaDoAluno: 0, comoAuxiliar: 0, canceladas: 0, pendentes: 0, aulas: [],
      });
      return porProfMap.get(chave);
    }
    passadas.forEach((a) => {
      if (a.junto) return;
      if (a.status === "realizada" || a.status === "falta") {
        const l = linhaProf(a.deu.uid, a.deu.nome);
        l.aulas.push(a);
        if (a.status === "falta") { l.comFaltaDoAluno++; return; }
        l.dadas++; l.minutos += a.minutos || 0;
        if (a.tipo === "reposicao") l.reposicoes++; else if (a.tipo === "experimental") l.experimentais++;
        if (a.origemTipo === "turma") l.turma++; else l.individuais++;
        if (a.substituicao) l.substituicoes++;
        if (a.auxiliar.uid && a.auxiliar.uid !== a.deu.uid) { const x = linhaProf(a.auxiliar.uid, a.auxiliar.nome); x.comoAuxiliar++; x.aulas.push(a); }
      } else if (a.status === "cancelada" || a.status === "pendente") {
        const l = linhaProf(a.titular.uid, a.titular.nome);
        l.aulas.push(a);
        if (a.status === "cancelada") l.canceladas++; else l.pendentes++;
      }
    });
    let porProfessor = [...porProfMap.values()].sort((x, y) => y.dadas - x.dadas || x.nome.localeCompare(y.nome));
    if (soProfessor) porProfessor = porProfessor.filter((p) => p.uid === soProfessor);

    const repo = reposicoesDoPeriodo({ ocorrencias, alunos, turmas, inicio, fim, hoje });
    const pendAluno = pendentesPorAluno(repo, alunos, ocorrencias);
    /* "a repor agora": o que está na lista de Reposições (o que falta repor, com as de antes do marco e o que o saldo não cobre) */
    porAluno.forEach((l) => { l.aReporAgora = r2((pendAluno.get(l.id) || []).reduce((t, x) => t + x.aulas, 0)); });
    const porTurma = turmasDoFechamento({ aulas, alunos, turmas, ocorrencias, repo, porAluno, hoje, pendAluno });
    return {
      mes, inicio, fim, rotulo: rotulo || (mes ? nomeDoMes(mes) : dataBR(inicio) + " a " + dataBR(fim)), aulas, totais, motivos, porAluno, porProfessor, porTurma, repo,
      pendentes: aulas.filter((a) => a.status === "pendente"),
    };
  }

  /* ── por turma (18/12/2026, pedido do Richard: "ver como estão as aulas de cada turma ou aluno, aulas feitas e repostas ou
     a repor"): as aulas da turma no período e, para cada aluno dela, presenças, faltas e a situação de cada aula perdida —
     reposta (reposição dada ou crédito usado), marcada (reposição agendada ou crédito reservado), a repor (ainda na lista de
     pendências) ou sem reposição (não vai repor, crédito vencido ou coberta pelo saldo da mensalidade). "A repor agora" conta
     o que ainda está pendente desta turma, também de antes do período. Só lê: nada grava. ── */
  function situacaoDaPerdida(a, alunoId, presenca, ent, reposOk, pendentes) {
    const doAluno = (r) => (r.origemTipo === "individual" && r.origemId === alunoId) || (r.origemTipo === "turma" && r.origemId === a.origemId);
    const rs = reposOk.filter((r) => r.repoeAulaId === a.id || (a.ocorrenciaId && r.repoeAulaId === a.ocorrenciaId)).filter(doAluno);
    const cred = ((ent && ent.creditosReposicao) || []).find((c) => c.origemOcorrenciaId === a.id || (a.ocorrenciaId && c.origemOcorrenciaId === a.ocorrenciaId));
    const dada = r2(rs.filter((r) => r.status === "realizada").reduce((t, r) => t + valeAulasDe(r), 0));
    if (dada >= 1 || (cred && cred.status === "utilizado")) return "reposta";
    if (rs.some((r) => r.status !== "realizada") || (cred && cred.status === "reservado")) return "marcada";
    if (pendentes.has(alunoId + "|" + a.id) || (presenca === "cancelada" && pendentes.has("turma:" + a.origemId + "|" + a.id))) return "aRepor";
    return "semReposicao";
  }
  function chavesPendentes(repo) {
    const pendLista = (repo.aRepor || []).concat(repo.aReporAntes || []);
    const pendentes = new Set();
    pendLista.forEach((p) => pendentes.add((p.entTipo === "turma" ? "turma:" + p.entId : p.entId) + "|" + p.id));
    return { pendLista, pendentes };
  }
  /* pendências de reposição de cada aluno (as dele e as aulas canceladas das turmas dele que ele ainda não repôs), em aulas */
  function pendentesPorAluno(repo, alunos, ocorrencias) {
    const { pendLista, pendentes } = chavesPendentes(repo);
    const reposOk = (ocorrencias || []).filter(reposicaoValida);
    const out = new Map();
    const pôr = (id, p) => { if (!out.has(id)) out.set(id, []); out.get(id).push({ p, aulas: r2((p.aulasVale || 1) - (p.reposto || 0)) }); };
    pendLista.forEach((p) => {
      if (p.entTipo !== "turma") { pôr(p.entId, p); return; }
      ((p.aula && p.aula.membros) || []).forEach((id) => {
        const ent = (alunos || []).find((x) => x.id === id);
        if (ent && situacaoDaPerdida(p.aula, id, "cancelada", ent, reposOk, pendentes) === "aRepor") pôr(id, p);
      });
    });
    return out;
  }
  function turmasDoFechamento({ aulas, alunos, turmas, ocorrencias, repo, porAluno, hoje, pendAluno }) {
    const { pendentes } = chavesPendentes(repo);
    const reposOk = (ocorrencias || []).filter(reposicaoValida);
    const mapa = new Map();
    function linhaTurma(id, nome) {
      if (!mapa.has(id)) {
        const t = (turmas || []).find((x) => x.id === id);
        mapa.set(id, {
          id, nome: t ? t.nome || "Turma" : nome || "Turma removida", existe: !!t, dupla: !!(t && t.dupla),
          professorNome: (t && t.professorNome) || "", professorUid: (t && t.professorUid) || "",
          aulas: [], dadas: 0, canceladas: 0, pendentes: 0, futuras: 0, reposicoesDaTurma: 0,
          presencas: 0, faltas: 0, repostas: 0, marcadas: 0, aRepor: 0, semReposicao: 0, aReporAgora: 0, alunos: new Map(),
        });
      }
      return mapa.get(id);
    }
    function linhaAlunoT(lt, alunoId) {
      if (!lt.alunos.has(alunoId)) {
        const al = (alunos || []).find((x) => x.id === alunoId);
        const pa = (porAluno || []).find((x) => x.id === alunoId);
        lt.alunos.set(alunoId, {
          id: alunoId, nome: al ? al.nome || "Sem nome" : "Jogador removido", existe: !!al,
          naTurma: !!(lt.existe && ((turmas || []).find((x) => x.id === lt.id).membros || []).includes(alunoId)),
          presencas: 0, faltas: 0, canceladas: 0, pendentes: 0, futuras: 0, repostas: 0, marcadas: 0, aRepor: 0, semReposicao: 0, aReporAgora: 0,
          perdidas: [], aulas: [], saldoAulas: pa ? pa.saldoAulas : null, aRemarcarGeral: pa ? pa.aRemarcar : 0,
        });
      }
      return lt.alunos.get(alunoId);
    }
    aulas.filter((a) => a.origemTipo === "turma" && a.origemId).forEach((a) => {
      const lt = linhaTurma(a.origemId, a.nome);
      lt.aulas.push(a);
      if (a.status === "realizada") { lt.dadas++; if (a.tipo === "reposicao") lt.reposicoesDaTurma++; }
      else if (a.status === "cancelada") lt.canceladas++;
      else if (a.status === "pendente") lt.pendentes++;
      else if (a.status === "agendada" || a.status === "hoje") lt.futuras++;
      a.membros.forEach((alunoId) => {
        const la = linhaAlunoT(lt, alunoId);
        const p = presencaNaAula(a, alunoId);
        la.aulas.push({ aula: a, presenca: p });
        if (p === "presente") la.presencas++;
        else if (p === "falta") la.faltas++;
        else if (p === "cancelada") la.canceladas++;
        else if (p === "pendente") la.pendentes++;
        else if (p === "agendada") la.futuras++;
        if ((p === "falta" || p === "cancelada") && a.tipo !== "reposicao") {
          const ent = (alunos || []).find((x) => x.id === alunoId);
          const sit = situacaoDaPerdida(a, alunoId, p, ent, reposOk, pendentes);
          la.perdidas.push({ aula: a, presenca: p, situacao: sit });
          la[{ reposta: "repostas", marcada: "marcadas", aRepor: "aRepor", semReposicao: "semReposicao" }[sit]]++;
        }
      });
    });
    /* o que ainda está a repor desta turma, também de aulas de antes do período (a aula cancelada da turma conta para cada
       aluno que ainda não tem a reposição dele dada ou marcada) */
    (pendAluno || new Map()).forEach((lista, alunoId) => lista.forEach(({ p, aulas: v }) => {
      if (!p.aula || p.aula.origemTipo !== "turma" || !mapa.has(p.aula.origemId)) return;
      const la = mapa.get(p.aula.origemId).alunos.get(alunoId);
      if (la) la.aReporAgora = r2(la.aReporAgora + v);
    }));
    return [...mapa.values()].map((lt) => {
      const lista = [...lt.alunos.values()].sort((x, y) => (y.naTurma - x.naTurma) || x.nome.localeCompare(y.nome));
      lista.forEach((la) => {
        lt.presencas += la.presencas; lt.faltas += la.faltas;
        lt.repostas += la.repostas; lt.marcadas += la.marcadas; lt.aRepor += la.aRepor; lt.semReposicao += la.semReposicao; lt.aReporAgora = r2(lt.aReporAgora + la.aReporAgora);
      });
      const passadas = lt.dadas + lt.pendentes;
      return { ...lt, alunos: lista, presencaPct: lt.presencas + lt.faltas ? Math.round((lt.presencas / (lt.presencas + lt.faltas)) * 100) : null, passadas };
    }).sort((x, y) => x.nome.localeCompare(y.nome));
  }
  function csvTurmas(f) {
    const linhas = [["Turma", "Aluno", "Presenças", "Faltas", "Canceladas", "Repostas", "Reposição marcada", "A repor (do período)", "Sem reposição", "A repor agora"]];
    (f.porTurma || []).forEach((t) => {
      linhas.push([t.nome, "(turma: " + t.dadas + " aulas dadas, " + t.canceladas + " canceladas, " + t.pendentes + " sem registro)", t.presencas, t.faltas, "", t.repostas, t.marcadas, t.aRepor, t.semReposicao, t.aReporAgora]);
      t.alunos.forEach((a) => linhas.push([t.nome, a.nome, a.presencas, a.faltas, a.canceladas, a.repostas, a.marcadas, a.aRepor, a.semReposicao, a.aReporAgora]));
    });
    return csv(linhas);
  }
  const SITUACAO_PERDIDA = { reposta: "reposta", marcada: "reposição marcada", aRepor: "a repor", semReposicao: "sem reposição" };

  /* ── períodos (semana, mês, trimestre) ── */
  function isoUTC(d) { return d.toISOString().slice(0, 10); }
  function somaDias(s, n) { const d = new Date(s + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return isoUTC(d); }
  function periodo(tipo, ref) {
    const a = Number(ref.slice(0, 4)), m = Number(ref.slice(5, 7)), p2 = (n) => String(n).padStart(2, "0");
    if (tipo === "semana") {
      const w = new Date(ref + "T12:00:00Z").getUTCDay(), i = somaDias(ref, w === 0 ? -6 : 1 - w), f = somaDias(i, 6);
      return { tipo, inicio: i, fim: f, rotulo: "Semana de " + dataBR(i) + " a " + dataBR(f) };
    }
    if (tipo === "trimestre") {
      const t = Math.floor((m - 1) / 3), m1 = t * 3 + 1, ult = new Date(Date.UTC(a, m1 + 2, 0)).getUTCDate();
      return { tipo, inicio: a + "-" + p2(m1) + "-01", fim: a + "-" + p2(m1 + 2) + "-" + p2(ult), rotulo: (t + 1) + "º trimestre de " + a + " (" + MESES[m1 - 1] + " a " + MESES[m1 + 1] + ")" };
    }
    /* "Desde o marco zero" (18/12/2026): tudo do marco (1/12 no Team Yoda) até hoje; sem marco, do começo do ano */
    if (tipo === "desde") {
      const i = marcoAtual || ref.slice(0, 4) + "-01-01";
      return { tipo, inicio: i, fim: ref, rotulo: "De " + dataBR(i) + " até hoje" };
    }
    const mes = ref.slice(0, 7), { inicio, fim } = periodoDoMes(mes);
    return { tipo: "mes", inicio, fim, rotulo: nomeDoMes(mes).replace(/^./, (c) => c.toUpperCase()), mes };
  }
  function navegarPeriodo(tipo, ref, n) {
    if (tipo === "desde") return ref;
    if (tipo === "semana") return somaDias(ref, 7 * n);
    return somarMes(ref.slice(0, 7), tipo === "trimestre" ? 3 * n : n) + "-01";
  }

  /* ── reposições: qual aula perdida cada uma repõe e o que ainda falta repor ──
     A reposição (ocorrência tipo "reposicao") guarda `repoeAulaId` = id da aula perdida (o id da ocorrência, ou "reg:…" da aula
     só registrada no caderno). Também conta como reposta a aula cujo crédito de reposição já foi agendado (reservado) ou usado.
     "Não vai repor" fica em `repoDispensadas` da ficha do aluno ou da turma; crédito vencido ou cancelado também tira da lista. */
  const JANELA_DIAS = 120;
  function reposicaoValida(o) { return o && o.tipo === "reposicao" && o.status !== "cancelada" && !o.excluirDoRelatorio; }
  function textoPerdida(p) {
    return dataBR(p.data) + " " + diaSemanaCurto(p.data) + (p.hora ? " " + p.hora : "") + " · " + p.rotulo + (p.motivo ? " (" + p.motivo + ")" : "");
  }
  function pendentesDeReposicao({ ocorrencias, alunos, turmas, hoje, tipo, id, desde, ate, todas }) {
    hoje = hoje || isoUTC(new Date());
    desde = desde || somaDias(hoje, -JANELA_DIAS);
    const fim = ate || somaDias(hoje, 90);
    const ent = tipo === "turma" ? (turmas || []).find((t) => t.id === id) : (alunos || []).find((a) => a.id === id);
    if (!ent) return [];
    const aulas = aulasDoPeriodo({ ocorrencias, alunos, turmas, inicio: desde, fim, hoje }).filter((a) => a.status !== "ignorada" && a.tipo !== "reposicao");
    const repos = (ocorrencias || []).filter(reposicaoValida);
    const turmaDe = (a) => (a.origemTipo === "turma" ? (turmas || []).find((t) => t.id === a.origemId) : null);
    const lista = [];
    aulas.forEach((a) => {
      let presenca;
      if (tipo === "turma") {
        if (a.origemTipo !== "turma" || a.origemId !== id || a.status !== "cancelada") return;
        presenca = "cancelada";
      } else {
        if (!a.membros.includes(id)) return;
        presenca = presencaNaAula(a, id);
        if (presenca !== "falta" && presenca !== "cancelada") return;
      }
      const t = turmaDe(a);
      const credito = tipo === "turma" ? null : ((ent.creditosReposicao || []).find((c) => c.origemOcorrenciaId === a.id || (a.ocorrenciaId && c.origemOcorrenciaId === a.ocorrenciaId)) || null);
      const doTurma = (r) => r.origemTipo === "turma" && a.origemTipo === "turma" && r.origemId === a.origemId;
      const daFalta = repos.filter((r) => r.repoeAulaId === a.id && (tipo === "turma" ? doTurma(r) : doTurma(r) || (r.origemTipo === "individual" && r.origemId === id)));
      /* reposição em minutos (3/12/2026): duas de 30 min pagam uma aula; até somar 1 aula, a falta fica com o que já foi reposto */
      const repostoAulas = r2(daFalta.reduce((t, r) => t + valeAulasDe(r), 0));
      const cobertaRepo = repostoAulas >= 1 ? daFalta[0] : null;
      const cobertaCredito = credito && (credito.status === "reservado" || credito.status === "utilizado") ? (ocorrencias || []).find((o) => o.id === credito.ocorrenciaReposicaoId) || { id: credito.ocorrenciaReposicaoId, data: "" } : null;
      const statusCred = credito ? (credito.status === "disponivel" && credito.validoAte && credito.validoAte < hoje ? "vencido" : credito.status) : null;
      const dispensada = (ent.repoDispensadas || []).includes(a.id) || (tipo !== "turma" && presenca === "cancelada" && t && (t.repoDispensadas || []).includes(a.id)) || statusCred === "vencido" || statusCred === "cancelado";
      lista.push({
        id: a.id, aula: a, data: a.data, hora: a.horaInicio || "", nome: a.nome, presenca, origem: a.origemTipo === "turma" ? (presenca === "cancelada" ? "turma-cancelada" : "turma-falta") : "individual",
        rotulo: presenca === "falta" ? (a.origemTipo === "turma" ? "faltou na turma " + a.nome : "faltou") : (a.origemTipo === "turma" && tipo !== "turma" ? "aula da turma " + a.nome + " cancelada" : "cancelada"),
        motivo: a.motivo || "", credito: credito ? { id: credito.id, status: statusCred } : null,
        coberta: cobertaRepo || cobertaCredito, dispensada: !!dispensada, ...(repostoAulas > 0 && repostoAulas < 1 ? { reposto: repostoAulas } : {}),
      });
    });
    /* aulas a repor de antes do marco (migração): cada uma é uma pendência até a reposição dela somar uma aula */
    if (tipo !== "turma") {
      const antesDe = marcoAtual || hoje, dataAntes = somaDias(antesDe, -1);
      aulasAntesDoAluno(ent, ocorrencias).forEach((it) => {
        lista.push({
          id: it.id, aula: { id: it.id, data: dataAntes, horaInicio: "", origemTipo: it.origemTipo, origemId: it.origemId, tipo: "regular", nome: "antes de " + dataBR(antesDe), inicial: true, membros: [id] },
          data: dataAntes, hora: "", nome: "Aula de antes de " + dataBR(antesDe), presenca: "falta", origem: "inicial", inicial: true, aulasVale: it.aulas,
          rotulo: (it.aulas < 1 ? "meia aula" : "aula") + " a repor de antes de " + dataBR(antesDe), motivo: it.obs || "", credito: null,
          coberta: it.coberta ? { id: it.id, data: "" } : null, dispensada: it.dispensada, ...(it.reposto > 0 && !it.coberta ? { reposto: it.reposto } : {}),
        });
      });
    }
    lista.sort((x, y) => (x.data + x.hora).localeCompare(y.data + y.hora));
    if (tipo !== "turma" && contasDoAluno(ent).length) {
      const s = saldoDeAulas({ ocorrencias, alunos, turmas, hoje, alunoId: id });
      const ocPorId = anotarAntesNoMapa(new Map((ocorrencias || []).filter((o) => o && o.id).map((o) => [o.id, o])), [ent], ocorrencias);
      /* cada plano abate as faltas das aulas dele; a falta de uma aula sem plano de N aulas fica como antes */
      ((s && s.porPlano) || []).forEach((conta) => {
        let deve = conta.aRepor;
        for (let i = lista.length - 1; i >= 0; i--) {
          const p = lista[i];
          if (p.coberta || p.dispensada || !aulaDaConta(p.aula, conta, id, ocPorId)) continue;
          if (deve > 0) deve--; else p.cobertaPeloSaldo = true;
        }
      });
    }
    return todas ? lista : lista.filter((p) => !p.coberta && !p.dispensada && !p.cobertaPeloSaldo);
  }
  /* aulas a repor da academia toda; a aula de turma cancelada entra uma vez só (na turma), não em cada aluno */
  function todasPendentes(o) {
    const out = [];
    (o.alunos || []).filter((a) => a.nome).forEach((a) => pendentesDeReposicao({ ...o, tipo: "individual", id: a.id })
      .filter((p) => p.origem !== "turma-cancelada").forEach((p) => out.push({ ...p, entTipo: "individual", entId: a.id, entNome: a.nome })));
    (o.turmas || []).forEach((t) => pendentesDeReposicao({ ...o, tipo: "turma", id: t.id }).forEach((p) => out.push({ ...p, entTipo: "turma", entId: t.id, entNome: t.nome || "Turma" })));
    return out.sort((x, y) => (x.data + x.hora).localeCompare(y.data + y.hora) || x.entNome.localeCompare(y.entNome));
  }
  function contagemPendentes(o) {
    const c = {};
    (o.alunos || []).forEach((a) => { c["individual:" + a.id] = pendentesDeReposicao({ ...o, tipo: "individual", id: a.id }).length; });
    (o.turmas || []).forEach((t) => { c["turma:" + t.id] = pendentesDeReposicao({ ...o, tipo: "turma", id: t.id }).length; });
    return c;
  }
  /* "aula de 12/10 17:00" da aula que uma reposição repõe (pelo vínculo direto ou pelo crédito reservado para ela) */
  function textoRepoe(r, ocorrencias, alunos) {
    if (!r) return "";
    if (r.repoeTexto) return r.repoeTexto;
    let origemId = r.repoeAulaId;
    if (!origemId) {
      for (const a of alunos || []) { const c = (a.creditosReposicao || []).find((x) => x.ocorrenciaReposicaoId === r.id); if (c) { origemId = c.origemOcorrenciaId; break; } }
    }
    if (!origemId) return "";
    const o = (ocorrencias || []).find((x) => x.id === origemId);
    if (o) return "aula de " + dataBR(o.data) + (o.horaInicio ? " " + o.horaInicio : "");
    const m = /\|(\d{4}-\d{2}-\d{2})$/.exec(String(origemId));
    return m ? "aula de " + dataBR(m[1]) : "";
  }
  /* reposições de um período (dadas, marcadas, sem registro, canceladas) e o que ficou a repor nele */
  function reposicoesDoPeriodo({ ocorrencias, alunos, turmas, inicio, fim, hoje }) {
    hoje = hoje || isoUTC(new Date());
    const aulas = aulasDoPeriodo({ ocorrencias, alunos, turmas, inicio, fim, hoje }).filter((a) => a.tipo === "reposicao" && a.ocorrenciaId);
    const lista = aulas.map((a) => {
      const situacao = a.status === "realizada" ? "dada" : a.status === "falta" ? "faltou" : a.status === "cancelada" ? "cancelada" : a.status === "pendente" ? "semRegistro" : "marcada";
      return { id: a.id, data: a.data, hora: a.horaInicio, nome: a.nome, origemTipo: a.origemTipo, situacao, repoeTexto: textoRepoe(a.ocorrencia, ocorrencias, alunos) };
    });
    const pend = todasPendentes({ ocorrencias, alunos, turmas, hoje, desde: somaDias(inicio, -JANELA_DIAS), ate: fim });
    const aRepor = pend.filter((p) => p.data >= inicio), antes = pend.filter((p) => p.data < inicio);
    const tot = { dadas: 0, marcadas: 0, semRegistro: 0, naoFeitas: 0, aRepor: aRepor.length, aReporAntes: antes.length };
    lista.forEach((r) => { if (r.situacao === "dada") tot.dadas++; else if (r.situacao === "marcada") tot.marcadas++; else if (r.situacao === "semRegistro") tot.semRegistro++; else tot.naoFeitas++; });
    return { lista, aRepor, aReporAntes: antes, totais: tot };
  }

  /* ── exportação ── */
  function csv(linhas) {
    const esc = (v) => { const s = String(v == null ? "" : v); return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    return linhas.map((l) => l.map(esc).join(",")).join("\n");
  }
  function csvAlunos(f) {
    return csv([["Aluno", "Presenças", "Faltas", "Canceladas", "Reposições feitas", "Sem registro", "A remarcar"]]
      .concat(f.porAluno.map((l) => [l.nome, l.presencas, l.faltas, l.canceladas, l.reposicoesFeitas, l.pendentes, l.aRemarcar])));
  }
  function csvProfessores(f) {
    return csv([["Professor", "Aulas dadas", "Horas", "Individuais", "Turma", "Reposições", "Experimentais", "Substituições", "Aluno faltou (professor presente)", "Como auxiliar", "Canceladas", "Sem registro"]]
      .concat(f.porProfessor.map((p) => [p.nome, p.dadas, (p.minutos / 60).toFixed(1).replace(".", ","), p.individuais, p.turma, p.reposicoes, p.experimentais, p.substituicoes, p.comFaltaDoAluno, p.comoAuxiliar, p.canceladas, p.pendentes])));
  }
  function csvAulas(f) {
    return csv([["Data", "Horário", "Aula", "Tipo", "Situação", "Motivo", "Professor", "Minutos", "Presentes", "Faltaram", "Fonte"]]
      .concat(f.aulas.map((a) => {
        const pres = a.membros.filter((id) => presencaNaAula(a, id) === "presente").length;
        const falt = a.membros.filter((id) => presencaNaAula(a, id) === "falta").length;
        return [a.data, a.horaInicio ? a.horaInicio + "–" + a.horaFim : "", a.nome, a.tipo === "reposicao" ? "Reposição" : a.tipo === "experimental" ? "Experimental" : "Regular",
          ROTULO[a.status], a.motivo, a.deu.nome, a.status === "realizada" ? a.minutos : "", pres, falt, a.fonte === "caderno" ? "Caderno" : "Agenda"];
      })));
  }

  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const COR = { presente: "#2E7D32", falta: "#B23A2E", cancelada: "#8A8580", pendente: "#B8860B", agendada: "#B9C3BE", reposicao: "#6A3FA0" };
  const SIMBOLO = { presente: "✓", falta: "✕", cancelada: "⊘", pendente: "?", agendada: "·", ignorada: "" };
  const ROTULO_PRESENCA = { presente: "Presente", falta: "Faltou", cancelada: "Cancelada", pendente: "Sem registro", agendada: "Agendada", ignorada: "" };
  const estiloBase = 'body{font-family:-apple-system,system-ui,"Segoe UI",sans-serif;color:#141210;max-width:720px;margin:28px auto;padding:0 18px}' +
    'h1{font-size:20px;margin:0 0 4px}h2{font-size:15px;margin:24px 0 8px}.sub{color:#6B6461;font-size:13px;margin-bottom:16px}' +
    'table{width:100%;border-collapse:collapse;font-size:12.5px}th,td{text-align:left;padding:6px 6px;border-bottom:1px solid #E4DED9}th{font-size:11px;color:#6B6461;text-transform:uppercase;letter-spacing:.03em}' +
    'td.n,th.n{text-align:right}.tiles{display:flex;flex-wrap:wrap;gap:8px}.tile{border:1px solid #E4DED9;border-radius:8px;padding:8px 12px;min-width:96px}.tile b{display:block;font-size:18px}.tile span{font-size:11px;color:#6B6461}' +
    '.no-print{margin-top:20px;display:flex;gap:10px}@media print{.no-print{display:none !important}}';
  function tile(r, v) { return '<div class="tile"><span>' + esc(r) + '</span><b>' + esc(v) + '</b></div>'; }
  function rodapeBotoes() {
    return '<div class="no-print"><button onclick="window.print()" style="padding:10px 16px;font-weight:700;cursor:pointer">Salvar como PDF / Imprimir</button>' +
      '<button onclick="window.close()" style="padding:10px 16px;font-weight:700;cursor:pointer;background:transparent;border:1px solid #14121055">← Voltar ao app</button></div>';
  }
  function htmlAluno(f, alunoId, academia) {
    const l = f.porAluno.find((x) => x.id === alunoId);
    if (!l) return "";
    const linhas = l.aulas.map(({ aula: a, presenca: p }) =>
      '<tr><td>' + dataBR(a.data) + ' ' + diaSemanaCurto(a.data) + '</td><td>' + esc(a.horaInicio || "") + '</td><td>' + esc(a.nome) +
      (a.tipo === "reposicao" ? ' <i>(reposição)</i>' : '') + '</td><td style="color:' + (COR[p] || "#141210") + ';font-weight:700">' + SIMBOLO[p] + ' ' + ROTULO_PRESENCA[p] +
      '</td><td>' + esc(a.motivo || "") + '</td></tr>').join("");
    const perdidas = l.perdidas.filter((x) => x.sugerida && !x.temCredito);
    const faltas = l.perdidas.filter((x) => !x.sugerida && !x.temCredito);
    return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Aulas de ' + esc(l.nome) + ' · ' + esc(f.rotulo || nomeDoMes(f.mes)) + '</title><style>' + estiloBase + '</style></head><body>' +
      (academia ? '<div class="sub" style="margin-bottom:4px">' + esc(academia) + '</div>' : '') +
      '<h1>' + esc(l.nome) + '</h1><div class="sub">Aulas · ' + esc(f.rotulo || nomeDoMes(f.mes)) + '</div>' +
      '<div class="tiles">' + tile("Presenças", l.presencas) + tile("Faltas", l.faltas) + tile("Canceladas", l.canceladas) + tile("Reposições feitas", l.reposicoesFeitas) + tile("A remarcar", l.aRemarcar) + '</div>' +
      '<h2>Aula a aula</h2><table><thead><tr><th>Data</th><th>Hora</th><th>Aula</th><th>Situação</th><th>Motivo</th></tr></thead><tbody>' + (linhas || '<tr><td colspan="5">Nenhuma aula no período.</td></tr>') + '</tbody></table>' +
      (perdidas.length ? '<h2>Aulas a remarcar</h2><ul>' + perdidas.map((x) => '<li>' + dataBR(x.aula.data) + ' · ' + esc(x.aula.nome) + ' · ' + (x.presenca === "falta" ? "falta" : "cancelada" + (x.aula.motivo ? " (" + esc(x.aula.motivo) + ")" : "")) + '</li>').join("") + '</ul>' : '') +
      (faltas.length ? '<h2>Faltas sem reposição</h2><ul>' + faltas.map((x) => '<li>' + dataBR(x.aula.data) + ' · ' + esc(x.aula.nome) + (x.aula.motivo ? ' · ' + esc(x.aula.motivo) : '') + '</li>').join("") + '</ul>' : '') +
      (l.creditos.disponiveis + l.creditos.aguardando ? '<p class="sub">Créditos de reposição em aberto: ' + (l.creditos.disponiveis + l.creditos.aguardando) + '.</p>' : '') +
      rodapeBotoes() + '</body></html>';
  }
  const SITUACAO_REPO = { dada: "Dada", marcada: "Marcada", semRegistro: "Passou sem registro", cancelada: "Cancelada (a aula volta a ficar a repor)", faltou: "Aluno faltou na reposição" };
  function htmlReposicoes(repo) {
    if (!repo) return "";
    const ar = repo.aRepor.map((p) => '<tr><td>' + dataBR(p.data) + ' ' + diaSemanaCurto(p.data) + (p.hora ? ' ' + esc(p.hora) : '') + '</td><td>' + esc(p.entNome) + (p.entTipo === "turma" ? ' <i>(turma)</i>' : '') + '</td><td>' + esc(p.rotulo) + (p.motivo ? ' (' + esc(p.motivo) + ')' : '') + '</td></tr>').join("");
    const rs = repo.lista.map((r) => '<tr><td>' + dataBR(r.data) + ' ' + diaSemanaCurto(r.data) + ' ' + esc(r.hora || "") + '</td><td>' + esc(r.nome) + (r.origemTipo === "turma" ? ' <i>(turma)</i>' : '') + '</td><td>' + esc(r.repoeTexto || "—") + '</td><td>' + esc(SITUACAO_REPO[r.situacao] || r.situacao) + '</td></tr>').join("");
    return '<h2>Aulas a repor</h2>' + (repo.totais.aReporAntes ? '<p class="sub">Além destas, ' + repo.totais.aReporAntes + ' de antes deste período ainda a repor.</p>' : '') +
      '<table><thead><tr><th>Aula perdida</th><th>Aluno ou turma</th><th>O que houve</th></tr></thead><tbody>' + (ar || '<tr><td colspan="3">Nenhuma aula a repor neste período.</td></tr>') + '</tbody></table>' +
      '<h2>Reposições</h2><table><thead><tr><th>Reposição</th><th>Aluno ou turma</th><th>Repõe</th><th>Situação</th></tr></thead><tbody>' + (rs || '<tr><td colspan="4">Nenhuma reposição neste período.</td></tr>') + '</tbody></table>';
  }
  function htmlGeral(f, academia) {
    const t = f.totais;
    const motivos = Object.keys(f.motivos).map((m) => '<li>' + esc(m) + ': ' + f.motivos[m] + '</li>').join("");
    const profs = f.porProfessor.map((p) => '<tr><td>' + esc(p.nome) + '</td><td class="n">' + p.dadas + '</td><td class="n">' + (p.minutos / 60).toFixed(1).replace(".", ",") + 'h</td><td class="n">' + p.individuais + '</td><td class="n">' + p.turma + '</td><td class="n">' + p.reposicoes + '</td><td class="n">' + p.substituicoes + '</td><td class="n">' + p.comFaltaDoAluno + '</td><td class="n">' + p.canceladas + '</td></tr>').join("");
    const alunosH = f.porAluno.map((l) => '<tr><td>' + esc(l.nome) + '</td><td class="n">' + l.presencas + '</td><td class="n">' + l.faltas + '</td><td class="n">' + l.canceladas + '</td><td class="n">' + l.reposicoesFeitas + '</td><td class="n">' + l.pendentes + '</td><td class="n">' + l.aRemarcar + '</td></tr>').join("");
    return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Relatório de aulas · ' + esc((f.rotulo || nomeDoMes(f.mes))) + '</title><style>' + estiloBase + '</style></head><body>' +
      (academia ? '<div class="sub" style="margin-bottom:4px">' + esc(academia) + '</div>' : '') +
      '<h1>Relatório de aulas</h1><div class="sub">' + esc(f.rotulo || nomeDoMes(f.mes)) + (f.inicio ? ' · ' + dataBR(f.inicio) + ' a ' + dataBR(f.fim) : '') + '</div>' +
      '<div class="tiles">' + tile("Aulas", t.aulas) + tile("Realizadas", t.realizadas) + tile("Canceladas", t.canceladas) + tile("Faltas de alunos", t.faltasAlunos) + tile("Reposições feitas", t.reposicoes) + tile("A remarcar", t.aRemarcar) + tile("Sem registro", t.pendentes) + '</div>' +
      (motivos ? '<h2>Cancelamentos por motivo</h2><ul>' + motivos + '</ul>' : '') +
      htmlReposicoes(f.repo) +
      '<h2>Professores</h2><table><thead><tr><th>Professor</th><th class="n">Dadas</th><th class="n">Horas</th><th class="n">Indiv.</th><th class="n">Turma</th><th class="n">Repos.</th><th class="n">Substit.</th><th class="n">Aluno faltou</th><th class="n">Cancel.</th></tr></thead><tbody>' + (profs || '<tr><td colspan="9">Nenhuma aula.</td></tr>') + '</tbody></table>' +
      '<h2>Alunos</h2><table><thead><tr><th>Aluno</th><th class="n">Presenças</th><th class="n">Faltas</th><th class="n">Cancel.</th><th class="n">Repos.</th><th class="n">Sem reg.</th><th class="n">A remarcar</th></tr></thead><tbody>' + (alunosH || '<tr><td colspan="7">Nenhum aluno.</td></tr>') + '</tbody></table>' +
      rodapeBotoes() + '</body></html>';
  }

  const api = {
    TIPOS_AULA, ROTULO, MOTIVOS, MOTIVO_IGNORAR, COR, SIMBOLO, ROTULO_PRESENCA,
    periodoDoMes, nomeDoMes, somarMes, criadoEmISO, indiceRegistros, chaveDaOcorrencia, aulasParaRegistro, aulaSugeridaParaRegistro, fecharPeloRegistro, JANELA_REGISTRO_ATRASADO, membrosDaAula, statusDaAula,
    presencaNaAula, aulasDoPeriodo, fechamento, csvAlunos, csvProfessores, csvAulas, csvTurmas, SITUACAO_PERDIDA, htmlAluno, htmlGeral, dataBR, diaSemanaCurto,
    MARCOS_ZERO, marcoDe, marcoVigente, hojeSP, definirMarco, marco, aplicarMarcoZero,
    aulasPagas, inicioDasAulasPagas, contasDoAluno, aulaDaConta, saldosDeAulas, saldoDeAulas, textoSaldo,
    MINUTOS_REPOSICAO, valeAulasDe, horasDeAulas, numAulas, textoAulas, limparAulasARepor, aulasAntesDoAluno,
    JANELA_DIAS, SITUACAO_REPO, periodo, navegarPeriodo, somaDias, pendentesDeReposicao, todasPendentes, contagemPendentes, textoPerdida, textoRepoe, reposicoesDoPeriodo,
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else raiz.QLAulasMes = api;
})(typeof window !== "undefined" ? window : this);
