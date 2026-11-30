const mongoose = require("mongoose");
const { AppError } = require("../../Dominio/Errores");

class AlimentoController {
  constructor({
    registrarAlimento,
    editarAlimento,
    eliminarAlimento,
    listarAlimentosPorPaciente,
    buscarInfoNutricional,
    evaluarCoberturaCatalogo,
    agregarCanasta,
  }) {
    this.registrarAlimento = registrarAlimento;
    this.editarAlimento = editarAlimento;
    this.eliminarAlimento = eliminarAlimento;
    this.listarAlimentosPorPaciente = listarAlimentosPorPaciente;
    this.buscarInfoNutricional = buscarInfoNutricional;
    this.evaluarCoberturaCatalogo = evaluarCoberturaCatalogo;
    this.agregarCanasta = agregarCanasta;
  }

  registrar = async (req, res, next) => {
    try {
      // idPaciente viene SIEMPRE de req.idPaciente (lo puso el middleware
      // de propiedad), nunca del body — así nadie puede registrar un
      // alimento a nombre de otro paciente solo cambiando el body.
      const { idPaciente, ...resto } = req.body;
      const alimento = await this.registrarAlimento.ejecutar({
        ...resto,
        idPaciente: req.idPaciente,
      });
      res.status(201).json(alimento);
    } catch (error) {
      this._manejarError(error, res, next);
    }
  };

  editar = async (req, res, next) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res
          .status(400)
          .json({ message: "El id del alimento no es válido" });
      }

      const { idPaciente, ...resto } = req.body; // idPaciente del body se descarta
      const alimento = await this.editarAlimento.ejecutar(
        req.params.id,
        req.idPaciente,
        resto,
      );
      res.json(alimento);
    } catch (error) {
      this._manejarError(error, res, next);
    }
  };

  eliminar = async (req, res, next) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res
          .status(400)
          .json({ message: "El id del alimento no es válido" });
      }

      await this.eliminarAlimento.ejecutar(req.params.id, req.idPaciente);
      res.status(204).send();
    } catch (error) {
      this._manejarError(error, res, next);
    }
  };

  // Elimina varios alimentos del paciente a la vez (seleccionados o todos)
  eliminarVarios = async (req, res, next) => {
    try {
      const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String).slice(0, 500) : [];
      if (ids.length === 0) return res.status(400).json({ message: "Selecciona al menos un alimento" });
      let eliminados = 0;
      for (const id of ids) {
        try {
          await this.eliminarAlimento.ejecutar(id, req.idPaciente); // solo los de este paciente
          eliminados++;
        } catch {
          // uno que ya no existe no detiene a los demás
        }
      }
      res.json({ eliminados });
    } catch (error) {
      this._manejarError(error, res, next);
    }
  };

  // Canasta sugerida: varios alimentos comunes de una vez
  canasta = async (req, res, next) => {
    try {
      res.status(201).json(await this.agregarCanasta.ejecutar(req.idPaciente));
    } catch (error) {
      this._manejarError(error, res, next);
    }
  };

  listar = async (req, res, next) => {
    try {
      const alimentos = await this.listarAlimentosPorPaciente.ejecutar(
        req.idPaciente,
      );
      res.json(alimentos);
    } catch (error) {
      this._manejarError(error, res, next);
    }
  };

  // Guía de cobertura del catálogo: qué le falta al paciente para poder
  // armarle una dieta balanceada. Se recalcula en cada consulta porque cambia
  // con cada alimento registrado.
  cobertura = async (req, res, next) => {
    try {
      const resultado = await this.evaluarCoberturaCatalogo.ejecutar(
        req.idPaciente,
      );
      res.json(resultado);
    } catch (error) {
      this._manejarError(error, res, next);
    }
  };

  // Sugerencia de información nutricional desde una fuente externa (USDA
  // FoodData Central). Nunca guarda nada; el nutriólogo revisa/edita el
  // resultado antes de registrar el alimento. Un "no encontrado" o una
  // falla del servicio externo no deben tratarse como error 500 — se
  // responde con éxito y el frontend cae a captura manual.
  buscarNutricion = async (req, res, next) => {
    try {
      const nombre = req.query.nombre;
      const resultado = await this.buscarInfoNutricional.ejecutar(nombre);
      res.json(resultado);
    } catch (error) {
      if (error instanceof AppError && error.statusCode >= 500) {
        console.error("Búsqueda nutricional externa falló:", error.message);
        return res.json(null);
      }
      this._manejarError(error, res, next);
    }
  };

  // Errores conocidos (ValidationError 400, NotFoundError 404) se responden
  // aquí mismo; cualquier otra cosa (error inesperado) se delega al error
  // handler global de app.js, que responde 500 sin filtrar detalles internos.
  _manejarError(error, res, next) {
    if (error instanceof AppError) {
      return res.status(error.statusCode).json({ message: error.message });
    }
    next(error);
  }
}

module.exports = AlimentoController;
