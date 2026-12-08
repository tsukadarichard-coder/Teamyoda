// Confere por código o contraste (WCAG 2.x) de todo par texto/fundo usado no app.
// Lê as cores do @theme do src/index.css, então mudar uma cor lá re-testa aqui.
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");
const cor = {};
for (const m of css.matchAll(/--color-([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})/g)) cor[m[1]] = m[2];
const vidro = Number(/--vidro-alfa:\s*([0-9.]+)/.exec(css)[1]);

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = (h) => { const [r, g, b] = rgb(h).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const razao = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const hex = (a) => "#" + a.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
const sobre = (topo, alfa, fundo) => hex(rgb(topo).map((v, i) => v * alfa + rgb(fundo)[i] * (1 - alfa)));

const texto = [
  // [texto, fundo, onde]
  ["verde", "creme", "títulos e corpo na página"],
  ["verde", "superficie", "corpo nos cartões"],
  ["verde2", "creme", "texto secundário na página"],
  ["verde2", "superficie", "texto secundário nos cartões"],
  ["dourado", "creme", "rótulos na página"],
  ["dourado", "superficie", "rótulos nos cartões"],
  ["creme", "verde", "botão principal, item feito"],
  ["creme", "verde2", "botão secundário cheio"],
  ["alerta", "creme", "avisos"],
  ["alerta", "superficie", "avisos nos cartões"],
  ["verde", "campo", "texto digitado"],
  // texto direto na página passa por cima das manchas do fundo
  ["verde", "mancha-a", "títulos sobre a mancha dourada"],
  ["verde2", "mancha-a", "secundário sobre a mancha dourada"],
  ["dourado", "mancha-a", "rótulos sobre a mancha dourada"],
  ["verde", "mancha-b", "títulos sobre a mancha verde"],
  ["verde2", "mancha-b", "secundário sobre a mancha verde"],
  ["dourado", "mancha-b", "rótulos sobre a mancha verde"],
  ["verde2", "campo", "placeholder"],
];
// Componentes de interface (bordas de campo, linhas do gráfico): 3:1.
const interface3 = [
  ["borda", "superficie", "borda dos campos"],
  ["borda", "creme", "borda dos campos na página"],
  ["verde", "superficie", "linha da cintura"],
  ["dourado", "superficie", "linha do peso"],
];

let falhas = 0;
const conferir = (lista, minimo) => {
  for (const [t, f, onde] of lista) {
    if (!cor[t] || !cor[f]) { console.error(`cor faltando: ${t} / ${f}`); falhas++; continue; }
    const r = razao(cor[t], cor[f]);
    const ok = r >= minimo;
    if (!ok) falhas++;
    console.log(`${ok ? "ok " : "FALHA"} ${r.toFixed(2)}:1  ${t} sobre ${f} (${onde})`);
  }
};
conferir(texto, 4.5);
conferir(interface3, 3);

// Vidro (barra de abas e timer): o fundo atrás muda com a rolagem. Testa o texto do vidro
// sobre o vidro composto em cima de cada cor que pode passar por baixo, no pior caso.
for (const baixo of ["creme", "superficie", "verde", "verde2", "dourado", "campo", "mancha-a", "mancha-b"]) {
  const fundo = sobre(cor.creme, vidro, cor[baixo]);
  for (const t of ["verde", "verde2"]) {
    const r = razao(cor[t], fundo);
    const ok = r >= 4.5;
    if (!ok) falhas++;
    console.log(`${ok ? "ok " : "FALHA"} ${r.toFixed(2)}:1  ${t} no vidro sobre ${baixo}`);
  }
}
if (falhas) { console.error(`\n${falhas} par(es) abaixo do mínimo`); process.exit(1); }
console.log("contraste: ok");
