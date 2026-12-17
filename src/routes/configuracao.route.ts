import { Router } from "express"
import { ParametroController } from "../controllers/parametro.controller"
import { authenticateUser, authorizeRoles } from "../middlewares/auth.middleware"

const configuracaoRoutes = Router()
const parametroController = new ParametroController()

// Parametrizações do sistema: só coordenação e administração.
configuracaoRoutes.use(authenticateUser, authorizeRoles("COORDENADOR", "ADMIN"))

configuracaoRoutes.get("/parametrizacoes", (req, res, next) => parametroController.obter(req, res, next))
configuracaoRoutes.put("/parametrizacoes", (req, res, next) => parametroController.atualizar(req, res, next))

export default configuracaoRoutes
