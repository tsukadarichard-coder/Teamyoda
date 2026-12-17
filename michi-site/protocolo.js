/* Percebi · Protocolo de 28 dias (17/12/2026, pedido do Richard: "Aonde isso se conversa com o percebi?" → "Sigo suas duas sugestões").
   O protocolo simples do caderno (caderno-alvor.netlify.app) dentro do Percebi: entrada de 1 minuto, semana 1 com uma prática curta
   por dia (sem preparação) e semanas 2 a 4 com uma preparação de 4 minutos antes da situação, num calendário fixo equilibrado.
   Cada dia: a prática e "Você fez o que queria na situação?". No dia 29, com × sem preparação e qual preparação ajudou mais.
   Dados em perfil.protocolo (só da pessoa). Só conteúdo e funções puras: o index.html desenha as telas. */
(function (g) {
  "use strict";

  const FRASE5 = { A: "Minha cabeça vive em outro lugar", B: "Vivo tenso, forçando as coisas", C: "Os dias passam no automático", D: "Fico preso no que já passou", E: "Começo com tudo e logo abandono" };
  const EXEMPLO = {
    A: ["quando eu sentar para a tarefa principal do dia", "deixar o celular em outro cômodo e trabalhar 25 minutos nela"],
    B: ["quando eu perceber os ombros ou a mandíbula apertados no trabalho", "parar, soltar na expiração três vezes e só então seguir"],
    C: ["no primeiro café ou refeição do dia", "comer sem tela e notar três coisas do momento"],
    D: ["quando eu errar ou me criticar", "anotar o fato e escrever uma frase gentil para mim"],
    E: ["quando eu sentar para o projeto principal", "trabalhar 10 minutos nele antes de abrir qualquer outra coisa"]
  };
  const COMO = [
    ["Hoje, 1 minuto", "Escolha uma situação do seu dia e o que você quer fazer nela."],
    ["Semana 1", "Uma prática curta por dia (1 a 5 minutos), guiada pela tela. Depois da situação, um toque: fiz, em parte, não fiz ou não apareceu."],
    ["Semanas 2 a 4", "4 minutos de preparação pouco antes da situação, guiados pela tela. Depois, o mesmo toque."],
    ["Dia 29", "O Percebi mostra se você agiu mais com a preparação do que sem, e qual preparação ajudou mais."]
  ];
  const SIT = [["fiz", "Fiz"], ["parte", "Em parte"], ["nao", "Não fiz"], ["naoapareceu", "Não apareceu"]];
  const SITX = { fiz: "Fiz", parte: "Em parte", nao: "Não fiz", naoapareceu: "Não apareceu" };

  /* semana 1: os 7 Dias de Presença, com as práticas guiadas que o Percebi já tem */
  const BASE = [
    ["O primeiro respiro", "Três vezes hoje, pare e faça três respirações conscientes.", "tresrespiros"],
    ["A arte de voltar", "Numa atividade do dia (café, banho, caminhada), fique nela. Quando a mente fugir, volte.", "retorno"],
    ["Deixar passar", "Quando vier um pensamento incômodo, não brigue nem alimente: deixe passar como nuvem.", "rio"],
    ["Parar de forçar", "Três vezes hoje, procure tensão no corpo e solte na expiração.", "varrer"],
    ["O momento único", "Viva um gesto comum por inteiro, como se fosse a primeira e a última vez.", "sentidos"],
    ["Ouvir de verdade", "Numa conversa de hoje, ouça sem preparar a resposta e sem tela.", "som"],
    ["O olhar de volta", "Olhe para os seis dias e escolha UMA prática para manter.", "zolhar"]
  ];

  /* as quatro preparações (4 minutos: duas partes de 2 minutos) e o calendário fixo:
     cada letra em todas as semanas, uma vez em cada dia da semana, nunca duas iguais seguidas */
  const PREP = {
    A: { nome: "Pausa", d: "0 a 2 min: sente-se e respire naturalmente. 2 a 4 min: continue sentado, deixando os pensamentos passar." },
    B: { nome: "Respiração", d: "0 a 2 min: respire devagar, cinco tempos para puxar e cinco para soltar, se for confortável. 2 a 4 min: volte ao ritmo natural." },
    C: { nome: "Imaginação", d: "0 a 2 min: sente-se e respire naturalmente. 2 a 4 min: imagine pelos seus olhos a situação de hoje, com o instante de dúvida, até fazer a sua parte." },
    D: { nome: "Combinação", d: "0 a 2 min: a respiração de B. 2 a 4 min: volte ao ritmo natural e imagine a mesma cena de C." }
  };
  const CAL = "BDCADBACABDCACDBDBACDACACBDB";
  const LETRAS = ["A", "B", "C", "D"];
  const letra = (d) => (d >= 8 && d <= 28 ? CAL[d - 8] : null);

  /* tempo de leitura igual ao do player (presenca.js): cerca de 2,3 palavras por segundo */
  const leituraSeg = (t) => Math.ceil(String(t).split(/\s+/).filter(Boolean).length / 2.3) + 1;
  /* uma parte com as frases espalhadas até completar `seg` segundos */
  function parte(frases, seg) {
    const lei = frases.reduce((a, f) => a + leituraSeg(f), 0), resto = Math.max(0, seg - lei), cada = Math.floor(resto / frases.length);
    return frases.map((f, i) => [f, cada + (i === frases.length - 1 ? resto - cada * frases.length : 0)]);
  }
  const C55 = [["Puxe em cinco", 5, "dentro"], ["Solte em cinco", 5, "fora"]];
  function lenta(seg) { const f = "Respire mais devagar: cinco tempos para puxar, cinco para soltar. Sem prender o ar."; return [[f, 0], { ciclo: C55, vezes: Math.max(1, Math.round((seg - leituraSeg(f)) / 10)) }]; }
  const semPonto = (s) => String(s || "").trim().replace(/[.!…]+$/, "");
  function imaginar(oport, acao, seg, abre) {
    const op = semPonto(oport) || "a situação de hoje", ac = semPonto(acao) || "a sua parte";
    return parte((abre ? [abre] : []).concat(["Imagine pelos seus olhos: " + op + ".", "Onde você está? O que vê, o que ouve?", "Chega o instante de dúvida, a vontade de fazer o de sempre. Perceba.", "Agora faça a sua parte: " + ac + ".", "Deixe em aberto a reação da outra pessoa."]), seg);
  }
  /* a preparação como prática guiada do Percebi (com a situação da pessoa dentro) */
  function preparacao(l, oport, acao) {
    const nat1 = parte(["Sente-se de um jeito confortável.", "Respire naturalmente.", "Não ensaie a situação. Só fique aqui."], 120);
    const p = { id: "prep" + String(l).toLowerCase(), nome: l + " · " + PREP[l].nome, para: "4 minutos, pouco antes da situação.", faz: PREP[l].d, prep: l };
    if (l === "A") p.partes = [{ nome: "Respiração natural", roteiro: nat1 }, { nome: "Deixar passar", roteiro: parte(["Continue sentado.", "Deixe os pensamentos passar, sem segurar nenhum.", "Se a mente for para a situação, volte para a respiração."], 120) }];
    else if (l === "B") p.partes = [{ nome: "Respiração lenta", roteiro: lenta(120) }, { nome: "Ritmo natural", roteiro: parte(["Solte a contagem.", "Volte ao seu ritmo natural.", "Continue sentado. Não ensaie a situação."], 120) }];
    else if (l === "C") p.partes = [{ nome: "Respiração natural", roteiro: nat1 }, { nome: "Imaginação", roteiro: imaginar(oport, acao, 120) }];
    else p.partes = [{ nome: "Respiração lenta", roteiro: lenta(120) }, { nome: "Imaginação", roteiro: imaginar(oport, acao, 120, "Volte ao ritmo natural.") }];
    p.partes.push({ nome: "Para terminar", roteiro: [["Diga para si: " + fraseDe(oport, acao), 3]] });
    return p;
  }

  /* "Quando acontecer…, vou…" sem repetir "quando" */
  function fraseDe(o, a) {
    o = semPonto(o); a = semPonto(a); if (!o && !a) return "";
    const ini = /^(quando|no|na|nos|nas|ao|antes|depois|sempre|se)\b/i.test(o);
    return (o ? (ini ? o.charAt(0).toUpperCase() + o.slice(1) : "Quando acontecer " + o) + ", " : "") + (a ? "vou " + a.replace(/^vou\s+/i, "") : "") + ".";
  }

  const somar = (k, n) => { const [a, m, d] = k.split("-").map(Number), x = new Date(a, m - 1, d + n); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
  const entre = (a, b) => { const p = (k) => { const [y, m, d] = k.split("-").map(Number); return Date.UTC(y, m - 1, d); }; return Math.round((p(b) - p(a)) / 86400000); };
  const ativo = (p) => !!(p && p.inicio && !p.fechado);
  const dia = (p, hoje) => (p && p.inicio ? entre(p.inicio, hoje) + 1 : 0);
  const reg = (p, d) => (p && p.dias && p.dias[d]) || {};
  const doDia = (d) => (d <= 7 ? { tipo: "base", n: d, titulo: BASE[d - 1][0], faz: BASE[d - 1][1], id: BASE[d - 1][2] } : { tipo: "prep", n: d, l: letra(d), titulo: letra(d) + " · " + PREP[letra(d)].nome, faz: PREP[letra(d)].d });

  const MAX = 300;
  const limpo = (s, n) => String(s == null ? "" : s).trim().slice(0, n || MAX);
  function novo(dom, oport, acao, hoje) { return { v: 1, inicio: hoje, dom: FRASE5[dom] ? dom : "A", oport: limpo(oport), acao: limpo(acao), dias: {} }; }
  function marcar(p, d, campo, valor) {
    const dias = Object.assign({}, p.dias || {}), r = Object.assign({}, dias[d] || {});
    if (campo === "sit") { if (valor && SITX[valor]) r.sit = valor; else delete r.sit; }
    else if (campo === "feito") { if (valor) r.feito = 1; else delete r.feito; }
    else if (campo === "fato") { const s = limpo(valor, 600); if (s) r.fato = s; else delete r.fato; }
    dias[d] = r; return Object.assign({}, p, { dias });
  }

  function contas(p) {
    const z = () => ({ ap: 0, fiz: 0, parte: 0, prat: 0 }), R = { s1: z(), s2: z(), L: { A: z(), B: z(), C: z(), D: z() } };
    for (let d = 1; d <= 28; d++) {
      const r = reg(p, d), gr = d <= 7 ? R.s1 : R.s2, L = letra(d);
      const add = (x) => { if (r.feito) x.prat++; if (r.sit && r.sit !== "naoapareceu") { x.ap++; if (r.sit === "fiz") x.fiz++; if (r.sit === "parte") x.parte++; } };
      add(gr); if (L && r.feito) add(R.L[L]);
    }
    return R;
  }
  const pct = (x) => (x.ap ? Math.round((x.fiz / x.ap) * 100) : null);
  function leitura(R) {
    if (R.s1.ap < 3 || R.s2.ap < 5) return "";
    const df = pct(R.s2) - pct(R.s1);
    return df >= 15 ? "Com a preparação você agiu bem mais vezes. Vale manter." : df >= 5 ? "Com a preparação você agiu um pouco mais. Vale testar mais uma volta." : df > -5 ? "Quase igual com e sem preparação. Talvez a situação ou a ação precisem mudar." : "Você agiu menos com a preparação. Vale trocar a situação, a ação ou o horário da prática.";
  }
  const melhor = (R) => LETRAS.filter((l) => R.L[l].ap >= 3).sort((x, y) => pct(R.L[y]) - pct(R.L[x]) || x.localeCompare(y))[0] || null;

  /* resumo curto para a IA do Percebi */
  function paraIA(p, hoje) {
    if (!ativo(p)) return "";
    const d = Math.min(dia(p, hoje), 29), R = contas(p), fr = (x) => (x.ap ? x.fiz + " de " + x.ap : "a situação ainda não apareceu");
    return "Protocolo de 28 dias (dia " + Math.min(d, 28) + (d > 28 ? ", terminado" : "") + "). Intenção: " + fraseDe(p.oport, p.acao) + " Fez o que queria: semana 1 sem preparação, " + fr(R.s1) + "; semanas 2 a 4 com preparação, " + fr(R.s2) + ".";
  }

  /* a prática do sétimo dia (olhar para a semana), no formato do player do Percebi */
  const ZOLHAR = { id: "zolhar", nome: "O olhar de volta", para: "Sétimo dia do protocolo.", faz: "Olhar para os seis dias e escolher uma prática para manter.",
    roteiro: parte(["Sente-se. Você vai olhar para a semana.", "Dias 1 a 3: três respirações, a arte de voltar, deixar passar. Qual foi mais fácil? Qual pegou?"], 100)
      .concat(parte(["Dias 4 a 6: soltar a tensão, o momento único, ouvir de verdade. O que você notou de diferente?"], 70))
      .concat(parte(["Qual prática você leva adiante? Escolha uma só.", "Voltar já é a prática."], 90)) };
  const PRATICAS = [ZOLHAR].concat(LETRAS.map((l) => preparacao(l, "", "")));
  if (g.MichiPresenca && Array.isArray(g.MichiPresenca.PRATICAS)) PRATICAS.forEach((x) => { if (!g.MichiPresenca.PRATICAS.some((y) => y.id === x.id)) g.MichiPresenca.PRATICAS.push(x); });

  g.MichiProtocolo = { FRASE5, EXEMPLO, COMO, SIT, SITX, BASE, PREP, CAL, LETRAS, letra, preparacao, fraseDe, somar, entre, ativo, dia, reg, doDia, novo, marcar, contas, pct, leitura, melhor, paraIA, PRATICAS };
})(typeof window !== "undefined" ? window : globalThis);
