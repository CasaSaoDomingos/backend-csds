import { Router } from "express"
import { RelatorioController } from "../controllers/relatorio.controller"
import { authenticateUser, authorizeRoles } from "../middlewares/auth.middleware"

const relatorioRoutes = Router()
const relatorioController = new RelatorioController()

// Autenticação em TODAS as rotas deste router, inclusive as que forem adicionadas depois.
relatorioRoutes.use(authenticateUser)

// Painel inicial: muda conforme o perfil (professor, coordenação, admin).
relatorioRoutes.get("/dashboard", (req, res, next) => relatorioController.getDashboard(req, res, next))
// Dashboard de Análise Social (minuta): coordenação, gestão e direção.
relatorioRoutes.get("/analise-social", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) =>
  relatorioController.getAnaliseSocial(req, res, next),
)
// Relatórios: só coordenação.
relatorioRoutes.get("/frequencia", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) =>
  relatorioController.getFrequencia(req, res, next),
)
relatorioRoutes.get("/criancas/:id", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) =>
  relatorioController.getHistoricoCrianca(req, res, next),
)

export default relatorioRoutes
