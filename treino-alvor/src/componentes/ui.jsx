import { useEffect, useRef, useState } from "react";
import { numero } from "../dados.js";
// Peças da camada de conteúdo: superfícies sólidas, sem vidro.
export function Cartao({ children, className = "", ...r }) {
  return <section className={`bg-superficie rounded-3xl p-4 ${className}`} {...r}>{children}</section>;
}

export function Rotulo({ children, as: Tag = "p", className = "" }) {
  return <Tag className={`text-xs font-semibold uppercase tracking-[0.12em] text-dourado ${className}`}>{children}</Tag>;
}

export function Titulo({ children, sobre }) {
  return (
    <header className="mb-5">
      {sobre && <Rotulo>{sobre}</Rotulo>}
      <h1 className="font-titulo text-4xl font-semibold leading-tight mt-1">{children}</h1>
    </header>
  );
}

export function Botao({ children, variante = "cheio", className = "", ...r }) {
  const estilo = variante === "cheio" ? "bg-verde text-creme" : "border border-borda text-verde bg-campo";
  return (
    <button type="button" className={`pressiona min-h-14 px-5 rounded-2xl font-semibold ${estilo} ${className}`} {...r}>
      {children}
    </button>
  );
}

export function Marca({ ligado }) {
  return (
    <span aria-hidden="true" className={`w-7 h-7 shrink-0 rounded-full grid place-items-center border-2 transition-colors duration-300 ${ligado ? "marca-pop bg-creme border-creme" : "border-borda bg-campo"}`}>
      {ligado && (
        <svg viewBox="0 0 24 24" width="16" height="16"><path className="risco" d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="var(--color-verde)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
      )}
    </span>
  );
}

export const dataLonga = (iso) =>
  new Date(iso + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
export const dataCurta = (iso) =>
  new Date(iso + "T12:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });

// Número que conta até o valor novo (some com "reduzir movimento").
export function Numero({ valor, casas = 1, sinal = false, desde }) {
  const ini0 = desde !== undefined && valor != null ? desde : valor;
  const [mostra, setMostra] = useState(ini0);
  const de = useRef(ini0);
  useEffect(() => {
    if (valor == null || de.current == null || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      de.current = valor;
      setMostra(valor);
      return;
    }
    const ini = de.current, t0 = performance.now(), dur = 700;
    let id;
    const passo = (t) => {
      const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      setMostra(ini + (valor - ini) * e);
      if (k < 1) id = requestAnimationFrame(passo);
      else de.current = valor;
    };
    id = requestAnimationFrame(passo);
    return () => { cancelAnimationFrame(id); de.current = valor; };
  }, [valor]);
  if (mostra == null) return "—";
  const r = Number(mostra.toFixed(casas));
  const txt = Math.abs(r).toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: casas });
  return <span className="tabular-nums">{sinal ? (r > 0 ? "+" : r < 0 ? "−" : "") : r < 0 ? "−" : ""}{txt}</span>;
}

// Campo numérico que aceita vírgula: guarda o texto enquanto digita e avisa o número.
export function CampoNumero({ valor, onNumero, min = 0, max = 999, className = "", ...r }) {
  const paraTexto = (v) => (v == null ? "" : String(v).replace(".", ","));
  const [texto, setTexto] = useState(paraTexto(valor));
  useEffect(() => {
    if (numero(texto) !== (valor ?? null)) setTexto(paraTexto(valor));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valor]);
  return (
    <input inputMode="decimal" autoComplete="off" value={texto}
      onChange={(e) => {
        const t = e.target.value.replace(/[^0-9.,]/g, "");
        setTexto(t);
        const n = numero(t);
        if (t === "") onNumero(null);
        else if (n != null && n >= min && n <= max) onNumero(n);
      }}
      onBlur={() => setTexto(paraTexto(valor))}
      className={`min-h-14 rounded-2xl border border-borda bg-campo text-verde text-center text-xl font-semibold tabular-nums placeholder:text-verde2 ${className}`}
      {...r} />
  );
}
