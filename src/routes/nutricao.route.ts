import { Router } from "express"
import { NutricaoController, planosController } from "../controllers/nutricao.controller"
import { authenticateUser, authorizeRoles } from "../middlewares/auth.middleware"

const nutricaoRoutes = Router()
const nutricaoController = new NutricaoController()

// Autenticação em TODAS as rotas deste router, inclusive as que forem adicionadas depois.
nutricaoRoutes.use(authenticateUser, authorizeRoles("COORDENADOR", "ADMIN"))

// Dados nutricionais: só coordenação.
nutricaoRoutes.get("/registros", (req, res, next) => nutricaoController.getRegistros(req, res, next))
nutricaoRoutes.post("/registros", (req, res, next) => nutricaoController.createRegistro(req, res, next))
nutricaoRoutes.delete("/registros/:id", (req, res, next) => nutricaoController.deleteRegistro(req, res, next))
nutricaoRoutes.get("/alertas", (req, res, next) => nutricaoController.getAlertas(req, res, next))
nutricaoRoutes.post("/alertas", (req, res, next) => nutricaoController.createAlerta(req, res, next))
nutricaoRoutes.put("/alertas/:id/resolucao", (req, res, next) => nutricaoController.resolverAlerta(req, res, next))

// Planos alimentares e metas.
nutricaoRoutes.get("/planos", planosController.listarPlanos)
nutricaoRoutes.post("/planos", planosController.criarPlano)
nutricaoRoutes.put("/planos/:id", planosController.atualizarPlano)
nutricaoRoutes.put("/planos/:id/encerramento", planosController.encerrarPlano)
nutricaoRoutes.get("/metas", planosController.listarMetas)
nutricaoRoutes.post("/metas", planosController.criarMeta)
nutricaoRoutes.put("/metas/:id", planosController.atualizarMeta)
nutricaoRoutes.put("/metas/:id/encerramento", planosController.encerrarMeta)

export default nutricaoRoutes
