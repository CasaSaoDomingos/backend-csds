import { Router } from "express"
import { JustificativaController } from "../controllers/justificativa.controller"
import { authenticateUser } from "../middlewares/auth.middleware"

const presencaRoutes = Router()
const justificativaController = new JustificativaController()

// Autenticação em TODAS as rotas deste router, inclusive as que forem adicionadas depois.
presencaRoutes.use(authenticateUser)

// Justificar uma falta: professor escalado na sessão ou coordenação (conferido no service).
presencaRoutes.post("/:presencaId/justificativa", (req, res, next) =>
  justificativaController.justificarFalta(req, res, next),
)

export default presencaRoutes
