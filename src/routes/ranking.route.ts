import { Router } from "express"
import { RankingController } from "../controllers/ranking.controller"
import { authenticateUser } from "../middlewares/auth.middleware"

const rankingRoutes = Router()
const rankingController = new RankingController()

// Autenticação em todas as rotas deste router.
rankingRoutes.use(authenticateUser)

// Ranking de comportamento em tempo real, separado por turma.
// Coordenação e admin veem a lista completa; o professor, só o top 10 de cada turma.
rankingRoutes.get("/comportamento", (req, res, next) => rankingController.getComportamento(req, res, next))

export default rankingRoutes
