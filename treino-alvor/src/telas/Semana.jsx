import { useEffect, useState } from "react";
import { SEMANAS_CICLO } from "../planos.js";
import { semanaDoCiclo, semanaLimitada, leituraDasMedidas, segundaDaSemana, deISO, hojeISO, fmt } from "../dados.js";
import { Cartao, Rotulo, Titulo, Botao, CampoNumero, Numero, dataCurta } from "../componentes/ui.jsx";
import Grafico from "../componentes/Grafico.jsx";

export default function Semana({ db, atualizar, hoje }) {
  const atual = semanaLimitada(semanaDoCiclo(db.inicio, hoje));
  const [numero, setNumero] = useState(atual);
  const existente = db.semanas.find((s) => s.numero === numero);
  const [form, setForm] = useState({ cintura_cm: null, peso_kg: null, observacoes: "" });
  const [aviso, setAviso] = useState("");

  useEffect(() => {
    setForm({ cintura_cm: existente?.cintura_cm ?? null, peso_kg: existente?.peso_kg ?? null, observacoes: existente?.observacoes ?? "" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [numero, existente?.cintura_cm, existente?.peso_kg]);

  useEffect(() => setAviso(""), [numero]);

  const guardar = () => {
    if (form.cintura_cm == null && form.peso_kg == null) { setAviso("Preencha a cintura ou o peso."); return; }
    atualizar((d) => {
      d.semanas = d.semanas.filter((s) => s.numero !== numero);
      d.semanas.push({ numero, cintura_cm: form.cintura_cm, peso_kg: form.peso_kg, observacoes: form.observacoes.trim(), data: hoje });
      d.semanas.sort((a, b) => a.numero - b.numero);
      if (!d.inicio) d.inicio = hoje;
      return d;
    });
    setAviso(`Semana ${numero} guardada.`);
  };

  const ord = [...db.semanas].sort((a, b) => a.numero - b.numero);
  const primeira = (k) => ord.find((s) => typeof s[k] === "number")?.[k];
  const ultima = (k) => [...ord].reverse().find((s) => typeof s[k] === "number")?.[k];
  const delta = (k) => (primeira(k) != null && ultima(k) != null ? ultima(k) - primeira(k) : null);
  const sinal = (v) => (v == null ? "—" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${fmt(Math.abs(v))}`);

  const segundaInicio = db.inicio ? segundaDaSemana(db.inicio) : null;
  const segunda = deISO(hoje).getDay() === 1;

  return (
    <>
      <Titulo sobre={`Semana ${atual} de ${SEMANAS_CICLO}`}>Medidas</Titulo>

      <Cartao>
        <Grafico semanas={db.semanas} />
        <div className="mt-4 bg-campo rounded-2xl p-4 border border-borda">
          <p className="text-sm text-verde2">Cintura desde o início</p>
          <p className="font-titulo text-4xl font-semibold tabular-nums">{delta("cintura_cm") == null ? "—" : <Numero valor={delta("cintura_cm")} desde={0} sinal />} cm</p>
          {ultima("cintura_cm") != null && <p className="text-verde2 tabular-nums">Última medida: {fmt(ultima("cintura_cm"))} cm</p>}
        </div>
        <p className="mt-2 text-sm text-verde2 tabular-nums">Peso desde o início: {sinal(delta("peso_kg"))} kg</p>
      </Cartao>

      <Cartao className="mt-3">
        <Rotulo as="h2">Leitura</Rotulo>
        <p className="mt-1 font-semibold">{leituraDasMedidas(db.semanas).texto}</p>
      </Cartao>

      <Cartao className="mt-3">
        <Rotulo as="h2">{segunda ? "Hoje é segunda: medir" : "Medida da semana (às segundas)"}</Rotulo>
        <label htmlFor="sem" className="block text-sm font-semibold text-verde2 mt-3">Semana</label>
        <select id="sem" value={numero} onChange={(e) => setNumero(Number(e.target.value))}
          className="mt-1 w-full min-h-14 rounded-2xl border border-borda bg-campo px-4 text-lg font-semibold text-verde">
          {Array.from({ length: SEMANAS_CICLO }, (_, i) => (
            <option key={i} value={i + 1}>
              Semana {i + 1}{segundaInicio ? ` · ${dataCurta(hojeISO(new Date(deISO(segundaInicio).getTime() + i * 7 * 86400000 + 43200000)))}` : ""}
              {db.semanas.some((s) => s.numero === i + 1) ? " · medida" : ""}
            </option>
          ))}
        </select>
        <div className="grid grid-cols-2 gap-3 mt-3">
          <div>
            <label htmlFor="cintura" className="block text-sm font-semibold text-verde2">Cintura (cm)</label>
            <CampoNumero id="cintura" placeholder="cm" max={200} valor={form.cintura_cm} className="mt-1 w-full"
              onNumero={(v) => setForm((f) => ({ ...f, cintura_cm: v }))} />
          </div>
          <div>
            <label htmlFor="peso" className="block text-sm font-semibold text-verde2">Peso (kg)</label>
            <CampoNumero id="peso" placeholder="kg" max={300} valor={form.peso_kg} className="mt-1 w-full"
              onNumero={(v) => setForm((f) => ({ ...f, peso_kg: v }))} />
          </div>
        </div>
        <label htmlFor="obs" className="block text-sm font-semibold text-verde2 mt-3">Observações</label>
        <textarea id="obs" rows={3} value={form.observacoes} onChange={(e) => setForm((f) => ({ ...f, observacoes: e.target.value }))}
          placeholder="Como foi a semana, sono, fome, energia…"
          className="mt-1 w-full rounded-2xl border border-borda bg-campo p-3 text-base text-verde placeholder:text-verde2" />
        <Botao className="w-full mt-3" onClick={guardar}>{existente ? `Atualizar semana ${numero}` : `Guardar semana ${numero}`}</Botao>
        <p role="status" className="text-sm font-semibold mt-2 min-h-5">{aviso}</p>
      </Cartao>

      {ord.length > 0 && (
        <Cartao className="mt-3">
          <Rotulo as="h2">Histórico</Rotulo>
          <table className="w-full mt-2 text-left tabular-nums">
            <thead>
              <tr className="text-sm text-verde2"><th className="py-2 font-semibold">Semana</th><th className="font-semibold">Cintura</th><th className="font-normal">Peso</th></tr>
            </thead>
            <tbody>
              {ord.map((s) => (
                <tr key={s.numero} className="border-t border-creme">
                  <td className="py-2.5">
                    <button type="button" className="font-semibold underline underline-offset-4 min-h-10" onClick={() => setNumero(s.numero)}>{s.numero}</button>
                  </td>
                  <td className="font-semibold">{s.cintura_cm != null ? `${fmt(s.cintura_cm)} cm` : "—"}</td>
                  <td className="text-sm text-verde2">{s.peso_kg != null ? `${fmt(s.peso_kg)} kg` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Cartao>
      )}

      <Cartao className="mt-3">
        <Rotulo as="h2"><label htmlFor="inicio">Início do ciclo</label></Rotulo>
        <p className="text-sm text-verde2 mt-1">A semana 1 é a semana desta data. Ela é marcada sozinha no primeiro registro.</p>
        <input id="inicio" type="date" value={db.inicio || ""} max={hoje}
          onChange={(e) => e.target.value && atualizar((d) => { d.inicio = e.target.value; return d; })}
          className="mt-2 w-full min-h-14 rounded-2xl border border-borda bg-campo px-4 text-lg font-semibold text-verde" />
      </Cartao>
    </>
  );
}
