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

test("canasta con presupuesto: nunca se pasa, prioriza lo económico y avisa si no alcanza", async () => {
  const conPresupuesto = (presupuesto) => ({ ...base, sexo: "masculino", edad: 30, peso: 85, altura: 1.75, objetivo: "Perder peso", presupuesto });
  // ficha con calorías realistas por grupo
  const kcalPor100 = (n) => (/aceite/i.test(n) ? 900 : /arroz|avena|lenteja|fr[eé]jol|fideo|quinua|chocho|man[ií]/i.test(n) ? 350 : /pollo|res|tilapia|at[uú]n|huevo|queso/i.test(n) ? 150 : 50);
  for (const presupuesto of [35, 15]) {
    const guardados = [];
    const deps = {
      pacienteRepository: { async findById() { return conPresupuesto(presupuesto); } },
      alimentoRepository: { async findAllByPaciente() { return []; } },
      buscadorLocal: { async buscar(n) { return { fuente: "USFQ", nombreEncontrado: n, calorias: kcalPor100(n) }; } },
      registrarAlimento: { async ejecutar(d) { guardados.push(d); return d; } },
    };
    const r = await new AgregarCanastaSugerida(deps).ejecutar(1);
    const costo = guardados.reduce((t, g) => t + g.cantidad * g.precio, 0);
    assert.ok(costo <= presupuesto, `costo ${costo} con presupuesto ${presupuesto}`);
    assert.ok(r.costo <= presupuesto);
    assert.ok(guardados.some((g) => g.nombre === "Arroz") && guardados.some((g) => g.nombre === "Lenteja"));
    if (presupuesto === 15) assert.match(r.aviso || "", /no alcanza/);
    if (presupuesto === 35) assert.ok(!r.omitidos.some((o) => o.nombre === "Arroz"));
  }
});
