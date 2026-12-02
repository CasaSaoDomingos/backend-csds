import { Router } from "express"
import { TurmaController } from "../controllers/turma.controller"
import { authenticateUser, authorizeRoles } from "../middlewares/auth.middleware"

const turmaRoutes = Router()
const turmaController = new TurmaController()

// Autenticação em TODAS as rotas deste router, inclusive as que forem adicionadas depois.
turmaRoutes.use(authenticateUser)

// Leitura: qualquer usuário autenticado (professor precisa ver as turmas).
turmaRoutes.get("/", (req, res, next) => turmaController.getAll(req, res, next))
turmaRoutes.get("/:id", (req, res, next) => turmaController.getById(req, res, next))

// Escrita: só coordenação.
turmaRoutes.post("/", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) =>
  turmaController.create(req, res, next),
)
turmaRoutes.put("/:id", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) =>
  turmaController.update(req, res, next),
)
turmaRoutes.delete("/:id", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) =>
  turmaController.delete(req, res, next),
)

export default turmaRoutes
