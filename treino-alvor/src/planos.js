// Planos do ciclo de 12 semanas. Para mudar um exercício ou uma refeição, edite só este arquivo.

// Dia da semana (0 = domingo) → sessão. Quarta, sábado e domingo são descanso.
export const AGENDA = { 1: "A", 2: "B", 4: "C", 5: "D" };

export const SEMANAS_CICLO = 12;

// descanso: segundos usados no timer; descansoTexto: como aparece na tela.
export const SESSOES = {
  A: {
    nome: "Superior · empurrar",
    exercicios: [
      { nome: "Supino reto", series: 4, reps: "6-10", descanso: 120, descansoTexto: "2 min" },
      { nome: "Remada curvada", series: 4, reps: "8-12", descanso: 90, descansoTexto: "90 s" },
      { nome: "Desenvolvimento com halteres", series: 3, reps: "8-12", descanso: 90, descansoTexto: "90 s" },
      { nome: "Puxada alta", series: 3, reps: "8-12", descanso: 90, descansoTexto: "90 s" },
      { nome: "Elevação lateral", series: 3, reps: "12-15", descanso: 60, descansoTexto: "60 s" },
      { nome: "Rosca direta", series: 2, reps: "10-12", descanso: 60, descansoTexto: "60 s" },
      { nome: "Tríceps na polia", series: 2, reps: "10-15", descanso: 60, descansoTexto: "60 s" },
    ],
  },
  B: {
    nome: "Inferior",
    exercicios: [
      { nome: "Agachamento", series: 4, reps: "6-10", descanso: 150, descansoTexto: "2–3 min" },
      { nome: "Terra romeno", series: 3, reps: "8-12", descanso: 120, descansoTexto: "2 min" },
      { nome: "Leg press", series: 3, reps: "10-15", descanso: 90, descansoTexto: "90 s" },
      { nome: "Cadeira flexora", series: 3, reps: "10-15", descanso: 60, descansoTexto: "60 s" },
      { nome: "Panturrilha em pé", series: 4, reps: "10-15", descanso: 45, descansoTexto: "45 s" },
      { nome: "Prancha", series: 3, reps: "30-45 s", descanso: 45, descansoTexto: "45 s", semCarga: true },
    ],
  },
  C: {
    nome: "Superior · puxar",
    exercicios: [
      { nome: "Barra fixa ou puxada neutra", series: 4, reps: "6-10", descanso: 120, descansoTexto: "2 min" },
      { nome: "Desenvolvimento militar", series: 4, reps: "6-10", descanso: 120, descansoTexto: "2 min" },
      { nome: "Remada baixa", series: 3, reps: "10-12", descanso: 90, descansoTexto: "90 s" },
      { nome: "Supino inclinado", series: 3, reps: "8-12", descanso: 90, descansoTexto: "90 s" },
      { nome: "Face pull", series: 3, reps: "15-20", descanso: 60, descansoTexto: "60 s" },
      { nome: "Rosca martelo", series: 2, reps: "10-15", descanso: 60, descansoTexto: "60 s" },
      { nome: "Tríceps corda", series: 2, reps: "12-15", descanso: 60, descansoTexto: "60 s" },
    ],
  },
  D: {
    nome: "Inferior",
    exercicios: [
      { nome: "Terra romeno", series: 4, reps: "6-10", descanso: 150, descansoTexto: "2–3 min" },
      { nome: "Búlgaro", series: 3, reps: "8-12 por perna", descanso: 90, descansoTexto: "90 s" },
      { nome: "Cadeira extensora", series: 3, reps: "12-15", descanso: 60, descansoTexto: "60 s" },
      { nome: "Mesa flexora", series: 3, reps: "10-15", descanso: 60, descansoTexto: "60 s" },
      { nome: "Panturrilha sentado", series: 4, reps: "12-20", descanso: 45, descansoTexto: "45 s" },
      // A descrição do último exercício chegou cortada ("Ab…"): confirme séries, repetições e descanso no PDF.
      { nome: "Abdominal", series: 3, reps: "a confirmar", descanso: 45, descansoTexto: "45 s", semCarga: true, aConfirmar: true },
    ],
  },
};

// Plano alimentar. As kcal aparecem só na tela Planos, nunca no dia a dia.
export const META = { kcal: 1950, proteina: 166, carboidrato: 190, gordura: 55 };

// Antes da primeira refeição; não entra no checklist.
export const ANTES = { hora: "04:15", itens: ["Água 300–500 ml", "Café preto (opcional)"] };

const M = {
  arroz100: "Arroz 100 g = 4 col. de sopa cheias",
  arroz80: "Arroz 80 g = 3 col. de sopa",
  feijao: "Feijão 80 g = 3 col. de sopa",
  aveia: "Aveia 30 g = 2 col. de sopa",
  whey: "Whey 30 g = 1 scoop",
  iogurte: "Iogurte grego 130 g = 1 pote pequeno",
  leite: "Leite 150 ml = ¾ de copo americano",
  azeite: "Azeite 8 g = 1 col. de sopa bem rasa",
  carne: "Carne 130 g = palma da mão",
};

export const TROCAS = {
  proteina: { nome: "Proteína", opcoes: ["130 g de frango", "130 g de peixe", "120 g de carne magra", "2 ovos + 2 claras"] },
  carboidrato: { nome: "Carboidrato", opcoes: ["100 g de arroz", "120 g de batata", "100 g de mandioca", "75 g de macarrão"] },
  iogurte: { nome: "Iogurte", opcoes: ["Iogurte grego", "Cottage (mesma quantidade)", "100 g de ricota"] },
  gordura: { nome: "Gordura", opcoes: ["8 g de azeite", "12 g de pasta de amendoim", "12 g de castanhas", "40 g de abacate"] },
};

// As 7 refeições do checklist (a ordem é a do refeicoes_ok[7]).
// soTreino: só em dia de treino (fora dele não aparece no checklist nem conta).
export const REFEICOES = [
  { hora: "04:30", nome: "Pré-treino", itens: ["1 banana média"], kcal: 90, soTreino: true, medidas: [], trocas: [] },
  { hora: "06:10", nome: "Café da manhã", itens: ["30 g de whey", "30 g de aveia", "150 ml de leite"], kcal: 310, medidas: [M.whey, M.aveia, M.leite], trocas: [] },
  { hora: "09:30", nome: "Lanche da manhã", itens: ["130 g de iogurte grego", "1 fruta"], kcal: 225, medidas: [M.iogurte], trocas: ["iogurte"] },
  { hora: "12:30", nome: "Almoço", itens: ["100 g de arroz", "80 g de feijão", "130 g de frango, carne ou peixe", "Salada à vontade", "8 g de azeite"], kcal: 525, medidas: [M.arroz100, M.feijao, M.carne, M.azeite], trocas: ["proteina", "carboidrato", "gordura"] },
  { hora: "16:00", nome: "Lanche da tarde", itens: ["30 g de queijo minas", "1 fruta"], kcal: 160, medidas: [], trocas: [] },
  { hora: "19:30", nome: "Jantar", itens: ["80 g de arroz", "80 g de feijão", "130 g de carne, peixe ou frango", "Legumes", "8 g de azeite"], kcal: 500, medidas: [M.arroz80, M.feijao, M.carne, M.azeite], trocas: ["proteina", "carboidrato", "gordura"] },
  { hora: "21:30", nome: "Ceia", itens: ["130 g de iogurte grego"], kcal: 145, medidas: [M.iogurte], trocas: ["iogurte"] },
];
