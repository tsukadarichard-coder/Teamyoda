// Fluxo completo no build: node tests/smoke.cjs [pasta-dos-prints]  (precisa do `vite preview` na porta 4173)
const { chromium, devices } = require("playwright");
const assert = require("assert");
const URL = "http://localhost:4173/";
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices["iPhone 13"] });
  // Segunda, 7/12/2026, 9h.
  await ctx.addInitScript(() => {
    const F = new Date(2026, 11, 7, 9, 0).getTime(), D = Date, delta = F - D.now();
    globalThis.Date = class extends D { constructor(...a) { super(...(a.length ? a : [D.now() + delta])); } static now() { return D.now() + delta; } };
  });
  const p = await ctx.newPage();
  const erros = [];
  p.on("pageerror", (e) => erros.push(e.message));
  await p.goto(URL);
  const pasta = process.argv[2];
  const foto = async (n) => pasta && p.screenshot({ path: `${pasta}/${n}.png`, fullPage: true });

  await p.getByText("Sessão A").first().waitFor();
  await p.getByRole("checkbox", { name: /Pré-treino/ }).click();
  await p.getByRole("checkbox", { name: /Lanche da manhã/ }).click();
  await p.getByRole("switch", { name: "Tomei a creatina" }).click();
  await p.fill("#sono", "7,5");
  assert.ok(await p.getByText("2 de 7").isVisible());
  // Ver o que comer: medidas e trocas, sem kcal.
  await p.getByRole("button", { name: "Ver o que comer: Almoço" }).click();
  assert.ok(await p.getByText("Arroz 100 g = 4 col. de sopa cheias").isVisible());
  assert.ok(await p.getByText(/120 g de batata/).isVisible());
  assert.equal(await p.getByText(/kcal/).count(), 0);
  await foto("1-hoje");

  // Treino: carga, série → timer.
  await p.getByRole("button", { name: "Começar treino" }).click();
  await p.fill("#carga-A-0", "40");
  await p.getByRole("button", { name: "Série 1 de 4" }).first().click();
  await p.getByLabel("Descanso").waitFor();
  assert.ok(await p.getByLabel("Descanso").getByText("Supino reto").isVisible());
  await foto("2-treino");
  await p.getByRole("button", { name: "Pular" }).click();
  await p.getByRole("button", { name: "Concluir treino" }).click();

  // Medidas.
  await p.getByRole("button", { name: "Semana", exact: true }).click();
  await p.fill("#cintura", "92");
  await p.fill("#peso", "65,5");
  await p.getByRole("button", { name: "Guardar semana 1" }).click();
  await p.getByText("Semana 1 guardada.").waitFor();
  assert.ok(await p.getByText("Dados insuficientes — continue.").isVisible());

  // Dados guardados.
  const db = await p.evaluate(() => JSON.parse(localStorage.getItem("alvor-treino:v1")));
  assert.equal(db.inicio, "2026-12-07");
  assert.deepEqual(db.dias["2026-12-07"].refeicoes_ok, [true, false, true, false, false, false, false]);
  assert.equal(db.dias["2026-12-07"].creatina, true);
  assert.equal(db.dias["2026-12-07"].sono_horas, 7.5);
  const t = db.treinos[0];
  assert.equal(t.sessao, "A"); assert.equal(t.cargas["Supino reto"], 40); assert.equal(t.concluido, true);
  assert.deepEqual(db.semanas[0].numero, 1); assert.equal(db.semanas[0].cintura_cm, 92);

  // Semanas seguintes e o pré-preenchimento: segunda 14/12 deve trazer 40 kg no supino.
  await p.evaluate(() => {
    const d = JSON.parse(localStorage.getItem("alvor-treino:v1"));
    [[2, 91.2, 65.1], [3, 90.5, 65.0], [4, 90.1, 64.6], [5, 89.4, 64.7]].forEach(([n, c, k]) => d.semanas.push({ numero: n, cintura_cm: c, peso_kg: k, observacoes: "" }));
    d.inicio = "2026-11-02";
    localStorage.setItem("alvor-treino:v1", JSON.stringify(d));
  });
  await p.reload();
  await p.getByRole("button", { name: "Semana", exact: true }).click();
  assert.ok(await p.getByText(/A cintura baixou nas últimas 3 medidas/).isVisible());
  await foto("3-semana");
  await p.getByRole("button", { name: "Planos" }).click();
  await p.getByRole("tab", { name: "Alimentação" }).click();
  assert.ok(await p.getByText("≈ 1.950 kcal").isVisible());
  await p.getByRole("button", { name: /Jantar/ }).click();
  assert.ok(await p.getByText("Arroz 80 g = 3 col. de sopa").isVisible());
  await foto("4-planos");

  const p2 = await ctx.newPage();
  await p2.addInitScript(() => {
    const F = new Date(2026, 11, 14, 9, 0).getTime(), D = Date, delta = F - D.now();
    globalThis.Date = class extends D { constructor(...a) { super(...(a.length ? a : [D.now() + delta])); } static now() { return D.now() + delta; } };
  });
  await p2.goto(URL + "#treino");
  assert.equal(await p2.inputValue("#carga-A-0"), "40");
  assert.ok(await p2.getByText("Última vez: 40 kg em 07/12").isVisible());
  // 14/12 com início em 02/11 é a semana 7: deload.
  assert.ok(await p2.getByText("Semana 7 · deload").isVisible());
  assert.equal(await p2.getByRole("group", { name: "Séries de Supino reto" }).getByRole("button").count(), 2);
  assert.ok(await p2.getByText("Deload: 2 de 4 séries, mesma carga").first().isVisible());
  if (pasta) await p2.screenshot({ path: `${pasta}/5-deload.png` });
  // Quarta (descanso): sem o pré-treino, 6 refeições.
  const p3 = await ctx.newPage();
  await p3.addInitScript(() => {
    const F = new Date(2026, 11, 9, 9, 0).getTime(), D = Date, delta = F - D.now();
    globalThis.Date = class extends D { constructor(...a) { super(...(a.length ? a : [D.now() + delta])); } static now() { return D.now() + delta; } };
  });
  await p3.goto(URL);
  await p3.getByText("0 de 6").waitFor();
  assert.equal(await p3.getByRole("checkbox", { name: /Pré-treino/ }).count(), 0);
  assert.deepEqual(erros, []);
  console.log("smoke: ok");
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
