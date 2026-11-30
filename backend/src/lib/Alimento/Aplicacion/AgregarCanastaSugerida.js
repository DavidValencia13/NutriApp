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
    const conPrecio = Number(paciente.presupuesto) > 0;
    const existentes = new Set((await this.alimentoRepository.findAllByPaciente(idPaciente)).map((a) => normalizar(a.nombre)));

    const agregados = [];
    const omitidos = [];
    for (const [nombre, buscar, grupos, unidad, base, precio, gramosPorUnidad] of CANASTA) {
      if (existentes.has(normalizar(nombre))) { omitidos.push({ nombre, motivo: "ya está registrado" }); continue; }
      const motivo = motivoIncompatible(nombre, paciente) || motivoIncompatible(buscar, paciente);
      if (motivo) { omitidos.push({ nombre, motivo }); continue; }
      const ficha = await this.buscadorLocal.buscar(buscar);
      if (!ficha || ficha.calorias == null) { omitidos.push({ nombre, motivo: "sin datos en la tabla" }); continue; }
      const { fuente, nombreEncontrado, refUnidad, refCantidad, tipoMedicion, ...valores } = ficha;
      try {
        const alimento = await this.registrarAlimento.ejecutar({
          idPaciente,
          nombre,
          cantidad: redondear(base * factor, unidad),
          unidadMedida: unidad,
          precio: conPrecio ? precio : 0,
          gruposAlimenticios: grupos,
          infoNutricional: {
            refUnidad: "g",
            fuente,
            nombreReferencia: nombreEncontrado,
            ...(gramosPorUnidad ? { gramosPorPorcion: gramosPorUnidad } : {}),
            ...Object.fromEntries(Object.entries(valores).filter(([, v]) => Number.isFinite(Number(v)))),
          },
        });
        agregados.push(alimento.nombre);
      } catch (error) {
        omitidos.push({ nombre, motivo: error.message });
      }
    }
    return { agregados, omitidos, meta };
  }
}

module.exports = AgregarCanastaSugerida;
module.exports.CANASTA = CANASTA;
