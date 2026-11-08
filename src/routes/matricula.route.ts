import { Router } from "express"
import { MatriculaController } from "../controllers/matricula.controller"
import { authenticateUser, authorizeRoles } from "../middlewares/auth.middleware"

const matriculaRoutes = Router()
const matriculaController = new MatriculaController()

// Autenticação em TODAS as rotas deste router, inclusive as que forem adicionadas depois.
matriculaRoutes.use(authenticateUser)

// Leitura: qualquer usuário autenticado.
matriculaRoutes.get("/", (req, res, next) => matriculaController.getAll(req, res, next))
matriculaRoutes.get("/:id", (req, res, next) => matriculaController.getById(req, res, next))
// Escrita: só coordenação. Para pausar ou encerrar, use PUT com o novo status.
matriculaRoutes.post("/", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) =>
  matriculaController.create(req, res, next),
)
matriculaRoutes.put("/:id", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) =>
  matriculaController.update(req, res, next),
)

export default matriculaRoutes
