const test = require("node:test");
const assert = require("node:assert");
const {correoQueToca} = require("../envios/reglas.js");
const hoy = "2026-12-14";
const p = o => Object.assign({estado: "En plataforma", progreso: 0, envios: []}, o);
const toca = o => correoQueToca(p(o), hoy);

test("sin alta o dado de baja no recibe", () => {
  assert.strictEqual(toca({estado: "Falta registrar"}), null);
  assert.strictEqual(toca({noEscribir: true}), null);
});
test("primer correo según avance", () => {
  assert.strictEqual(toca({altaPlataforma: "2026-12-12"}), "C1");
  assert.strictEqual(toca({}), "C3");
  assert.strictEqual(toca({progreso: 5}), "C4");
  assert.strictEqual(toca({progreso: 50}), "C5");
  assert.strictEqual(toca({progreso: 100}), "E2");
  assert.strictEqual(correoQueToca(p({progreso: 100, envios: [{c: "E2", f: "2026-12-14"}]}), "2026-12-20"), "C7");
  assert.strictEqual(correoQueToca(p({progreso: 100, envios: [{c: "E2", f: "2026-12-14"}]}), "2026-12-15"), null);
});
test("especiales de Mi Prepa", () => {
  assert.strictEqual(toca({progreso: 10}), "E1");
  assert.strictEqual(toca({progreso: 15}), "E1");
  assert.strictEqual(toca({progreso: 82}), "E2");
});
test("ritmo: 3 días mínimo, reenvío a los 7 y quincenal a los 15", () => {
  assert.strictEqual(toca({envios: [{c: "C1", f: "2026-12-12"}]}), null);
  assert.strictEqual(toca({envios: [{c: "C1", f: "2026-12-07"}]}), "C2");
  assert.strictEqual(toca({progreso: 50, avanceDesde: "2026-12-10", envios: [{c: "C5", f: "2026-11-29"}]}), "Q");
});
test("seis correos sin avanzar pasan a mensual", () => {
  const envios = [1, 2, 3, 4, 5, 6].map(i => ({c: "Q", f: "2026-0" + i + "-01"}));
  assert.strictEqual(toca({avanceDesde: "2025-12-01", envios}), "M1");
});
test("quien terminó no recibe más", () => {
  assert.strictEqual(toca({progreso: 100, envios: [{c: "E2", f: "2026-09-30"}, {c: "C7", f: "2026-10-01"}]}), null);
});
