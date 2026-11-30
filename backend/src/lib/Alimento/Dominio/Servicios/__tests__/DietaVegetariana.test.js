const test = require("node:test");
const assert = require("node:assert/strict");
const { evaluar, motivoIncompatible } = require("../EvaluadorCoberturaCatalogo");

const vegetariana = { preferencias: "Vegetariana (ovo-lacto): no come carne, pollo ni pescado", alergias: [] };

test("dieta vegetariana: carnes, aves y pescado son incompatibles; huevos y lácteos no", () => {
  assert.equal(motivoIncompatible("Atún en lata", vegetariana), "dieta vegetariana");
  assert.equal(motivoIncompatible("Pollo", vegetariana), "dieta vegetariana");
  assert.equal(motivoIncompatible("Carne de res", vegetariana), "dieta vegetariana");
  assert.equal(motivoIncompatible("Huevos", vegetariana), null);
  assert.equal(motivoIncompatible("Queso fresco", vegetariana), null);
  assert.equal(motivoIncompatible("Requesón", vegetariana), null);
  const vegano = { preferencias: "vegano", alergias: [] };
  assert.equal(motivoIncompatible("Huevos", vegano), "dieta vegana");
  assert.equal(motivoIncompatible("Leche", vegano), "dieta vegana");
  assert.equal(motivoIncompatible("Lenteja", vegano), null);
  assert.equal(motivoIncompatible("Leche", { alergias: ["lácteos"] }), "alergia a lácteos");
  assert.equal(motivoIncompatible("Pollo", { preferencias: "Comida casera" }), null);
});

test("dieta vegetariana: el catálogo con atún no queda listo para generar", () => {
  const alimentos = [
    { nombre: "Atún en lata", gruposAlimenticios: ["proteinas"], cantidad: 2, unidadMedida: "unidad" },
    { nombre: "Lenteja", gruposAlimenticios: ["legumbres"], cantidad: 1, unidadMedida: "kg" },
  ];
  const r = evaluar({ paciente: vegetariana, alimentos });
  assert.equal(r.listoParaMenu, false);
  assert.ok(r.alertas.some((a) => a.tipo === "alimento_dieta_atun_en_lata" && a.nivel === "critica"));
});
