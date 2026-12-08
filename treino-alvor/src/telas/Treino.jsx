import { useState } from "react";
import { SESSOES } from "../planos.js";
import { sessaoDoDia, proximaSessao, treinoDe, ultimaCarga, fmt, semanaDoCiclo, seriesDaSemana, ehDeload } from "../dados.js";
import { tique } from "../componentes/vidro.js";
import { Cartao, Rotulo, Titulo, Botao, CampoNumero, Numero, dataCurta } from "../componentes/ui.jsx";

export default function Treino({ db, atualizar, hoje, timer }) {
  const doDia = sessaoDoDia(hoje);
  const [sessao, setSessao] = useState(doDia || proximaSessao(hoje).sessao);
  const plano = SESSOES[sessao];
  const registro = treinoDe(db.treinos, hoje, sessao);
  const semana = semanaDoCiclo(db.inicio, hoje);
  const deload = ehDeload(semana);
  const nSeries = (ex) => seriesDaSemana(ex, semana);

  // Carga mostrada: a de hoje, se já mexeu; senão a da última vez que fez o exercício.
  const cargaDe = (ex) => {
    if (registro && ex.nome in (registro.cargas || {})) return registro.cargas[ex.nome];
    return ultimaCarga(db.treinos, ex.nome, hoje)?.kg ?? null;
  };

  const mudar = (fn) =>
    atualizar((d) => {
      let t = treinoDe(d.treinos, hoje, sessao);
      if (!t) {
        t = { data: hoje, sessao, cargas: {}, concluido: false, series: {} };
        d.treinos.push(t);
      }
      t.cargas ||= {};
      t.series ||= {};
      fn(t);
      if (!d.inicio) d.inicio = hoje;
      return d;
    });

  const marcarSerie = (ex, i) => {
    tique();
    const feitas = registro?.series?.[ex.nome] || 0;
    const nova = i < feitas ? i : i + 1; // tocar numa feita volta até ela
    mudar((t) => {
      t.series[ex.nome] = nova;
      // Guarda a carga que estava na tela (inclusive a pré-preenchida).
      if (!(ex.nome in t.cargas) && !ex.semCarga) {
        const kg = ultimaCarga(db.treinos, ex.nome, hoje)?.kg;
        if (kg != null) t.cargas[ex.nome] = kg;
      }
    });
    if (nova > feitas && nova < nSeries(ex)) timer.iniciar(ex.descanso, ex.nome);
    if (nova >= nSeries(ex)) timer.parar();
  };

  const concluir = () =>
    mudar((t) => {
      for (const ex of plano.exercicios) {
        if (ex.semCarga || ex.nome in t.cargas) continue;
        const kg = ultimaCarga(db.treinos, ex.nome, hoje)?.kg;
        if (kg != null) t.cargas[ex.nome] = kg;
      }
      t.concluido = !t.concluido;
    });

  const totalSeries = plano.exercicios.reduce((s, ex) => s + nSeries(ex), 0);
  const seriesFeitas = plano.exercicios.reduce((s, ex) => s + Math.min(nSeries(ex), registro?.series?.[ex.nome] || 0), 0);

  return (
    <>
      <Titulo sobre={doDia === sessao ? "Treino de hoje" : doDia ? `Hoje seria a ${doDia}` : "Dia de descanso"}>
        Sessão {sessao} <span className="block text-2xl font-normal text-verde2">{plano.nome}</span>
      </Titulo>

      {deload && (
        <Cartao className="mb-4 border-2 border-dourado">
          <Rotulo as="h2">Semana {semana} · deload</Rotulo>
          <p className="mt-1 font-semibold">Mesmas cargas, metade das séries.</p>
        </Cartao>
      )}

      <div role="radiogroup" aria-label="Sessão" className="grid grid-cols-4 gap-2 mb-4">
        {Object.keys(SESSOES).map((s) => (
          <button key={s} type="button" role="radio" aria-checked={s === sessao} onClick={() => setSessao(s)}
            className={`pressiona min-h-12 rounded-2xl font-titulo text-xl font-semibold ${s === sessao ? "bg-verde text-creme" : "bg-superficie text-verde"}`}>
            {s}
          </button>
        ))}
      </div>

      <p className="text-verde2 text-sm mb-3 tabular-nums" aria-live="polite">
        <Numero valor={seriesFeitas} casas={0} /> de {totalSeries} séries · toque numa série ao terminar para iniciar o descanso
      </p>

      <ol className="flex flex-col gap-3">
        {plano.exercicios.map((ex, n) => {
          const ultima = ultimaCarga(db.treinos, ex.nome, hoje);
          const feitas = registro?.series?.[ex.nome] || 0;
          const pronto = feitas >= nSeries(ex);
          const id = `carga-${sessao}-${n}`;
          return (
            <li key={ex.nome}>
              <Cartao>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-titulo text-xl font-semibold leading-snug">
                      <span className="text-dourado tabular-nums">{n + 1}.</span> {ex.nome}
                    </h2>
                    <p className="text-verde2 mt-0.5">
                      <strong className="text-verde font-semibold">{nSeries(ex)} × {ex.reps}</strong> · descanso {ex.descansoTexto}
                      {deload && <span className="block text-sm text-dourado font-semibold">Deload: {nSeries(ex)} de {ex.series} séries, mesma carga</span>}
                    </p>
                  </div>
                  {pronto && <span className="marca-pop shrink-0 rounded-full bg-verde text-creme text-xs font-semibold px-2.5 py-1">Feito</span>}
                </div>

                {!ex.semCarga && (
                  <>
                  <label htmlFor={id} className="block mt-3 text-sm font-semibold text-verde2">Carga (kg)</label>
                  <div className="mt-1 flex items-center gap-2">
                    <button type="button" aria-label={`Menos 2,5 kg em ${ex.nome}`} className="pressiona min-h-14 w-12 rounded-2xl border border-borda bg-campo text-xl font-semibold"
                      onClick={() => mudar((t) => { t.cargas[ex.nome] = Math.max(0, (cargaDe(ex) ?? 0) - 2.5); })}>−</button>
                    <CampoNumero id={id} valor={cargaDe(ex)} placeholder="kg" max={500} className="w-full min-w-0"
                      onNumero={(kg) => mudar((t) => { if (kg == null) delete t.cargas[ex.nome]; else t.cargas[ex.nome] = kg; })} />
                    <button type="button" aria-label={`Mais 2,5 kg em ${ex.nome}`} className="pressiona min-h-14 w-12 rounded-2xl border border-borda bg-campo text-xl font-semibold"
                      onClick={() => mudar((t) => { t.cargas[ex.nome] = (cargaDe(ex) ?? 0) + 2.5; })}>+</button>
                  </div>
                  </>
                )}
                {!ex.semCarga && (
                  <p className="text-sm text-verde2 mt-1.5">
                    {ultima ? `Última vez: ${fmt(ultima.kg)} kg em ${dataCurta(ultima.data)}` : "Primeira vez: anote a carga que usar."}
                  </p>
                )}

                <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label={`Séries de ${ex.nome}`}>
                  {Array.from({ length: nSeries(ex) }, (_, i) => {
                    const ok = i < feitas;
                    return (
                      <button key={i} type="button" aria-pressed={ok} onClick={() => marcarSerie(ex, i)}
                        aria-label={`Série ${i + 1} de ${nSeries(ex)}${ok ? ", feita" : ""}`}
                        className={`pressiona min-h-12 min-w-14 flex-1 rounded-2xl font-semibold tabular-nums ${ok ? "bg-verde text-creme" : "bg-campo border border-borda text-verde"}`}>
                        {ok ? "✓" : ""} {i + 1}ª
                      </button>
                    );
                  })}
                </div>
                <button type="button" onClick={() => timer.iniciar(ex.descanso, ex.nome)}
                  className="pressiona mt-2 min-h-12 w-full rounded-2xl text-sm font-semibold text-verde underline underline-offset-4">
                  Só iniciar o descanso ({ex.descansoTexto})
                </button>
              </Cartao>
            </li>
          );
        })}
      </ol>

      <Botao className="w-full mt-5" variante={registro?.concluido ? "contorno" : "cheio"} onClick={concluir}>
        {registro?.concluido ? "Concluído · desfazer" : "Concluir treino"}
      </Botao>
      {registro?.concluido && <Rotulo className="text-center mt-3">Cargas guardadas para a próxima vez</Rotulo>}
    </>
  );
}
