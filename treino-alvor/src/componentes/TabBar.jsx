const NOMES = { hoje: "Hoje", treino: "Treino", semana: "Semana", planos: "Planos" };

function Icone({ aba }) {
  const p = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" };
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      {aba === "hoje" && (<><circle cx="12" cy="12" r="4" {...p} /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" {...p} /></>)}
      {aba === "treino" && <path d="M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12" {...p} />}
      {aba === "semana" && <path d="M3 17l5-5 4 3 8-8M15 7h5v5" {...p} />}
      {aba === "planos" && <path d="M5 4h11l3 3v13H5zM9 10h6M9 14h6" {...p} />}
    </svg>
  );
}

// Barra de abas em vidro: é camada funcional, flutua sobre o conteúdo.
export default function TabBar({ aba, ir, abas }) {
  return (
    <nav aria-label="Telas" className="vidro pointer-events-auto rounded-full p-1.5">
      <ul className="grid grid-cols-4 gap-1">
        {abas.map((a) => {
          const ativa = a === aba;
          return (
            <li key={a}>
              <button
                type="button"
                onClick={() => ir(a)}
                aria-current={ativa ? "page" : undefined}
                className={`pressiona w-full min-h-14 rounded-full flex flex-col items-center justify-center gap-0.5 text-xs font-semibold ${
                  ativa ? "bg-verde text-creme" : "text-verde"
                }`}
              >
                <Icone aba={a} />
                {NOMES[a]}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
