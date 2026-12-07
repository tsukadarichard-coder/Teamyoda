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

// As 7 refeições do plano alimentar. Troque os nomes pelos do PDF.
export const REFEICOES = [
  "Refeição 1",
  "Refeição 2",
  "Refeição 3",
  "Refeição 4",
  "Refeição 5",
  "Refeição 6",
  "Refeição 7",
];

// Texto do plano alimentar para a tela Planos. Vazio = aviso de que falta o conteúdo do PDF.
export const PLANO_ALIMENTAR = [];
