const test = require("node:test");
const assert = require("node:assert/strict");
const AgregarCanastaSugerida = require("../AgregarCanastaSugerida");

function dependencias(paciente, existentes = []) {
  const guardados = [];
  return {
    guardados,
    deps: {
      pacienteRepository: { async findById() { return paciente; } },
      alimentoRepository: { async findAllByPaciente() { return existentes.map((nombre) => ({ nombre })); } },
      buscadorLocal: { async buscar(n) { return { fuente: "USFQ", nombreEncontrado: n, calorias: 100, proteinas: 5 }; } },
      registrarAlimento: { async ejecutar(d) { guardados.push(d); return d; } },
    },
  };
}

const base = { peso: 64, altura: 1.6, edad: 32, sexo: "femenino", nivelActividad: "Moderado", objetivo: "Mantener peso", presupuesto: 0, alergias: [] };

test("canasta: agrega alimentos de todos los grupos con cantidades para la meta, sin precio si no hay presupuesto", async () => {
  const { deps, guardados } = dependencias(base, ["Arroz"]);
  const r = await new AgregarCanastaSugerida(deps).ejecutar(1);
  assert.ok(r.agregados.length >= 30);
  assert.ok(!r.agregados.includes("Arroz")); // ya lo tenía
  const grupos = new Set(guardados.flatMap((g) => g.gruposAlimenticios));
  for (const g of ["proteinas", "legumbres", "lacteos", "granos_cereales", "verduras_hortalizas", "frutas", "grasas_saludables"]) assert.ok(grupos.has(g), g);
  assert.ok(guardados.every((g) => g.precio === 0));
  assert.equal(guardados.find((g) => g.nombre === "Huevos").infoNutricional.gramosPorPorcion, 50);
});

test("canasta: respeta la dieta vegetariana y la alergia a lácteos", async () => {
  const { deps } = dependencias({ ...base, preferencias: "Vegetariana", alergias: ["lácteos"] });
  const r = await new AgregarCanastaSugerida(deps).ejecutar(1);
  for (const n of ["Pollo (pechuga)", "Tilapia", "Carne de res", "Atún en lata", "Leche entera", "Queso fresco", "Yogur natural"]) {
    assert.ok(!r.agregados.includes(n), n);
  }
  assert.ok(r.agregados.includes("Lenteja"));
  assert.ok(r.agregados.includes("Huevos"));
});
