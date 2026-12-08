import { useLayoutEffect, useRef } from "react";
import { luzNoToque } from "./vidro.js";

const NOMES = { hoje: "Hoje", treino: "Treino", semana: "Semana", planos: "Planos" };

function Icone({ aba, ativa }) {
  const p = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" };
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" className={`transition-transform duration-500 mola ${ativa ? "scale-110" : ""}`}>
      {aba === "hoje" && (<><circle cx="12" cy="12" r="4" {...p} /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" {...p} /></>)}
      {aba === "treino" && <path d="M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12" {...p} />}
      {aba === "semana" && <path d="M3 17l5-5 4 3 8-8M15 7h5v5" {...p} />}
      {aba === "planos" && <path d="M5 4h11l3 3v13H5zM9 10h6M9 14h6" {...p} />}
    </svg>
  );
}

// Barra de abas em vidro (camada funcional). A pílula verde desliza até a aba
// escolhida e estica no caminho; o reflexo do vidro vai para onde o dedo tocou.
export default function TabBar({ aba, ir, abas }) {
  const idx = abas.indexOf(aba);
  const lente = useRef(null);
  const anterior = useRef(idx);
  useLayoutEffect(() => {
    const el = lente.current;
    if (!el || anterior.current === idx) return;
    anterior.current = idx;
    el.classList.remove("estica");
    void el.offsetWidth; // reinicia a animação
    el.classList.add("estica");
  }, [idx]);
  return (
    <nav aria-label="Telas" className="vidro pointer-events-auto rounded-full p-1.5" onPointerDown={luzNoToque}>
      <span ref={lente} aria-hidden="true" className="lente" style={{ transform: `translateX(${idx * 100}%)` }}><i /></span>
      <ul className="grid grid-cols-4">
        {abas.map((a) => {
          const ativa = a === aba;
          return (
            <li key={a}>
              <button
                type="button"
                onClick={() => ir(a)}
                aria-current={ativa ? "page" : undefined}
                className={`pressiona w-full min-h-14 rounded-full flex flex-col items-center justify-center gap-0.5 text-xs font-semibold ${ativa ? "text-creme" : "text-verde"}`}
              >
                <Icone aba={a} ativa={ativa} />
                {NOMES[a]}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
