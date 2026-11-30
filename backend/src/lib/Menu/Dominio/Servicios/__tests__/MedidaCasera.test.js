const test = require("node:test");
const assert = require("node:assert/strict");
const { medidaCasera } = require("../MedidaCasera");

test("medida casera: ejemplos de consulta (taza de leche, almendras, arroz cocido)", () => {
  assert.equal(medidaCasera("Leche", 250, "ml"), "≈ 1 taza");
  assert.equal(medidaCasera("Leche entera", 0.2, "l"), "≈ ¾ taza");
  assert.equal(medidaCasera("Almendras", 25, "g"), "≈ 10 unidades");
  assert.equal(medidaCasera("Arroz", 0.065, "kg"), "≈ 1 taza cocido");
  assert.equal(medidaCasera("Lenteja", 80, "g"), "≈ 1 taza cocida");
  assert.equal(medidaCasera("Pechuga de pollo", 100, "g"), "≈ 1 palma de la mano");
  assert.equal(medidaCasera("Queso fresco", 60, "g"), "≈ 2 tajadas");
});

test("medida casera: cucharas para poco aceite o azúcar; nada para lo que va por unidad", () => {
  assert.equal(medidaCasera("Aceite vegetal", 0.01, "l"), "≈ 2 cucharaditas");
  assert.equal(medidaCasera("Azúcar", 8, "g"), "≈ 2 cucharaditas");
  assert.equal(medidaCasera("Avena", 40, "g"), "≈ ½ taza");
  assert.equal(medidaCasera("Huevos", 2, "unidad"), null);
  assert.equal(medidaCasera("Alimento raro", 100, "g"), null);
});

test("medida casera: no confunde palabras parecidas (papaya/papa, pimiento verde/plátano verde)", () => {
  assert.equal(medidaCasera("Papaya", 280, "g"), "≈ 1¾ tazas picadas");
  assert.equal(medidaCasera("Papa", 150, "g"), "≈ 1 papa mediana");
  assert.equal(medidaCasera("Pimiento verde", 100, "g"), "≈ 1 taza picada");
  assert.equal(medidaCasera("Té verde", 250, "ml"), "≈ 1 taza");
  assert.equal(medidaCasera("Plátano verde", 250, "g"), "≈ 1 unidad");
  assert.equal(medidaCasera("Maní", 30, "g"), "≈ 3 cucharadas");
});
