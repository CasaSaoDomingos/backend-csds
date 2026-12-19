import { Router } from "express"
import { RankingController } from "../controllers/ranking.controller"
import { authenticateUser, authorizeRoles } from "../middlewares/auth.middleware"

const rankingRoutes = Router()
const rankingController = new RankingController()

// Autenticação em todas as rotas deste router.
rankingRoutes.use(authenticateUser)

// Ranking de comportamento em tempo real, separado por turma.
// Coordenação e admin veem a lista completa; o professor, só o top 10 de cada turma.
rankingRoutes.get("/comportamento", (req, res, next) => rankingController.getComportamento(req, res, next))

// Fechamentos: coordenação e admin leem e fecham; só o ADMIN reabre.
rankingRoutes.post("/comportamento/fechamentos", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) =>
  rankingController.fechar(req, res, next),
)
rankingRoutes.get("/comportamento/fechamentos", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) =>
  rankingController.listarFechamentos(req, res, next),
)
// Antes de /:id, senão "situacao" seria lido como um id.
rankingRoutes.get("/comportamento/fechamentos/situacao", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) =>
  rankingController.situacaoFechamento(req, res, next),
)
rankingRoutes.get("/comportamento/fechamentos/:id", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) =>
  rankingController.detalharFechamento(req, res, next),
)
rankingRoutes.post("/comportamento/fechamentos/:id/reabertura", authorizeRoles("ADMIN"), (req, res, next) =>
  rankingController.reabrir(req, res, next),
)

export default rankingRoutes
