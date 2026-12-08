/* Percebi · programa "Decisões Aprendidas" (7/12/2026, pedido do Richard: "Faça" a etapa 1 do plano Alvor).
   O programa de 6 semanas do documento https://claude.ai/artifact/Ao2EyGFUu1zqYhrUo3mgbd, para fazer sozinho dentro do Percebi:
   7 dias de observação, seis semanas (uma por vez), as três práticas guiadas e o retorno de 30 dias.
   Os dados ficam em perfil.decisoes (só da pessoa; nenhum facilitador vê). Só conteúdo e funções puras:
   o index.html desenha as telas; os testes do node leem este arquivo direto. */
(function (g) {
  "use strict";

  const SOBRE = "Observar uma decisão que você repete, entender de onde ela veio e testar, com cuidado, outro jeito de agir quando fizer sentido.";
  const NAO_E = "Não é terapia e não promete riqueza, cura nem mudança de personalidade. Você escolhe o que escreve, e só você vê.";
  const COMO = [
    ["7 dias", "Observar a situação que se repete, sem mudar nada"],
    ["Semana 1", "Uma decisão real e uma exceção"],
    ["Semana 2", "A regra por trás dela e o valor que você quer manter"],
    ["Semana 3", "Da certeza a uma previsão, e um teste pequeno"],
    ["Semana 4", "Ensaiar a frase e o que fazer com a culpa, a pressa, o medo ou a vergonha"],
    ["Semana 5", "Levar para outro contexto"],
    ["Semana 6", "Manter, ajustar ou deixar de lado"],
    ["30 dias depois", "Olhar de novo para os números e para a sua vida"]
  ];
  const EXEMPLOS = [
    "alguém me pede trabalho fora do horário combinado",
    "eu preciso dizer o preço do meu trabalho",
    "eu poderia pedir ajuda em vez de fazer sozinho",
    "chego em casa e a cabeça continua no trabalho",
    "eu poderia mostrar um projeto meu a alguém"
  ];

  /* as três práticas do programa (texto da Parte 2 do documento); entram em MichiPresenca.PRATICAS */
  const PRATICAS = [
    { id: "dancora", nome: "Atenção com âncora", para: "Semana 1 e quando quiser treinar o voltar.", faz: "Escolher uma âncora (os pés, os sons ou a respiração), notar quando a atenção sai, dizer para onde foi e voltar. De olhos abertos, se preferir.",
      sinal: "Um momento da semana em que você percebeu \"estou na reunião de ontem\" e voltou para o que fazia.",
      roteiro: [["Encontre uma posição em que você fique estável. Pode fechar os olhos ou deixar o olhar pousado num ponto do chão. As duas formas funcionam.", 4],
        ["Escolha uma âncora: a sensação dos pés no chão, os sons do lugar ou o ar entrando e saindo. Fique com ela.", 20],
        ["Em algum momento a atenção vai sair. Isso não é erro. É o que você está treinando.", 6],
        ["Quando perceber que saiu, diga por dentro, numa palavra, para onde ela foi: passado, futuro, julgamento, plano. E volte para a âncora.", 40],
        ["Se precisar voltar dez vezes, são dez repetições do treino.", 40],
        ["Agora amplie a atenção para o lugar inteiro: sons, luz, o peso do corpo.", 10],
        ["Quando quiser, abra os olhos ou levante o olhar.", 3]] },
    { id: "dpausa", nome: "Pausa antes da decisão", para: "Semanas 2 e 4, e antes de responder a um pedido.", faz: "Separar o fato, o que o corpo sente, a previsão e as opções antes de responder. Na vida, cabe em 30 segundos ou num \"te respondo em dez minutos\".",
      sinal: "Uma vez em que você ganhou alguns segundos antes de responder, mesmo que tenha respondido igual.",
      roteiro: [["Traga à mente uma decisão pequena que você vai ter de tomar esta semana. Uma de verdade.", 6],
        ["Primeiro, o fato. O que aconteceu ou vai acontecer, sem adjetivos.", 10],
        ["Agora o corpo. Onde você sente essa decisão? Peito, estômago, garganta, ombros? Só note.", 10],
        ["A previsão. O que você acha que vai acontecer se agir diferente do costume? Diga a frase inteira por dentro.", 10],
        ["As opções. Quais são, além do sim e do não? Pedir um prazo, negociar uma parte, perguntar mais.", 15],
        ["Solte o ar devagar, uma vez. Você não precisa decidir agora. Só viu a decisão inteira.", 4]] },
    { id: "dtransicao", nome: "Do trabalho para casa", para: "Semana 5 e no fim de qualquer dia de trabalho.", faz: "Anotar a pendência mais importante de amanhã, sentir os pés, ouvir três sons e escolher uma pergunta para quem você vai encontrar.",
      sinal: "Uma conversa da noite de que você lembra os detalhes, ou alguém de casa que comenta algo.",
      roteiro: [["Pegue papel ou o celular. Escreva a única pendência mais importante de amanhã e o primeiro passo dela. Só uma.", 30],
        ["Se a sua cabeça quiser voltar a isso hoje à noite, você pode dizer: está anotado.", 4],
        ["Sinta os pés. Note três sons ao seu redor.", 15],
        ["Pense em quem você vai encontrar agora. Qual pergunta você gostaria de fazer a essa pessoa, para ouvir a resposta inteira?", 10],
        ["Quando chegar, faça essa pergunta. Se a mente voltar para o trabalho no meio da conversa, note e volte para a voz de quem está falando.", 4]] }
  ];

  /* campos: t = texto, n = número de 0 a 100, o = opções; d = depois do teste */
  const SEMANAS = [
    { n: 1, titulo: "Uma decisão real e uma exceção", peca: "Estar presente · Ichigo Ichie", kj: "一会", pratica: "dancora",
      objetivo: "Escrever a decisão que se repete e uma vez em que você agiu diferente.",
      explica: "Muitas decisões que parecem jeito de ser foram aprendidas. Elas protegeram você em algum momento: de perder renda, de ficar de fora, de passar vergonha. Você não precisa jogar essas regras fora. Só olhar para uma delas com calma e descobrir se ainda serve em todas as situações em que aparece.",
      campos: [
        { id: "filme", t: "t", r: "Conte a última vez, como se fosse um filme", a: "Onde você estava, quem falou, o que você disse." },
        { id: "tempo", t: "t", r: "Quanto tempo passou entre o pedido e a sua resposta?", a: "Segundos, minutos, um dia." },
        { id: "excecao", t: "t", r: "Uma vez em que você agiu diferente", a: "Não lembra? Uma vez em que hesitou, mesmo dizendo sim. A hesitação já é uma exceção." },
        { id: "diferente", t: "t", r: "O que estava diferente naquele dia?", a: "A pessoa, o lugar, o seu cansaço, o que estava em jogo." },
        { id: "regra", t: "t", r: "Se essa decisão fosse uma regra escrita, qual seria a frase?", a: "Ex.: \"nunca diga não a quem paga\"." }],
      tarefa: "Continue anotando cada vez que a situação aparecer. Faça a Atenção com âncora três vezes nesta semana.",
      criterio: "Você consegue dizer uma situação concreta e uma exceção. \"Eu sou assim\" ainda não basta; \"quando minha chefe pede na sexta à tarde, respondo sim em segundos; uma vez, de férias, respondi depois e disse não\" basta." },
    { n: 2, titulo: "A regra por trás e o valor que fica", peca: "Soltar · Mujō", kj: "無常", pratica: "dpausa",
      objetivo: "Escrever a regra em três camadas e o valor que você quer manter dela.",
      explica: "Toda regra aprendida tem três camadas: o que as pessoas diziam (\"dinheiro não é tudo\"), o que elas faziam (trabalhavam em dois empregos) e o que a situação realmente exigia (pagar as contas sem ajuda). Quase sempre há um valor bom escondido na regra, como cuidar da família ou ser responsável. A ideia é manter o valor e soltar a parte que já não serve.",
      campos: [
        { id: "dizia", t: "t", r: "Na sua casa ou no seu primeiro trabalho, o que se dizia sobre isso?" },
        { id: "faziam", t: "t", r: "E o que as pessoas faziam de fato?" },
        { id: "exigia", t: "t", r: "O que a situação exigia de verdade naquela época?" },
        { id: "protegia", t: "t", r: "O que essa regra protegia?" },
        { id: "valor", t: "t", r: "Que valor dessa regra você quer manter?" },
        { id: "mudou", t: "t", r: "Hoje, o que mudou nas suas condições?", a: "Renda, agenda, quem depende de você, o seu trabalho." },
        { id: "naoMudou", t: "t", r: "E o que não mudou?", a: "Esta pergunta separa uma regra antiga de uma condição real de hoje. As duas contam." }],
      tarefa: "Use a Pausa antes da decisão em pelo menos uma oportunidade real. Não precisa mudar a resposta: só fazer a pausa.",
      criterio: "Você nomeia o valor que quer manter e separa uma parte da regra que é herança de uma parte que é condição de hoje." },
    { n: 3, titulo: "Da certeza à previsão", peca: "Sem forçar · Mui Shizen", kj: "自然", pratica: "dancora",
      objetivo: "Escrever uma previsão com número e fazer um teste pequeno, reversível e de risco aceitável.",
      explica: "Uma certeza diz \"se eu cobrar o preço cheio, vou perder o cliente\". Uma previsão diz \"de cinco clientes a quem eu disser o preço cheio, acho que quatro vão desistir\". A previsão pode ser conferida. O teste é pequeno de propósito: dá para desfazer, e o pior resultado é algo que você aguenta. Se o teste põe a sua renda, a sua segurança ou o seu emprego em risco real, escolha outro.",
      campos: [
        { id: "certeza", t: "t", r: "Qual frase você tem certeza que vai acontecer?" },
        { id: "crenca", t: "n", r: "Quanto você acredita nela, de 0 a 100?" },
        { id: "previsao", t: "t", r: "A mesma frase como previsão, com número", a: "Ex.: \"de 5 pedidos, acho que em 4 a pessoa vai se irritar se eu pedir 10 minutos\"." },
        { id: "teste", t: "t", r: "O teste: o que, com quem e quando", a: "Diminua até você pensar: esse eu faço. Comece por quem traz menos risco." },
        { id: "certa", t: "t", r: "O que contaria como previsão certa?" },
        { id: "errada", t: "t", r: "E como previsão errada?" },
        { id: "pior", t: "t", r: "Se o pior acontecer, no dia seguinte eu…" },
        { id: "aconteceu", t: "t", d: 1, r: "O que aconteceu, como num filme" },
        { id: "confirmou", t: "o", d: 1, r: "A previsão se confirmou?", op: ["Sim", "Em parte", "Não"] },
        { id: "crencaDepois", t: "n", d: 1, r: "Quanto você acredita nela agora, de 0 a 100?" },
        { id: "aprendi", t: "t", d: 1, r: "O que você aprendeu?", a: "Se o que você temia aconteceu, também ensina: você aguentou? Trouxe alguma informação útil?" },
        { id: "custo", t: "t", d: 1, r: "Teve custo para você ou para outra pessoa?" }],
      tarefa: "Faça o teste uma vez. Preencha o antes agora e o depois quando acontecer. Dica: escreva o teste como o passo do Kaizen no check-in; no dia seguinte o Percebi pergunta se deu.",
      criterio: "Previsão escrita com número, teste com data e o que contaria como acerto ou erro." },
    { n: 4, titulo: "Treinar o momento difícil", peca: "Um passo · Kaizen", kj: "改善", pratica: "dpausa",
      objetivo: "Ter pronta a frase do teste, uma resposta para a emoção que mais atrapalha e um plano se–então.",
      explica: "Saber o padrão não garante agir diferente na hora. No momento, o corpo reage antes e a resposta antiga sai pronta. Por isso você decide antes o que vai dizer e o que fazer com a culpa ou com a pressa, e treina em voz alta até a frase sair sem esforço.",
      campos: [
        { id: "segundo", t: "t", r: "No teste, em que segundo exato ficou mais difícil?" },
        { id: "emocao", t: "o", r: "Qual emoção apareceu ali?", op: ["Culpa", "Pressa", "Medo", "Vergonha", "Outra"] },
        { id: "dizia", t: "t", r: "O que essa emoção dizia para você fazer?" },
        { id: "frase", t: "t", r: "A frase curta que você vai dizer nesse segundo", a: "Ex.: \"vou olhar a agenda e te respondo em dez minutos\"." },
        { id: "paraSi", t: "t", r: "O que você vai dizer a si mesmo quando a emoção aparecer", a: "Culpa: \"sentir culpa não quer dizer que fiz algo errado; quer dizer que mudei um costume\". Pressa: \"posso responder em dez minutos\". Medo: \"eu previ o pior; vou ver o que acontece de fato\". Vergonha: \"dizer o meu preço é informação, não exagero\"." },
        { id: "seEntao", t: "t", r: "Seu plano: se ___, então ___", a: "Ex.: \"se minha chefe pedir algo depois das 17h, então digo que vou olhar a agenda\"." },
        { id: "seEntao2", t: "t", r: "E se a emoção aparecer depois: se ___, então ___", a: "Ex.: \"se a culpa vier, então leio a minha frase e faço três respirações\"." },
        { id: "usou", t: "t", d: 1, r: "Em quantas oportunidades você usou o plano? O que ajudou?" },
        { id: "atrapalhou", t: "t", d: 1, r: "O que atrapalhou?" }],
      tarefa: "Diga a frase em voz alta três vezes, de preferência com alguém fazendo o pedido do jeito real (e insistindo uma vez: \"mas é só hoje\"). Use o plano em pelo menos duas oportunidades.",
      criterio: "Você diz a frase sem ler, tem o plano se–então completo e sabe qual emoção mais atrapalha." },
    { n: 5, titulo: "Levar para outro contexto", peca: "Voltar · Zanshin", kj: "残心", pratica: "dtransicao",
      objetivo: "Escolher um segundo contexto, diferente do primeiro, e ajustar o plano a ele.",
      explica: "O que funcionou com um cliente pode não funcionar com a sua mãe, nem com o diretor, nem num mês em que o dinheiro está curto. Cada contexto muda o que está em jogo. Por isso, nesta semana, você escolhe de propósito um contexto diferente e ajusta o plano. Adiar o teste com um motivo claro também é uma boa decisão.",
      campos: [
        { id: "contexto", t: "o", r: "Em qual destes a sua decisão também aparece?", op: ["Intimidade (alguém próximo)", "Urgência (pouco tempo)", "Autoridade (alguém com poder)", "Risco material (perda concreta)"] },
        { id: "dificil", t: "t", r: "O que fica mais difícil lá?" },
        { id: "serve", t: "t", r: "Qual parte do seu plano ainda serve? Qual precisa mudar?" },
        { id: "ambiente", t: "t", r: "Que mudança no ambiente tornaria o novo jeito mais fácil?", a: "Deixar a agenda à vista, combinar com um colega, desligar as notificações às 19h." },
        { id: "apoio", t: "t", r: "Quem pode apoiar você nesse contexto?" },
        { id: "adiar", t: "t", r: "Nesse contexto, adiar o teste seria mais sensato? Por quê?" },
        { id: "teste", t: "t", r: "O teste neste contexto: o que, com quem e quando" },
        { id: "aconteceu", t: "t", d: 1, r: "O que aconteceu?" },
        { id: "aprendi", t: "t", d: 1, r: "O que mudou entre os dois contextos? O que você aprendeu?" }],
      tarefa: "Um teste no segundo contexto, uma mudança no ambiente e a prática Do trabalho para casa em três fins de dia.",
      criterio: "Você descreve o que mudou entre os dois contextos e qual parte do plano ajustou. Adiar com motivo claro conta." },
    { n: 6, titulo: "Manter, ajustar ou deixar de lado", peca: "A volta inteira", kj: "円", pratica: "",
      objetivo: "Decidir, com os seus registros, o que manter, ajustar ou deixar, e preparar a volta para a semana difícil.",
      explica: "Mudar um costume tem custo. Às vezes vale, às vezes não vale agora. Você decide, com os seus próprios números, o que manter, o que ajustar e o que deixar de lado sem culpa. E prepara a volta para a semana em que tudo der errado, porque ela vai vir. Recaída faz parte: em pesquisa sobre hábitos, perder um dia não zerou o processo.",
      campos: [
        { id: "custo", t: "t", r: "Qual foi o custo de agir diferente? Para você e para os outros." },
        { id: "ganho", t: "t", r: "O que você ganhou que não esperava?" },
        { id: "manter", t: "t", r: "O que você vai manter?" },
        { id: "ajustar", t: "t", r: "O que vai ajustar?" },
        { id: "deixar", t: "t", r: "O que vai deixar de lado, por agora?" },
        { id: "sinal", t: "t", r: "Como você vai saber que teve uma semana difícil?" },
        { id: "retomada", t: "t", r: "A menor coisa que você faz para voltar", a: "Ex.: \"abro o Percebi, faço um check-in de uma frase e escolho um teste pequeno\". Depois de 4 dias sem registro, o Percebi diz \"bem-vindo de volta\": use esse momento." },
        { id: "mudanca", t: "t", r: "O que mudou de forma reconhecível na sua vida, fora do app?" }],
      tarefa: "Escolha a prática que mais serviu e siga com ela. Daqui a 30 dias, o Percebi abre o retorno.",
      criterio: "Você decide sobre cada parte do plano com base nos seus registros e tem um plano de volta concreto." }
  ];
  const RETORNO = { titulo: "Retorno de 30 dias",
    explica: "Trinta dias depois, você olha de novo. Não para dar nota, e sim para ver o que ficou, o que voltou e o que custou.",
    campos: [
      { id: "continua", t: "t", r: "O que ainda está acontecendo do que você decidiu manter?" },
      { id: "voltou", t: "t", r: "O que voltou ao costume antigo? Em que situação?" },
      { id: "dificil", t: "t", r: "Teve uma semana difícil? Usou o plano de volta?" },
      { id: "mudanca", t: "t", r: "Que mudança na sua vida você reconhece hoje e que não existia antes?" },
      { id: "fezMal", t: "t", r: "Algo deste programa fez mal ou custou mais do que valeu?" },
      { id: "diria", t: "t", r: "O que você diria a alguém que vai começar?" }] };
  /* quando a pessoa entende o padrão mas repete na hora (seção 2.10, com as palavras do participante) */
  const REPETI = [
    ["A situação apareceu de verdade?", "Às vezes não era a sua oportunidade. Confira a frase que você escreveu."],
    ["A pausa coube?", "Com urgência real, treine uma pausa menor: \"me dá um minuto\"."],
    ["Faltou informação?", "Se você não sabia a agenda, o preço ou o risco, o passo é buscar a informação, não ter mais coragem."],
    ["A frase estava pronta?", "Se não, volte ao ensaio da Semana 4: três vezes em voz alta antes."],
    ["O lugar puxou para o costume?", "Responder por escrito em vez de na hora, deixar a agenda à vista: mudar o ambiente pode valer mais que esforço."],
    ["O teste era grande demais?", "Diminua até pensar: esse eu faço."],
    ["As condições mudaram?", "Se a renda apertou ou o risco aumentou, repetir o costume pode ter sido a decisão certa. Marque como \"de propósito\"."],
    ["Está pesado demais?", "Se vier angústia forte ou lembranças difíceis, procure atendimento. CVV 188, 24 horas."]
  ];
  const FRASE_REPETI = "Você percebeu depois. Na próxima, talvez perceba durante. Depois, antes. Essa é a ordem normal.";

  /* tipos de anotação de uma oportunidade */
  const MARCAS = {
    fiz: { nome: "Fiz o que eu queria", curto: "fiz" },
    antigo: { nome: "Fiz como sempre", curto: "como sempre" },
    desvio: { nome: "Fiz como sempre, de propósito", curto: "de propósito", ajuda: "Por um motivo bom: urgência real, risco alto. Não é falha." },
    nada: { nome: "Hoje não apareceu", curto: "não apareceu" }
  };
  const MAX_MARCAS = 400, MAX_TXT = 800;

  /* datas AAAA-MM-DD */
  const dataDe = (k) => { const [a, m, d] = String(k).split("-").map(Number); return new Date(Date.UTC(a, m - 1, d)); };
  const iso = (x) => x.toISOString().slice(0, 10);
  const somar = (k, n) => { const x = dataDe(k); x.setUTCDate(x.getUTCDate() + n); return iso(x); };
  const dias = (a, b) => Math.round((dataDe(b) - dataDe(a)) / 864e5);
  const maior = (a, b) => (a > b ? a : b);

  function novo(hoje, oportunidade, acao) {
    return { inicio: hoje, oportunidade: String(oportunidade || "").trim().slice(0, 300), acao: String(acao || "").trim().slice(0, 300), marcas: [], semanas: {} };
  }
  /* quando cada semana abre: a 1ª no fim da observação; as outras, depois da anterior concluída e pelo menos 7 dias depois de ela abrir */
  function aberturas(dec) {
    const ab = {}; if (!dec || !dec.inicio) return ab;
    ab[1] = somar(dec.inicio, 7);
    for (let n = 2; n <= 6; n++) { const ant = (dec.semanas || {})[n - 1]; if (!ant || !ant.concluida) break; ab[n] = maior(ant.concluida, somar(ab[n - 1], 7)); }
    return ab;
  }
  function estado(dec, hoje) {
    if (!dec || !dec.inicio) return { fase: "inicio" };
    const ab = aberturas(dec), sem = dec.semanas || {}, s6 = sem[6] && sem[6].concluida;
    const base = { ab, obsFim: ab[1], diaObs: Math.min(7, dias(dec.inicio, hoje) + 1) };
    if (dec.retorno && dec.retorno.concluido) return Object.assign(base, { fase: "fim", retornoEm: somar(s6, 30) });
    if (s6) { const em = somar(s6, 30); return Object.assign(base, { fase: hoje >= em ? "retorno" : "depois", retornoEm: em, faltam: Math.max(0, dias(hoje, em)) }); }
    if (hoje < ab[1]) return Object.assign(base, { fase: "observacao", faltam: dias(hoje, ab[1]) });
    let n = 1; while (n < 6 && sem[n] && sem[n].concluida) n++;
    if (!ab[n] || hoje < ab[n]) return Object.assign(base, { fase: "espera", n, abreEm: ab[n], faltam: ab[n] ? dias(hoje, ab[n]) : 0 });
    return Object.assign(base, { fase: "semana", n });
  }
  /* uma oportunidade anotada; "não apareceu" só uma vez por dia e sai quando a situação aparece no mesmo dia */
  function marcar(dec, hoje, tipo, nota) {
    if (!MARCAS[tipo]) return dec;
    let m = (dec.marcas || []).slice();
    if (tipo === "nada") { if (m.some((x) => x.em === hoje)) return dec; }
    else m = m.filter((x) => !(x.em === hoje && x.t === "nada"));
    const x = { em: hoje, t: tipo }; if (nota) x.nota = String(nota).trim().slice(0, 200);
    m.push(x); if (m.length > MAX_MARCAS) m = m.slice(-MAX_MARCAS);
    return Object.assign({}, dec, { marcas: m });
  }
  function desfazer(dec, hoje) {
    const m = (dec.marcas || []).slice(); for (let i = m.length - 1; i >= 0; i--) if (m[i].em === hoje) { m.splice(i, 1); break; }
    return Object.assign({}, dec, { marcas: m });
  }
  /* conta as marcas de [de, ate] (inclusive); a proporção usa só as vezes em que a situação apareceu */
  function contar(marcas, de, ate) {
    const c = { fiz: 0, antigo: 0, desvio: 0, nada: 0 };
    (marcas || []).forEach((x) => { if ((!de || x.em >= de) && (!ate || x.em <= ate) && c[x.t] !== undefined) c[x.t]++; });
    c.vezes = c.fiz + c.antigo + c.desvio; c.pct = c.vezes ? Math.round((c.fiz / c.vezes) * 100) : null;
    return c;
  }
  /* os três momentos de comparação da avaliação (Parte 4): observação, semanas 5 e 6, os 30 dias depois */
  function periodos(dec, hoje) {
    if (!dec || !dec.inicio) return [];
    const ab = aberturas(dec), sem = dec.semanas || {}, s6 = sem[6] && sem[6].concluida, out = [];
    out.push({ id: "base", nome: "Os 7 dias de observação", de: dec.inicio, ate: somar(dec.inicio, 6) });
    if (ab[5]) out.push({ id: "fim", nome: "Semanas 5 e 6", de: ab[5], ate: s6 || hoje, aberto: !s6 });
    if (s6) out.push({ id: "retorno", nome: "Os 30 dias depois", de: somar(s6, 1), ate: somar(s6, 30), aberto: hoje < somar(s6, 30) });
    return out.map((p) => Object.assign(p, { c: contar(dec.marcas, p.de, p.ate) }));
  }
  const fracao = (c) => (c.vezes ? c.fiz + " de " + c.vezes : "nenhuma vez");
  /* respostas: só texto curto, número de 0 a 100 ou uma das opções */
  function limparRespostas(def, resp) {
    const out = {}; if (!def || !resp) return out;
    def.campos.forEach((f) => {
      const v = resp[f.id]; if (v === undefined || v === null || v === "") return;
      if (f.t === "n") { const n = Math.round(Number(v)); if (Number.isFinite(n) && n >= 0 && n <= 100) out[f.id] = n; }
      else if (f.t === "o") { if (f.op.includes(v)) out[f.id] = v; }
      else { const s = String(v).trim().slice(0, MAX_TXT); if (s) out[f.id] = s; }
    });
    return out;
  }
  const semana = (n) => SEMANAS.find((s) => s.n === Number(n)) || null;
  /* responder uma semana (a aberta ou uma já feita); concluir só a aberta */
  function responder(dec, n, resp, concluir, hoje) {
    const def = semana(n); if (!def) return dec;
    const sem = Object.assign({}, dec.semanas || {}), atual = sem[n] || {};
    const x = Object.assign({}, atual, { resp: limparRespostas(def, resp) }); /* a tela manda todos os campos: o que ficou em branco sai */
    if (concluir && !x.concluida) x.concluida = hoje;
    sem[n] = x; return Object.assign({}, dec, { semanas: sem });
  }
  function responderRetorno(dec, resp, concluir, hoje) {
    const r = Object.assign({}, dec.retorno || {}), resp2 = limparRespostas(RETORNO, resp);
    r.resp = resp2; if (concluir && !r.concluido) r.concluido = hoje;
    return Object.assign({}, dec, { retorno: r });
  }
  const concluido = (dec) => !!(dec && dec.semanas && dec.semanas[6] && dec.semanas[6].concluida);
  /* resumo curto para a IA do Percebi (sem as respostas inteiras) */
  function paraIA(dec, hoje) {
    const e = estado(dec, hoje); if (e.fase === "inicio") return "";
    const ps = periodos(dec, hoje).map((p) => p.nome + ": " + fracao(p.c)).join("; ");
    const v = dec.semanas && dec.semanas[2] && dec.semanas[2].resp && dec.semanas[2].resp.valor;
    return "Programa Decisões Aprendidas (" + (e.fase === "observacao" ? "observação" : e.fase === "semana" || e.fase === "espera" ? "semana " + e.n + " de 6" : "concluído") + "). Oportunidade: " + (dec.oportunidade || "") + (dec.acao ? ". O que quer fazer: " + dec.acao : "") + (v ? ". Valor a manter: " + v : "") + ". Vezes em que fez o que queria: " + ps + ".";
  }

  if (g.MichiPresenca && Array.isArray(g.MichiPresenca.PRATICAS)) PRATICAS.forEach((p) => { if (!g.MichiPresenca.PRATICAS.some((x) => x.id === p.id)) g.MichiPresenca.PRATICAS.push(p); });
  g.MichiDecisoes = { SOBRE, NAO_E, COMO, EXEMPLOS, PRATICAS, SEMANAS, RETORNO, REPETI, FRASE_REPETI, MARCAS, MAX_MARCAS, novo, aberturas, estado, marcar, desfazer, contar, periodos, fracao, limparRespostas, semana, responder, responderRetorno, concluido, paraIA, somar, dias };
})(typeof window !== "undefined" ? window : globalThis);
