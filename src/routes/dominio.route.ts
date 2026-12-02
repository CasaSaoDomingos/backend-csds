import { Router } from "express"
import { DominioController } from "../controllers/dominio.controller"
import { authenticateUser, authorizeRoles } from "../middlewares/auth.middleware"

const dominioRoutes = Router()
const dominioController = new DominioController()

dominioRoutes.use(authenticateUser)

// Listas para formulários e filtros (qualquer usuário autenticado).
dominioRoutes.get("/", dominioController.listar)

// Manutenção das tabelas de domínio que alimentam o índice de vulnerabilidade: só coordenação.
dominioRoutes.post("/escolaridades", authorizeRoles("COORDENADOR", "ADMIN"), dominioController.criarEscolaridade)
dominioRoutes.put("/escolaridades/:id", authorizeRoles("COORDENADOR", "ADMIN"), dominioController.atualizarEscolaridade)
dominioRoutes.post("/tipos-moradia", authorizeRoles("COORDENADOR", "ADMIN"), dominioController.criarTipoMoradia)
dominioRoutes.put("/tipos-moradia/:id", authorizeRoles("COORDENADOR", "ADMIN"), dominioController.atualizarTipoMoradia)

export default dominioRoutes
