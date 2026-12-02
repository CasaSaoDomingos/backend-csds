import { Router } from "express"
import { DiaNaoLetivoController } from "../controllers/dia-nao-letivo.controller"
import { authenticateUser, authorizeRoles } from "../middlewares/auth.middleware"

const diaNaoLetivoRoutes = Router()
const diaNaoLetivoController = new DiaNaoLetivoController()

// Autenticação em TODAS as rotas deste router, inclusive as que forem adicionadas depois.
diaNaoLetivoRoutes.use(authenticateUser)

// Leitura: qualquer usuário autenticado.
diaNaoLetivoRoutes.get("/", (req, res, next) => diaNaoLetivoController.getAll(req, res, next))
// Escrita: só coordenação.
diaNaoLetivoRoutes.post("/", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) =>
  diaNaoLetivoController.create(req, res, next),
)
diaNaoLetivoRoutes.delete("/:id", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) =>
  diaNaoLetivoController.delete(req, res, next),
)

export default diaNaoLetivoRoutes
