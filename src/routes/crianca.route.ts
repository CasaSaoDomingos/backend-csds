import { Router } from "express"
import { CriancaController } from "../controllers/crianca.controller"
import { authenticateUser, authorizeRoles } from "../middlewares/auth.middleware"

const criancaRoutes = Router()
const criancaController = new CriancaController()

// Autenticação em TODAS as rotas deste router, inclusive as que forem adicionadas depois.
criancaRoutes.use(authenticateUser)

// Leitura: qualquer usuário autenticado (a chamada depende disso).
criancaRoutes.get("/", (req, res, next) => criancaController.getAll(req, res, next))
criancaRoutes.get("/:id", (req, res, next) => criancaController.getById(req, res, next))
criancaRoutes.get("/:id/transferencias", (req, res, next) => criancaController.getTransferencias(req, res, next))

// Escrita: só coordenação.
criancaRoutes.post("/", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) => criancaController.create(req, res, next))
criancaRoutes.put("/:id", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) => criancaController.update(req, res, next))
criancaRoutes.delete("/:id", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) => criancaController.delete(req, res, next))

criancaRoutes.post("/:id/transferencias", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) => criancaController.transferir(req, res, next))

criancaRoutes.post("/:id/responsaveis", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) => criancaController.addResponsavel(req, res, next))
criancaRoutes.put("/:id/responsaveis/:responsavelId", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) => criancaController.updateVinculo(req, res, next))
criancaRoutes.delete("/:id/responsaveis/:responsavelId", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) => criancaController.removeResponsavel(req, res, next))

export default criancaRoutes