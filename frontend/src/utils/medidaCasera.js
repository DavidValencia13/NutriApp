// Copia de backend/src/lib/Menu/Dominio/Servicios/MedidaCasera.js
// Medida casera de una cantidad: "Leche 250 ml" -> "≈ 1 taza", "Almendras
// 25 g" -> "≈ 10 unidades", "Arroz 65 g" -> "≈ 1 taza cocido". Ayuda al
// paciente a servir la porción sin balanza. Equivalencias aproximadas de uso
// común en consulta (taza de 250 ml; palma de la mano ≈ 100 g de carne).
// Lo que se compra por unidad (huevos, frutas enteras) ya es medida casera.

function normalizar(texto) {
  return String(texto || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

// Orden importa: la primera que coincide gana (lo más específico primero)
const MEDIDAS = [
  { re: /aceite|vinagre/, medidas: [{ s: "cucharada", p: "cucharadas", base: 15 }, { s: "cucharadita", p: "cucharaditas", base: 5 }] },
  { re: /mantequilla de mani|crema de mani/, medidas: [{ s: "cucharada", p: "cucharadas", base: 16 }] },
  { re: /azucar|panela|miel|mermelada|mantequilla|margarina|\bsal\b|stevia|splenda/, medidas: [{ s: "cucharada", p: "cucharadas", base: 12 }, { s: "cucharadita", p: "cucharaditas", base: 4 }] },
  { re: /leche|yogur|bebida|jugo|colada|kefir|caldo|\bte\b|infusion|aromatica/, medidas: [{ s: "taza", p: "tazas", base: 250 }] },
  { re: /almendra/, medidas: [{ s: "unidad", p: "unidades", base: 2.5 }] },
  { re: /\bnuez|nueces/, medidas: [{ s: "mitad de nuez", p: "mitades de nuez", base: 2.5 }] },
  { re: /\bmani\b|semilla|chia|linaza|ajonjoli|\bpasas?\b/, medidas: [{ s: "cucharada", p: "cucharadas", base: 10 }] },
  { re: /arroz|quinua|fideo|tallarin|pasta|spaghetti|macarron|mote|cebada/, medidas: [{ s: "taza cocido", p: "tazas cocido", base: 65 }] },
  { re: /avena|granola|cereal/, medidas: [{ s: "taza", p: "tazas", base: 80 }, { s: "cucharada", p: "cucharadas", base: 10 }] },
  { re: /lenteja|frejol|frijol|garbanzo|arveja seca|haba seca|chocho/, medidas: [{ s: "taza cocida", p: "tazas cocidas", base: 80 }] },
  { re: /pollo|pechuga|carne|res\b|cerdo|lomo|pescado|tilapia|corvina|trucha|salmon|pavo|higado/, medidas: [{ s: "palma de la mano", p: "palmas de la mano", base: 100 }] },
  { re: /atun|sardina/, medidas: [{ s: "taza", p: "tazas", base: 140 }, { s: "cucharada", p: "cucharadas", base: 15 }] },
  { re: /queso|quesillo/, medidas: [{ s: "tajada", p: "tajadas", base: 30 }] },
  { re: /\bpan\b|tostada/, medidas: [{ s: "unidad", p: "unidades", base: 50 }] },
  { re: /\bpapas?\b|camote|melloco/, medidas: [{ s: "papa mediana", p: "papas medianas", base: 150 }] },
  { re: /yuca/, medidas: [{ s: "trozo mediano", p: "trozos medianos", base: 100 }] },
  { re: /lechuga|espinaca|acelga|col\b|repollo|berro|rucula/, medidas: [{ s: "taza picada", p: "tazas picadas", base: 40 }] },
  { re: /brocoli|coliflor|zanahoria|tomate|pimiento|cebolla|vainita|zapallo|zambo|pepino|remolacha|choclo|arveja|haba|champinon|apio|nabo|berenjena|zuquini/, medidas: [{ s: "taza picada", p: "tazas picadas", base: 100 }] },
  { re: /frutilla|fresa|\bmoras?\b|\buvas?\b|\bpina\b|papaya|sandia|melon|mango|arandano|naranjilla|maracuya|guanabana/, medidas: [{ s: "taza picada", p: "tazas picadas", base: 150 }] },
  { re: /platano|\bverde\b|maduro/, medidas: [{ s: "unidad", p: "unidades", base: 250 }] },
];

const FRACCIONES = { 0.25: "¼", 0.5: "½", 0.75: "¾", 0.33: "⅓", 0.67: "⅔" };

function textoCantidad(n) {
  const entero = Math.floor(n + 1e-9);
  const resto = Math.round((n - entero) * 100) / 100;
  const fr = FRACCIONES[resto] || "";
  if (entero === 0) return fr || "¼";
  return `${entero}${fr}`;
}

// En gramos o mililitros
function aBase(cantidad, unidad) {
  const c = Number(cantidad);
  if (!Number.isFinite(c) || c <= 0) return null;
  switch (String(unidad || "").toLowerCase()) {
    case "g": case "ml": return c;
    case "kg": case "l": return c * 1000;
    case "lb": return c * 453.6;
    default: return null; // "unidad" ya es medida casera
  }
}

export function medidaCasera(nombreAlimento, cantidad, unidad) {
  const base = aBase(cantidad, unidad);
  if (base === null) return null;
  const nombre = normalizar(nombreAlimento);
  const regla = MEDIDAS.find((m) => m.re.test(nombre));
  if (!regla) return null;
  // la medida más grande que dé al menos ½ (al menos 1 en cucharas, para
  // decir "2 cucharaditas" y no "¾ cucharada"); si ninguna, la más chica
  const minimo = (m) => (/cuchar/.test(m.s) ? 1 : 0.5);
  const elegida = regla.medidas.find((m) => base / m.base >= minimo(m)) || regla.medidas.at(-1);
  const n = base / elegida.base;
  const esConteo = /unidad|mitad/.test(elegida.s);
  const redondeado = esConteo ? Math.max(1, Math.round(n)) : Math.max(0.25, Math.round(n * 4) / 4);
  const plural = redondeado > 1;
  const cantidadTexto = esConteo ? String(redondeado) : textoCantidad(redondeado);
  return `≈ ${cantidadTexto} ${plural ? elegida.p : elegida.s}`;
}

