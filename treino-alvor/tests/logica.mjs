import assert from "node:assert/strict";
import { refeicoesDoDia, sessaoDoDia, proximaSessao, semanaDoCiclo, ultimaCarga, segundaDaSemana, numero, hojeISO } from "../src/dados.js";

assert.equal(sessaoDoDia("2026-12-07"), "A"); // segunda
assert.equal(sessaoDoDia("2026-12-08"), "B");
assert.equal(sessaoDoDia("2026-12-09"), null); // quarta
assert.equal(sessaoDoDia("2026-12-10"), "C");
assert.equal(sessaoDoDia("2026-12-11"), "D");
assert.equal(sessaoDoDia("2026-12-13"), null);
assert.deepEqual(proximaSessao("2026-12-12"), { sessao: "A", data: "2026-12-14" });
assert.equal(segundaDaSemana("2026-12-13"), "2026-12-07");
assert.equal(semanaDoCiclo("2026-12-07", "2026-12-13"), 1);
assert.equal(semanaDoCiclo("2026-12-07", "2026-12-14"), 2);
assert.equal(semanaDoCiclo("2026-12-09", "2027-02-22"), 12);
assert.equal(numero("62,5"), 62.5);
assert.equal(numero(""), null);
assert.equal(hojeISO(new Date(2026, 11, 7, 23, 30)), "2026-12-07");

const treinos = [
  { data: "2026-12-07", sessao: "A", cargas: { "Supino reto": 40 } },
  { data: "2026-12-14", sessao: "A", cargas: { "Supino reto": 42.5 } },
  { data: "2026-12-08", sessao: "B", cargas: { "Terra romeno": 50 } },
  { data: "2026-12-11", sessao: "D", cargas: { "Terra romeno": 55 } },
];
assert.deepEqual(ultimaCarga(treinos, "Supino reto", "2026-12-21"), { data: "2026-12-14", kg: 42.5 });
assert.deepEqual(ultimaCarga(treinos, "Supino reto", "2026-12-14"), { data: "2026-12-07", kg: 40 });
// Terra romeno aparece em B e D: vale a última vez, em qualquer sessão.
assert.deepEqual(ultimaCarga(treinos, "Terra romeno", "2026-12-15"), { data: "2026-12-11", kg: 55 });
assert.equal(ultimaCarga(treinos, "Leg press", "2026-12-15"), null);
assert.deepEqual(refeicoesDoDia("2026-12-07"), [0, 1, 2, 3, 4, 5, 6]);
assert.deepEqual(refeicoesDoDia("2026-12-09"), [1, 2, 3, 4, 5, 6]);
assert.deepEqual(refeicoesDoDia("2026-12-09", [{ data: "2026-12-09", sessao: "A" }]), [0, 1, 2, 3, 4, 5, 6]);
console.log("logica: ok");
import { seriesDaSemana, leituraDasMedidas } from "../src/dados.js";
assert.equal(seriesDaSemana({ series: 4 }, 7), 2);
assert.equal(seriesDaSemana({ series: 3 }, 7), 2);
assert.equal(seriesDaSemana({ series: 2 }, 7), 1);
assert.equal(seriesDaSemana({ series: 4 }, 6), 4);
assert.equal(leituraDasMedidas([{ numero: 1, cintura_cm: 92 }, { numero: 2, cintura_cm: 91 }]).texto, "Dados insuficientes — continue.");
assert.equal(leituraDasMedidas([{ numero: 1, cintura_cm: 92 }, { numero: 2, peso_kg: 65 }, { numero: 3, cintura_cm: 91 }]).suficiente, false);
assert.match(leituraDasMedidas([{ numero: 1, cintura_cm: 92 }, { numero: 2, cintura_cm: 91.4 }, { numero: 3, cintura_cm: 91 }]).texto, /baixou/);
assert.match(leituraDasMedidas([{ numero: 1, cintura_cm: 92 }, { numero: 2, cintura_cm: 92.1 }, { numero: 3, cintura_cm: 91.8 }]).texto, /não baixou/);
console.log("logica deload/leitura: ok");
