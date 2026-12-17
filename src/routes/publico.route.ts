import { Router } from "express"
import rateLimit from "express-rate-limit"
import { PublicoController } from "../controllers/publico.controller"

const publicoRoutes = Router()
const publicoController = new PublicoController()

// Rota aberta, sem login: 60 pedidos por minuto por IP evitam abuso sem atrapalhar visitantes.
const publicoLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { status: "error", message: "Muitas tentativas. Tente novamente mais tarde." },
})

// Página institucional (webpage pública do frontend).
publicoRoutes.get("/institucional", publicoLimiter, publicoController.institucional)

export default publicoRoutes
