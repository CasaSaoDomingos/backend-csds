import { Router } from "express"
import { AuditoriaController } from "../controllers/auditoria.controller"
import { authenticateUser, authorizeRoles } from "../middlewares/auth.middleware"

const auditoriaRoutes = Router()
const auditoriaController = new AuditoriaController()

// Só leitura e só ADMIN. Não há rotas de edição ou exclusão.
auditoriaRoutes.use(authenticateUser, authorizeRoles("ADMIN"))

auditoriaRoutes.get("/", (req, res, next) => auditoriaController.listar(req, res, next))

export default auditoriaRoutes
