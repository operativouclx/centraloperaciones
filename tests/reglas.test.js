const test = require("node:test");
const assert = require("node:assert");
const {correoQueToca, campanaGeneracion} = require("../envios/reglas.js");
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
  assert.strictEqual(toca({progreso: 100}), "E3");
  assert.strictEqual(correoQueToca(p({progreso: 100, envios: [{c: "E3", f: "2026-12-14"}]}), "2026-12-20"), "C7");
  assert.strictEqual(correoQueToca(p({progreso: 100, envios: [{c: "E3", f: "2026-12-14"}]}), "2026-12-15"), null);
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
test("tres correos seguidos sin avanzar pasan a mensual", () => {
  const tres = [{c: "C3", f: "2026-10-10"}, {c: "Q", f: "2026-10-25"}, {c: "Q", f: "2026-11-10"}];
  assert.strictEqual(toca({avanceDesde: "2025-12-01", envios: tres}), "M1");
  const reciente = [{c: "C3", f: "2026-10-10"}, {c: "Q", f: "2026-10-25"}, {c: "Q", f: "2026-12-01"}];
  assert.strictEqual(toca({avanceDesde: "2025-12-01", envios: reciente}), null);
  assert.strictEqual(toca({avanceDesde: "2025-12-01", envios: tres.slice(0, 2)}), "Q");
});
test("quien terminó no recibe más", () => {
  assert.strictEqual(toca({progreso: 100, envios: [{c: "E2", f: "2026-09-30"}, {c: "C7", f: "2026-10-01"}]}), null);
});

const a = o => p(Object.assign({diagnostico: false, simuladores: 0, terminos: false, encuesta: false}, o));
const tocaA = (o, h) => correoQueToca(a(o), h || hoy);
test("Panel SOA: sin términos, bienvenida y reenvío a los 7 días", () => {
  assert.strictEqual(tocaA({altaPlataforma: "2026-12-12"}), "C1");
  assert.strictEqual(tocaA({envios: [{c: "C1", f: "2026-12-07"}]}), "C2");
  assert.strictEqual(tocaA({envios: [{c: "C1", f: "2026-12-12"}]}), null);
});
test("Panel SOA: términos aceptados sin diagnóstico", () => {
  assert.strictEqual(tocaA({terminos: true, envios: [{c: "C1", f: "2026-12-05"}]}), "D1");
  assert.strictEqual(tocaA({terminos: true, diagnostico: true, progreso: 0}), "C3");
});
test("simulador desde 80% y terminar exige uno", () => {
  assert.strictEqual(tocaA({terminos: true, diagnostico: true, progreso: 82}), "S1");
  assert.strictEqual(tocaA({terminos: true, diagnostico: true, progreso: 82, envios: [{c: "S1", f: "2026-12-10"}]}), "E2");
  assert.strictEqual(tocaA({terminos: true, diagnostico: true, progreso: 82, envios: [{c: "S1", f: "2026-12-01"}, {c: "E2", f: "2026-12-05"}]}), "S2");
  assert.strictEqual(tocaA({terminos: true, diagnostico: true, progreso: 100, simuladores: 1}), "E3");
});
test("cierre: encuesta contestada no recibe C7; si no, recordatorio a los 7 días", () => {
  const base = {terminos: true, diagnostico: true, progreso: 100, simuladores: 1};
  assert.strictEqual(tocaA(Object.assign({encuesta: true, envios: [{c: "E3", f: "2026-12-01"}]}, base)), null);
  assert.strictEqual(tocaA(Object.assign({envios: [{c: "E3", f: "2026-12-01"}]}, base)), "C7");
  assert.strictEqual(tocaA(Object.assign({envios: [{c: "E3", f: "2026-12-01"}, {c: "C7", f: "2026-12-04"}]}, base)), "R7");
});
test("campaña de la generación actual", () => {
  assert.strictEqual(campanaGeneracion(a({progreso: 30}), hoy), "K1");
  assert.strictEqual(campanaGeneracion(a({progreso: 85, diagnostico: true}), hoy), "K2");
  assert.strictEqual(campanaGeneracion(a({progreso: 100, diagnostico: true}), hoy), "K3");
  assert.strictEqual(campanaGeneracion(a({progreso: 100, diagnostico: true, simuladores: 1}), hoy), "K4");
  assert.strictEqual(campanaGeneracion(a({progreso: 30, envios: [{c: "K1", f: "2026-12-01"}]}), hoy), null);
  assert.strictEqual(campanaGeneracion(p({progreso: 30}), hoy), null);
});

test("Ceneval ya pagado: sin oferta de examen", () => {
  const base = {terminos: true, diagnostico: true, cenevalPagado: true};
  assert.strictEqual(tocaA(Object.assign({progreso: 82, simuladores: 1}, base)), null);
  assert.strictEqual(tocaA(Object.assign({progreso: 82}, base)), "S1");
  assert.strictEqual(tocaA(Object.assign({progreso: 100, simuladores: 1}, base)), "C7");
});

test("G2 y G3 (documentos Ceneval)", () => {
  const R = require("../envios/reglas.js");
  const base = {cenevalPagado: true, docLiga: "x", estado: "En plataforma", envios: []};
  assert.equal(R.documentosCeneval(Object.assign({}, base, {docEstado: "sinAbrir"}), "2026-12-16"), "G2");
  assert.equal(R.documentosCeneval(Object.assign({}, base, {docEstado: "abrio", envios: [{c: "G2", f: "2026-12-16"}]}), "2026-12-30"), null);
  assert.equal(R.documentosCeneval(Object.assign({}, base, {docEstado: "sinAbrir"}), "2027-02-20"), null);
  assert.equal(R.documentosCeneval(Object.assign({}, base, {docEstado: "sinAbrir", envios: [{c: "G2", f: "2026-12-16"}]}), "2027-03-20"), "G2");
  assert.equal(R.documentosCeneval(Object.assign({}, base, {docEstado: "periodo", docPeriodo: "p1"}), "2027-01-20"), null);
  assert.equal(R.documentosCeneval(Object.assign({}, base, {docEstado: "periodo", docPeriodo: "p1"}), "2027-01-27"), "G3");
  assert.equal(R.documentosCeneval(Object.assign({}, base, {docEstado: "periodo", docPeriodo: "p1", envios: [{c: "G3", f: "2027-01-27"}]}), "2027-02-01"), null);
  assert.equal(R.documentosCeneval(Object.assign({}, base, {docEstado: "listo"}), "2027-01-27"), null);
  assert.equal(R.documentosCeneval(Object.assign({}, base, {docEstado: "sinAbrir", docLiga: ""}), "2026-12-16"), null);
});

test("curso sin Ceneval (Matemáticamente): F1 al 80% y C7 al 100%, sin E1/E2/E3", () => {
  const c = o => correoQueToca(p(Object.assign({perfil: "curso"}, o)), hoy);
  assert.strictEqual(c({}), "C3");
  assert.strictEqual(c({progreso: 12}), "C4");
  assert.strictEqual(c({progreso: 50}), "C5");
  assert.strictEqual(c({progreso: 85}), "F1");
  assert.strictEqual(c({progreso: 85, envios: [{c: "F1", f: "2026-12-01"}], avanceDesde: "2026-12-10"}), null);
  assert.strictEqual(c({progreso: 100}), "C7");
  assert.strictEqual(c({progreso: 100, encuesta: true}), null);
  assert.strictEqual(c({altaPlataforma: "2026-12-12"}), "C1");
});
