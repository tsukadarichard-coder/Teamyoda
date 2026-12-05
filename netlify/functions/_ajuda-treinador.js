/* Ajuda do treinador (5/12/2026, pedido do Richard: "o app do Teamyoda tenha uma área de ajuda para o treinador, que ele possa
   mostrar aonde estão as coisas no app e tire dúvidas... qq bug que der ela envie na central para mim"; "Pode fazer, com IA,
   chamados só para mim").
   Regras puras, sem Firebase: os guias "como fazer" (funcionam sem IA), a busca, o texto que a IA recebe, o formato da resposta
   dela e a limpeza do chamado. Usado no app (window.MTYAjuda, mty/index.html) e no servidor (cópia idêntica em
   netlify/functions/_ajuda-treinador.js, conferida pelo check-ajuda-treinador.js).

   Cada guia: id, t (título), palavras (o que o professor digitaria), passos e ir { aba, destaque } — "Me leve lá" abre a tela
   (aba do app) e acende o botão cujo texto começa com `destaque`. */
(function (raiz, fabrica) {
  const m = fabrica();
  if (typeof module === "object" && module.exports) module.exports = m;
  else raiz.MTYAjuda = m;
})(typeof self !== "undefined" ? self : this, function () {
  const GUIAS = [
    { id: "cadastrar-aluno", t: "Cadastrar um aluno novo", palavras: "cadastrar aluno novo jogador ficha rápida criar incluir matricular",
      passos: ["Toque em Jogadores (menu de baixo ou da lateral).", "Toque em Novo jogador: abre a ficha rápida, uma tela só.",
        "Preencha nome, nascimento, WhatsApp (do responsável, se for criança), estágio, nível rápido, objetivo, backhand, professor e onde treina.",
        "Deixe marcado \"Gerar o plano individual com IA\" se quiser o plano pronto para revisar.", "Toque em salvar: a página do jogador abre no Planejamento."],
      ir: { aba: "alunos", destaque: "Novo jogador" } },
    { id: "cadastro-rapido", t: "Cadastrar só com o nome (sem aula nem plano)", palavras: "cadastro rápido só nome sem plano sem aula",
      passos: ["Em Jogadores, toque em Cadastro rápido (sem aula nem plano).", "Só o nome é obrigatório; nascimento, e-mails e professor são opcionais.",
        "O aluno fica no grupo \"Só cadastro\" da lista. Depois, na página dele, toque em Completar cadastro."],
      ir: { aba: "alunos", destaque: "Cadastro rápido" } },
    { id: "completar-ficha", t: "Completar a ficha e a avaliação do aluno", palavras: "completar ficha avaliação golpes perfil critérios nível etapa",
      passos: ["Em Jogadores, abra o aluno.", "Na aba Avaliação aparece \"Ficha X% completa\" e um cartão por parte (golpes, critérios, perfil de jogo, rotina, físico).",
        "Toque no cartão da parte que quer preencher: abre só aquela etapa da ficha.", "Para tudo de uma vez, na aba Perfil use Editar a ficha (5 etapas)."],
      ir: { aba: "alunos", destaque: "" } },
    { id: "buscar-aluno", t: "Achar um aluno", palavras: "buscar procurar achar aluno jogador nome lista",
      passos: ["Em Jogadores, use a busca no topo: acha pelo nome na academia toda, sem precisar de acento.", "Cada resultado mostra o professor do aluno."],
      ir: { aba: "alunos", destaque: "" } },
    { id: "fechar-aula", t: "Fechar (registrar) uma aula", palavras: "fechar aula registrar finalizar concluir dar aula presença sessão caderno",
      passos: ["Em Hoje › Aulas de hoje, toque em Registrar aula no cartão da aula.", "Monte ou ajuste a sessão e, no fim, toque em Finalizar e registrar aula.",
        "No topo aparece \"Esta é a aula de\": confira se é a aula certa (a de hoje ou a mais recente ainda sem fechar).",
        "Marque quem veio. Ao finalizar, a aula fica como dada na Agenda (✓ Dada) e o plano avança."],
      ir: { aba: "aulas-hoje", destaque: "Registrar aula" } },
    { id: "so-presenca", t: "Só marcar presença, falta ou aula cancelada", palavras: "presença falta faltou cancelar cancelada chuva marcar presença",
      passos: ["Em Hoje › Aulas de hoje, toque em Só marcar presença, falta ou cancelada no cartão da aula.",
        "Escolha realizada, falta ou cancelada (com o motivo). Isso não avança o plano: para avançar, use Registrar aula."],
      ir: { aba: "aulas-hoje", destaque: "Só marcar presença" } },
    { id: "aula-atrasada", t: "Fechar uma aula de ontem ou de dias atrás", palavras: "aula ontem atrasada esqueci registrar sem registro pendente antiga",
      passos: ["Em Hoje › Aulas de hoje, as aulas passadas sem registro aparecem na lista de pendentes.",
        "Toque em Registrar aula nela. Em \"Esta é a aula de\", escolha a aula daquele dia (vale para os últimos 7 dias).",
        "O registro fica na data da aula, não na de hoje."],
      ir: { aba: "aulas-hoje", destaque: "" } },
    { id: "agendar", t: "Agendar uma aula avulsa ou experimental", palavras: "agendar marcar aula avulsa experimental nova aula horário agenda",
      passos: ["Abra Agenda e toque em + Agendar.", "Escolha o tipo (individual, turma, reposição, experimental), o aluno, o dia, o horário e a quadra.",
        "Para aula fixa toda semana, marque Repetir semanalmente.", "Se bater com outra aula, o app diz com qual."],
      ir: { aba: "agenda", destaque: "+ Agendar" } },
    { id: "reposicao", t: "Marcar uma reposição", palavras: "reposição repor falta crédito remarcar aula perdida",
      passos: ["Abra Agenda › Reposições: estão as aulas a repor de cada aluno.", "Toque em Agendar reposição e escolha qual aula perdida ela repõe.",
        "Também dá pelo + Agendar, tipo reposição."],
      ir: { aba: "reposicoes", destaque: "Agendar reposição" } },
    { id: "reposicao-junto", t: "Fazer a reposição junto com outra aula", palavras: "reposição junto mesma aula conflito horário encaixar",
      passos: ["No + Agendar, quando a reposição bater com uma aula só (mesmo professor ou quadra), aparece Fazer a reposição junto nessa aula.",
        "A reposição fica com o horário e a quadra dessa aula; para o aluno conta como presença."],
      ir: { aba: "agenda", destaque: "+ Agendar" } },
    { id: "reposicao-minutos", t: "Dar 30 min a 1 h de reposição dentro de uma aula", palavras: "reposição minutos 30 45 meia hora estender aula a mais",
      passos: ["Em Aulas de hoje ou na Agenda, abra o cartão da aula.", "Toque em + Reposição a mais nesta aula (30 min a 1 h).",
        "Escolha +30, +45 ou +1 h, o aluno e a falta que repõe. Duas de 30 min pagam uma aula."],
      ir: { aba: "aulas-hoje", destaque: "" } },
    { id: "aulas-antes", t: "Lançar aulas a repor de antes de 1/12", palavras: "aulas a repor antes migração crédito antigo letzplay saldo inicial",
      passos: ["Abra o aluno em Jogadores e vá na aba Aulas.", "No cartão das aulas a repor de antes, toque em + Acrescentar aulas a repor.",
        "Informe quantas (de meia em meia) e, se quiser, a modalidade e uma observação."],
      ir: { aba: "alunos", destaque: "" } },
    { id: "saldo", t: "Ver aulas feitas, crédito e o que falta repor", palavras: "saldo crédito créditos aulas feitas repor mensalidade 3 aulas 4 aulas",
      passos: ["Abra o aluno em Jogadores: no alto aparecem Para repor, Crédito e Próxima aula.", "Toque numa delas (ou na aba Aulas) para ver o mês a mês e cada plano."],
      ir: { aba: "alunos", destaque: "" } },
    { id: "turma-nova", t: "Criar uma turma", palavras: "turma nova criar grupo coletiva",
      passos: ["Em Mais › Grupos › Turmas, toque em Nova turma.", "Dê o nome, os alunos, o professor e os horários fixos.",
        "Para dupla, marque É uma dupla em Editar turma."],
      ir: { aba: "turmas", destaque: "Nova turma" } },
    { id: "montar-turmas", t: "Montar turmas com sugestão do app", palavras: "montar turmas sugestão agrupar alunos sem turma",
      passos: ["Em Turmas, toque em Montar turmas.", "O app sugere grupos com quem ainda não tem turma, por estágio, nível e idade.",
        "Ajuste e crie: o plano da turma pode ser gerado pela IA."],
      ir: { aba: "turmas", destaque: "Montar turmas" } },
    { id: "presenca-turma", t: "Montar a sessão da turma com quem veio", palavras: "turma sessão presença presentes alunos vieram aula da turma",
      passos: ["Abra a turma em Turmas.", "Marque a Presença antes de gerar a sessão: o aquecimento e a técnica saem para quem veio.",
        "No fim, Finalizar e registrar aula fecha a aula na Agenda."],
      ir: { aba: "turmas", destaque: "" } },
    { id: "plano", t: "Gerar ou revisar o planejamento do aluno", palavras: "plano planejamento gerar ia ciclo novo plano aprovar revisar",
      passos: ["Abra o aluno em Jogadores e vá na aba Planejamento.", "Toque em Gerar planejamento: a IA monta em segundo plano (pode sair da tela).",
        "Quando chegar, revise e toque em Usar este plano."],
      ir: { aba: "alunos", destaque: "" } },
    { id: "sessao-hoje", t: "Montar a aula de hoje do aluno", palavras: "sessão hoje aula em vigor montar aula exercícios aquecimento técnica",
      passos: ["Abra o aluno: no alto, toque em Aula em vigor · montar a sessão de hoje.", "A sessão sai em quatro partes: aquecimento, técnica específica, parte geral e saque e devolução.",
        "Troque, tire ou edite exercícios nos cartões."],
      ir: { aba: "alunos", destaque: "" } },
    { id: "alto-rendimento", t: "Alto rendimento: plano e sessão", palavras: "alto rendimento atleta competição torneio sessão ct montar plano",
      passos: ["Em Mais › Grupos › Alto rendimento, abra o atleta ou a turma.", "Na Sessão do dia, marque quem veio. Quem está sem plano tem Montar o plano ao lado do nome.",
        "Depois toque em Montar a sessão."],
      ir: { aba: "equipes", destaque: "" } },
    { id: "area-aluno", t: "Dar acesso ao aluno (Área do aluno)", palavras: "acesso aluno área do aluno email e-mail convite link pais responsável meu plano",
      passos: ["Abra o aluno em Jogadores, aba Perfil.", "No cartão Área do aluno, salve até 2 e-mails (do aluno ou do responsável).",
        "Toque em Enviar convite: a pessoa recebe o e-mail para criar a senha. Há uma mensagem pronta para o WhatsApp."],
      ir: { aba: "alunos", destaque: "" } },
    { id: "relatorio-aulas", t: "Ver o meu relatório de aulas", palavras: "relatório aulas mês semana quantas aulas dei pagamento horas",
      passos: ["Abra Agenda e toque em Relatório de aulas.", "Escolha semana, mês ou trimestre."],
      ir: { aba: "relatorio", destaque: "" } },
    { id: "notificacoes", t: "Ligar os avisos no celular", palavras: "notificação notificações aviso avisos celular push lembrete",
      passos: ["Abra Mais › Ajuda.", "No cartão Notificações no celular, toque no botão para ligar.", "No iPhone, o app precisa estar na Tela de Início."],
      ir: { aba: "ajuda", destaque: "" } },
    { id: "nuvem", t: "Aviso de \"não foi salva na nuvem\"", palavras: "nuvem não salvou salvar erro sumiu perdi dados sincronizar",
      passos: ["O aviso no topo diz o que não foi salvo e o motivo.", "Confira a internet e toque em Tentar de novo.", "Se continuar, relate o problema aqui na Ajuda: chega direto para o Head Trainer, que passa ao Richard."],
      ir: { aba: "dashboard", destaque: "" } },
  ];
  const porId = {}; GUIAS.forEach((g) => { porId[g.id] = g; });

  const semAcento = (s) => String(s == null ? "" : s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const PARADAS = new Set("a o e de da do das dos um uma como eu que para pra no na nos nas em com por se meu minha onde fazer faco faz qual quero".split(" "));
  /* palavras que aparecem em quase todo guia: só desempatam */
  const FRACAS = new Set("aluno alunos aula aulas jogador jogadores app vejo ver".split(" "));
  /* busca sem acento: cada palavra da pergunta que aparece no título ou nas palavras do guia soma ponto */
  function buscar(q, max) {
    const termos = semAcento(q).split(/[^a-z0-9+]+/).filter((t) => t.length > 1 && !PARADAS.has(t));
    if (!termos.length) return [];
    return GUIAS.map((g) => {
      const tit = " " + semAcento(g.t).replace(/[^a-z0-9+]+/g, " "), pal = " " + semAcento(g.palavras).replace(/[^a-z0-9+]+/g, " ");
      let pts = 0; /* a palavra tem de começar onde começa uma palavra do guia ("dar" não acha "agendar") */
      termos.forEach((t) => { if (FRACAS.has(t)) { if ((tit + pal).indexOf(" " + t) >= 0) pts += 0.5; return; }
        if (tit.indexOf(" " + t) >= 0) pts += 3; else if (pal.indexOf(" " + t) >= 0) pts += 2; else if (t.length > 4 && (tit + pal).indexOf(" " + t.slice(0, -2)) >= 0) pts += 1; });
      return { g, pts };
    }).filter((x) => x.pts > 0).sort((a, b) => b.pts - a.pts).slice(0, max || 5).map((x) => x.g);
  }

  /* ── IA ── */
  const SCHEMA = {
    type: "object", additionalProperties: false, required: ["resposta", "guias", "problema"],
    properties: {
      resposta: { type: "string" },
      guias: { type: "array", items: { type: "string" } },
      problema: { type: "boolean" },
    },
  };
  function textoDosGuias() {
    return GUIAS.map((g) => "[" + g.id + "] " + g.t + "\n" + g.passos.map((p, i) => "  " + (i + 1) + ". " + p).join("\n")).join("\n");
  }
  /* novidades: [{t, d, onde}] (o servidor lê do mty/index.html) */
  function sistema(novidades) {
    const nov = (novidades || []).slice(0, 25).map((n) => "- " + n.t + (n.onde ? " (onde: " + n.onde + ")" : "") + ": " + String(n.d || "").slice(0, 500)).join("\n");
    return "Você é a Ajuda do app do Team Yoda, uma academia de tênis. Quem pergunta é um professor (treinador) usando o app no celular ou no computador.\n" +
      "Responda em português do Brasil, curto e direto (até 6 frases ou passos numerados), dizendo ONDE tocar no app com os nomes exatos dos botões e telas.\n" +
      "Menu principal do app: Hoje (Resumo, Aulas de hoje), Jogadores (página do jogador com as abas Perfil, Avaliação, Planejamento, Aulas, Evolução, Relatório, Canal; e Mais: Sessão de hoje, Análise de partida, Caderno, Alto rendimento…), Agenda (Calendário, Reposições, Relatório de aulas) e Mais (Planejamentos, Catálogo de exercícios, Quadro tático, Observar jogos, Turmas, Alto rendimento, Método, Casos, Formação, Ajuda).\n" +
      "A gestão (financeiro, cobrança, preços, quadras, horários recorrentes, eventos, equipe) NÃO fica no app dos professores: é da coordenação pela Central. Valores de mensalidade não aparecem para professor.\n" +
      "Use só o que está nos guias e nas novidades abaixo. Se não souber, diga que não encontrou e sugira relatar ao Head Trainer pelo botão Relatar um problema; não invente botões.\n" +
      "Em \"guias\", devolva os ids (até 3) dos guias que ajudam. Marque \"problema\": true quando a mensagem descreve um erro do app (algo que não salva, trava, some, mostra errado, dá mensagem de erro), para o app oferecer enviar ao Richard.\n\n" +
      "GUIAS:\n" + textoDosGuias() + (nov ? "\n\nNOVIDADES RECENTES DO APP:\n" + nov : "");
  }
  function mensagem(pergunta, tela) {
    return "Tela aberta agora: " + (String(tela || "").slice(0, 60) || "não informada") + "\nPergunta do professor: " + String(pergunta || "").slice(0, 1200);
  }
  function lerResposta(texto) {
    let x; try { x = JSON.parse(String(texto || "").replace(/^```(?:json)?\s*|\s*```$/g, "")); } catch (e) { return null; }
    if (!x || typeof x.resposta !== "string" || !x.resposta.trim()) return null;
    return { resposta: x.resposta.trim().slice(0, 2500), guias: (Array.isArray(x.guias) ? x.guias : []).filter((id) => porId[id]).slice(0, 3), problema: x.problema === true };
  }
  /* sem IA (sem chave, teto, falha): os guias da busca */
  function semIA(pergunta, motivo) {
    const gs = buscar(pergunta, 3);
    return { resposta: (motivo ? motivo + " " : "") + (gs.length ? "Veja os guias abaixo." : "Não achei um guia para isso. Se for um erro do app, relate o problema para o Head Trainer."),
      guias: gs.map((g) => g.id), problema: false, semIA: true };
  }

  /* ── chamados ── */
  const LIMITE_PERGUNTA = 1200, LIMITE_TEXTO = 2000, LIMITE_PRINT = 400000; // print: data URL JPEG até ~400 mil caracteres
  const linha = (v, max) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, max);
  const bloco = (v, max) => String(v == null ? "" : v).replace(/\r/g, "").trim().slice(0, max);
  function limparChamado(b) {
    const x = b && typeof b === "object" ? b : {}, c = x.contexto && typeof x.contexto === "object" ? x.contexto : {};
    const texto = bloco(x.texto, LIMITE_TEXTO);
    if (!texto && !(Array.isArray(c.erros) && c.erros.length)) return null;
    const print = typeof x.print === "string" && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(x.print) && x.print.length <= LIMITE_PRINT ? x.print : "";
    return {
      texto: texto || "(erro do app enviado sem descrição)",
      automatico: x.automatico === true,
      contexto: {
        tela: linha(c.tela, 80), alunoId: linha(c.alunoId, 60), versao: linha(c.versao, 40), aparelho: linha(c.aparelho, 200),
        largura: Number.isFinite(Number(c.largura)) ? Math.round(Number(c.largura)) : null,
        online: typeof c.online === "boolean" ? c.online : null, nuvem: linha(c.nuvem, 300),
        erros: (Array.isArray(c.erros) ? c.erros : []).slice(-5).map((e) => linha(e, 400)).filter(Boolean),
        pergunta: bloco(c.pergunta, 600), respostaIA: bloco(c.respostaIA, 800),
      },
      print,
    };
  }
  const STATUS = ["aberto", "respondido", "resolvido"];

  return { GUIAS, porId, semAcento, buscar, SCHEMA, sistema, mensagem, lerResposta, semIA, textoDosGuias, limparChamado, STATUS,
    LIMITE_PERGUNTA, LIMITE_TEXTO, LIMITE_PRINT };
});
