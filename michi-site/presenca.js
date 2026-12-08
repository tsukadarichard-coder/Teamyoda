/* Percebi · plataforma de presença (4/12/2026, pedido do Richard: "Faça tudo mas pense muito bem no UX/UI").
   Conteúdo dos materiais da Alvor (docs/alvor/conteudo-plataforma.md): o teste "Onde está a sua presença?",
   as práticas guiadas por estado da mandala, as rotinas, o fim de dia, o Quando aperta e as trilhas de 7 e 21 dias.
   Só dados e funções puras: o index.html desenha as telas; os testes do node leem este arquivo direto. */
(function (g) {
  "use strict";

  /* os cinco estados da mandala: a palavra simples primeiro, o nome japonês aos poucos */
  const ESTADOS = [
    { id: "A", peca: "zanshin", jp: "Zanshin", kanji: "残心", kj: "残心", simples: "Voltar", bloco: "Atenção dispersa", chip: "Disperso", chega: "A cabeça está longe",
      revela: "Sua mente está em todo lugar, menos onde você está. Não é falta de força de vontade: falta treino do retorno.",
      comece: "Escolha uma atividade do dia (o café, o banho, uma caminhada) como treino. Cada vez que a mente for embora, volte, sem irritação.",
      principal: "retorno", outras: ["contar", "som", "noting"], rotina: "clareza", frase: "Não é sobre nunca se distrair. É sobre perceber e voltar." },
    { id: "B", peca: "mui", jp: "Mui Shizen", kanji: "無為自然", kj: "自然", simples: "Soltar o controle", bloco: "Esforço e controle", chip: "Tenso", chega: "O corpo está apertado",
      revela: "Você vive apertado. E, quanto mais tenta relaxar, menos relaxa: relaxar também virou esforço.",
      comece: "Três vezes ao dia, varra o corpo procurando tensão (ombros, mandíbula, mãos) e solte na expiração.",
      principal: "tensionar", outras: ["varrer", "p46"], rotina: "calma", frase: "Não tente relaxar. Apenas pare de segurar." },
    { id: "C", peca: "ichigo", jp: "Ichigo Ichie", kanji: "一期一会", kj: "一会", simples: "O momento único", bloco: "Vida no automático", chip: "No automático", chega: "Os dias passam sem sabor",
      revela: "Você atravessa os dias sem senti-los. Eles ficam parecidos porque passam sem ser vistos.",
      comece: "Um gesto comum do dia vivido por inteiro, sem celular, como se fosse a primeira e a última vez.",
      principal: "sentidos", outras: ["bebida", "gratidao"], rotina: "energia", frase: "Este momento acontece uma vez só." },
    { id: "D", peca: "mujo", jp: "Mujō", kanji: "無常", kj: "無常", simples: "Deixar passar", bloco: "Preso ao passado", chip: "Remoendo", chega: "A cabeça volta ao que passou",
      revela: "Ruminar não resolve: só aprofunda o sulco. O pensamento volta porque cada volta o alimenta.",
      comece: "Quando o pensamento voltar, não brigue nem alimente: deixe seguir como uma nuvem. E feche o dia com um ritual curto: isto fica aqui.",
      principal: "rio", outras: ["autocompaixao", "soltardia"], rotina: "acolhimento", frase: "Você não é a folha. Você é o rio." },
    { id: "E", peca: "kaizen", jp: "Kaizen", kanji: "改善", kj: "改善", simples: "O pequeno passo", bloco: "Ansiedade por resultado", chip: "Com pressa", chega: "Quero tudo agora",
      revela: "Você começa grande e abandona cedo. O tudo ou nada termina quase sempre em nada.",
      comece: "Três respirações conscientes, três vezes ao dia, por uma semana. Sem aumentar.",
      principal: "tresrespiros", outras: ["treslinhas", "suspiro"], rotina: "calma", frase: "Faça menos do que você consegue. É assim que dura." }
  ];
  const estado = (id) => ESTADOS.find((e) => e.id === String(id || "").toUpperCase()) || null;

  /* o teste: 20 frases, 0 a 3, pelos últimos meses */
  const FRASES_TESTE = {
    A: ["Termino tarefas sem lembrar direito de tê-las feito.", "Percebo que estou lendo ou ouvindo algo e minha cabeça está em outro lugar.", "Pego o celular sem intenção clara e perco tempo sem perceber.", "Tenho dificuldade de manter o foco em uma coisa só por alguns minutos."],
    B: ["Sinto tensão no corpo (ombros, mandíbula, testa) mesmo em situações comuns.", "Tenho dificuldade de relaxar: mesmo quando tento, parece que não desligo.", "Preciso que as coisas saiam do meu jeito e me irrito quando fogem do controle.", "Sinto que estou sempre empurrando, forçando, me esforçando demais."],
    C: ["Os dias passam parecidos, sem nada que se destaque.", "Como, tomo banho ou caminho no automático, sem prestar atenção.", "Tenho dificuldade de lembrar de coisas boas que aconteceram na semana.", "Sinto que atravesso a vida em vez de vivê-la."],
    D: ["Fico repassando conversas ou situações que já aconteceram.", "Carrego para casa o que aconteceu no trabalho (ou o contrário).", "Tenho dificuldade de perdoar meus próprios erros.", "Levo muito tempo para superar frustrações ou decepções."],
    E: ["Começo coisas com muito entusiasmo e abandono em pouco tempo.", "Só me sinto bem se estou produzindo ou avançando.", "Penso em tudo ou nada: se não posso fazer direito, prefiro não fazer.", "Fico ansioso quando os resultados demoram a aparecer."]
  };
  /* as frases se alternam entre os blocos (A1, B1, C1, D1, E1, A2…) para a pessoa não responder por bloco */
  const PERGUNTAS = [];
  for (let i = 0; i < 4; i++) for (const b of "ABCDE") PERGUNTAS.push({ bloco: b, n: i + 1, texto: FRASES_TESTE[b][i] });
  const ESCALA = ["Nunca", "Às vezes", "Com frequência", "Quase sempre"];

  function pontuar(resp) {
    const p = { A: 0, B: 0, C: 0, D: 0, E: 0 };
    PERGUNTAS.forEach((q, i) => { const v = +((resp || [])[i]); if (v >= 0 && v <= 3) p[q.bloco] += v; });
    return p;
  }
  const nivel = (v) => (v >= 9 ? "forte" : v >= 5 ? "atencao" : "baixo");
  const NIVEL_TXT = { forte: "Padrão forte", atencao: "Merece atenção", baixo: "Não é o principal agora" };
  function leitura(p) {
    const ids = "ABCDE".split(""), max = Math.max(...ids.map((k) => p[k] || 0));
    const topo = ids.filter((k) => (p[k] || 0) === max);
    const todosBaixos = ids.every((k) => (p[k] || 0) <= 4), todosAltos = ids.every((k) => (p[k] || 0) >= 9);
    return { dominante: topo[0], empate: topo.length > 1 && !todosBaixos ? topo : [], todosBaixos, todosAltos, max,
      ordem: ids.slice().sort((a, b) => (p[b] || 0) - (p[a] || 0) || a.localeCompare(b)) };
  }
  const resultadoCompleto = (resp) => PERGUNTAS.every((_, i) => { const v = (resp || [])[i]; return v === 0 || v === 1 || v === 2 || v === 3; });

  /* ---------- roteiros guiados ----------
     passo: [texto, pausa em segundos depois da leitura]; ciclo: { ciclo: [[texto, seg, "dentro"|"fora"|"segura"|"vazio"]], seg: total } ou { …, vezes: n } */
  const C46 = [["Puxe em quatro", 4, "dentro"], ["Solte em seis", 6, "fora"]];
  const CSUSP = [["Puxe pelo nariz", 2, "dentro"], ["Mais um pouco", 1, "dentro"], ["Solte devagar pela boca", 6, "fora"]];
  const CQUAD = [["Puxe em quatro", 4, "dentro"], ["Segure", 4, "segura"], ["Solte em quatro", 4, "fora"], ["Segure vazio", 4, "vazio"]];
  const C55 = [["Puxe em cinco", 5, "dentro"], ["Solte em cinco", 5, "fora"]];
  const R = {
    chegada: [["Sente-se ou deite-se de um jeito confortável. Ombros soltos.", 4], ["Se quiser, feche os olhos. Ou deixe o olhar baixo, num ponto do chão.", 5]],
    tensionar: [
      ["Vamos tensionar e soltar, parte por parte. A força é média, nunca até doer.", 3],
      ["Feche as mãos com força.", 1], ["Segure.", 4], ["Solte. Sinta a diferença.", 8],
      ["De novo: feche as mãos.", 1], ["Segure.", 4], ["Solte.", 8],
      ["Agora suba os ombros em direção às orelhas.", 1], ["Segure.", 4], ["Solte. Deixe os ombros caírem.", 8],
      ["Mais uma vez, os ombros.", 1], ["Segure.", 4], ["Solte.", 8],
      ["Aperte o rosto: olhos, testa, mandíbula.", 1], ["Segure.", 4], ["Solte. A testa lisa, a mandíbula solta.", 8],
      ["Estique as pernas e aperte as coxas e os pés.", 1], ["Segure.", 4], ["Solte.", 8],
      ["Agora o corpo inteiro, de uma vez: mãos, ombros, rosto, pernas.", 1], ["Segure.", 4], ["Solte tudo.", 10],
      ["Fique um pouco nessa sensação de soltura. Nada para fazer.", 30],
      ["Você não relaxou tentando relaxar. Relaxou soltando.", 6]
    ],
    fecho: [["Respire um pouco mais fundo. Mexa as mãos e os pés.", 4], ["Quando quiser, abra os olhos e volte para o seu dia.", 3]],
    repouso: [["Agora não faça nada. Deixe a respiração do jeito que ela quiser.", 30], ["Só descanse aqui.", 60], ["Perceba o corpo apoiado e o ar entrando e saindo sozinho.", 45]],
    rio: [
      ["Imagine um rio calmo. Na superfície, folhas descem levadas pela água.", 8],
      ["Cada pensamento que aparecer, coloque numa folha.", 6],
      ["Uma lembrança, uma preocupação, uma frase que você ouviu: cada um numa folha.", 15],
      ["Veja a folha descer o rio, no ritmo da água. Não empurre. Não segure.", 20],
      ["Se um pensamento voltar, tudo bem. Ele ganha outra folha e segue.", 25],
      ["Se você perceber que entrou na folha e foi junto, volte para a margem.", 20],
      ["Você não é a folha. Você é o rio.", 30],
      ["Deixe as folhas passarem mais um pouco, sem pressa.", 45]
    ],
    corpoNoite: [
      ["Leve a atenção para a testa. Deixe ela ficar lisa.", 20], ["Os olhos pesados dentro das órbitas.", 20], ["A mandíbula solta, os dentes separados.", 20],
      ["O pescoço e os ombros. Deixe eles caírem um pouco mais.", 25], ["Os braços pesados, as mãos abertas.", 25], ["O peito subindo e descendo sozinho.", 25],
      ["A barriga mole.", 25], ["As costas apoiadas.", 25], ["Os quadris e as pernas, pesados.", 25], ["Os pés soltos. O corpo inteiro entregue ao apoio.", 40]
    ]
  };

  const PRATICAS = [
    /* A · Zanshin · voltar */
    { id: "retorno", estado: "A", nome: "O retorno gentil", para: "Para a cabeça que foge o tempo todo.", faz: "Atenção na respiração. Quando a mente for embora, perceber e voltar. O retorno é o exercício.",
      roteiro: [["Acomode-se. Costas apoiadas, ombros soltos. Nos próximos minutos você vai treinar uma coisa só: voltar.", 4],
        ["Leve a atenção para a respiração. Não precisa controlar. Só perceba o ar entrando e saindo.", 10],
        ["Escolha um ponto: a ponta do nariz, o peito ou a barriga. Fique ali.", 15],
        ["Em algum momento a mente vai embora. Isso não é falha. É o que a mente faz.", 8],
        ["Quando perceber que viajou, note em silêncio: viajei. E volte para a respiração.", 12],
        ["O momento em que você percebe e volta é o exercício. Cada retorno conta.", 15],
        ["Continue assim: distrair, notar, voltar. Sem pressa e sem bronca.", 60],
        ["Se a mente foi de novo, ótimo: mais uma chance de voltar.", 45],
        ["Você não precisa de uma mente que nunca foge. Precisa de uma que sabe voltar.", 15]].concat(R.fecho) },
    { id: "contar", estado: "A", nome: "Contar de 1 a 10", para: "Para quando a cabeça precisa de um apoio simples.", faz: "Contar as respirações de 1 a 10. Se perder a conta, voltar para o 1, sem julgamento.",
      roteiro: R.chegada.concat([["Respire normalmente. A cada vez que soltar o ar, conte em silêncio: um.", 8], ["Na próxima, dois. Depois, três. Até dez.", 20],
        ["Chegou ao dez? Volte para o um.", 30], ["Perdeu a conta ou passou do dez sem perceber? Ótimo: você percebeu. Volte para o um.", 45],
        ["Continue contando, do jeito que der.", 60], ["Não existe contar certo. Existe voltar.", 60]], R.fecho) },
    { id: "som", estado: "A", nome: "Ancorar no som", para: "Para quem se distrai com a respiração.", faz: "Usar os sons do lugar como âncora. Ouvir sem dar nome, sem julgar.",
      roteiro: R.chegada.concat([["Agora leve a atenção para os sons à sua volta.", 10], ["Os mais distantes: carros, vozes, vento.", 25], ["Os mais próximos: o ar, a sala, o seu corpo.", 25],
        ["Não precisa dar nome nem gostar ou não gostar. Só ouvir.", 30], ["Quando a mente for para um pensamento, volte para o próximo som que aparecer.", 45],
        ["Perceba também o silêncio entre os sons.", 45], ["Os sons chegam e vão. Você fica.", 30]], R.fecho) },
    { id: "noting", estado: "A", nome: "Nomear o que aparece", para: "Para quando a cabeça está cheia.", faz: "Dar um nome curto ao que aparece (pensando, sentindo, ouvindo) e voltar para a respiração.",
      roteiro: R.chegada.concat([["Fique com a respiração por alguns instantes.", 15], ["Quando algo tirar a sua atenção, dê um nome curto em silêncio: pensando, ouvindo, sentindo, planejando.", 15],
        ["Só o nome, com uma voz gentil. Depois, volte para a respiração.", 30], ["Pensando… volta. Ouvindo… volta. Não precisa analisar.", 60],
        ["Se aparecer uma emoção, o nome pode ser: sentindo.", 45], ["Nomear cria um pequeno espaço entre você e o que aparece.", 60], ["Continue: notar, nomear, voltar.", 75]], R.fecho) },
    /* B · Mui Shizen · soltar o controle */
    { id: "tensionar", estado: "B", nome: "Tensionar e soltar", para: "Para o corpo que não desliga.", faz: "Apertar cada parte do corpo por 4 segundos e soltar. O corpo aprende a diferença entre segurar e soltar.",
      roteiro: R.chegada.concat(R.tensionar, R.fecho) },
    { id: "varrer", estado: "B", nome: "Varrer o corpo e soltar", para: "Três vezes ao dia, em qualquer lugar.", faz: "Procurar tensão nos ombros, na mandíbula e nas mãos, e soltar na expiração.",
      roteiro: [["Você pode fazer de olhos abertos, onde estiver.", 3], ["Comece pelos ombros. Estão subidos? Na próxima expiração, deixe eles descerem.", 15],
        ["A mandíbula. Os dentes estão apertados? Solte ao soltar o ar.", 15], ["A testa e os olhos. Deixe a testa lisa.", 15],
        ["As mãos. Abra os dedos e deixe elas pesarem.", 15], ["A barriga. Deixe ela solta, sem segurar.", 15],
        ["Uma última passada, de cima a baixo, soltando o que ainda estiver preso.", 20], ["Não é tentar relaxar. É parar de segurar.", 4]] },
    { id: "p46", estado: "B", nome: "Expiração longa 4-6", para: "Para desacelerar o corpo.", faz: "Puxar o ar em 4 tempos e soltar em 6. Soltar mais devagar do que puxa é o freio do corpo.", fonte: "Zaccaro et al., 2018",
      roteiro: [["Solte os ombros e apoie os pés no chão.", 3], { ciclo: C46, seg: 210 }, ["Volte a respirar do seu jeito.", 5]] },
    /* C · Ichigo Ichie · o momento único */
    { id: "sentidos", estado: "C", nome: "Os cinco sentidos", para: "Para sair do automático e voltar para agora.", faz: "De olhos abertos: 5 coisas que você vê, 4 que ouve, 3 que sente na pele, 2 cheiros, 1 sabor.",
      roteiro: [["Esta é de olhos abertos. Fique onde está.", 3], ["Procure cinco coisas que você vê. Olhe cada uma como se fosse a primeira vez: a cor, a forma, a luz.", 45],
        ["Agora quatro sons. Perto e longe.", 35], ["Três sensações na pele: a roupa, o ar, o apoio.", 30], ["Dois cheiros. Se não houver, perceba o ar entrando pelo nariz.", 25],
        ["Um sabor, mesmo que seja só o da boca.", 20], ["Perceba: este momento, assim, não vai se repetir.", 10], ["Leve um pouco desse olhar para a próxima coisa que você fizer.", 4]] },
    { id: "bebida", estado: "C", nome: "A bebida presente", para: "Com um café, um chá ou um copo de água.", faz: "Tomar uma bebida inteira com os cinco sentidos, sem tela. Um ritual pequeno, como a cerimônia do chá.",
      roteiro: [["Pegue a sua bebida e deixe o celular de lado, com a tela para baixo.", 8], ["Segure a xícara ou o copo. Sinta o peso e a temperatura nas mãos.", 15],
        ["Olhe a cor. A superfície. O vapor, se houver.", 15], ["Aproxime do rosto e sinta o cheiro antes de beber.", 15],
        ["Dê um primeiro gole pequeno. Deixe na boca por um instante antes de engolir.", 20], ["Perceba o caminho que a bebida faz, quente ou fria.", 20],
        ["Continue no seu ritmo. Cada gole, um gole só.", 90], ["Esta xícara, este momento, não se repetem.", 6]] },
    { id: "gratidao", estado: "C", nome: "Gratidão específica", para: "Para lembrar do que foi bom.", faz: "Lembrar de três coisas boas e concretas do dia: quem, onde, o que aconteceu. O específico é o que funciona.",
      roteiro: R.chegada.concat([["Lembre de uma coisa boa de hoje ou de ontem. Pequena serve.", 15], ["Seja específico: onde você estava, quem estava junto, o que aconteceu.", 25],
        ["Perceba como o corpo reage ao lembrar.", 15], ["Agora uma segunda coisa boa. De novo, concreta.", 30], ["E uma terceira. Pode ser algo que alguém fez por você.", 30],
        ["Escolha uma das três para guardar hoje.", 15]], R.fecho) },
    /* D · Mujō · deixar passar */
    { id: "rio", estado: "D", nome: "O rio e as folhas", para: "Para os pensamentos que voltam e voltam.", faz: "Colocar cada pensamento numa folha e ver a folha descer o rio. Sem brigar, sem alimentar.",
      aviso: "Pode tocar emoções fortes. Se ficar pesado demais, pare, abra os olhos e respire normalmente.",
      roteiro: R.chegada.concat([["Respire algumas vezes, um pouco mais devagar.", 10]], R.rio, R.fecho) },
    { id: "autocompaixao", estado: "D", nome: "Pausa da autocompaixão", para: "Para quando você está duro consigo.", faz: "Três passos de Kristin Neff: perceber que dói, lembrar que faz parte da vida e falar consigo como falaria com um amigo.", fonte: "Neff, 2003",
      roteiro: R.chegada.concat([["Lembre de uma situação que está pesando. Algo médio, não o mais difícil.", 20], ["Perceba onde isso aparece no corpo.", 15],
        ["Diga em silêncio: isto é um momento difícil. Isto dói.", 15], ["Agora: dificuldade faz parte da vida. Muita gente sente isso também.", 15],
        ["Se quiser, coloque uma mão no peito ou na barriga. Sinta o calor da mão.", 15], ["E diga: que eu seja gentil comigo agora.", 15],
        ["Pergunte: o que eu diria para um amigo que estivesse no meu lugar?", 30], ["Diga isso para você, com a mesma voz.", 30], ["Fique um pouco com essa voz.", 30]], R.fecho) },
    { id: "soltardia", estado: "D", nome: "Soltar o dia", para: "No fim do expediente ou antes de dormir.", faz: "Rever o dia sem julgar e deixar ele ficar onde está: isto fica aqui.",
      roteiro: R.chegada.concat([["Respire um pouco mais devagar.", 10], ["Passe pelo dia como um filme, do começo ao agora. Sem parar nas cenas.", 45],
        ["Se alguma cena pedir atenção, perceba e deixe seguir.", 25], ["O que não deu tempo hoje fica para amanhã. Não precisa resolver agora.", 15],
        ["Diga em silêncio: isto fica aqui.", 10], ["Solte o ar devagar, como quem larga uma mochila.", 15], ["O dia acabou. Você não precisa carregar ele para a noite.", 20]], R.fecho) },
    /* E · Kaizen · o pequeno passo */
    { id: "tresrespiros", estado: "E", nome: "A pausa dos três respiros", para: "Três vezes ao dia. É pequena de propósito.", faz: "Três respirações conscientes antes de seguir. Fazer menos do que consegue é o que faz durar.",
      roteiro: [["Pare o que está fazendo. Só por um minuto.", 3], { ciclo: [["Puxe o ar pelo nariz, enchendo a barriga", 4, "dentro"], ["Solte devagar pela boca", 6, "fora"]], vezes: 3 },
        ["Perceba como você está agora, sem mudar nada.", 10], ["Pronto. É só isso. Faça de novo mais tarde.", 3]] },
    { id: "treslinhas", estado: "E", nome: "As três linhas", para: "Para fechar o dia sem tudo ou nada.", faz: "Pensar em três linhas: o passo que você deu, o que percebeu e uma palavra para o dia.",
      roteiro: [["Respire uma vez, devagar.", 6], ["Primeira linha: qual foi o passo de hoje? Pequeno conta.", 25], ["Segunda linha: o que você percebeu?", 25],
        ["Terceira linha: uma palavra para o dia.", 15], ["Se quiser, escreva as três linhas no check-in de hoje.", 4]] },
    { id: "suspiro", estado: "E", nome: "Suspiro que descarrega", para: "Para baixar a ansiedade rápido.", faz: "Duas puxadas de ar pelo nariz e uma soltada longa pela boca.", fonte: "Balban et al., 2023",
      roteiro: [["Solte os ombros.", 3], { ciclo: CSUSP, seg: 108 }, ["Volte a respirar do seu jeito.", 5]] },
    /* fim de dia e técnicas usadas nas rotinas */
    { id: "quadrado", estado: "", nome: "Respiração em quadrado", para: "Para organizar a cabeça.", faz: "Quatro tempos iguais: puxar, segurar, soltar, segurar vazio. Se segurar incomodar, faça três tempos.",
      roteiro: [["Sente-se com as costas retas.", 3], { ciclo: CQUAD, seg: 240 }, ["Volte a respirar do seu jeito.", 5]] },
    { id: "pouso", estado: "", nome: "O pouso da noite", para: "Antes de dormir, deitado.", faz: "Dezoito minutos em três partes: chegar com a expiração longa, soltar o corpo da testa aos pés e deixar os pensamentos passarem.",
      partes: [
        { nome: "Chegar", roteiro: [["Deite-se de um jeito confortável. A luz baixa, o celular longe das mãos.", 6], ["O dia acabou. Agora é só pousar.", 6], ["Vamos soltar o ar mais devagar do que puxa.", 3], { ciclo: C46, seg: 300 }] },
        { nome: "Soltar o corpo", roteiro: [["Agora respire do seu jeito.", 6]].concat(R.corpoNoite) },
        { nome: "Deixar passar", roteiro: [["Agora os pensamentos.", 4]].concat(R.rio, [["Não precisa fazer mais nada. Se o sono vier, deixe vir.", 60]]) }
      ] },
    /* Quando aperta: 3 passos em 3 minutos */
    { id: "aperta", estado: "", nome: "Quando aperta", fim: "aperta", para: "Para a ansiedade, em qualquer lugar.", faz: "Três passos em três minutos: soltar o ar, voltar para o corpo e olhar ao redor.",
      partes: [
        { nome: "1 · Solte o ar", roteiro: [["Puxe pelo nariz até a metade, mais um pouquinho por cima, e solte tudo pela boca, bem devagar.", 2], { ciclo: CSUSP, vezes: 3 }] },
        { nome: "2 · Volte para o corpo", roteiro: [["Sinta os pés no chão: a pressão, a temperatura, o contato.", 15], ["Encoste as mãos uma na outra, ou aperte de leve.", 15], ["Perceba o peso do corpo apoiado.", 12], ["Você está aqui.", 6]] },
        { nome: "3 · Olhe ao redor", roteiro: [["Procure cinco coisas que você vê.", 20], ["Quatro sons.", 18], ["Três sensações na pele.", 14], ["A ansiedade leva para o futuro. Os sentidos trazem de volta para agora.", 3]] }
      ] },
    { id: "apertarepete", estado: "", nome: "Soltar o ar de novo", fim: "aperta", para: "", faz: "",
      roteiro: [["Mais três vezes. Devagar.", 2], { ciclo: CSUSP, vezes: 3 }, ["Você está aqui.", 4]] },
    /* rotinas prontas */
    { id: "calma", rotina: true, nome: "Calma Profunda", para: "Para dias de ansiedade.", faz: "Acolher, desacelerar a respiração, soltar o corpo e repousar.",
      partes: [
        { nome: "Acolher e suspirar", roteiro: R.chegada.concat([["O que você estiver sentindo pode ficar. Não precisa mudar nada ainda.", 10]], [{ ciclo: CSUSP, seg: 207 }]) },
        { nome: "Respiração 5-5", roteiro: [["Agora tempos iguais: cinco para puxar, cinco para soltar. Seis respirações por minuto.", 3], { ciclo: C55, seg: 560 }] },
        { nome: "Tensionar e soltar", roteiro: R.tensionar },
        { nome: "Repousar e voltar", roteiro: R.repouso.concat(R.fecho) }
      ] },
    { id: "clareza", rotina: true, nome: "Presença e Clareza", para: "Para a mente dispersa.", faz: "Respiração natural, nomear o que aparece, abrir a atenção e voltar para o dia.",
      partes: [
        { nome: "Respiração natural", roteiro: R.chegada.concat([["Só perceba a respiração, sem mudar nada.", 60], ["Quando a mente for embora, volte.", 90], ["De novo, quantas vezes precisar.", 90]]) },
        { nome: "Nomear", roteiro: [["Quando algo tirar a atenção, dê um nome curto: pensando, ouvindo, sentindo.", 30], ["Nomeie e volte para a respiração.", 120], ["Notar, nomear, voltar.", 150], ["Sem pressa.", 120]] },
        { nome: "Abrir a atenção", roteiro: [["Agora solte a âncora. Deixe a atenção aberta para tudo o que aparecer.", 30], ["Sons, sensações, pensamentos: vêm e vão.", 120], ["Você só observa, como quem olha o céu.", 120], ["Nada para segurar.", 120]] },
        { nome: "Levar para o dia", roteiro: [["Volte para a respiração por um instante.", 30], ["Escolha uma coisa que você vai fazer com atenção inteira hoje.", 45], ["Uma de cada vez.", 30]].concat(R.fecho) }
      ] },
    { id: "acolhimento", rotina: true, nome: "Acolhimento de Si", para: "Para dias de autocrítica.", faz: "Respiração suave, percorrer o corpo com gentileza e desejar o bem a si mesmo.",
      partes: [
        { nome: "Respiração suave", roteiro: R.chegada.concat([["Respire mais devagar, sem esforço.", 60], ["Se quiser, uma mão no peito.", 90], ["Sinta o calor da mão.", 90]]) },
        { nome: "O corpo, com gentileza", roteiro: [["Percorra o corpo devagar, como quem cuida.", 15]].concat(R.corpoNoite) },
        { nome: "Que eu esteja bem", roteiro: [["Repita em silêncio, no seu ritmo:", 3], ["Que eu esteja bem.", 20], ["Que eu esteja em paz.", 20], ["Que eu seja gentil comigo.", 20], ["Que eu me aceite como estou agora.", 30],
          ["Se aparecer resistência, tudo bem. É só um desejo.", 30], ["Agora pense em alguém de quem você gosta. Deseje o mesmo para essa pessoa.", 60], ["Que você esteja bem. Que você esteja em paz.", 60], ["E volte para você: que eu esteja bem.", 60]] },
        { nome: "Repousar", roteiro: R.repouso.slice(0, 2).concat(R.fecho) }
      ] },
    { id: "energia", rotina: true, nome: "Energia e Clareza Matinal", para: "De manhã, para começar acordado.", faz: "Tempos iguais para despertar, atenção focada, uma intenção para o dia e o corpo em movimento.",
      partes: [
        { nome: "Quadrado", roteiro: [["Sentado, costas retas, olhos abertos ou fechados.", 3], { ciclo: CQUAD, seg: 208 }] },
        { nome: "Atenção focada", roteiro: [["Leve a atenção para a ponta do nariz, onde o ar entra.", 30], ["Fique ali, firme e leve.", 120], ["Fugiu? Volte, sem bronca.", 150], ["Mais um pouco, desperto.", 150]] },
        { nome: "Intenção do dia", roteiro: [["O que você quer cultivar hoje? Uma palavra ou uma frase.", 45], ["Imagine um momento do dia em que vai lembrar disso.", 60], ["Guarde a intenção. É uma direção, não uma cobrança.", 30]] },
        { nome: "Ativar", roteiro: [["Abra os olhos. Espreguice os braços para cima.", 20], ["Gire os ombros para trás, devagar.", 20], ["Gire o pescoço com cuidado, para os dois lados.", 25], ["Respire fundo uma vez e comece o dia.", 6]] }
      ] }
  ];
  const pratica = (id) => PRATICAS.find((p) => p.id === id) || null;

  /* tempo de leitura em voz calma (cerca de 2,3 palavras por segundo) */
  const leituraSeg = (t) => Math.ceil(String(t).split(/\s+/).filter(Boolean).length / 2.3) + 1;
  function expandir(passos, parte, out) {
    for (const x of passos) {
      if (Array.isArray(x)) out.push({ t: x[0], s: leituraSeg(x[0]) + (x[1] || 0), cl: "", parte });
      else if (x && x.ciclo) {
        const um = x.ciclo.reduce((a, c) => a + c[1], 0), n = x.vezes || Math.max(1, Math.round(x.seg / um));
        /* a voz fala só nas duas primeiras voltas de um ciclo longo; depois, só o círculo */
        for (let i = 0; i < n; i++) x.ciclo.forEach((c) => out.push({ t: c[0], s: c[1], cl: c[2], parte, ciclo: true, falar: n <= 3 || i < 2 }));
      }
    }
    return out;
  }
  function montarRoteiro(p) {
    if (!p) return [];
    if (p.partes) { const out = []; p.partes.forEach((pt) => expandir(pt.roteiro, pt.nome, out)); return out; }
    return expandir(p.roteiro || [], "", []);
  }
  const duracaoSeg = (p) => montarRoteiro(p).reduce((a, x) => a + x.s, 0);
  const minutos = (p) => Math.max(1, Math.round(duracaoSeg(p) / 60));

  /* listas para as telas */
  const ROTINAS = ["calma", "clareza", "acolhimento", "energia"];
  const FIM_DE_DIA = ["pouso", "p46", "quadrado", "suspiro"];
  const praticasDoEstado = (id) => { const e = estado(id); return e ? [e.principal].concat(e.outras).map(pratica).filter(Boolean) : []; };

  /* trilhas: dias [título, o que fazer, técnica, pergunta da noite, prática guiada] */
  const TRILHAS = {
    presenca7: { nome: "7 Dias de Presença", tipo: "Trilha · Descobrir", peca: "os cinco estados", selo: "presenca7",
      sobre: "Uma prática por dia, de 2 a 5 minutos, e uma pergunta para a noite. Faça na ordem. Se falhar um dia, siga de onde parou. Não espere nada espetacular.",
      depois: "Leve adiante a prática que você escolheu no sétimo dia, e só ela. Quando quiser mais, o desafio de 21 dias está nas Práticas.",
      dias: [
        ["O primeiro respiro", "Três vezes hoje, pare e faça três respirações conscientes. Só isso.", "", "Em qual das pausas foi mais difícil parar?", "tresrespiros"],
        ["A arte de voltar", "Escolha uma atividade do dia (o café, o banho, uma caminhada) e fique nela. Quando a atenção fugir, volte.", "", "Quantas vezes você percebeu que tinha ido embora? Voltar foi com irritação ou com calma?", "retorno"],
        ["Deixar passar", "Quando um pensamento incômodo aparecer, não brigue nem alimente. Deixe passar como uma nuvem.", "", "Qual pensamento voltou mais? O que aconteceu quando você não lutou com ele?", "rio"],
        ["Parar de forçar", "Três vezes hoje, varra o corpo procurando tensão (ombros, mandíbula, mãos) e solte na expiração.", "", "Onde mora a sua tensão?", "varrer"],
        ["O momento único", "Viva um gesto comum por inteiro, sem celular, como se fosse a primeira e a última vez.", "", "Você notou algo novo nesse gesto?", "sentidos"],
        ["Ouvir de verdade", "Numa conversa de hoje, ouça sem preparar a resposta e sem tela por perto.", "", "Como a pessoa reagiu?", ""],
        ["O olhar de volta", "Releia os seis dias. Escolha UMA prática para levar adiante, e só ela.", "", "O que mudou? Qual prática você leva?", ""]
      ] },
    trabalho21: { nome: "21 Dias de Presença no Trabalho", tipo: "Trilha · Todo dia", peca: "o dia de trabalho", selo: "trabalho21",
      sobre: "Uma prática de 1 a 3 minutos por dia, no meio do expediente. Três regras: nunca pule dois dias seguidos; faça menos do que consegue (a versão mínima são três respirações); não busque resultado.",
      semanas: [[1, "Semana 1 · Pausar", "corpo e respiração"], [8, "Semana 2 · Voltar", "a mente"], [15, "Semana 3 · Habitar", "o dia inteiro"]],
      depois: "Dia 22: fique com uma prática só, no mesmo horário, e com uma de emergência (o suspiro ou os cinco sentidos). Repita o ciclo quando quiser.",
      dias: [
        ["Três respirações", "Três vezes no expediente, três respirações conscientes.", "", "", "tresrespiros"],
        ["Expiração longa", "Dois minutos de 4-6: puxe em 4, solte em 6.", "", "", "p46"],
        ["Pés no chão", "Três vezes, 30 segundos sentindo os pés no chão.", "", "", ""],
        ["O suspiro que descarrega", "Três suspiros: duas puxadas pelo nariz, uma soltada longa.", "", "", "suspiro"],
        ["Soltar os ombros", "Sempre que lembrar, deixe os ombros caírem na expiração.", "", "", "varrer"],
        ["Respiração em quadrado", "Três minutos de quadrado, antes de uma tarefa difícil.", "", "", "quadrado"],
        ["Vinte segundos entre tarefas", "Ao terminar uma tarefa, pare 20 segundos antes de começar a próxima.", "", "", ""],
        ["Uma coisa de cada vez", "Cinco minutos numa tarefa só, sem abrir outra aba.", "", "", ""],
        ["Nomear o pensamento", "Quando a cabeça fugir, dê um nome curto: planejando, lembrando, preocupando. E volte.", "", "", "noting"],
        ["O e-mail presente", "Três respirações antes de abrir os e-mails ou as mensagens.", "", "", "tresrespiros"],
        ["A mente que volta", "Três minutos de atenção na respiração, voltando quando fugir.", "", "", "retorno"],
        ["Soltar o que passou", "Depois de algo que deu errado, diga: já passou. E siga.", "", "", ""],
        ["Os cinco sentidos", "Uma vez no dia, 5 coisas que vê, 4 sons, 3 sensações.", "", "", "sentidos"],
        ["O intervalo real", "Três minutos de intervalo sem tela.", "", "", ""],
        ["A conversa presente", "Numa conversa de trabalho, ouça até o fim antes de responder.", "", "", ""],
        ["O café presente", "Um café ou uma água tomados por inteiro, sem tela.", "", "", "bebida"],
        ["Três gratidões específicas", "Três coisas boas do trabalho hoje, concretas: quem, onde, o quê.", "", "", "gratidao"],
        ["A gentileza consigo", "Num erro de hoje, fale consigo como falaria com um colega.", "", "", "autocompaixao"],
        ["O caminho consciente", "Três minutos de caminho (até a sala, o carro, o almoço) sentindo os passos.", "", "", ""],
        ["Encerrar o expediente", "No fim do dia de trabalho, diga: o trabalho fica aqui.", "", "", "soltardia"],
        ["O olhar de volta", "Releia os 20 dias e escolha UMA prática para continuar.", "", "Qual prática você leva?", ""]
      ] }
  };

  /* radar de 5 pontas (0 a 12 por estado), devolve os pontos do polígono */
  function pontosRadar(p, cx, cy, r) {
    return ESTADOS.map((e, i) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5, v = Math.max(0, Math.min(12, (p && p[e.id]) || 0)) / 12;
      return [Math.round((cx + Math.cos(a) * r * v) * 10) / 10, Math.round((cy + Math.sin(a) * r * v) * 10) / 10]; });
  }

  g.MichiPresenca = { ESTADOS, estado, PERGUNTAS, ESCALA, pontuar, nivel, NIVEL_TXT, leitura, resultadoCompleto, PRATICAS, pratica, montarRoteiro, duracaoSeg, minutos, ROTINAS, FIM_DE_DIA, praticasDoEstado, TRILHAS, pontosRadar };
})(typeof window !== "undefined" ? window : globalThis);
