import { SEMANAS_CICLO } from "../planos.js";
import { fmt } from "../dados.js";

// Cintura (linha principal, eixo à esquerda) e peso (linha discreta, eixo à direita) nas 12 semanas.
export default function Grafico({ semanas }) {
  const W = 340, H = 220, m = { t: 16, r: 38, b: 28, l: 38 };
  const iw = W - m.l - m.r, ih = H - m.t - m.b;
  const ord = [...semanas].sort((a, b) => a.numero - b.numero);
  const serie = (k) => ord.filter((s) => typeof s[k] === "number").map((s) => ({ n: s.numero, v: s[k] }));
  const cint = serie("cintura_cm"), peso = serie("peso_kg");

  const escala = (pts, folga) => {
    if (!pts.length) return null;
    let lo = Math.min(...pts.map((p) => p.v)), hi = Math.max(...pts.map((p) => p.v));
    if (hi - lo < folga) { const c = (hi + lo) / 2; lo = c - folga / 2; hi = c + folga / 2; }
    const pad = (hi - lo) * 0.15;
    lo -= pad; hi += pad;
    return { lo, hi, y: (v) => m.t + ih - ((v - lo) / (hi - lo)) * ih };
  };
  const ec = escala(cint, 4), ep = escala(peso, 3);
  const x = (n) => m.l + ((n - 1) / (SEMANAS_CICLO - 1)) * iw;
  const caminho = (pts, e) => pts.map((p, i) => `${i ? "L" : "M"}${x(p.n).toFixed(1)},${e.y(p.v).toFixed(1)}`).join(" ");

  const desc = cint.length
    ? `Cintura de ${fmt(cint[0].v)} cm na semana ${cint[0].n} para ${fmt(cint.at(-1).v)} cm na semana ${cint.at(-1).n}.` +
      (peso.length ? ` Peso de ${fmt(peso[0].v)} kg para ${fmt(peso.at(-1).v)} kg.` : "")
    : "Ainda sem medidas.";

  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={desc}>
        {Array.from({ length: SEMANAS_CICLO }, (_, i) => (
          <g key={i}>
            <line x1={x(i + 1)} x2={x(i + 1)} y1={m.t} y2={m.t + ih} stroke="var(--color-creme)" strokeWidth="1.5" />
            {(i % 2 === 0 || i === SEMANAS_CICLO - 1) && (
              <text x={x(i + 1)} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--color-verde2)">{i + 1}</text>
            )}
          </g>
        ))}
        {ec && [ec.lo + (ec.hi - ec.lo) * 0.15, ec.hi - (ec.hi - ec.lo) * 0.15].map((v) => (
          <text key={v} x={m.l - 6} y={ec.y(v) + 4} textAnchor="end" fontSize="11" fill="var(--color-verde)">{fmt(v, 0)}</text>
        ))}
        {ep && [ep.lo + (ep.hi - ep.lo) * 0.15, ep.hi - (ep.hi - ep.lo) * 0.15].map((v) => (
          <text key={v} x={W - m.r + 6} y={ep.y(v) + 4} fontSize="11" fill="var(--color-dourado)">{fmt(v, 0)}</text>
        ))}
        <g className="desenha">
        {ep && peso.length > 1 && <path d={caminho(peso, ep)} fill="none" stroke="var(--color-dourado)" strokeWidth="1.5" strokeDasharray="4 4" />}
        
        {ec && cint.length > 1 && <path d={caminho(cint, ec)} fill="none" stroke="var(--color-verde)" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />}
        </g>
        {ep && peso.map((p) => <circle key={"p" + p.n} className="ponto" style={{ animationDelay: `${0.25 + ((p.n - 1) / (SEMANAS_CICLO - 1)) * 1.1}s` }} cx={x(p.n)} cy={ep.y(p.v)} r="2.5" fill="var(--color-dourado)" />)}
        {ec && cint.map((p) => <circle className="ponto" style={{ animationDelay: `${0.25 + ((p.n - 1) / (SEMANAS_CICLO - 1)) * 1.1}s` }} key={"c" + p.n} cx={x(p.n)} cy={ec.y(p.v)} r="4.5" fill="var(--color-verde)" stroke="var(--color-superficie)" strokeWidth="2" />)}
        {ec && cint.length > 0 && (
          <text className="ponto" style={{ animationDelay: "1.5s" }} x={x(cint.at(-1).n)} y={ec.y(cint.at(-1).v) - 10} textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--color-verde)">
            {fmt(cint.at(-1).v)}
          </text>
        )}
      </svg>
      <figcaption className="flex gap-4 text-sm mt-1">
        <span className="flex items-center gap-1.5 font-semibold"><span className="w-5 h-[3px] bg-verde rounded" aria-hidden="true" />Cintura (cm)</span>
        <span className="flex items-center gap-1.5 text-verde2"><span className="w-5 border-t-2 border-dashed border-dourado" aria-hidden="true" />Peso (kg)</span>
        <span className="ml-auto text-verde2">semanas</span>
      </figcaption>
    </figure>
  );
}
