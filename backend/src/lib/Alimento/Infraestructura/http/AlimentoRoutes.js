const express = require("express");
// mergeParams: true es necesario porque este router se monta bajo
// /api/paciente/:idPaciente/alimento — sin esto, :idPaciente del path padre
// no llegaría a req.params dentro de este router.
const router = express.Router({ mergeParams: true });

module.exports = (controller) => {
  router.post("/", controller.registrar);
  router.get("/", controller.listar);
  // Antes de "/:id" para que "cobertura" no se interprete como un id.
  router.get("/cobertura", controller.cobertura);
  router.get("/buscar-nutricion", controller.buscarNutricion);
  router.post("/canasta", controller.canasta); // canasta sugerida
  router.post("/eliminar-varios", controller.eliminarVarios); // varios seleccionados o todos
  router.put("/:id", controller.editar);
  router.delete("/:id", controller.eliminar);

  return router;
};
