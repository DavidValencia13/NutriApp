const { NotFoundError } = require("../Dominio/Errores");
const { requerimientoCalorico } = require("../../Menu/Dominio/Servicios/RequerimientoCalorico");
const { motivoIncompatible } = require("../Dominio/Servicios/EvaluadorCoberturaCatalogo");

// Canasta sugerida: con un clic se agregan ~35 alimentos ecuatorianos comunes
// de todos los grupos (datos de la tabla USFQ), para que el menú tenga
// variedad sin registrar uno por uno. Las cantidades se calculan para una
// semana según la meta de calorías del paciente; se omiten los que choquen
// con sus alergias o su dieta y los que ya tiene. El nutricionista quita o
// ajusta lo que no corresponda. Precios aproximados de mercado en Ecuador
// (USD), solo si el paciente maneja presupuesto.
const CANASTA = [
  // nombre, buscar (nombre exacto en USFQ), grupos, unidad, cantidad para ~1.600 kcal/día, precio por unidad de medida, g por unidad
  ["Pollo (pechuga)", "Pollo, pechuga, con piel, cruda", ["proteinas"], "kg", 1, 4.4],
  ["Huevos", "Huevo de gallina, entero, crudo", ["proteinas"], "unidad", 14, 0.15, 50],
  ["Tilapia", "Tilapia, fresca, cruda", ["proteinas"], "kg", 0.5, 5],
  ["Carne de res", "Res, carne magra, cruda", ["proteinas"], "kg", 0.5, 7.7],
  ["Atún en lata", "Atún, en agua, enlatado, promedio", ["proteinas"], "unidad", 2, 1.5, 140],
  ["Queso fresco", "Queso, fresco, leche entera", ["lacteos", "proteinas"], "kg", 0.4, 6],
  ["Lenteja", "Lenteja, grano seco, crudo", ["legumbres", "proteinas"], "kg", 0.5, 2.2],
  ["Fréjol", "Fréjol, canario, crudo", ["legumbres", "proteinas"], "kg", 0.4, 2.6],
  ["Chocho", "Chocho, grano seco, crudo", ["legumbres", "proteinas"], "kg", 0.25, 4],
  ["Leche entera", "Leche, de vaca, fluida, entera 3.25% grasa", ["lacteos"], "l", 3.5, 1],
  ["Yogur natural", "Yogurt, natural, leche entera", ["lacteos"], "l", 1, 2.6],
  ["Arroz", "Arroz blanco, grano largo crudo", ["carbohidratos", "granos_cereales"], "kg", 1.2, 1.4],
  ["Avena", "Avena, molida, Quaker", ["granos_cereales"], "kg", 0.5, 3],
  ["Pan integral", "Pan, integral, de trigo", ["granos_cereales", "carbohidratos"], "unidad", 7, 0.2, 60],
  ["Quinua", "Quinua, cruda", ["granos_cereales"], "kg", 0.3, 4.5],
  ["Fideo", "Pasta, fideo, sin enriquecer, cruda", ["carbohidratos", "granos_cereales"], "kg", 0.3, 2.2],
  ["Papa", "Papa, sin cáscara, cruda", ["carbohidratos"], "kg", 1.5, 0.8],
  ["Plátano verde", "Plátano, verde, crudo", ["carbohidratos"], "unidad", 3, 0.25, 250],
  ["Yuca", "Yuca, mandioca, raíz", ["carbohidratos"], "kg", 0.5, 1],
  ["Zanahoria", "Zanahoria, sin cáscara, cruda, cubos", ["verduras_hortalizas"], "kg", 0.5, 1],
  ["Tomate riñón", "Tomate, rojo, riñon, crudo, promedio", ["verduras_hortalizas"], "kg", 0.7, 1.3],
  ["Cebolla paiteña", "Cebolla, roja, paiteña, cruda", ["verduras_hortalizas"], "kg", 0.5, 1.2],
  ["Brócoli", "Brócoli, crudo", ["verduras_hortalizas"], "kg", 0.5, 1.6],
  ["Espinaca", "Espinaca, cruda", ["verduras_hortalizas"], "kg", 0.3, 3],
  ["Lechuga", "Lechuga, romana, crespa, fresca, cruda", ["verduras_hortalizas"], "kg", 0.4, 1.5],
  ["Pimiento", "Pimiento, verde, fresco, crudo", ["verduras_hortalizas"], "kg", 0.3, 2],
  ["Vainita", "Vainitas, verdes, cruda", ["verduras_hortalizas"], "kg", 0.3, 2.4],
  ["Guineo", "Banano, guineo, plátano seda", ["frutas"], "unidad", 7, 0.1, 120],
  ["Manzana", "Manzana, con casacara, importada", ["frutas"], "unidad", 4, 0.35, 180],
  ["Naranja", "Naranja, dulce, común", ["frutas"], "unidad", 5, 0.15, 130],
  ["Papaya", "Papaya, lechosa, madura, pulpa", ["frutas"], "kg", 1, 1],
  ["Mora", "Mora, zarzamora, fresca", ["frutas"], "kg", 0.3, 3],
  ["Aceite de girasol", "Aceite, de girasol", ["grasas_saludables"], "l", 0.25, 3],
  ["Aguacate", "Aguacate, sin cáscara, promedio", ["grasas_saludables"], "unidad", 2, 0.5, 200],
  ["Maní", "Maní, regular, crudo", ["frutos_secos_semillas", "grasas_saludables"], "kg", 0.15, 6],
];

const normalizar = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

function redondear(cantidad, unidad) {
  if (unidad === "unidad") return Math.max(1, Math.ceil(cantidad));
  return Math.max(0.1, Math.ceil(cantidad * 10) / 10);
}

// Con presupuesto: primero lo económico de cada grupo, después lo intermedio
// y lo más caro solo si alcanza el dinero
const ECONOMICOS = new Set(["Pollo (pechuga)", "Huevos", "Lenteja", "Fréjol", "Leche entera", "Arroz", "Avena", "Papa", "Plátano verde", "Yuca", "Zanahoria", "Tomate riñón", "Cebolla paiteña", "Guineo", "Naranja", "Aceite de girasol"]);
const CAROS = new Set(["Tilapia", "Carne de res", "Queso fresco", "Mora", "Aguacate", "Maní"]);
const nivel = (nombre) => (ECONOMICOS.has(nombre) ? 1 : CAROS.has(nombre) ? 3 : 2);
// Entre los intermedios, primero verduras y frutas (balance), luego el resto
const ORDEN_INTERMEDIOS = ["Brócoli", "Lechuga", "Manzana", "Papaya", "Pimiento", "Vainita", "Espinaca", "Yogur natural", "Atún en lata", "Chocho", "Pan integral", "Fideo", "Quinua"];
const ordenIntermedio = (nombre) => { const i = ORDEN_INTERMEDIOS.indexOf(nombre); return i < 0 ? 99 : i; };
// Un paso menos de cantidad (una unidad o 100 g/ml)
const paso = (unidad) => (unidad === "unidad" ? 1 : 0.1);
// Con presupuesto se apunta a cubrir 1,3 veces la necesidad semanal (margen
// para escoger) y a gastar como máximo el 95 % del presupuesto
const MARGEN_KCAL = 1.3;
const USO_PRESUPUESTO = 0.95;

const gramosDe = (cantidad, unidad, gPorUnidad) => (unidad === "unidad" ? cantidad * (gPorUnidad || 100) : cantidad * 1000);

class AgregarCanastaSugerida {
  constructor({ alimentoRepository, pacienteRepository, registrarAlimento, buscadorLocal }) {
    this.alimentoRepository = alimentoRepository;
    this.pacienteRepository = pacienteRepository;
    this.registrarAlimento = registrarAlimento;
    this.buscadorLocal = buscadorLocal;
  }

  async ejecutar(idPaciente) {
    const paciente = await this.pacienteRepository.findById(idPaciente);
    if (!paciente) throw new NotFoundError("Paciente no encontrado");
    const meta = requerimientoCalorico(paciente) || 1600;
    // Para una semana: escala con la meta (nunca menos de 0,8 de la base)
    const factor = Math.min(2.4, Math.max(0.8, meta / 1600));
    const presupuesto = Number(paciente.presupuesto) > 0 ? Number(paciente.presupuesto) : 0;
    const registrados = await this.alimentoRepository.findAllByPaciente(idPaciente);
    const existentes = new Set(registrados.map((a) => normalizar(a.nombre)));
    const gastoPrevio = registrados.reduce((t, a) => t + Number(a.cantidad || 0) * Number(a.precio || 0), 0);

    // 1) candidatos con su ficha, cantidad, kcal y costo
    const omitidos = [];
    const candidatos = [];
    for (const [nombre, buscar, grupos, unidad, base, precio, gramosPorUnidad] of CANASTA) {
      if (existentes.has(normalizar(nombre))) { omitidos.push({ nombre, motivo: "ya está registrado" }); continue; }
      const motivo = motivoIncompatible(nombre, paciente) || motivoIncompatible(buscar, paciente);
      if (motivo) { omitidos.push({ nombre, motivo }); continue; }
      const ficha = await this.buscadorLocal.buscar(buscar);
      if (!ficha || ficha.calorias == null) { omitidos.push({ nombre, motivo: "sin datos en la tabla" }); continue; }
      candidatos.push({ nombre, grupos, unidad, precio, gramosPorUnidad, ficha, cantidad: base * factor, nivel: nivel(nombre) });
    }
    const kcal = (c, cantidad = c.cantidad) => (Number(c.ficha.calorias) / 100) * gramosDe(cantidad, c.unidad, c.gramosPorUnidad);
    const costo = (c, cantidad = c.cantidad) => cantidad * c.precio;

    // 2) con presupuesto: lo económico primero, ajustado a la necesidad y al dinero
    let elegidos = candidatos;
    let aviso = null;
    if (presupuesto > 0) {
      const necesidad = meta * 7;
      const disponible = Math.max(0, presupuesto * USO_PRESUPUESTO - gastoPrevio);
      const basicos = candidatos.filter((c) => c.nivel === 1);
      const kcalBasicos = basicos.reduce((t, c) => t + kcal(c), 0);
      // cantidades justas para cubrir la necesidad con margen
      const ajuste = kcalBasicos > 0 ? Math.min(1, (necesidad * MARGEN_KCAL) / kcalBasicos) : 1;
      for (const c of candidatos) c.cantidad *= ajuste;
      for (const c of candidatos) c.cantidad = redondear(c.cantidad, c.unidad);
      let gasto = basicos.reduce((t, c) => t + costo(c), 0);
      if (gasto > disponible) {
        // ni lo básico entra: se reduce hasta el presupuesto y se avisa
        const minimo = gastoPrevio + gasto / USO_PRESUPUESTO;
        const reduccion = disponible / gasto;
        for (const c of basicos) c.cantidad = redondear(c.cantidad * reduccion, c.unidad);
        gasto = basicos.reduce((t, c) => t + costo(c), 0);
        // el redondeo puede pasarse unos centavos: se quita de a un paso a lo
        // que más cuesta hasta quedar dentro del presupuesto
        while (gasto > disponible) {
          const caro = basicos.filter((c) => c.cantidad - paso(c.unidad) >= paso(c.unidad) - 1e-9).sort((a, b) => b.precio * paso(b.unidad) - a.precio * paso(a.unidad))[0];
          if (!caro) break;
          caro.cantidad = Math.round((caro.cantidad - paso(caro.unidad)) * 10) / 10;
          gasto = basicos.reduce((t, c) => t + costo(c), 0);
        }
        const kcalReducido = basicos.reduce((t, c) => t + kcal(c), 0);
        if (kcalReducido < necesidad) {
          aviso = `El presupuesto de $${presupuesto.toFixed(2)} no alcanza para cubrir ${Math.round(meta)} kcal al día durante la semana. Se sugiere un presupuesto de al menos $${Math.ceil(minimo)} a la semana.`;
        }
      }
      elegidos = [...basicos];
      // después lo intermedio y lo caro, mientras alcance
      for (const c of candidatos.filter((x) => x.nivel > 1).sort((a, b) => a.nivel - b.nivel || ordenIntermedio(a.nombre) - ordenIntermedio(b.nombre))) {
        if (gasto + costo(c) <= disponible) { elegidos.push(c); gasto += costo(c); }
        else omitidos.push({ nombre: c.nombre, motivo: "no entra en el presupuesto" });
      }
    } else {
      for (const c of candidatos) c.cantidad = redondear(c.cantidad, c.unidad);
    }

    // 3) se registran
    const agregados = [];
    let costoTotal = 0;
    for (const c of elegidos) {
      const { fuente, nombreEncontrado, refUnidad, refCantidad, tipoMedicion, ...valores } = c.ficha;
      try {
        const alimento = await this.registrarAlimento.ejecutar({
          idPaciente,
          nombre: c.nombre,
          cantidad: c.cantidad,
          unidadMedida: c.unidad,
          precio: presupuesto > 0 ? c.precio : 0,
          gruposAlimenticios: c.grupos,
          infoNutricional: {
            refUnidad: "g",
            fuente,
            nombreReferencia: nombreEncontrado,
            ...(c.gramosPorUnidad ? { gramosPorPorcion: c.gramosPorUnidad } : {}),
            ...Object.fromEntries(Object.entries(valores).filter(([, v]) => Number.isFinite(Number(v)))),
          },
        });
        agregados.push(alimento.nombre);
        costoTotal += costo(c);
      } catch (error) {
        omitidos.push({ nombre: c.nombre, motivo: error.message });
      }
    }
    return {
      agregados,
      omitidos,
      meta,
      ...(presupuesto > 0 && { costo: Math.round((gastoPrevio + costoTotal) * 100) / 100, presupuesto }),
      ...(aviso && { aviso }),
    };
  }
}

module.exports = AgregarCanastaSugerida;
module.exports.CANASTA = CANASTA;
