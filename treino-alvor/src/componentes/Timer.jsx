import { useEffect, useRef, useState, useCallback } from "react";
import { luzNoToque } from "./vidro.js";

const CHAVE = "alvor-treino:timer";
let audio = null;

// O navegador só libera som depois de um toque: chamado no toque que inicia o descanso.
function prepararSom() {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === "suspended") audio.resume();
  } catch { /* sem som */ }
}

function apitar() {
  try {
    if (!audio) return;
    [0, 0.35, 0.7].forEach((t) => {
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, audio.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.4, audio.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + t + 0.25);
      o.connect(g).connect(audio.destination);
      o.start(audio.currentTime + t);
      o.stop(audio.currentTime + t + 0.3);
    });
  } catch { /* sem som */ }
  try { navigator.vibrate?.([300, 120, 300, 120, 300]); } catch { /* sem vibração */ }
}

function ler() {
  try { return JSON.parse(localStorage.getItem(CHAVE) || "null"); } catch { return null; }
}

// O descanso guarda a hora em que termina (não um contador), então segue certo
// com a tela bloqueada, ao trocar de aba ou ao recarregar.
export function useTimer() {
  const [estado, setEstado] = useState(ler); // { fim, total, rotulo } | null
  const [agora, setAgora] = useState(Date.now());
  const [acabou, setAcabou] = useState(null);
  const tocou = useRef(null);
  const trava = useRef(null);

  useEffect(() => {
    try { estado ? localStorage.setItem(CHAVE, JSON.stringify(estado)) : localStorage.removeItem(CHAVE); } catch { /* */ }
  }, [estado]);

  useEffect(() => {
    if (!estado) return;
    const t = setInterval(() => setAgora(Date.now()), 250);
    // Tela acesa enquanto descansa.
    navigator.wakeLock?.request("screen").then((l) => { trava.current = l; }).catch(() => {});
    return () => { clearInterval(t); trava.current?.release?.().catch(() => {}); trava.current = null; };
  }, [estado]);

  useEffect(() => {
    if (estado && agora >= estado.fim && tocou.current !== estado.fim) {
      tocou.current = estado.fim;
      apitar();
      setAcabou(estado.rotulo);
      setEstado(null);
    }
  }, [agora, estado]);

  useEffect(() => {
    if (!acabou) return;
    const t = setTimeout(() => setAcabou(null), 6000);
    return () => clearTimeout(t);
  }, [acabou]);

  const iniciar = useCallback((segundos, rotulo) => {
    prepararSom();
    setAcabou(null);
    setAgora(Date.now());
    setEstado({ fim: Date.now() + segundos * 1000, total: segundos, rotulo });
  }, []);
  const somar = useCallback((s) => setEstado((e) => (e ? { ...e, fim: Math.max(Date.now() + 1000, e.fim + s * 1000), total: Math.max(1, e.total + s) } : e)), []);
  const parar = useCallback(() => setEstado(null), []);

  const resta = estado ? Math.max(0, Math.ceil((estado.fim - agora) / 1000)) : 0;
  return { estado, resta, acabou, iniciar, somar, parar, fecharAviso: () => setAcabou(null) };
}

const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export default function Timer({ timer }) {
  const { estado, resta, acabou, somar, parar, fecharAviso } = timer;
  if (!estado && !acabou) return null;

  if (!estado) {
    return (
      <div role="status" onPointerDown={luzNoToque} className="gota vidro pointer-events-auto rounded-3xl px-4 py-3 flex items-center justify-between gap-3">
        <span className="onda" aria-hidden="true" />
        <p className="font-semibold">Descanso acabou. Próxima série{acabou ? ` · ${acabou}` : ""}.</p>
        <button type="button" onClick={fecharAviso} className="pressiona min-h-12 px-4 rounded-full bg-verde text-creme font-semibold">
          OK
        </button>
      </div>
    );
  }

  const prog = 1 - resta / estado.total;
  return (
    <section aria-label="Descanso" onPointerDown={luzNoToque} className="gota vidro pointer-events-auto rounded-3xl px-3 py-2.5 flex items-center gap-3">
      <div className="relative w-14 h-14 shrink-0" aria-hidden="true">
        <svg viewBox="0 0 36 36" className="w-14 h-14 -rotate-90">
          <circle cx="18" cy="18" r="15.5" fill="none" stroke="var(--color-borda)" strokeWidth="3" />
          <circle className="anel" cx="18" cy="18" r="15.5" fill="none" stroke="var(--color-verde)" strokeWidth="3" strokeLinecap="round"
            strokeDasharray={`${Math.max(0.01, prog) * 97.4} 97.4`} />
        </svg>
      </div>
      <div className="min-w-0 flex-1">
        <p className={`font-titulo text-3xl leading-none tabular-nums origin-left ${resta <= 5 ? "ultimos" : ""}`} aria-live="off">{mmss(resta)}</p>
        <p className="text-sm font-semibold text-verde2 truncate mt-1">{estado.rotulo}</p>
      </div>
      <div className="flex gap-1.5">
        <button type="button" onClick={() => somar(-15)} aria-label="Tirar 15 segundos" className="pressiona min-h-12 min-w-12 rounded-full border border-borda font-semibold text-sm">−15</button>
        <button type="button" onClick={() => somar(15)} aria-label="Somar 15 segundos" className="pressiona min-h-12 min-w-12 rounded-full border border-borda font-semibold text-sm">+15</button>
        <button type="button" onClick={parar} className="pressiona min-h-12 px-3 rounded-full bg-verde text-creme font-semibold text-sm">Pular</button>
      </div>
    </section>
  );
}
