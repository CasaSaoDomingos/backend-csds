import { Router } from "express"
import { OficinaController } from "../controllers/oficina.controller"
import { authenticateUser, authorizeRoles } from "../middlewares/auth.middleware"

const oficinaRoutes = Router()
const oficinaController = new OficinaController()

// Autenticação em TODAS as rotas deste router, inclusive as que forem adicionadas depois.
oficinaRoutes.use(authenticateUser)

// Leitura: qualquer usuário autenticado (professor precisa ver as oficinas).
oficinaRoutes.get("/", (req, res, next) => oficinaController.getAll(req, res, next))
oficinaRoutes.get("/:id", (req, res, next) => oficinaController.getById(req, res, next))

// Escrita: só coordenação.
oficinaRoutes.post("/", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) =>
  oficinaController.create(req, res, next),
)
oficinaRoutes.put("/:id", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) =>
  oficinaController.update(req, res, next),
)
oficinaRoutes.delete("/:id", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) =>
  oficinaController.delete(req, res, next),
)

export default oficinaRoutes
