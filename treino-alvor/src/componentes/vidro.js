// Leva o reflexo do vidro para o ponto tocado.
export function luzNoToque(e) {
  const el = e.currentTarget;
  const r = el.getBoundingClientRect();
  el.style.setProperty("--luz-x", `${((e.clientX - r.left) / r.width) * 100}%`);
  el.style.setProperty("--luz-y", `${((e.clientY - r.top) / r.height) * 100}%`);
}

// Toque curtinho no Android (o iPhone não vibra pelo navegador).
export function tique() {
  try { if (!matchMedia("(prefers-reduced-motion: reduce)").matches) navigator.vibrate?.(8); } catch { /* */ }
}
