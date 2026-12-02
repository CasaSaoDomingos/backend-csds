import { Router } from "express"
import { JustificativaController } from "../controllers/justificativa.controller"
import { authenticateUser, authorizeRoles } from "../middlewares/auth.middleware"

const justificativaRoutes = Router()
const justificativaController = new JustificativaController()

// Autenticação em TODAS as rotas deste router, inclusive as que forem adicionadas depois.
justificativaRoutes.use(authenticateUser)

// Fila e avaliação das justificativas: só coordenação.
justificativaRoutes.get("/", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) =>
  justificativaController.getAll(req, res, next),
)
justificativaRoutes.put("/:id/avaliacao", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) =>
  justificativaController.avaliar(req, res, next),
)

export default justificativaRoutes
