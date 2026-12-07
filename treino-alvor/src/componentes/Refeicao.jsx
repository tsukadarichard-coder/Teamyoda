import { TROCAS } from "../planos.js";

// Medidas caseiras e trocas de uma refeição. Sem kcal: isso fica só na tela Planos.
export default function DetalheRefeicao({ r }) {
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-1">
        {r.itens.map((it) => <li key={it} className="flex gap-2"><span aria-hidden="true" className="text-dourado">•</span>{it}</li>)}
      </ul>
      {r.medidas.length > 0 && (
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-dourado">Medidas caseiras</p>
          <ul className="mt-1 flex flex-col gap-0.5 text-verde2">
            {r.medidas.map((m) => <li key={m}>{m}</li>)}
          </ul>
        </div>
      )}
      {r.trocas.length > 0 && (
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-dourado">Trocas</p>
          <dl className="mt-1 flex flex-col gap-1.5">
            {r.trocas.map((k) => (
              <div key={k}>
                <dt className="font-semibold">{TROCAS[k].nome}</dt>
                <dd className="text-verde2">{TROCAS[k].opcoes.join(" ↔ ")}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </div>
  );
}
