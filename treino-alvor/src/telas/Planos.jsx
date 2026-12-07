import { useRef, useState } from "react";
import { SESSOES, AGENDA, REFEICOES, PLANO_ALIMENTAR } from "../planos.js";
import { normalizar, hojeISO } from "../dados.js";
import { Cartao, Rotulo, Titulo, Botao } from "../componentes/ui.jsx";

const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

export default function Planos({ db, atualizar }) {
  const [aberto, setAberto] = useState("treino");
  const [aviso, setAviso] = useState("");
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
        </div>
      )}

      {aberto === "dieta" && (
        <Cartao>
          <Rotulo as="h2">Refeições do dia</Rotulo>
          <ol className="mt-2">
            {REFEICOES.map((r, i) => {
              const item = PLANO_ALIMENTAR[i];
              return (
                <li key={i} className="border-t border-creme py-2.5 first:border-0">
                  <p className="font-semibold">{r}</p>
                  {item && <p className="text-verde2 mt-0.5 whitespace-pre-line">{item}</p>}
                </li>
              );
            })}
          </ol>
          {!PLANO_ALIMENTAR.length && (
            <p className="text-alerta text-sm mt-2">O conteúdo do plano alimentar (PDF) ainda não foi colocado no app.</p>
          )}
        </Cartao>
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
