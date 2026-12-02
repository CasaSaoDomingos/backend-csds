import { Router } from "express"
import { SessaoController } from "../controllers/sessao.controller"
import { PresencaController } from "../controllers/presenca.controller"
import { authenticateUser, authorizeRoles } from "../middlewares/auth.middleware"

const sessaoRoutes = Router()
const sessaoController = new SessaoController()
const presencaController = new PresencaController()

// Autenticação em TODAS as rotas deste router, inclusive as que forem adicionadas depois.
sessaoRoutes.use(authenticateUser)

// Calendário: o professor só enxerga as próprias sessões (filtro aplicado no service).
sessaoRoutes.get("/", (req, res, next) => sessaoController.getAll(req, res, next))
// Gestão do calendário: só coordenação.
sessaoRoutes.post("/", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) =>
  sessaoController.create(req, res, next),
)
sessaoRoutes.post("/gerar", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) =>
  sessaoController.gerar(req, res, next),
)
sessaoRoutes.get("/:id", (req, res, next) => sessaoController.getById(req, res, next))
sessaoRoutes.put("/:id", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) =>
  sessaoController.update(req, res, next),
)
// Remarcar e cancelar exigem justificativa e ficam registrados na sessão.
sessaoRoutes.post("/:id/remarcacao", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) =>
  sessaoController.remarcar(req, res, next),
)
sessaoRoutes.post("/:id/cancelamento", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) =>
  sessaoController.cancelar(req, res, next),
)
sessaoRoutes.put("/:id/professores", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) =>
  sessaoController.setProfessores(req, res, next),
)
sessaoRoutes.delete("/:id", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) =>
  sessaoController.delete(req, res, next),
)

// Chamada: professor escalado na sessão ou coordenação (conferido no service).
sessaoRoutes.post("/:id/chamada", (req, res, next) => presencaController.abrirChamada(req, res, next))
sessaoRoutes.get("/:id/presencas", (req, res, next) => presencaController.getPresencas(req, res, next))
sessaoRoutes.put("/:id/presencas", (req, res, next) => presencaController.registrar(req, res, next))

export default sessaoRoutes
