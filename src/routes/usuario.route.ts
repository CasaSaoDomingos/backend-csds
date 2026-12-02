import { Router } from "express"
import { UsuarioController } from "../controllers/usuario.controller"
import { authenticateUser, authorizeRoles, authorizeSelfOrRoles } from "../middlewares/auth.middleware"

const usuarioRoutes = Router()
const usuarioController = new UsuarioController()

// Autenticação em TODAS as rotas deste router, inclusive as que forem adicionadas depois.
usuarioRoutes.use(authenticateUser)

usuarioRoutes.get("/", authorizeRoles("ADMIN"), (req, res, next) => usuarioController.getAll(req, res, next))
usuarioRoutes.post("/", authorizeRoles("ADMIN"), (req, res, next) => usuarioController.create(req, res, next))

// Antes de "/:id", senão "professores" seria lido como um id.
usuarioRoutes.get("/professores", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) =>
  usuarioController.getProfessores(req, res, next),
)

usuarioRoutes.get("/:id", authorizeSelfOrRoles("ADMIN"), (req, res, next) => usuarioController.getById(req, res, next))
usuarioRoutes.put("/:id", authorizeSelfOrRoles("ADMIN"), (req, res, next) => usuarioController.update(req, res, next))

usuarioRoutes.delete("/:id", authorizeRoles("ADMIN"), (req, res, next) => usuarioController.delete(req, res, next))

export default usuarioRoutes
