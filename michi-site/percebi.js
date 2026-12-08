/* Percebi (8/12/2026, "Faça tudo" das ideias do protótipo https://claude.ai/artifact/NwPXEPueCVgKjKyj1wNbJF):
   regras puras (semana em luz, padrão do mês, palavra do dia, mês percebido, jeito de perceber e o resultado a dois,
   links que levam o conteúdo no endereço, horário da Pausa juntos) e os cartões em imagem para compartilhar
   (Stories 1080×1920 em canvas, vídeo de 9 s com MediaRecorder). window.Percebi; testado em autonomo/tests/check-percebi.js.
   Cuidados que valem para tudo: nada sai do app sem a pessoa escolher (o cartão abre para editar antes); o app não sugere
   postar em dia de energia baixa; nenhum número inventado (os contadores são os de verdade); "Percebi em você" sempre com nome. */
(function (root) {
  "use strict";
  const LUAS = ["🌑", "🌘", "🌗", "🌖", "🌕"];
  const lua = (e) => (e >= 1 && e <= 5 ? LUAS[e - 1] : "·");
  const chave = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const dt = (k) => { const [a, m, d] = String(k).split("-").map(Number); return new Date(a, m - 1, d); };
  const somaDias = (k, n) => { const d = dt(k); d.setDate(d.getDate() + n); return chave(d); };
  const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const nomeMes = (m) => MESES[+String(m).slice(5, 7) - 1] || "";
  const diaMes = (k) => +String(k).slice(8, 10) + " de " + nomeMes(k);
  /* um dia está registrado com energia, com o estado de chegada ou com uma frase (a energia é opcional desde 8/12/2026) */
  const temRegistro = (x) => !!(x && (x.energia || x.chegada || String(x.texto || "").trim()));
  const comEnergia = (dias) => Object.keys(dias || {}).filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k) && temRegistro(dias[k])).sort();

  /* ── Minha semana em luz: uma lua por dia da semana (segunda a domingo), "·" sem registro ── */
  function segundaDe(k) { const d = dt(k); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return chave(d); }
  function semanaEmLuz(dias, hoje) {
    const ini = segundaDe(hoje), out = [];
    for (let i = 0; i < 7; i++) { const k = somaDias(ini, i); out.push({ k, futuro: k > hoje, e: dias && dias[k] && dias[k].energia || 0, reg: temRegistro(dias && dias[k]) }); }
    return out;
  }
  function textoSemana(dias, hoje, url) {
    const s = semanaEmLuz(dias, hoje), n = s.filter((x) => x.reg).length;
    return "Minha semana em luz\n" + s.map((x) => (x.futuro ? "◽" : x.reg && !x.e ? "○" : lua(x.e))).join("") + "\nseg ter qua qui sex sáb dom · " + n + (n === 1 ? " dia percebido" : " dias percebidos") + (url ? "\n" + url : "");
  }

  /* ── palavras dos registros: minúsculas, sem as palavras de ligação; a palavra mostrada é a escrita mais comum ── */
  const semAcento = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const PARADAS = new Set(("hoje ontem amanha percebi perceber percebo percebendo dia dias coisa coisas muito muita muitos muitas mais menos quando porque porque " +
    "estava estou estar esta este esse essa isso isto aquilo aquele aquela fiquei ficar fico foi fui sera seria tinha tenho tive temos ter tem " +
    "para pela pelo pelos pelas com sem sobre entre ate desde depois antes ainda tambem so sempre nunca agora entao assim como onde qual quais " +
    "que quem cada outra outro outras outros mesmo mesma tudo todo toda todos todas nada algo alguem ninguem minha meu meus minhas sua seu suas seus " +
    "nossa nosso dele dela deles delas voce voces gente eles elas nos fazer feito fiz faz fazendo vez vezes bem mal bom boa pouco pouca ser sou era " +
    "sao estao estive estamos vai vou ia iam pode posso podia quero queria acho achei sei sabia ver vi vendo olhar dizer disse falar falei hora horas " +
    "manha tarde noite semana mes ano anos depois durante enquanto porem mas pois nem talvez acho parece parecia senti sinto sentir sentia").split(" "));
  function palavrasDe(texto) {
    return (String(texto || "").toLowerCase().match(/[a-zà-öø-ÿ]+/g) || []).filter((w) => w.length >= 4 && !PARADAS.has(semAcento(w)));
  }
  const textoDoDia = (x) => [x.texto, x.solto, x.flui, x.passo, x.frase].filter(Boolean).join(" ");
  function contarPalavras(textos) {
    const n = {}, forma = {};
    textos.forEach((t) => { const vistas = new Set(); palavrasDe(t).forEach((w) => { const s = semAcento(w); if (vistas.has(s)) return; vistas.add(s); n[s] = (n[s] || 0) + 1; forma[s] = forma[s] || {}; forma[s][w] = (forma[s][w] || 0) + 1; }); });
    return Object.keys(n).map((s) => ({ s, n: n[s], palavra: Object.keys(forma[s]).sort((a, b) => forma[s][b] - forma[s][a])[0] })).sort((a, b) => b.n - a.n || a.s.localeCompare(b.s));
  }

  /* ── Seu dia numa palavra (manhã): a palavra que mais volta nos dias de energia boa (4 ou 5) dos últimos 45 dias,
     se apareceu pelo menos 2 vezes; senão uma palavra do dia, dita como palavra do dia (nunca como se viesse dos registros) ── */
  const PALAVRAS_DIA = ["presença", "calma", "pausa", "leveza", "coragem", "gentileza", "paciência", "respiro", "começo", "silêncio", "confiança", "cuidado", "foco", "gratidão"];
  function palavraDoDia(dias, hoje) {
    const desde = somaDias(hoje, -45), bons = comEnergia(dias).filter((k) => k >= desde && k < hoje && dias[k].energia >= 4);
    const top = contarPalavras(bons.map((k) => textoDoDia(dias[k])))[0];
    if (top && top.n >= 2) return { palavra: top.palavra, dosRegistros: true, n: top.n, texto: "Nos seus dias de energia boa, “" + top.palavra + "” apareceu " + top.n + " vezes." };
    const i = Math.abs(Math.round((dt(hoje) - dt("2026-01-01")) / 864e5)) % PALAVRAS_DIA.length;
    return { palavra: PALAVRAS_DIA[i], dosRegistros: false, texto: "A palavra de hoje. Quando você tiver mais dias registrados, ela vem do que você escreve." };
  }

  /* ── Um padrão (mural de percepções): temas por palavras-chave, contados nos registros do mês ── */
  const TEMAS = [
    ["trabalho", "trabalho", /\b(trabalh\w*|reuni\w*|chefe|cliente\w*|escritorio|projeto\w*|e-?mail\w*|equipe|empresa|aula\w*|aluno\w*|expediente|prazo\w*|entrega\w*)\b/],
    ["familia", "família", /\b(famil\w*|mae|pai|filh[oa]s?|irma\w*|irmao\w*|esposa|marido|vo|avo\w*|sobrinh\w*|primo\w*|prima\w*)\b/],
    ["pausa", "pausa", /\b(pausa\w*|descans\w*|respir\w*|silencio|calma|parei|parar|sossego|folga|devagar|medit\w*)\b/],
    ["corpo", "corpo", /\b(corpo|caminh\w*|corr\w*|trein\w*|academia|yoga|ioga|dor|dores|alongu?\w*|bike|nad\w*|exercici\w*)\b/],
    ["sono", "sono", /\b(sono|dorm\w*|acordei|acordar|insonia|cochil\w*)\b/],
    ["amigos", "amigos", /\b(amig\w*|conversa\w*|risad\w*|ri muito)\b/],
    ["natureza", "natureza", /\b(sol|mar|praia|arvore\w*|chuva|ceu|natureza|parque|jardim|lua|vento|montanha\w*)\b/],
    ["celular", "celular e telas", /\b(celular|tela\w*|redes|instagram|whats\w*|notifica\w*|rolar|scroll)\b/],
    ["comida", "comida", /\b(comida|almo\w*|jant\w*|cafe|comer|comi|cozinh\w*|lanche)\b/]
  ];
  function temasDo(texto) { const t = " " + semAcento(texto) + " "; return TEMAS.filter((x) => x[2].test(t)).map((x) => x[0]); }
  const nomeTema = (id) => (TEMAS.find((x) => x[0] === id) || [])[1] || id;
  function padraoDoMes(dias, mes) {
    const ks = comEnergia(dias).filter((k) => k.startsWith(mes));
    if (ks.length < 3) return null;
    const por = {}, temas = {};
    ks.forEach((k) => { temas[k] = temasDo(textoDoDia(dias[k])); temas[k].forEach((t) => { (por[t] = por[t] || []).push(k); }); });
    const ord = Object.keys(por).sort((a, b) => por[b].length - por[a].length || TEMAS.findIndex((x) => x[0] === a) - TEMAS.findIndex((x) => x[0] === b));
    const nm = nomeMes(mes).replace(/^./, (c) => c.toUpperCase());
    if (ord.length && por[ord[0]].length >= 3) {
      const t1 = ord[0], ks1 = por[t1], dois = ord.slice(1).map((t) => ({ t, n: ks1.filter((k) => temas[k].includes(t)).length })).sort((a, b) => b.n - a.n)[0];
      return { tema: t1, n: ks1.length, total: ks.length, dias: ks1, texto: "Em " + nomeMes(mes) + ", " + ks1.length + " percepções falam de " + nomeTema(t1) + "." + (dois && dois.n >= 2 ? " " + dois.n + " delas, de " + nomeTema(dois.t) + "." : ""), titulo: nm };
    }
    const bons = ks.filter((k) => dias[k].energia >= 4);
    if (ks.length >= 5) return { tema: "", n: bons.length, total: ks.length, dias: bons, texto: "Em " + nomeMes(mes) + ", " + bons.length + " de " + ks.length + " dias tiveram energia boa (4 ou 5)." };
    return null;
  }

  /* ── Seu mês percebido: quatro cartões no fim do mês ── */
  function mesPercebido(dias, mes) {
    const ks = comEnergia(dias).filter((k) => k.startsWith(mes));
    if (!ks.length) return null;
    const top = contarPalavras(ks.map((k) => textoDoDia(dias[k])))[0];
    const melhor = ks.slice().sort((a, b) => (dias[b].energia || 0) - (dias[a].energia || 0) || a.localeCompare(b))[0];
    const comE = ks.filter((k) => dias[k].energia), media = comE.length ? comE.reduce((s, k) => s + dias[k].energia, 0) / comE.length : 0;
    return { mes, nome: nomeMes(mes), n: ks.length, palavra: top && top.n >= 2 ? top.palavra : "", vezesPalavra: top ? top.n : 0, melhorDia: melhor, melhorEnergia: dias[melhor].energia || 0, melhorTexto: String(dias[melhor].texto || "").trim(),
      luas: ks.map((k) => (dias[k].energia ? lua(dias[k].energia) : "○")).join(""), media: Math.round(media * 10) / 10, padrao: padraoDoMes(dias, mes) };
  }
  /* o mês aparece no Hoje nos 2 últimos dias dele e nos 6 primeiros do mês seguinte (o mês que terminou), com 5+ registros */
  function mesParaMostrar(dias, hoje) {
    const d = dt(hoje), fim = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(), atual = hoje.slice(0, 7);
    const ant = chave(new Date(d.getFullYear(), d.getMonth() - 1, 1)).slice(0, 7);
    const alvo = d.getDate() >= fim - 1 ? atual : d.getDate() <= 6 ? ant : "";
    return alvo && comEnergia(dias).filter((k) => k.startsWith(alvo)).length >= 5 ? alvo : "";
  }

  /* ── meu jeito de perceber (pelo teste "Onde está a sua presença?") e o resultado a dois ── */
  const JEITO = {
    A: { tipo: "voltar", curto: "volta", forca: "enxerga muitas possibilidades ao mesmo tempo", trava: "a cabeça vai para longe", ajuda: "trazer de volta para o agora com uma pergunta simples", ritmo: "pula de um assunto para outro", desc: "Sua cabeça vai longe com facilidade. Sua força é ver muitas saídas. Seu passo é perceber e voltar.", combina: "C" },
    B: { tipo: "soltar o controle", curto: "solta", forca: "se compromete e segura as pontas", trava: "o corpo aperta e tudo vira obrigação", ajuda: "organizar e dar segurança", ritmo: "quer tudo bem feito e no lugar", desc: "Você segura muita coisa ao mesmo tempo. Sua força é o compromisso. Seu passo é parar de segurar.", combina: "D" },
    C: { tipo: "viver o momento", curto: "saboreia", forca: "mantém a rotina de pé", trava: "os dias passam sem sabor", ajuda: "dar constância", ritmo: "segue no piloto automático", desc: "Seus dias andam no automático. Sua força é a constância. Seu passo é notar o momento que só acontece uma vez.", combina: "E" },
    D: { tipo: "deixar passar", curto: "deixa passar", forca: "sente fundo e nota cedo o que não vai bem", trava: "a cabeça volta ao que já passou", ajuda: "perceber o que o outro sente antes de ele falar", ritmo: "precisa de um tempo para digerir", desc: "Você sente tudo na hora e carrega por dias. Sua força é notar cedo. Seu passo é deixar passar.", combina: "E" },
    E: { tipo: "um passo de cada vez", curto: "dá um passo", forca: "tem energia para começar", trava: "quer tudo para agora", ajuda: "tirar as coisas do papel", ritmo: "quer resolver na hora", desc: "Você quer tudo agora. Sua força é começar. Seu passo é fazer menos, para durar.", combina: "B" }
  };
  function dominanteDe(p) { const ids = "ABCDE".split(""); if (!p) return null; const max = Math.max(...ids.map((k) => +p[k] || 0)); if (max <= 4) return null; return ids.find((k) => (+p[k] || 0) === max); }
  function meuJeito(p) {
    const id = dominanteDe(p); if (!id) return null; const j = JEITO[id];
    return { id, titulo: "Sou do tipo que precisa " + j.tipo, desc: j.desc, combina: "Combina com quem é do tipo " + JEITO[j.combina].tipo };
  }
  const nomeCurto = (n) => String(n || "").trim().split(/\s+/)[0].slice(0, 20) || "Você";
  function resultadoDupla(a, b) {
    const ia = dominanteDe(a && a.p), ib = dominanteDe(b && b.p), na = nomeCurto(a && a.n), nb = nomeCurto(b && b.n);
    if (!ia || !ib) return { titulo: na + " e " + nb, ajudam: "Um dos dois ficou sem um padrão forte no teste: está em paz com os cinco ou respondeu rápido demais. Vale refazer com calma.", esbarram: "", ia, ib };
    const ja = JEITO[ia], jb = JEITO[ib];
    if (ia === ib) return { ia, ib, titulo: na + " e " + nb + " precisam " + ja.tipo + ".",
      ajudam: "Vocês entendem a trava um do outro sem explicar: quando " + ja.trava + ", o outro sabe como é.",
      esbarram: "Quando os dois travam juntos, ninguém puxa o outro. Nesses dias, façam juntos uma pausa de 1 minuto." };
    return { ia, ib, titulo: na + " " + ja.curto + ". " + nb + " " + jb.curto + ".",
      ajudam: "Quando " + na + " trava, porque " + ja.trava + ", " + nb + " ajuda a " + jb.ajuda + ". E quando " + nb + " trava, porque " + jb.trava + ", " + na + " ajuda a " + ja.ajuda + ".",
      esbarram: na + " " + ja.ritmo + ". " + nb + " " + jb.ritmo + ". Combinem um sinal para avisar quando cada um precisa do seu jeito." };
  }

  /* ── links que levam o conteúdo no endereço (base64url de JSON, sem servidor) ── */
  function codificar(obj) {
    const b = unescape(encodeURIComponent(JSON.stringify(obj)));
    const s = typeof btoa === "function" ? btoa(b) : Buffer.from(b, "binary").toString("base64");
    return s.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function decodificar(s) {
    try { const b = String(s || "").replace(/-/g, "+").replace(/_/g, "/"); const bin = typeof atob === "function" ? atob(b) : Buffer.from(b, "base64").toString("binary"); const o = JSON.parse(decodeURIComponent(escape(bin))); return o && typeof o === "object" ? o : null; } catch (e) { return null; }
  }
  const limpo = (s, n) => String(s || "").replace(/\s+/g, " ").trim().slice(0, n);
  /* "Percebi em você": sempre com o nome de quem manda (nunca anônimo) e começa com algo bom */
  function validarElogio(o) { const de = limpo(o && o.de, 40), para = limpo(o && o.para, 40), t = limpo(o && o.t, 160); return de && para && t.length >= 3 ? { de, para, t } : null; }
  function validarTeste(o) { const n = limpo(o && o.n, 40), p = {}; if (!o || !o.p) return null; for (const k of "ABCDE") { const v = Math.round(+o.p[k]); if (!(v >= 0 && v <= 12)) return null; p[k] = v; } return { n: n || "Alguém", p }; }
  function validarCorrente(o) { const t = limpo(o && o.t, 160), id = String(o && o.id || ""); return t && /^[a-z0-9]{8,16}$/.test(id) ? { t, id } : null; }
  const novoId = () => Array.from({ length: 12 }, () => "abcdefghijkmnpqrstuvwxyz23456789"[Math.floor(Math.random() * 32)]).join("");

  /* ── Pausa juntos: um horário surpresa por dia, igual para todos, entre 10h e 18h45 (de 15 em 15 min), tirado da data.
     A mesma conta está em netlify/functions/_michi.js (pausaHorario), conferida no teste. ── */
  function pausaHorario(data) {
    let h = 2166136261; for (const c of String(data)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
    const m = 10 * 60 + (h % 36) * 15; return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
  }
  const minutos = (h) => +String(h).slice(0, 2) * 60 + +String(h).slice(3, 5);
  /* "agora" (HH:MM) dentro das 2 horas depois da pausa */
  function pausaAberta(data, agoraHM) { const d = minutos(agoraHM) - minutos(pausaHorario(data)); return d >= 0 && d < 120; }
  const pausaPassou = (data, agoraHM) => minutos(agoraHM) >= minutos(pausaHorario(data));

  /* ── desafios "percebendo": um tema por dia; escrever o dia no Hoje já marca ── */
  const TEMAS7 = [
    ["Uma cena", "Que cena de hoje ficou com você?"], ["O corpo", "O que você percebeu no seu corpo hoje?"], ["Uma pessoa", "O que você percebeu em alguém hoje?"],
    ["Uma pausa", "Em que momento você parou, mesmo que por um minuto?"], ["O que pesou", "O que pesou hoje, e o que dá para deixar ir?"],
    ["O que fluiu", "O que saiu fácil hoje, sem forçar?"], ["Você", "O que você percebeu sobre você nesta semana?"]
  ];
  const TEMAS30 = TEMAS7.concat([
    ["A manhã", "Como foi o começo do seu dia?"], ["A comida", "O que você percebeu numa refeição de hoje?"], ["O trabalho", "Em que momento do trabalho você esteve inteiro?"],
    ["Uma conversa", "Que conversa de hoje ficou com você?"], ["O cansaço", "Onde o cansaço apareceu hoje?"], ["A semana", "O que se repetiu nesta semana?"],
    ["Um lugar", "Em que lugar você se sentiu bem hoje?"], ["Uma escolha", "Que escolha pequena você fez hoje?"], ["A pressa", "Em que momento a pressa apareceu?"], ["O silêncio", "Teve um minuto de silêncio hoje? Como foi?"],
    ["Um gesto", "Que gesto de alguém você notou?"], ["Até aqui", "O que mudou desde o primeiro dia?"],
    ["O celular", "Como você e o celular estiveram hoje?"], ["A noite", "Como você chega ao fim deste dia?"], ["Um não", "Você disse um não hoje? Ou queria ter dito?"],
    ["Uma risada", "O que te fez rir hoje?"], ["O que permanece", "O que você leva destes dias?"], ["Um padrão", "Que padrão você já reconhece em você?"],
    ["Um passo", "Que passo pequeno você deu hoje?"], ["Gratidão", "Pelo que você agradece hoje?"],
    ["Recomeçar", "O que você recomeçaria amanhã?"], ["Uma frase", "Que frase resume os seus dias até aqui?"], ["Trinta dias", "Hoje eu percebi, depois de trinta dias, que…"]
  ]);
  const DESAFIOS = {
    percebendo7: { nome: "7 dias percebendo", tipo: "Desafio · 7 dias percebendo", peca: "Ichigo Ichie", selo: "percebi7", percebendo: true,
      sobre: "Um tema por dia, durante sete dias. Você escreve o seu “Hoje eu percebi…” no Hoje e o dia já fica marcado. No fim, o mural dos sete dias.",
      dias: TEMAS7.map((x) => [x[0], x[1], "", "", ""]) },
    percebendo30: { nome: "30 dias percebendo", tipo: "Desafio · 30 dias percebendo", peca: "Kaizen", selo: "percebi30", percebendo: true,
      sobre: "Trinta temas, um por dia, no seu tempo. Pulou um dia? Continua de onde parou: nada zera. No fim, o mural dos trinta dias.",
      dias: TEMAS30.map((x) => [x[0], x[1], "", "", ""]) }
  };
  /* uma palavra para o mural: a primeira palavra forte da nota, senão o tema */
  function palavraDaNota(nota, tema) { const w = palavrasDe(nota)[0]; return w || String(tema || "").toLowerCase(); }

  /* ═════ cartões em imagem (só no navegador) ═════ */
  const W = 1080, H = 1920;
  /* marca de 8/12/2026: ameixa, lavanda e marfim, com damasco nas paisagens; Spectral nas frases, Source Sans 3 no resto */
  const AMEIXA = "#3A1336", AMEIXA2 = "#55234F", AMEIXA0 = "#2A0C27", LAVANDA = "#DCC8F5", LAV_ESC = "#6E4C9A", LAV_FIO = "#B9A0DE", MARFIM = "#F8F1E8", DAMASCO = "#F2B38A";
  const SANS = '"Source Sans 3", system-ui, sans-serif', SERIF = 'Spectral, Georgia, "Times New Roman", serif';
  const FONTE = SANS, MAO = SERIF;
  function carregarFontes() {
    if (typeof document === "undefined" || !document.fonts) return Promise.resolve();
    return Promise.all(["700 60px \"Source Sans 3\"", "600 60px \"Source Sans 3\"", "500 80px Spectral", "italic 400 60px Spectral", "600 60px Spectral"].map((f) => document.fonts.load(f).catch(() => {}))).then(() => {});
  }
  function quebrar(ctx, texto, larg) {
    const linhas = []; String(texto || "").split("\n").forEach((par) => {
      let l = ""; par.split(/\s+/).filter(Boolean).forEach((w) => { const t = l ? l + " " + w : w; if (ctx.measureText(t).width > larg && l) { linhas.push(l); l = w; } else l = t; }); linhas.push(l);
    }); return linhas;
  }
  /* escreve um bloco de texto que cabe em maxLinhas, diminuindo a letra se precisar; devolve a altura usada */
  function bloco(ctx, texto, x, y, larg, o) {
    let tam = o.tam; let linhas;
    for (;;) { ctx.font = (o.peso || 600) + " " + tam + "px " + (o.fonte || FONTE); linhas = quebrar(ctx, texto, larg); if (linhas.length <= (o.max || 6) || tam <= 34) break; tam -= 6; }
    const alt = tam * (o.lh || 1.2); ctx.fillStyle = o.cor || "#fff"; ctx.textAlign = o.alinhar || "left"; ctx.textBaseline = "top";
    linhas.slice(0, (o.max || 6) + 2).forEach((l, i) => ctx.fillText(l, x, y + i * alt));
    return linhas.length * alt;
  }
  function ceu(ctx, cores) {
    const g = ctx.createLinearGradient(0, 0, 0, H); (cores || [AMEIXA, "#6B3A66", "#8C5A86", DAMASCO]).forEach((c, i, l) => g.addColorStop(i / (l.length - 1), c));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  /* o símbolo do Percebi (8/12/2026): duas curvas lavanda, ")(", com pontas arredondadas; h = altura; respira (-1..1) mexe o meio */
  function simbolo(ctx, cx, cy, h, cor, respira) {
    /* proporções do símbolo do Richard: altura total = h; as curvas se aproximam no meio sem se tocar; respira = -1..1 aproxima e afasta um pouco */
    const r = respira || 0, dx = h * 0.239, alto = h * 0.37, ctrl = h * (0.101 - r * 0.025);
    ctx.save(); ctx.strokeStyle = cor || LAVANDA; ctx.lineWidth = h * 0.264; ctx.lineCap = "round";
    [-1, 1].forEach((lado) => { ctx.beginPath(); ctx.moveTo(cx + lado * dx, cy - alto); ctx.quadraticCurveTo(cx + lado * ctrl, cy, cx + lado * dx, cy + alto); ctx.stroke(); });
    ctx.restore();
  }
  const sol = (ctx, x, y, r) => simbolo(ctx, x, y, r * 2.2, LAVANDA);
  /* assinatura discreta: símbolo + "Percebi by Alvor" */
  function assinatura(ctx, x, y, o) {
    o = o || {}; const tam = o.tam || 44, cor = o.cor || MARFIM;
    if (o.circulo) { ctx.beginPath(); ctx.arc(x + tam * 1.05, y, tam * 1.05, 0, Math.PI * 2); ctx.fillStyle = AMEIXA; ctx.fill(); simbolo(ctx, x + tam * 1.05, y, tam * 1.1, LAVANDA, o.respira); }
    else simbolo(ctx, x + tam * 0.6, y, tam * 1.35, LAVANDA, o.respira);
    const tx = x + (o.circulo ? tam * 2.5 : tam * 1.6);
    ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillStyle = cor;
    ctx.font = "500 " + tam + "px " + SERIF; ctx.fillText("Percebi", tx, y + 2);
    const w = ctx.measureText("Percebi ").width; ctx.font = "italic 400 " + Math.round(tam * 0.82) + "px " + SERIF; ctx.globalAlpha = 0.85; ctx.fillText("by Alvor", tx + w, y + 3); ctx.globalAlpha = 1;
  }
  function marca(ctx, x, y, cor) { assinatura(ctx, x, y + 40, { tam: 46, cor: cor || MARFIM }); }
  function rodape(ctx, texto, cor) { texto = String(texto || "").replace(/[a-z0-9.-]+\.netlify\.app( · )?|localhost:\d+( · )?|^(percebi · )/gi, "").replace(/^ · | · $/g, "") || "Percebi by Alvor"; ctx.font = "600 34px " + FONTE; ctx.fillStyle = cor || "rgba(255,255,255,.88)"; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic"; ctx.fillText(texto, 90, H - 110); }
  function novoCanvas() { const c = document.createElement("canvas"); c.width = W; c.height = H; return c; }
  function rotulo(ctx, t, x, y, cor) { ctx.font = "800 34px " + FONTE; ctx.fillStyle = cor || "rgba(255,255,255,.85)"; ctx.textAlign = "left"; ctx.textBaseline = "top"; ctx.fillText(String(t).toUpperCase(), x, y); }
  function caixa(ctx, x, y, w, h, r, cor) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); ctx.fillStyle = cor; ctx.fill(); }

  /* d = { tipo, texto, energia, url, palavra, sub, nome, para, de, titulo, desc, combina, ajudam, esbarram, itens, pagina, total } */
  function cartao(d) {
    const c = novoCanvas(), ctx = c.getContext("2d"), host = String(d.url || "").replace(/^https?:\/\//, "").replace(/\/$/, "");
    if (d.tipo === "percepcao") {
      ceu(ctx); marca(ctx, 90, 120);
      rotulo(ctx, "Hoje eu percebi…", 90, 640); ctx.font = "800 60px " + FONTE;
      bloco(ctx, d.texto, 90, 720, 900, { tam: 104, peso: 600, fonte: MAO, max: 7, lh: 1.12 });
      if (d.energia) { ctx.font = "120px serif"; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic"; ctx.fillText(lua(d.energia), 84, H - 250); }
      rodape(ctx, (host || "percebi") + " · escreva a sua");
    } else if (d.tipo === "corrente") {
      ceu(ctx, ["#7B4A80", "#B98AB8", DAMASCO]);
      ctx.save(); ctx.translate(W / 2, H / 2 - 40); ctx.rotate(-0.035); caixa(ctx, -440, -420, 880, 840, 48, MARFIM);
      ctx.font = "800 36px " + FONTE; ctx.fillStyle = LAV_ESC; ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.fillText("ADICIONE O SEU", 0, -360);
      ctx.font = "800 64px " + FONTE; ctx.fillStyle = AMEIXA; ctx.fillText("Hoje eu percebi…", 0, -290);
      bloco(ctx, d.texto, 0, -180, 760, { tam: 84, fonte: MAO, max: 6, cor: AMEIXA, alinhar: "center", lh: 1.12 });
      if (d.sub) { ctx.font = "700 32px " + FONTE; ctx.fillStyle = AMEIXA2; ctx.textAlign = "center"; ctx.fillText(d.sub, 0, 330); }
      ctx.restore(); marca(ctx, 90, 120); rodape(ctx, (host || "percebi") + " · escreva a sua");
    } else if (d.tipo === "palavra") {
      ceu(ctx, [MARFIM, "#FBF7F1"]); marca(ctx, 90, 120, AMEIXA); rotulo(ctx, "Seu dia numa palavra", 90, 620, LAV_ESC);
      bloco(ctx, d.palavra, 90, 700, 900, { tam: 190, peso: 800, max: 2, cor: "#7B4A80", lh: 1.02 });
      bloco(ctx, d.sub || "", 90, 1180, 900, { tam: 46, peso: 500, max: 5, cor: AMEIXA });
      rodape(ctx, host || "percebi", "#7A6577");
    } else if (d.tipo === "bomdia") {
      ceu(ctx, [DAMASCO, "#B98AB8", "#6B3A66"]); marca(ctx, 90, 120); rotulo(ctx, "Bom dia", 90, 640);
      bloco(ctx, d.texto, 90, 720, 900, { tam: 100, fonte: MAO, max: 8, lh: 1.12 }); rodape(ctx, "Percebi · uma frase por dia" + (host ? " · " + host : ""));
    } else if (d.tipo === "teste") {
      ceu(ctx); marca(ctx, 90, 120); rotulo(ctx, "Meu jeito de perceber", 90, 520);
      const a = bloco(ctx, d.titulo, 90, 600, 900, { tam: 104, peso: 800, max: 4, lh: 1.06 });
      bloco(ctx, d.desc, 90, 640 + a, 900, { tam: 46, peso: 500, max: 6, cor: "rgba(255,255,255,.92)" });
      if (d.combina) { caixa(ctx, 90, 1460, 900, 140, 32, "rgba(255,255,255,.18)"); bloco(ctx, d.combina, 130, 1500, 820, { tam: 40, peso: 700, max: 2 }); }
      rodape(ctx, (host || "percebi") + " · faça o seu");
    } else if (d.tipo === "dupla") {
      ceu(ctx); marca(ctx, 90, 120); rotulo(ctx, "Como vocês percebem", 90, 380);
      let y = 450 + bloco(ctx, d.titulo, 90, 450, 900, { tam: 84, peso: 800, max: 4, lh: 1.08 }) + 50;
      [["Onde vocês se ajudam", d.ajudam], ["Onde vocês se esbarram", d.esbarram]].forEach(([t, x]) => { if (!x) return; rotulo(ctx, t, 90, y); y += 60 + bloco(ctx, x, 90, y + 56, 900, { tam: 42, peso: 500, max: 7 }) + 50; });
      rodape(ctx, (host || "percebi") + " · façam o de vocês");
    } else if (d.tipo === "elogio") {
      ceu(ctx, ["#6B3A66", "#7B4A80", DAMASCO]); marca(ctx, 90, 120); rotulo(ctx, (d.de || "Alguém") + " percebeu em você", 90, 640);
      bloco(ctx, d.texto, 90, 720, 900, { tam: 100, fonte: MAO, max: 7, lh: 1.12 }); rodape(ctx, "Para " + (d.para || "você") + " · " + (host || "percebi"));
    } else if (d.tipo === "mes") {
      ceu(ctx); marca(ctx, 90, 120); rotulo(ctx, "Seu " + d.nome + " percebido · " + d.pagina + " de 4", 90, 260);
      for (let i = 0; i < 4; i++) caixa(ctx, 90 + i * 230, 330, 210, 8, 4, i < d.pagina ? MARFIM : "rgba(255,255,255,.35)");
      if (d.pagina === 1) { bloco(ctx, String(d.n), 90, 700, 900, { tam: 300, peso: 800, max: 1 }); bloco(ctx, d.n === 1 ? "percepção em " + d.nome : "percepções em " + d.nome, 90, 1040, 900, { tam: 64, peso: 700, max: 2 }); }
      if (d.pagina === 2) { bloco(ctx, "A palavra que mais voltou", 90, 640, 900, { tam: 48, peso: 600, max: 2 }); bloco(ctx, d.palavra || "presença", 90, 740, 900, { tam: 170, peso: 800, max: 2, lh: 1 }); bloco(ctx, d.palavra ? d.vezes + " vezes nos seus registros" : "ainda sem uma palavra que se repete", 90, 1120, 900, { tam: 44, peso: 500, max: 2 }); }
      if (d.pagina === 3) { bloco(ctx, "Seu dia de mais energia", 90, 560, 900, { tam: 48, peso: 600, max: 2 }); bloco(ctx, d.melhor, 90, 650, 900, { tam: 110, peso: 800, max: 2 }); if (d.texto) bloco(ctx, "“" + d.texto + "”", 90, 960, 900, { tam: 78, fonte: MAO, max: 6, lh: 1.12 }); }
      if (d.pagina === 4) { bloco(ctx, "A energia de cada dia", 90, 560, 900, { tam: 48, peso: 600, max: 2 }); ctx.font = "84px serif"; const ls = Array.from(d.luas || ""); ls.forEach((l, i) => { ctx.textAlign = "left"; ctx.textBaseline = "top"; ctx.fillText(l, 90 + (i % 8) * 112, 660 + Math.floor(i / 8) * 112); }); bloco(ctx, "energia média " + String(d.media).replace(".", ","), 90, 680 + Math.ceil(ls.length / 8) * 112 + 40, 900, { tam: 44, peso: 600, max: 2 }); }
      rodape(ctx, (host || "percebi") + " · o seu mês percebido");
    } else if (d.tipo === "mural") {
      ceu(ctx); marca(ctx, 90, 120); rotulo(ctx, d.titulo || "Mural", 90, 420);
      const it = (d.itens || []).slice(0, 30), cols = it.length > 10 ? 3 : 2, w = (900 - (cols - 1) * 24) / cols, h = it.length > 10 ? 110 : 150;
      it.forEach((t, i) => { const x = 90 + (i % cols) * (w + 24), y = 500 + Math.floor(i / cols) * (h + 22); caixa(ctx, x, y, w, h, 26, "rgba(255,255,255,.16)"); ctx.font = "800 26px " + FONTE; ctx.fillStyle = "rgba(255,255,255,.75)"; ctx.textAlign = "left"; ctx.textBaseline = "top"; ctx.fillText(String(i + 1), x + 22, y + 16); bloco(ctx, t, x + 22, y + (h > 120 ? 54 : 44), w - 44, { tam: h > 120 ? 62 : 46, fonte: MAO, max: 1 }); });
      rodape(ctx, (host || "percebi") + " · " + (d.sub || "desafio concluído"));
    }
    return c;
  }

  /* ═════ formatos de compartilhar uma percepção: Post, Story, Fio e Vídeo (8/12/2026) ═════
     Só o texto escolhido pela pessoa entra na arte: sem nome, energia, histórico, endereço técnico, avatar ou contadores. */
  const POST = 1080;
  /* acha o maior tamanho de letra em que o texto cabe na caixa; null quando nem o mínimo cabe (aí o editor oferece o fio).
     Mínimos: 72 px no Post e 76 px no Story (cerca de 24 px na tela do celular); abaixo disso a frase fica pequena demais para ler no feed. */
  function ajustar(ctx, texto, larg, alt, o) {
    const max = o.max || 150, min = o.min || 56, lh = o.lh || 1.12, fonte = o.fonte || SERIF, peso = o.peso || 500;
    for (let tam = max; tam >= min; tam -= 4) {
      ctx.font = peso + " " + tam + "px " + fonte; const linhas = quebrar(ctx, texto, larg);
      if (linhas.length * tam * lh <= alt && linhas.every((l) => ctx.measureText(l).width <= larg + 2)) return { tam, linhas, lh, fonte, peso };
    }
    return null;
  }
  function escrever(ctx, aj, x, y, cor) { ctx.font = aj.peso + " " + aj.tam + "px " + aj.fonte; ctx.fillStyle = cor; ctx.textAlign = "left"; ctx.textBaseline = "top"; aj.linhas.forEach((l, i) => ctx.fillText(l, x, y + i * aj.tam * aj.lh)); return aj.linhas.length * aj.tam * aj.lh; }
  function canvasDe(w, h, alvo) { const c = alvo || document.createElement("canvas"); if (c.width !== w) c.width = w; if (c.height !== h) c.height = h; return c; }
  /* POST e cartão do FIO: marfim, texto ameixa à esquerda, cabeçalho compacto com o símbolo no círculo; parte = { i, n } no fio */
  function artePost(texto, o, alvo) {
    o = o || {}; const c = canvasDe(POST, POST, alvo), ctx = c.getContext("2d"), m = 96;
    ctx.fillStyle = MARFIM; ctx.fillRect(0, 0, POST, POST);
    assinatura(ctx, m, m + 46, { tam: 40, cor: AMEIXA, circulo: true });
    if (o.parte) { ctx.font = "600 38px " + SANS; ctx.fillStyle = AMEIXA; ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.fillText(o.parte.i + "/" + o.parte.n, POST - m, m + 48); }
    ctx.fillStyle = LAV_FIO; ctx.fillRect(m, m + 128, POST - 2 * m, 4);
    const topo = m + 196, base = POST - m - (o.convite ? 92 : 0);
    const aj = ajustar(ctx, String(texto || "").trim(), POST - 2 * m, base - topo, { max: o.parte ? 112 : 150, min: 72, lh: 1.1 });
    const usado = aj || { tam: 56, lh: 1.1, fonte: SERIF, peso: 500, linhas: (ctx.font = "500 56px " + SERIF, quebrar(ctx, texto, POST - 2 * m)).slice(0, Math.floor((base - topo) / 61.6)) };
    escrever(ctx, usado, m, topo, AMEIXA);
    if (o.convite) { ctx.font = "600 40px " + SANS; ctx.fillStyle = LAV_ESC; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic"; ctx.fillText("Escreva a sua · Hoje eu percebi…", m, POST - m + 6); }
    c.cabe = !!aj; return c;
  }
  /* montanhas em tinta no terço de baixo, com o damasco atrás; t (segundos) desliza as camadas devagar no vídeo */
  function montanhas(ctx, W2, H2, t) {
    const topo = H2 * 0.66, g = ctx.createRadialGradient(W2 * 0.62, topo + 90, 20, W2 * 0.62, topo + 90, W2 * 0.75);
    g.addColorStop(0, "rgba(242,179,138,.55)"); g.addColorStop(0.45, "rgba(242,179,138,.16)"); g.addColorStop(1, "rgba(242,179,138,0)");
    ctx.fillStyle = g; ctx.fillRect(0, topo - 260, W2, H2 - topo + 260);
    const camadas = [["rgba(214,190,232,.16)", 60, 60, 0.006], ["rgba(170,128,190,.24)", 150, 75, 0.008], ["rgba(118,72,128,.38)", 260, 90, 0.0105], ["rgba(70,30,70,.62)", 380, 95, 0.013], ["rgba(42,12,39,.9)", 500, 90, 0.017]];
    camadas.forEach(([cor, dy, amp, f], i) => {
      const off = (t || 0) * (6 + i * 7), y0 = topo + dy; ctx.beginPath(); ctx.moveTo(0, H2);
      for (let x = 0; x <= W2; x += 12) { const xx = x + off; const y = y0 - amp * (0.55 * Math.sin(xx * f + i * 1.7) + 0.3 * Math.sin(xx * f * 2.3 + i) + 0.15 * Math.sin(xx * f * 5.1 + i * 3)); ctx.lineTo(x, y); }
      ctx.lineTo(W2, H2); ctx.closePath(); ctx.fillStyle = cor; ctx.fill();
    });
  }
  /* STORY e quadro do VÍDEO: ameixa, "Hoje eu percebi" acima da frase, montanhas embaixo; fora das áreas que as redes cobrem (topo 250, rodapé 340) */
  function arteStory(texto, o, alvo, t) {
    o = o || {}; const c = canvasDe(W, H, alvo), ctx = c.getContext("2d"), m = 96;
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, AMEIXA0); g.addColorStop(0.55, AMEIXA); g.addColorStop(1, "#4A1D45"); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    montanhas(ctx, W, H, t);
    const resp = t == null ? 0 : Math.sin((t / 9) * Math.PI * 4);
    assinatura(ctx, m, 290, { tam: 44, cor: MARFIM, respira: resp });
    ctx.font = "italic 400 54px " + SERIF; ctx.fillStyle = "rgba(248,241,232,.92)"; ctx.textAlign = "left"; ctx.textBaseline = "top"; ctx.fillText("Hoje eu percebi", m, 440);
    ctx.fillStyle = LAV_FIO; ctx.fillRect(m, 528, 300, 4);
    const topo = 590, base = H * 0.66 - (o.convite ? 120 : 40);
    const aj = ajustar(ctx, String(texto || "").trim(), W - 2 * m, base - topo, { max: 150, min: 76, lh: 1.08 });
    const usado = aj || { tam: 64, lh: 1.08, fonte: SERIF, peso: 500, linhas: (ctx.font = "500 64px " + SERIF, quebrar(ctx, texto, W - 2 * m)).slice(0, Math.floor((base - topo) / 69)) };
    const altura = escrever(ctx, usado, m, topo, MARFIM);
    if (o.convite) { ctx.font = "600 44px " + SANS; ctx.fillStyle = LAVANDA; ctx.textAlign = "left"; ctx.textBaseline = "top"; ctx.fillText("Escreva a sua →", m, Math.min(topo + altura + 56, base + 60)); }
    c.cabe = !!aj; return c;
  }
  /* divide um texto longo em partes para o fio (frases inteiras, até ~140 letras por parte, no máximo 6 partes) */
  function dividirEmPartes(texto, limite) {
    limite = limite || 140; const t = String(texto || "").replace(/\s+/g, " ").trim(); if (!t) return [];
    const frases = t.match(/[^.!?…]+[.!?…]+["”»)]*|[^.!?…]+$/g) || [t], partes = [];
    frases.map((f) => f.trim()).filter(Boolean).forEach((f) => {
      if (f.length > limite) { let l = ""; f.split(" ").forEach((w) => { if ((l + " " + w).trim().length > limite && l) { partes.push(l.trim()); l = w; } else l = (l + " " + w).trim(); }); if (l) partes.push(l); return; }
      const ult = partes[partes.length - 1]; if (ult && (ult + " " + f).length <= limite) partes[partes.length - 1] = ult + " " + f; else partes.push(f);
    });
    if (partes.length <= 6) return partes;
    return partes.slice(0, 5).concat([partes.slice(5).join(" ")]);
  }
  /* VÍDEO de 9 s: a frase legível desde o primeiro quadro, montanhas deslizando devagar e o símbolo respirando */
  function videoQuadro(texto, o, alvo, t) { return arteStory(texto, o, alvo, t); }
  async function gravarVideoStory(texto, o, aoProgresso) {
    await carregarFontes();
    const c = canvasDe(W, H), ctx = c.getContext("2d");
    const tipos = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"], mime = tipos.find((m) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) || "";
    const st = c.captureStream(30), rec = new MediaRecorder(st, mime ? { mimeType: mime, videoBitsPerSecond: 6e6 } : undefined), partes = [];
    rec.ondataavailable = (e) => { if (e.data && e.data.size) partes.push(e.data); };
    const fim = new Promise((ok) => { rec.onstop = ok; });
    arteStory(texto, o, c, 0); rec.start(250);
    const t0 = performance.now();
    await new Promise((ok) => { const passo = () => { const t = (performance.now() - t0) / 1000; arteStory(texto, o, c, Math.min(t, 9)); if (aoProgresso) aoProgresso(Math.min(1, t / 9)); if (t >= 9) ok(); else requestAnimationFrame(passo); }; requestAnimationFrame(passo); });
    rec.stop(); await fim; void ctx;
    return new Blob(partes, { type: (rec.mimeType || mime || "video/webm").split(";")[0] });
  }
  const paraBlob = (c, tipo) => new Promise((ok) => c.toBlob((b) => ok(b), tipo || "image/png"));

  /* ── vídeo de 9 s: três cenas (3 s cada) com a frase da pessoa; sem música (a pessoa põe a dela no Reels/TikTok) ── */
  function videoSuportado() { return typeof MediaRecorder !== "undefined" && typeof HTMLCanvasElement !== "undefined" && !!HTMLCanvasElement.prototype.captureStream; }
  function cenaVideo(ctx, cenas, t) {
    const i = Math.min(2, Math.floor(t / 3)), dentro = t - i * 3, alfa = Math.min(1, dentro / 0.6), c = cenas[i];
    ctx.fillStyle = c.fundo; ctx.fillRect(0, 0, W, H);
    if (i === 0) ceu(ctx);
    ctx.globalAlpha = alfa; bloco(ctx, c.texto, W / 2, 760 - (1 - alfa) * 40, 880, { tam: i === 1 ? 104 : 96, fonte: i === 1 ? MAO : FONTE, peso: i === 1 ? 600 : 800, alinhar: "center", max: 6, lh: 1.12 });
    if (i === 2) { sol(ctx, W / 2, 1320, 70); ctx.font = "800 56px " + FONTE; ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.fillText("Percebi", W / 2, 1420); }
    ctx.globalAlpha = 1;
  }
  async function gravarVideo(linhas, aoProgresso) {
    await carregarFontes();
    const c = novoCanvas(), ctx = c.getContext("2d"), cenas = [{ fundo: "#2B2350", texto: "POV: hoje eu percebi…" }, { fundo: "#3D3560", texto: "…" + linhas[0] }, { fundo: "#C9472E", texto: linhas[1] || "e guardei." }];
    const tipos = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"], mime = tipos.find((m) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) || "";
    const st = c.captureStream(30), rec = new MediaRecorder(st, mime ? { mimeType: mime, videoBitsPerSecond: 6e6 } : undefined), partes = [];
    rec.ondataavailable = (e) => { if (e.data && e.data.size) partes.push(e.data); };
    const fim = new Promise((ok) => { rec.onstop = ok; });
    cenaVideo(ctx, cenas, 0); rec.start(250);
    const t0 = performance.now();
    await new Promise((ok) => { const passo = () => { const t = (performance.now() - t0) / 1000; cenaVideo(ctx, cenas, Math.min(t, 8.99)); if (aoProgresso) aoProgresso(Math.min(1, t / 9)); if (t >= 9) ok(); else requestAnimationFrame(passo); }; requestAnimationFrame(passo); });
    rec.stop(); await fim;
    const tipo = (rec.mimeType || mime || "video/webm").split(";")[0];
    return new Blob(partes, { type: tipo });
  }

  /* compartilhar arquivos pelo celular (Web Share) ou baixar; devolve "compartilhado" | "baixado" | "cancelado" */
  async function compartilhar(arquivos, texto) {
    const files = arquivos.map((a) => new File([a.blob], a.nome, { type: a.blob.type }));
    if (navigator.canShare && navigator.share && navigator.canShare({ files })) {
      try { await navigator.share(Object.assign({ files }, texto ? { text: texto } : {})); return "compartilhado"; } catch (e) { if (e && e.name === "AbortError") return "cancelado"; }
    }
    files.forEach((f) => { const a = document.createElement("a"); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); });
    return "baixado";
  }

  root.Percebi = { LUAS, lua, semanaEmLuz, textoSemana, palavrasDe, contarPalavras, palavraDoDia, temasDo, padraoDoMes, mesPercebido, mesParaMostrar, JEITO, dominanteDe, meuJeito, resultadoDupla,
    codificar, decodificar, validarElogio, validarTeste, validarCorrente, novoId, pausaHorario, pausaAberta, pausaPassou, TEMAS7, TEMAS30, DESAFIOS, palavraDaNota, nomeMes, diaMes,
    carregarFontes, cartao, paraBlob, videoSuportado, gravarVideo, compartilhar,
    temRegistro, artePost, arteStory, videoQuadro, gravarVideoStory, dividirEmPartes, simbolo, CORES: { AMEIXA, AMEIXA2, AMEIXA0, LAVANDA, LAV_ESC, LAV_FIO, MARFIM, DAMASCO } };
})(typeof window !== "undefined" ? window : globalThis);
