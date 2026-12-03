import { Router } from "express"
import { RelatorioComportamentoController } from "../controllers/relatorio-comportamento.controller"
import { authenticateUser, authorizeRoles } from "../middlewares/auth.middleware"

const relatoRoutes = Router()
const relatoController = new RelatorioComportamentoController()

// Autenticação em TODAS as rotas deste router, inclusive as que forem adicionadas depois.
relatoRoutes.use(authenticateUser)

// Professor escreve e lê só os próprios relatos (regra no service). Não há edição nem exclusão.
relatoRoutes.get("/", (req, res, next) => relatoController.getAll(req, res, next))
relatoRoutes.get("/:id", (req, res, next) => relatoController.getById(req, res, next))
relatoRoutes.post("/", (req, res, next) => relatoController.create(req, res, next))

// Andamento: só a coordenação.
relatoRoutes.post("/:id/leitura", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) =>
  relatoController.leitura(req, res, next),
)
relatoRoutes.post("/:id/contato", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) =>
  relatoController.contato(req, res, next),
)

export default relatoRoutes
