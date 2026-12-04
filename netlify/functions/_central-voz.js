/* Central › Falar com a Central (4/12/2026, pedido do Richard: "O que preciso na vdd é que na central eu consiga controlar minhas
   atividades por voz"; "Pode fazer com os preços"). Regras puras, sem Firebase.

   O Richard fala (ou digita) um pedido. A IA (a mesma dos agentes, dentro do mesmo teto do mês) devolve um JSON com:
     · resposta: o que responder (perguntas: "o que eu tenho hoje?"), curto, para ser lido em voz alta;
     · duvida: uma pergunta de volta quando não deu para saber de quem/de qual item ele falou;
     · acoes: as mudanças que ele pediu, uma por mudança, sempre apontando para os ids que vieram nos dados.
   Nada é gravado aqui: o servidor confere cada ação contra os dados de verdade (validar), escreve o resumo de cada uma (a tela
   mostra este texto, não o da IA) e só grava o que o Richard confirmar (central.js, ação vozConfirmar).

   O que dá para fazer: tarefas e compromissos da agenda dele e notas (central/dono), tarefas do administrativo
   (central/tarefasAdm), blocos da Rotina do Head Trainer (central/rotina), rascunhos dos agentes (aprovar/descartar) e, no
   Team Yoda, os preços: pagamento de cada professor, mensalidade das turmas, plano de cada aluno por modalidade e vencimento,
   forma e quem paga (financeiro/team-yoda). Nada cobra, nada manda mensagem para aluno, família ou professor, nada apaga aluno. */
const AV = require("./_central-avisos");

const NEGOCIOS = ["team-yoda", "39-ranch", "quadralab", "alvor", "geral"];
const ROT_NEGOCIO = { "team-yoda": "Team Yoda", "39-ranch": "39 Ranch", quadralab: "QuadraLab", alvor: "Alvor", geral: "Geral" };
const FORMAS_PROF = { aula: "por aula", hora: "por hora", fixo: "fixo", fixoExtra: "fixo + horas extras", pct: "percentual" };
const FORMAS_PAG = { pix: "Pix", cartao: "Cartão", boleto: "Boleto", dinheiro: "Dinheiro", letsplay: "Let's Play", outro: "Outro" };
const DIAS_CURTOS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const DIAS_LONGOS = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];

const TIPOS = {
  tarefa_criar: "Nova tarefa", tarefa_concluir: "Concluir tarefa", tarefa_reabrir: "Reabrir tarefa", tarefa_prazo: "Mudar tarefa", tarefa_apagar: "Apagar tarefa",
  compromisso_criar: "Novo compromisso", compromisso_mudar: "Mudar compromisso", compromisso_apagar: "Apagar compromisso",
  nota_criar: "Nota",
  adm_criar: "Tarefa para o administrativo", adm_comentar: "Comentário para o administrativo", adm_mudar: "Mudar tarefa do administrativo",
  rotina_feito: "Rotina", rotina_desfazer: "Rotina",
  agente_aprovar: "Aprovar rascunho", agente_descartar: "Descartar rascunho",
  prof_pagamento: "Pagamento do professor", turma_preco: "Mensalidade da turma", aluno_plano: "Plano do aluno", aluno_cobranca: "Cobrança do aluno",
};
const GRUPO = (t) => (/^(tarefa|compromisso|nota)_/.test(t) ? "dono" : /^adm_/.test(t) ? "adm" : /^rotina_/.test(t) ? "rotina" : /^agente_/.test(t) ? "agente" : "precos");
const MAX_ACOES = 25;

/* ── esquema da resposta (structured outputs): um objeto de ação plano, todos os campos presentes; "" e null = não se aplica ── */
const S = { type: "string" }, N = { anyOf: [{ type: "number" }, { type: "null" }] }, E = (l) => ({ type: "string", enum: l });
const CAMPOS_ACAO = {
  tipo: E(Object.keys(TIPOS)), ref: S, titulo: S, data: S, hora: S, prioridade: E(["", "alta", "media", "baixa"]), negocio: E([""].concat(NEGOCIOS)), texto: S,
  decisao: { type: "boolean" }, forma: E([""].concat(Object.keys(FORMAS_PROF))), porAulaIndividual: N, porAulaTurma: N, porHoraIndividual: N, porHoraTurma: N,
  fixo: N, horasDoFixo: N, percentual: N, porHoraAuxiliar: N, valor: N, modalidade: E(["", "individual", "turma"]), turma: S, aulasMes: N, desde: S,
  vencimento: N, formaPagamento: E([""].concat(Object.keys(FORMAS_PAG))), pagador: S,
};
const SCHEMA = {
  type: "object", additionalProperties: false, required: ["resposta", "duvida", "acoes"],
  properties: { resposta: S, duvida: S, acoes: { type: "array", items: { type: "object", additionalProperties: false, required: Object.keys(CAMPOS_ACAO), properties: CAMPOS_ACAO } } },
};

const SISTEMA = "Você é o assistente de voz da Central do Richard Tsukada, dono do Team Yoda (academia de tênis), do 39 Ranch, do QuadraLab e da Alvor. "
  + "Ele fala com você pelo celular; o texto vem do reconhecimento de voz e pode ter erros (nomes trocados, números por extenso, sem pontuação): entenda pelo sentido. "
  + "Você NÃO grava nada: devolve um JSON e ele confirma cada mudança antes de gravar. Por isso, na resposta, diga o que VAI ser feito, nunca que já fez. "
  + "Use só os dados que vierem; não invente números, nomes, ids nem itens. Responda em português do Brasil, direto, como quem fala.";

const PEDIDO = "Interprete o pedido do Richard com os dados abaixo e responda SÓ com o JSON do formato pedido.\n"
  + "- resposta: se ele perguntou algo, responda com os dados, em até 3 frases curtas, para ser lido em voz alta (sem listas longas, sem markdown). Se ele só pediu mudanças, uma frase dizendo o que vai ser feito.\n"
  + "- duvida: se não der para saber de qual item ou pessoa ele fala (nenhum ou mais de um parecido), escreva a pergunta e NÃO crie a ação; senão, \"\".\n"
  + "- acoes: uma por mudança. Em todas, preencha todos os campos: os que não se aplicam ficam \"\", null ou false. ref é SEMPRE um id que veio nos dados (nunca um nome).\n"
  + "  tarefa_criar (titulo, data = prazo ou \"\", prioridade, negocio) · tarefa_concluir / tarefa_reabrir / tarefa_apagar (ref) · tarefa_prazo (ref, data = novo prazo ou \"\" para manter, prioridade se mudar)\n"
  + "  compromisso_criar (titulo, data obrigatória, hora, negocio, texto = local) · compromisso_mudar (ref, data e/ou hora novas, titulo se mudar) · compromisso_apagar (ref)\n"
  + "  nota_criar (texto, negocio, decisao = true quando é uma decisão tomada)\n"
  + "  adm_criar: tarefa para o administrativo (titulo, texto = detalhe, data = prazo, prioridade alta ou \"\") · adm_comentar (ref, texto) · adm_mudar (ref, data = novo prazo ou \"\" para manter, prioridade alta ou normal se mudar)\n"
  + "  rotina_feito / rotina_desfazer (ref = id do bloco da semana)\n"
  + "  agente_aprovar / agente_descartar (ref = id do rascunho)\n"
  + "  prof_pagamento (ref = chave do professor; forma se mudar; preencha só os valores que ele disse: porAulaIndividual, porAulaTurma, porHoraIndividual, porHoraTurma, fixo, horasDoFixo, percentual, porHoraAuxiliar)\n"
  + "  turma_preco (ref = id da turma, valor = mensalidade)\n"
  + "  aluno_plano (ref = id do aluno, modalidade individual ou turma, turma = id da turma quando é turma/dupla/grupo, valor = quanto paga por mês nessa modalidade, aulasMes = quantas aulas o mês cobre, 0 = todas as aulas do mês, null = não mudar; desde = AAAA-MM quando ele disser a partir de quando)\n"
  + "  aluno_cobranca (ref = id do aluno, vencimento = dia do mês, formaPagamento, pagador = quem paga)\n"
  + "- Datas em AAAA-MM-DD e horas em HH:MM; amanhã, quinta, semana que vem contam a partir de hoje. Valores em reais como número (duzentos e cinquenta = 250).\n"
  + "- Se ele pedir algo que nenhuma ação faz (mandar mensagem a alguém, cobrar, apagar aluno, mexer no 39 Ranch), não crie ação e explique na resposta o que dá para fazer.";

/* ── dados para a IA ── */
const br = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(String(d || "")) ? d.slice(8, 10) + "/" + d.slice(5, 7) : "");
const dow = (d) => new Date(d + "T12:00:00Z").getUTCDay();
const lin = (v, n) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, n);
const real = (v) => "R$ " + (Math.round(Number(v || 0) * 100) / 100).toFixed(2).replace(".", ",").replace(",00", "");
const DATA = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, HORA = /^([01]\d|2[0-3]):[0-5]\d$/, MES = /^\d{4}-(0[1-9]|1[0-2])$/;
const num = (v) => (v === null || v === undefined || v === "" || !isFinite(Number(v)) || Number(v) < 0 ? null : Math.round(Number(v) * 100) / 100);

/* os alunos (centenas de nomes) só vão quando o pedido parece ser de preço, plano ou cobrança: economiza o teto */
function precisaAlunos(texto) { return /(r\$|reais|pag|mensalidad|plano|valor|pre[cç]o|desconto|venc|cobr|alun|aula individual|individual|turma|dupla|grupo|quanto)/i.test(String(texto || "")); }

function contexto(f, texto) {
  const hoje = f.hoje, ate = AV.somaDias(hoje, 60), desde = AV.somaDias(hoje, -7), d = f.dono || {};
  const agenda = (d.agenda || []).filter((x) => x && x.data && ((x.data >= desde && x.data <= ate) || (x.semanal && x.data <= ate)))
    .sort((a, b) => (a.data + a.inicio).localeCompare(b.data + b.inicio)).slice(0, 120)
    .map((x) => ({ id: x.id, titulo: x.titulo, data: x.data, dia: DIAS_CURTOS[dow(x.data)], inicio: x.inicio || "", negocio: x.negocio, ...(x.semanal ? { semanal: true } : {}), ...(x.local ? { local: x.local } : {}) }));
  const abertas = (d.tarefas || []).filter((t) => t && !t.feita).slice(0, 150).map((t) => ({ id: t.id, titulo: t.titulo, prazo: t.prazo || "", prioridade: t.prioridade, negocio: t.negocio }));
  const feitas = (d.tarefas || []).filter((t) => t && t.feita && t.feitaEm && t.feitaEm >= AV.somaDias(hoje, -14)).slice(0, 30).map((t) => ({ id: t.id, titulo: t.titulo, feitaEm: t.feitaEm }));
  const out = {
    hoje, diaDaSemana: DIAS_LONGOS[dow(hoje)], agora: f.hhmm || "",
    agenda, tarefasAbertas: abertas, tarefasFeitasRecentes: feitas,
    notasRecentes: (d.notas || []).slice(-8).map((n) => ({ data: n.data, texto: lin(n.texto, 200), decisao: !!n.decisao })),
    tarefasDoAdministrativo: (f.tarefasAdm || []).filter((t) => t && (t.status !== "concluida" || String(t.concluidaEm || "").slice(0, 10) >= AV.somaDias(hoje, -14))).slice(0, 80)
      .map((t) => ({ id: t.id, titulo: t.titulo, status: t.status, prazo: t.prazo || "", prioridade: t.prioridade, ...(t.concluidaEm ? { concluidaEm: String(t.concluidaEm).slice(0, 10) } : {}) })),
    rotinaDaSemana: f.rotina ? { modo: f.rotina.modo, blocos: (f.rotina.blocos || []).map((b) => ({ id: b.id, titulo: b.titulo, data: b.data, dia: DIAS_CURTOS[dow(b.data)], inicio: b.inicio, minutos: b.duracaoMin, feito: !!b.feito, ...(b.professor ? { professor: b.professor } : {}) })) } : null,
    rascunhosDosAgentes: (f.rascunhos || []).slice(0, 15),
    teamYoda: f.numeros || null,
  };
  if (f.precos) {
    const turmas = f.precos.turmas || [];
    out.precosTeamYoda = {
      professores: (f.precos.professores || []).map((p) => ({ chave: p.chave, nome: p.nome, pagamentoAtual: textoProf(p.cfg) })),
      turmas: turmas.map((t) => ({ id: t.id, nome: t.nome, ...(t.dupla ? { dupla: true } : {}), mensalidade: t.preco || null, alunos: (t.membros || []).length })),
      ...(precisaAlunos(texto) ? { alunos: (f.precos.alunos || []).map((a) => ({ id: a.id, nome: a.nome, ...(a.turmas.length ? { turmas: a.turmas } : {}),
        ...(a.planos.length ? { planos: a.planos.map((p) => ({ modalidade: p.tipo, ...(p.turmaId ? { turma: p.turmaId } : {}), valor: p.valor, aulasMes: p.aulasMes || "todas" })) } : {}),
        ...(a.cobranca ? { cobranca: a.cobranca } : {}) })) } : { alunos: "não carregados: o pedido não parece ser de aluno; se for, peça na dúvida para ele repetir dizendo que é do plano do aluno" }),
    };
  }
  return out;
}
function mensagem(texto, ctx) { return PEDIDO + "\n\nPedido do Richard (falado):\n" + lin(texto, 2000) + "\n\nDados (JSON):\n" + JSON.stringify(ctx); }

/* lê o JSON da IA (tolerante: sem a IA estruturada, pega do primeiro { ao último }) */
function lerResposta(texto) {
  let o = null; const s = String(texto || ""), i = s.indexOf("{"), j = s.lastIndexOf("}");
  if (i >= 0 && j > i) { try { o = JSON.parse(s.slice(i, j + 1)); } catch (e) { o = null; } }
  if (!o || typeof o !== "object") return null;
  return { resposta: lin(o.resposta, 1200), duvida: lin(o.duvida, 400), acoes: (Array.isArray(o.acoes) ? o.acoes : []).slice(0, MAX_ACOES).filter((a) => a && typeof a === "object") };
}
/* sem IA (sem chave, teto do mês, falha): o pedido vira uma tarefa, que ele pode desmarcar */
function semIA(texto, motivo) {
  const t = lin(texto, 140);
  return { resposta: (motivo ? motivo + " " : "") + "Sem a IA, guardo o pedido como uma tarefa sua.", duvida: "",
    acoes: t.length >= 3 ? [{ tipo: "tarefa_criar", titulo: t, data: "", prioridade: "", negocio: "geral" }] : [] };
}

/* ── conferência: cada ação contra os dados de verdade; o resumo é escrito aqui ── */
function quando(data, hora) { return data ? DIAS_CURTOS[dow(data)] + " " + br(data) + (hora ? " às " + hora : "") : hora ? "às " + hora : "sem data"; }
function textoProf(c) {
  if (!c) return "sem valor";
  const p = [FORMAS_PROF[c.forma] || "por aula"];
  if (c.forma === "aula") { if (c.individual) p.push("individual " + real(c.individual)); if (c.turma) p.push("turma " + real(c.turma)); }
  if (c.forma === "hora" || c.forma === "fixoExtra") { if (c.horaIndividual) p.push("individual " + real(c.horaIndividual) + "/h"); if (c.horaTurma) p.push("turma " + real(c.horaTurma) + "/h"); }
  if (c.forma === "fixo" || c.forma === "fixoExtra") p.push("fixo " + real(c.fixo) + (c.forma === "fixoExtra" && c.fixoHoras ? " cobre " + c.fixoHoras + " h" : ""));
  if (c.forma === "pct") p.push(Number(c.pct || 0) + "%");
  if (c.auxiliarHora) p.push("auxiliar " + real(c.auxiliarHora) + "/h");
  return p.join(" · ");
}
/* o pagamento novo do professor: a forma e os valores que ele disse, o resto como estava */
function novoPagamento(antes, a) {
  const c = { forma: "aula", individual: 0, turma: 0, horaIndividual: 0, horaTurma: 0, fixo: 0, fixoHoras: 0, pct: 0, auxiliarHora: 0, ...(antes || {}) };
  if (a.forma && FORMAS_PROF[a.forma]) c.forma = a.forma;
  [["porAulaIndividual", "individual"], ["porAulaTurma", "turma"], ["porHoraIndividual", "horaIndividual"], ["porHoraTurma", "horaTurma"], ["fixo", "fixo"],
    ["horasDoFixo", "fixoHoras"], ["percentual", "pct"], ["porHoraAuxiliar", "auxiliarHora"]].forEach(([de, para]) => { const v = num(a[de]); if (v != null) c[para] = para === "pct" ? Math.min(100, v) : para === "fixoHoras" ? Math.min(744, v) : v; });
  /* sem forma dita: se ele só falou de valores por hora (ou só do fixo), a forma acompanha */
  if (!a.forma) {
    const hora = num(a.porHoraIndividual) != null || num(a.porHoraTurma) != null, aula = num(a.porAulaIndividual) != null || num(a.porAulaTurma) != null;
    if (hora && !aula && c.forma === "aula") c.forma = num(a.fixo) != null || c.fixo ? "fixoExtra" : "hora";
    if (!hora && !aula && num(a.fixo) != null && c.forma === "aula") c.forma = "fixo";
  }
  return c;
}
function textoPlano(p, turmas) {
  if (!p) return "";
  const t = p.tipo === "turma" ? (turmas || []).find((x) => x.id === p.turmaId) : null;
  return (p.tipo === "individual" ? "Aulas individuais" : (t && t.dupla ? "Dupla · " : "Grupo · ") + (t ? t.nome : "turma")) + ": " + real(p.valor) + " por mês"
    + (p.aulasMes ? " · " + p.aulasMes + " aulas no mês" : " · todas as aulas do mês") + (p.desde ? " · a partir de " + p.desde.slice(5) + "/" + p.desde.slice(0, 4) : "");
}
/* o plano da modalidade depois da mudança (aluno_plano); null = não dá (sem valor para um plano novo) */
function planoNovo(planosAtuais, a) {
  const atual = (planosAtuais || []).find((p) => (a.modalidade === "individual" ? p.tipo === "individual" : p.tipo === "turma" && p.turmaId === a.turma));
  const valor = num(a.valor) != null ? num(a.valor) : atual ? atual.valor : null;
  if (valor == null) return null;
  const n = num(a.aulasMes);
  const aulasMes = n == null ? (atual && atual.aulasMes) || 0 : Math.round(n);
  const id = atual ? atual.id : a.modalidade === "individual" ? "ind" : "t-" + a.turma;
  return { id, tipo: a.modalidade, ...(a.modalidade === "turma" ? { turmaId: a.turma } : {}), valor, ...(aulasMes >= 1 && aulasMes <= 31 ? { aulasMes } : {}),
    ...(MES.test(String(a.desde || "")) ? { desde: a.desde } : atual && atual.desde ? { desde: atual.desde } : {}), ...(atual && atual.obs ? { obs: atual.obs } : {}) };
}
function planosComAcao(planosAtuais, a) {
  const p = planoNovo(planosAtuais, a); if (!p) return null;
  const igual = (x) => (p.tipo === "individual" ? x.tipo === "individual" : x.tipo === "turma" && x.turmaId === p.turmaId);
  const l = (planosAtuais || []).map((x) => (igual(x) ? p : x));
  if (!l.some(igual)) l.push(p);
  return l;
}

function validar(acoesIA, f) {
  const ok = [], ignoradas = [], d = f.dono || { agenda: [], tarefas: [] }, pr = f.precos || { professores: [], turmas: [], alunos: [] };
  const achar = (l, id) => (l || []).find((x) => x && x.id === id);
  (acoesIA || []).slice(0, MAX_ACOES).forEach((x, i) => {
    const tipo = String(x.tipo || ""); if (!TIPOS[tipo]) { ignoradas.push("Pedido que não sei fazer."); return; }
    const ref = lin(x.ref, 120), data = DATA.test(String(x.data || "")) ? x.data : "", hora = HORA.test(String(x.hora || "")) ? x.hora : "";
    const pri = ["alta", "media", "baixa"].indexOf(x.prioridade) >= 0 ? x.prioridade : "", neg = NEGOCIOS.indexOf(x.negocio) >= 0 ? x.negocio : "";
    const a = { id: "a" + (i + 1), tipo, grupo: GRUPO(tipo), ref }, falha = (m) => ignoradas.push(m);
    if (tipo === "tarefa_criar") {
      const t = lin(x.titulo, 160); if (t.length < 3) return falha("Tarefa sem título.");
      Object.assign(a, { titulo: t, data, prioridade: pri || "media", negocio: neg || "geral" });
      a.resumo = "Nova tarefa: " + t + (data ? " · até " + quando(data) : "") + (pri === "alta" ? " · prioridade alta" : "") + (neg && neg !== "geral" ? " · " + ROT_NEGOCIO[neg] : "");
    } else if (/^tarefa_/.test(tipo)) {
      const t = achar(d.tarefas, ref); if (!t) return falha("Não achei a tarefa que você citou.");
      a.titulo = t.titulo;
      if (tipo === "tarefa_concluir") { if (t.feita) return falha("“" + t.titulo + "” já está concluída."); a.resumo = "Concluir: " + t.titulo; }
      if (tipo === "tarefa_reabrir") { if (!t.feita) return falha("“" + t.titulo + "” já está aberta."); a.resumo = "Reabrir: " + t.titulo; }
      if (tipo === "tarefa_apagar") a.resumo = "Apagar a tarefa: " + t.titulo;
      if (tipo === "tarefa_prazo") {
        const nd = data || t.prazo || "";
        Object.assign(a, { data: nd, prioridade: pri });
        if (nd === (t.prazo || "") && (!pri || pri === t.prioridade)) return falha("“" + t.titulo + "” já está assim.");
        a.resumo = "“" + t.titulo + "”: " + [nd !== (t.prazo || "") ? "prazo " + (t.prazo ? br(t.prazo) : "sem prazo") + " → " + quando(nd) : "", pri && pri !== t.prioridade ? "prioridade " + pri : ""].filter(Boolean).join(" · ");
      }
    } else if (tipo === "compromisso_criar") {
      const t = lin(x.titulo, 120); if (t.length < 2 || !data) return falha("Compromisso sem " + (data ? "título." : "data."));
      Object.assign(a, { titulo: t, data, hora, negocio: neg || "geral", local: lin(x.texto, 120) });
      a.resumo = "Compromisso: " + t + " · " + quando(data, hora) + (a.local ? " · " + a.local : "") + (neg && neg !== "geral" ? " · " + ROT_NEGOCIO[neg] : "");
    } else if (/^compromisso_/.test(tipo)) {
      const c = achar(d.agenda, ref); if (!c) return falha("Não achei o compromisso que você citou.");
      a.titulo = c.titulo;
      if (tipo === "compromisso_apagar") a.resumo = "Apagar o compromisso: " + c.titulo + " (" + quando(c.data, c.inicio) + ")" + (c.semanal ? " · é semanal: sai de todas as semanas" : "");
      else {
        const novoT = lin(x.titulo, 120), nd = data || c.data, nh = hora || c.inicio;
        if (nd === c.data && nh === (c.inicio || "") && (!novoT || novoT === c.titulo)) return falha("“" + c.titulo + "” já está assim.");
        Object.assign(a, { data: nd, hora: nh, novoTitulo: novoT && novoT !== c.titulo ? novoT : "" });
        a.resumo = "“" + c.titulo + "”: " + quando(c.data, c.inicio) + " → " + quando(nd, nh) + (a.novoTitulo ? " · passa a se chamar “" + a.novoTitulo + "”" : "");
      }
    } else if (tipo === "nota_criar") {
      const t = lin(x.texto, 2000); if (t.length < 3) return falha("Nota sem texto.");
      Object.assign(a, { texto: t, negocio: neg || "geral", decisao: x.decisao === true });
      a.resumo = (a.decisao ? "Decisão: " : "Nota: ") + t + (neg && neg !== "geral" ? " · " + ROT_NEGOCIO[neg] : "");
    } else if (tipo === "adm_criar") {
      const t = lin(x.titulo, 140); if (t.length < 3) return falha("Tarefa do administrativo sem título.");
      Object.assign(a, { titulo: t, detalhe: lin(x.texto, 1000), data, prioridade: pri === "alta" ? "alta" : "normal" });
      a.resumo = "Para o administrativo: " + t + (data ? " · até " + quando(data) : "") + (pri === "alta" ? " · alta prioridade" : "") + (a.detalhe ? " · " + a.detalhe : "") + " (ele recebe o aviso)";
    } else if (/^adm_/.test(tipo)) {
      const t = achar(f.tarefasAdm, ref); if (!t) return falha("Não achei a tarefa do administrativo que você citou.");
      a.titulo = t.titulo;
      if (tipo === "adm_comentar") { const c = lin(x.texto, 500); if (c.length < 2) return falha("Comentário sem texto."); a.texto = c; a.resumo = "Comentário em “" + t.titulo + "”: " + c; }
      else {
        const nd = data || t.prazo || "";
        Object.assign(a, { data: nd, prioridade: pri === "alta" ? "alta" : pri ? "normal" : "" });
        if (nd === (t.prazo || "") && (!a.prioridade || a.prioridade === t.prioridade)) return falha("“" + t.titulo + "” já está assim.");
        a.resumo = "Tarefa do adm. “" + t.titulo + "”: " + [nd !== (t.prazo || "") ? "prazo " + quando(nd) : "", a.prioridade && a.prioridade !== t.prioridade ? "prioridade " + a.prioridade : ""].filter(Boolean).join(" · ");
      }
    } else if (/^rotina_/.test(tipo)) {
      const b = f.rotina && (f.rotina.blocos || []).find((y) => y.id === ref); if (!b) return falha("Não achei esse bloco na Rotina desta semana.");
      if (tipo === "rotina_feito" && b.feito) return falha("“" + b.titulo + "” já está feito.");
      if (tipo === "rotina_desfazer" && !b.feito) return falha("“" + b.titulo + "” não estava marcado.");
      Object.assign(a, { semana: f.rotina.semana, titulo: b.titulo });
      a.resumo = (tipo === "rotina_feito" ? "Marcar como feito: " : "Desmarcar: ") + b.titulo + (b.professor ? " (" + b.professor + ")" : "") + " · " + quando(b.data, b.inicio);
    } else if (/^agente_/.test(tipo)) {
      const r = (f.rascunhos || []).find((y) => y.id === ref); if (!r) return falha("Não achei esse rascunho entre os novos.");
      a.titulo = r.agente;
      a.resumo = (tipo === "agente_aprovar" ? "Aprovar" : "Descartar") + " o rascunho “" + r.agente + "”" + (r.periodo ? " (" + (br(r.periodo) || r.periodo) + ")" : "") + (tipo === "agente_aprovar" && r.caixaEntrada ? " · as tarefas e compromissos dele entram na sua agenda" : "");
    } else if (tipo === "prof_pagamento") {
      const p = (pr.professores || []).find((y) => y.chave === ref); if (!p) return falha("Não achei esse professor no Financeiro do Team Yoda.");
      const depois = novoPagamento(p.cfg, x);
      if (JSON.stringify(depois) === JSON.stringify({ forma: "aula", individual: 0, turma: 0, horaIndividual: 0, horaTurma: 0, fixo: 0, fixoHoras: 0, pct: 0, auxiliarHora: 0, ...(p.cfg || {}) })) return falha(p.nome + ": nada mudou no pagamento.");
      Object.assign(a, { titulo: p.nome, pagamento: depois });
      a.resumo = p.nome + ": " + textoProf(depois) + (p.cfg ? " (antes: " + textoProf(p.cfg) + ")" : "");
    } else if (tipo === "turma_preco") {
      const t = (pr.turmas || []).find((y) => y.id === ref), v = num(x.valor); if (!t) return falha("Não achei essa turma no Team Yoda."); if (!v) return falha("Faltou o valor da mensalidade de " + t.nome + ".");
      Object.assign(a, { titulo: t.nome, valor: v });
      a.resumo = (t.dupla ? "Dupla " : "Turma ") + t.nome + ": mensalidade " + real(v) + (t.preco ? " (antes " + real(t.preco) + ")" : "") + " · vale para quem não tem plano próprio";
    } else if (tipo === "aluno_plano") {
      const al = (pr.alunos || []).find((y) => y.id === ref); if (!al) return falha("Não achei esse aluno no Team Yoda.");
      const mod = x.modalidade === "turma" ? "turma" : x.modalidade === "individual" ? "individual" : "";
      if (!mod) return falha(al.nome + ": faltou dizer se é aula individual ou de turma.");
      const t = mod === "turma" ? (pr.turmas || []).find((y) => y.id === x.turma) : null;
      if (mod === "turma" && !t) return falha(al.nome + ": não achei a turma desse plano.");
      const b = { modalidade: mod, turma: t ? t.id : "", valor: num(x.valor), aulasMes: num(x.aulasMes), desde: MES.test(String(x.desde || "")) ? x.desde : "" };
      const atual = (al.planos || []).find((p) => (mod === "individual" ? p.tipo === "individual" : p.tipo === "turma" && p.turmaId === b.turma));
      const novo = planoNovo(al.planos || [], b); if (!novo) return falha(al.nome + ": faltou o valor do plano.");
      Object.assign(a, b, { titulo: al.nome });
      a.resumo = al.nome + " · " + textoPlano(novo, pr.turmas) + (atual ? " (antes: " + real(atual.valor) + (atual.aulasMes ? ", " + atual.aulasMes + " aulas" : "") + ")" : " · plano novo") + (t && !(t.membros || []).includes(al.id) && !(al.turmas || []).includes(t.id) ? " · ele não está nessa turma no app" : "");
    } else if (tipo === "aluno_cobranca") {
      const al = (pr.alunos || []).find((y) => y.id === ref); if (!al) return falha("Não achei esse aluno no Team Yoda.");
      const v = num(x.vencimento), venc = v && v >= 1 && v <= 31 ? Math.round(v) : null, forma = FORMAS_PAG[x.formaPagamento] ? x.formaPagamento : "", pag = lin(x.pagador, 80);
      if (!venc && !forma && !pag) return falha(al.nome + ": nada para mudar na cobrança.");
      Object.assign(a, { titulo: al.nome, vencimento: venc, formaPagamento: forma, pagador: pag });
      a.resumo = al.nome + ": " + [venc ? "vence dia " + venc : "", forma ? FORMAS_PAG[forma] : "", pag ? "quem paga: " + pag : ""].filter(Boolean).join(" · ");
    }
    ok.push(a);
  });
  return { acoes: ok, ignoradas: Array.from(new Set(ignoradas)).slice(0, 10) };
}

/* ── aplicar: agenda, tarefas e notas do Richard (central/dono); devolve o resultado de cada uma ── */
function aplicarDono(dados, acoes, hoje, sufixo) {
  const res = {};
  acoes.forEach((a, i) => {
    const t = (dados.tarefas || []).find((x) => x.id === a.ref), c = (dados.agenda || []).find((x) => x.id === a.ref), id = sufixo + i;
    if (a.tipo === "tarefa_criar") { dados.tarefas.unshift({ id: "ta" + id, titulo: a.titulo, negocio: a.negocio, prazo: a.data, prioridade: a.prioridade, feita: false, nota: "", criadaEm: hoje }); res[a.id] = "ok"; return; }
    if (a.tipo === "compromisso_criar") { dados.agenda.push({ id: "ag" + id, titulo: a.titulo, data: a.data, inicio: a.hora, fim: "", negocio: a.negocio, local: a.local || "", nota: "", semanal: false }); res[a.id] = "ok"; return; }
    if (a.tipo === "nota_criar") { dados.notas.push({ id: "no" + id, data: hoje, negocio: a.negocio, texto: a.texto, decisao: !!a.decisao }); res[a.id] = "ok"; return; }
    if (/^tarefa_/.test(a.tipo)) {
      if (!t) { res[a.id] = "A tarefa não existe mais."; return; }
      if (a.tipo === "tarefa_concluir") { t.feita = true; t.feitaEm = hoje; }
      if (a.tipo === "tarefa_reabrir") { t.feita = false; t.feitaEm = ""; }
      if (a.tipo === "tarefa_prazo") { t.prazo = a.data; if (a.prioridade) t.prioridade = a.prioridade; }
      if (a.tipo === "tarefa_apagar") dados.tarefas = dados.tarefas.filter((x) => x !== t);
      res[a.id] = "ok"; return;
    }
    if (/^compromisso_/.test(a.tipo)) {
      if (!c) { res[a.id] = "O compromisso não existe mais."; return; }
      if (a.tipo === "compromisso_apagar") dados.agenda = dados.agenda.filter((x) => x !== c);
      else { c.data = a.data; c.inicio = a.hora; if (a.novoTitulo) c.titulo = a.novoTitulo; }
      res[a.id] = "ok";
    }
  });
  return res;
}
/* ── aplicar: preços do Team Yoda na config do Financeiro (professores, turmas, cobrança); o plano do aluno vai pelo planoSalvar ── */
function aplicarConfig(config, acoes, existe) {
  const c = config, res = {};
  c.professores = c.professores || {}; c.turmas = c.turmas || {}; c.cobranca = c.cobranca || {};
  acoes.forEach((a) => {
    if (a.tipo === "prof_pagamento") { c.professores[a.ref] = a.pagamento; res[a.id] = "ok"; }
    else if (a.tipo === "turma_preco") { if (existe && !existe.turma(a.ref)) { res[a.id] = "A turma não existe mais."; return; } c.turmas[a.ref] = { preco: a.valor }; res[a.id] = "ok"; }
    else if (a.tipo === "aluno_cobranca") {
      if (existe && !existe.aluno(a.ref)) { res[a.id] = "O aluno não existe mais."; return; }
      const v = { ...(c.cobranca[a.ref] || {}) };
      if (a.vencimento) v.venc = a.vencimento; if (a.formaPagamento) v.forma = a.formaPagamento; if (a.pagador) v.pagador = a.pagador;
      c.cobranca[a.ref] = v; res[a.id] = "ok";
    }
  });
  return res;
}

/* o pedido como a tela vê */
function publico(id, x) {
  return { id, estado: x.estado, texto: x.texto || "", resposta: x.resposta || "", duvida: x.duvida || "", acoes: (x.acoes || []).map((a) => ({ id: a.id, tipo: a.tipo, grupo: a.grupo, rot: TIPOS[a.tipo], resumo: a.resumo })),
    ignoradas: x.ignoradas || [], resultados: x.resultados || null, semIA: !!x.semIA, motivoSemIA: x.motivoSemIA || "", criadoEm: x.criadoEm || "", executadoEm: x.executadoEm || "" };
}

module.exports = { TIPOS, GRUPO, SCHEMA, SISTEMA, PEDIDO, MAX_ACOES, FORMAS_PROF, FORMAS_PAG, precisaAlunos, contexto, mensagem, lerResposta, semIA, validar, novoPagamento,
  planoNovo, planosComAcao, textoPlano, textoProf, aplicarDono, aplicarConfig, publico };
