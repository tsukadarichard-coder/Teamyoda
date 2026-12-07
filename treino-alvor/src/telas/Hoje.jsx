import { SESSOES, REFEICOES, SEMANAS_CICLO } from "../planos.js";
import { useState } from "react";
import { sessaoDoDia, proximaSessao, semanaDoCiclo, ehDeload, diaDe, treinoDe, deISO, refeicoesDoDia } from "../dados.js";
import { tique } from "../componentes/vidro.js";
import DetalheRefeicao from "../componentes/Refeicao.jsx";
import { Cartao, Rotulo, Titulo, Botao, Marca, CampoNumero, Numero, dataLonga } from "../componentes/ui.jsx";

export default function Hoje({ db, atualizar, hoje, ir }) {
  const sessao = sessaoDoDia(hoje);
  const prox = sessao ? null : proximaSessao(hoje);
  const semana = semanaDoCiclo(db.inicio, hoje);
  const dia = diaDe(db.dias, hoje);
  const doDia = refeicoesDoDia(hoje, db.treinos);
  const feitas = doDia.filter((i) => dia.refeicoes_ok[i]).length;
  const [aberta, setAberta] = useState(null);
  const treino = sessao ? treinoDe(db.treinos, hoje, sessao) : null;
  const segunda = deISO(hoje).getDay() === 1;
  const medidaDaSemana = db.semanas.find((s) => s.numero === semana);

  const mudarDia = (fn) =>
    atualizar((d) => {
      const atual = diaDe(d.dias, hoje);
      fn(atual);
      d.dias[hoje] = atual;
      if (!d.inicio) d.inicio = hoje;
      return d;
    });

  return (
    <>
      <Titulo sobre={db.inicio && semana >= 1 && semana <= SEMANAS_CICLO ? `Semana ${semana} de ${SEMANAS_CICLO}` : "Ciclo de 12 semanas"}>
        <span className="first-letter:uppercase block">{dataLonga(hoje)}</span>
      </Titulo>

      <Cartao className={sessao ? "bg-verde text-creme" : ""}>
        {sessao ? (
          <>
            <p className="text-xs font-semibold uppercase tracking-[0.12em]">Treino de hoje</p>
            <p className="font-titulo text-3xl font-semibold mt-1">Sessão {sessao}</p>
            <p className="mt-0.5">{SESSOES[sessao].nome} · {SESSOES[sessao].exercicios.length} exercícios</p>
            {ehDeload(semana) && <p className="mt-2 inline-block rounded-full bg-creme text-verde text-sm font-semibold px-3 py-1">Deload: mesmas cargas, metade das séries</p>}
            <button type="button" onClick={() => ir("treino")}
              className="pressiona mt-4 w-full min-h-14 rounded-2xl bg-creme text-verde font-semibold">
              {treino?.concluido ? "Treino concluído · ver" : treino ? "Continuar treino" : "Começar treino"}
            </button>
          </>
        ) : (
          <>
            <Rotulo>Treino de hoje</Rotulo>
            <p className="font-titulo text-3xl font-semibold mt-1">Descanso</p>
            <p className="text-verde2 mt-0.5">
              Próximo: sessão {prox.sessao} ({SESSOES[prox.sessao].nome.toLowerCase()}), {new Date(prox.data + "T12:00").toLocaleDateString("pt-BR", { weekday: "long" })}.
            </p>
            <Botao variante="contorno" className="mt-4 w-full" onClick={() => ir("treino")}>Treinar mesmo assim</Botao>
          </>
        )}
      </Cartao>

      {segunda && !medidaDaSemana && semana >= 1 && semana <= SEMANAS_CICLO && (
        <Cartao className="mt-3 flex items-center justify-between gap-3">
          <p className="font-semibold">Segunda: dia de medir cintura e peso.</p>
          <Botao className="shrink-0" onClick={() => ir("semana")}>Medir</Botao>
        </Cartao>
      )}

      <Cartao className="mt-3">
        <div className="flex items-baseline justify-between">
          <Rotulo as="h2">Refeições</Rotulo>
          <p className="font-semibold tabular-nums" aria-live="polite"><Numero valor={feitas} casas={0} /> de {doDia.length}</p>
        </div>
        <ul className="mt-3 flex flex-col gap-2">
          {doDia.map((i) => {
            const r = REFEICOES[i];
            const ok = dia.refeicoes_ok[i];
            const ver = aberta === i;
            return (
              <li key={i}>
                <div className="flex gap-2">
                  <button type="button" role="checkbox" aria-checked={ok}
                    onClick={() => { tique(); mudarDia((x) => { x.refeicoes_ok[i] = !ok; }); }}
                    className={`pressiona flex-1 min-w-0 min-h-14 rounded-2xl px-4 flex items-center gap-3 text-left font-semibold ${ok ? "bg-verde text-creme" : "bg-campo text-verde border border-borda"}`}>
                    <Marca ligado={ok} />
                    <span className="tabular-nums w-12 shrink-0">{r.hora}</span>
                    <span className="leading-tight">{r.nome}</span>
                  </button>
                  <button type="button" aria-expanded={ver} aria-controls={`ref-${i}`} aria-label={`${ver ? "Fechar" : "Ver"} o que comer: ${r.nome}`}
                    onClick={() => setAberta(ver ? null : i)}
                    className={`pressiona min-h-14 w-14 shrink-0 rounded-2xl border border-borda grid place-items-center ${ver ? "bg-verde text-creme" : "bg-campo text-verde"}`}>
                    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" className={`gira ${ver ? "rotate-180" : ""}`}><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </button>
                </div>
                {ver && (
                  <div id={`ref-${i}`} className="abre mt-2 mb-1 rounded-2xl bg-campo border border-borda p-4">
                    <DetalheRefeicao r={r} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </Cartao>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <Cartao>
          <Rotulo as="h2">Creatina</Rotulo>
          <button type="button" role="switch" aria-checked={dia.creatina} aria-label="Tomei a creatina"
            onClick={() => { tique(); mudarDia((x) => { x.creatina = !x.creatina; }); }}
            className={`pressiona mt-3 w-full min-h-14 rounded-2xl px-3 flex items-center gap-2 font-semibold ${dia.creatina ? "bg-verde text-creme" : "bg-campo border border-borda"}`}>
            <Marca ligado={dia.creatina} />
            {dia.creatina ? "Tomei" : "Ainda não"}
          </button>
        </Cartao>
        <Cartao>
          <Rotulo as="h2"><label htmlFor="sono">Sono (horas)</label></Rotulo>
          <div className="mt-3 flex items-center gap-1.5">
            <button type="button" aria-label="Menos meia hora" className="pressiona min-h-14 w-11 rounded-2xl border border-borda bg-campo text-xl font-semibold"
              onClick={() => mudarDia((x) => { x.sono_horas = Math.max(0, (x.sono_horas ?? 7.5) - 0.5); })}>−</button>
            <CampoNumero id="sono" placeholder="7,5" max={24} valor={dia.sono_horas}
              onNumero={(n) => mudarDia((x) => { x.sono_horas = n; })} className="w-full min-w-0" />
            <button type="button" aria-label="Mais meia hora" className="pressiona min-h-14 w-11 rounded-2xl border border-borda bg-campo text-xl font-semibold"
              onClick={() => mudarDia((x) => { x.sono_horas = Math.min(24, (x.sono_horas ?? 7) + 0.5); })}>+</button>
          </div>
        </Cartao>
      </div>
    </>
  );
}
