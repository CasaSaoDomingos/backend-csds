import { Router } from "express"
import { ResponsavelController } from "../controllers/responsavel.controller"
import { authenticateUser, authorizeRoles } from "../middlewares/auth.middleware"

const responsavelRoutes = Router()
const responsavelController = new ResponsavelController()

// Autenticação em TODAS as rotas deste router, inclusive as que forem adicionadas depois.
responsavelRoutes.use(authenticateUser)

// Leitura: qualquer usuário autenticado (professor precisa achar rápido quem chamar).
responsavelRoutes.get("/", (req, res, next) => responsavelController.getAll(req, res, next))
responsavelRoutes.get("/:id", (req, res, next) => responsavelController.getById(req, res, next))

// Escrita: só coordenação.
responsavelRoutes.post("/", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) =>
  responsavelController.create(req, res, next),
)
responsavelRoutes.put("/:id", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) =>
  responsavelController.update(req, res, next),
)
responsavelRoutes.delete("/:id", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) =>
  responsavelController.delete(req, res, next),
)

export default responsavelRoutes
