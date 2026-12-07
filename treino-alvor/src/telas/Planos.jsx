import { useRef, useState } from "react";
import { SESSOES, AGENDA, REFEICOES, META, ANTES, SEMANA_DELOAD } from "../planos.js";
import DetalheRefeicao from "../componentes/Refeicao.jsx";
import { normalizar, hojeISO } from "../dados.js";
import { Cartao, Rotulo, Titulo, Botao } from "../componentes/ui.jsx";

const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

export default function Planos({ db, atualizar }) {
  const [aberto, setAberto] = useState("treino");
  const [aviso, setAviso] = useState("");
  const [refAberta, setRefAberta] = useState(null);
  const arquivo = useRef(null);

  const exportar = () => {
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `treino-alvor-${hojeISO()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    setAviso("Arquivo baixado.");
  };

  const importar = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    try {
      const novo = normalizar(JSON.parse(await f.text()));
      if (!confirm(`Trocar os dados deste aparelho pelos do arquivo? (${novo.treinos.length} treinos, ${novo.semanas.length} semanas, ${Object.keys(novo.dias).length} dias)`)) return;
      atualizar(() => novo);
      setAviso("Dados restaurados.");
    } catch {
      setAviso("Arquivo inválido.");
    }
  };

  return (
    <>
      <Titulo sobre="Para consulta">Planos</Titulo>

      <div role="tablist" aria-label="Plano" className="grid grid-cols-2 gap-2 mb-4">
        {[["treino", "Treino"], ["dieta", "Alimentação"]].map(([k, n]) => (
          <button key={k} type="button" role="tab" aria-selected={aberto === k} onClick={() => setAberto(k)}
            className={`pressiona min-h-12 rounded-2xl font-semibold ${aberto === k ? "bg-verde text-creme" : "bg-superficie text-verde"}`}>
            {n}
          </button>
        ))}
      </div>

      {aberto === "treino" && (
        <div className="flex flex-col gap-3">
          {Object.entries(SESSOES).map(([s, p]) => {
            const dia = Object.entries(AGENDA).find(([, x]) => x === s)?.[0];
            return (
              <Cartao key={s}>
                <Rotulo>{dia != null ? DIAS[dia] : ""}</Rotulo>
                <h2 className="font-titulo text-2xl font-semibold">Sessão {s} · {p.nome}</h2>
                <table className="w-full mt-2 text-left">
                  <thead className="sr-only"><tr><th>Exercício</th><th>Séries × reps</th><th>Descanso</th></tr></thead>
                  <tbody>
                    {p.exercicios.map((ex) => (
                      <tr key={ex.nome} className="border-t border-creme align-top">
                        <td className="py-2 pr-2 font-semibold">{ex.nome}</td>
                        <td className="py-2 pr-2 tabular-nums whitespace-nowrap">{ex.series} × {ex.reps}</td>
                        <td className="py-2 text-verde2 whitespace-nowrap">{ex.descansoTexto}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Cartao>
            );
          })}
          <p className="text-sm text-verde2">Quarta, sábado e domingo: descanso.</p>
          <p className="text-sm font-semibold">Semana {SEMANA_DELOAD}: deload — mesmas cargas, metade das séries.</p>
        </div>
      )}

      {aberto === "dieta" && (
        <div className="flex flex-col gap-3">
          <Cartao>
            <Rotulo as="h2">Meta do dia</Rotulo>
            <p className="font-titulo text-3xl font-semibold mt-1 tabular-nums">≈ {META.kcal.toLocaleString("pt-BR")} kcal</p>
            <dl className="grid grid-cols-3 gap-2 mt-3 text-center">
              {[["Proteína", META.proteina], ["Carboidrato", META.carboidrato], ["Gordura", META.gordura]].map(([n, g]) => (
                <div key={n} className="bg-campo border border-borda rounded-2xl py-2">
                  <dt className="text-sm text-verde2">{n}</dt>
                  <dd className="font-semibold text-lg tabular-nums">{g} g</dd>
                </div>
              ))}
            </dl>
          </Cartao>

          <Cartao>
            <p className="flex gap-3"><span className="font-semibold tabular-nums w-12 shrink-0">{ANTES.hora}</span><span className="text-verde2">{ANTES.itens.join(" · ")}</span></p>
          </Cartao>

          {REFEICOES.map((r, i) => {
            const ver = refAberta === i;
            return (
              <Cartao key={i} className="!p-0">
                <button type="button" aria-expanded={ver} aria-controls={`plano-ref-${i}`} onClick={() => setRefAberta(ver ? null : i)}
                  className="pressiona w-full min-h-14 p-4 flex items-baseline gap-3 text-left">
                  <span className="font-semibold tabular-nums w-12 shrink-0">{r.hora}</span>
                  <span className="flex-1 min-w-0">
                    <span className="block font-titulo text-xl font-semibold">{r.nome}</span>
                    {r.soTreino && <span className="block text-sm text-dourado font-semibold">Só em dia de treino</span>}
                    {!ver && <span className="block text-verde2 mt-0.5">{r.itens.join(" · ")}</span>}
                  </span>
                  <span className="shrink-0 text-sm font-semibold tabular-nums text-verde2">≈ {r.kcal} kcal</span>
                </button>
                {ver && (
                  <div id={`plano-ref-${i}`} className="abre px-4 pb-4 -mt-1">
                    <DetalheRefeicao r={r} />
                  </div>
                )}
              </Cartao>
            );
          })}
          <p className="text-sm text-verde2">Toque numa refeição para ver as medidas caseiras e as trocas.</p>
        </div>
      )}

      <Cartao className="mt-6">
        <Rotulo as="h2">Seus dados</Rotulo>
        <p className="text-sm text-verde2 mt-1">
          Tudo fica só neste aparelho. Limpar os dados do navegador apaga o histórico: exporte de vez em quando.
        </p>
        <div className="grid grid-cols-2 gap-2 mt-3">
          <Botao variante="contorno" onClick={exportar}>Exportar</Botao>
          <Botao variante="contorno" onClick={() => arquivo.current?.click()}>Importar</Botao>
        </div>
        <input ref={arquivo} type="file" accept="application/json,.json" className="hidden" onChange={importar} />
        <p role="status" className="text-sm font-semibold mt-2 min-h-5">{aviso}</p>
      </Cartao>
    </>
  );
}
