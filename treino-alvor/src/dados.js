// Regras puras e persistência (só localStorage).
import { AGENDA, SESSOES, SEMANAS_CICLO, REFEICOES, SEMANA_DELOAD } from "./planos.js";

export const CHAVE = "alvor-treino:v1";

export function vazio() {
  return { inicio: null, semanas: [], treinos: [], dias: {} };
}

// Data local AAAA-MM-DD (nunca UTC: às 22h no Brasil o UTC já é o dia seguinte).
export function hojeISO(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function deISO(s) {
  const [a, m, d] = s.split("-").map(Number);
  return new Date(a, m - 1, d);
}

export function segundaDaSemana(iso) {
  const d = deISO(iso);
  const dow = d.getDay();
  d.setDate(d.getDate() - (dow === 0 ? 6 : dow - 1));
  return hojeISO(d);
}

export function sessaoDoDia(iso) {
  return AGENDA[deISO(iso).getDay()] || null;
}

// Próxima sessão da agenda a partir de hoje (para dia de descanso).
export function proximaSessao(iso) {
  const d = deISO(iso);
  for (let i = 0; i < 7; i++) {
    const s = AGENDA[d.getDay()];
    if (s) return { sessao: s, data: hojeISO(d) };
    d.setDate(d.getDate() + 1);
  }
  return { sessao: "A", data: iso };
}

// Semana do ciclo (1..12) pela segunda-feira de início. Fora do ciclo: 0 antes, >12 depois.
export function semanaDoCiclo(inicio, iso) {
  if (!inicio) return 1;
  const dias = Math.round((deISO(segundaDaSemana(iso)) - deISO(segundaDaSemana(inicio))) / 86400000);
  return Math.floor(dias / 7) + 1;
}

export function semanaLimitada(n) {
  return Math.min(SEMANAS_CICLO, Math.max(1, n));
}

// Última carga registrada de um exercício (pelo nome, em qualquer sessão), antes de `antesDe`.
export function ultimaCarga(treinos, exercicio, antesDe) {
  let melhor = null;
  for (const t of treinos) {
    if (antesDe && t.data >= antesDe) continue;
    const kg = t.cargas?.[exercicio];
    if (typeof kg !== "number" || !Number.isFinite(kg)) continue;
    if (!melhor || t.data > melhor.data) melhor = { data: t.data, kg };
  }
  return melhor;
}

export function treinoDe(treinos, data, sessao) {
  return treinos.find((t) => t.data === data && t.sessao === sessao) || null;
}

export function diaDe(dias, data) {
  const d = dias[data];
  return {
    data,
    refeicoes_ok: Array.from({ length: REFEICOES.length }, (_, i) => !!d?.refeicoes_ok?.[i]),
    creatina: !!d?.creatina,
    sono_horas: typeof d?.sono_horas === "number" ? d.sono_horas : null,
  };
}

export function numero(txt) {
  if (txt === "" || txt == null) return null;
  const n = Number(String(txt).replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

export function fmt(n, casas = 1) {
  if (n == null) return "—";
  return n.toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: casas });
}

export function normalizar(bruto) {
  const b = vazio();
  if (!bruto || typeof bruto !== "object") return b;
  b.inicio = typeof bruto.inicio === "string" ? bruto.inicio : null;
  b.semanas = Array.isArray(bruto.semanas) ? bruto.semanas.filter((s) => s && s.numero >= 1 && s.numero <= SEMANAS_CICLO) : [];
  b.treinos = Array.isArray(bruto.treinos) ? bruto.treinos.filter((t) => t && t.data && SESSOES[t.sessao]) : [];
  b.dias = bruto.dias && typeof bruto.dias === "object" ? bruto.dias : {};
  return b;
}

let ok = null;
export function armazenamentoOk() {
  if (ok !== null) return ok;
  try {
    const k = "__alvor_teste__";
    localStorage.setItem(k, "1");
    ok = localStorage.getItem(k) === "1";
    localStorage.removeItem(k);
  } catch {
    ok = false;
  }
  return ok;
}

export function carregar() {
  try {
    return normalizar(JSON.parse(localStorage.getItem(CHAVE) || "null"));
  } catch {
    return vazio();
  }
}

export function salvar(db) {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(db));
    return true;
  } catch {
    return false;
  }
}

// Índices das refeições que valem no dia: a do pré-treino só em dia de treino
// (pela agenda ou porque treinou mesmo assim).
export function refeicoesDoDia(iso, treinos = []) {
  const treina = !!sessaoDoDia(iso) || treinos.some((t) => t.data === iso);
  return REFEICOES.map((r, i) => (r.soTreino && !treina ? -1 : i)).filter((i) => i >= 0);
}

export const ehDeload = (semana) => semana === SEMANA_DELOAD;

// Na semana de deload, metade das séries, arredondando para cima (3 → 2, 2 → 1).
export function seriesDaSemana(ex, semana) {
  return ehDeload(semana) ? Math.ceil(ex.series / 2) : ex.series;
}

// Leitura das medidas. Antes de 3 semanas com cintura, nenhuma sugestão.
// Sem projeção: só olha o que já aconteceu nas 3 últimas medidas.
export function leituraDasMedidas(semanas) {
  const c = [...semanas].filter((s) => typeof s.cintura_cm === "number").sort((a, b) => a.numero - b.numero);
  if (c.length < 3) return { suficiente: false, texto: "Dados insuficientes — continue." };
  const ult = c.slice(-3);
  const queda = ult[0].cintura_cm - ult[2].cintura_cm;
  if (queda >= 0.5) return { suficiente: true, texto: "A cintura baixou nas últimas 3 medidas. Siga o plano como está." };
  return {
    suficiente: true,
    texto: "A cintura não baixou nas últimas 3 medidas. Antes de mudar algo, confira sono, refeições e creatina das últimas semanas e converse com quem montou o plano.",
  };
}
