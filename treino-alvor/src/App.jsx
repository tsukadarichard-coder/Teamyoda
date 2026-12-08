import { useEffect, useState, useCallback } from "react";
import { carregar, salvar, armazenamentoOk, hojeISO } from "./dados.js";
import Hoje from "./telas/Hoje.jsx";
import Treino from "./telas/Treino.jsx";
import Semana from "./telas/Semana.jsx";
import Planos from "./telas/Planos.jsx";
import TabBar from "./componentes/TabBar.jsx";
import Timer, { useTimer } from "./componentes/Timer.jsx";

const ABAS = ["hoje", "treino", "semana", "planos"];
const abaDoEndereco = () => {
  const a = location.hash.replace("#", "").split("/")[0];
  return ABAS.includes(a) ? a : "hoje";
};

export default function App() {
  const [db, setDb] = useState(carregar);
  const [aba, setAba] = useState(abaDoEndereco);
  const [hoje, setHoje] = useState(hojeISO);
  const [salvo, setSalvo] = useState(true);
  const timer = useTimer();
  const semArmazenamento = !armazenamentoOk();

  useEffect(() => setSalvo(salvar(db)), [db]);

  useEffect(() => {
    const f = () => setAba(abaDoEndereco());
    addEventListener("hashchange", f);
    // O app fica aberto de um dia para o outro: confere a data ao voltar para ele.
    const v = () => document.visibilityState === "visible" && setHoje(hojeISO());
    document.addEventListener("visibilitychange", v);
    const t = setInterval(() => setHoje(hojeISO()), 60000);
    return () => { removeEventListener("hashchange", f); document.removeEventListener("visibilitychange", v); clearInterval(t); };
  }, []);

  const ir = useCallback((a) => {
    location.hash = a;
    setAba(a);
    window.scrollTo(0, 0);
  }, []);

  const atualizar = useCallback((fn) => setDb((d) => fn(structuredClone(d))), []);

  const props = { db, atualizar, hoje, ir, timer };
  return (
    <div className="min-h-dvh bg-creme">
      <div className="fundo-vivo" aria-hidden="true"><span className="m1" /><span className="m2" /></div>
      {(semArmazenamento || !salvo) && (
        <div role="alert" className="relative z-[1] bg-superficie text-alerta text-sm px-4 py-3 border-b border-borda">
          {semArmazenamento
            ? "Este navegador não está guardando dados (aba anônima ou prévia). Abra pelo endereço do Netlify para salvar."
            : "Não consegui salvar a última mudança neste aparelho. Exporte os dados em Planos."}
        </div>
      )}
      <main key={aba} className="tela relative z-[1] mx-auto max-w-xl px-4 pt-[max(env(safe-area-inset-top),1rem)] pb-44">
        {aba === "hoje" && <Hoje {...props} />}
        {aba === "treino" && <Treino {...props} />}
        {aba === "semana" && <Semana {...props} />}
        {aba === "planos" && <Planos {...props} />}
      </main>
      <div className="fixed inset-x-0 bottom-0 z-20 pointer-events-none pb-[max(env(safe-area-inset-bottom),0.75rem)]">
        <div className="mx-auto max-w-xl px-3 flex flex-col gap-2">
          <Timer timer={timer} />
          <TabBar aba={aba} ir={ir} abas={ABAS} />
        </div>
      </div>
    </div>
  );
}
