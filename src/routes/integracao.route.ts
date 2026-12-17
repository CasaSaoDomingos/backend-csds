import { Router } from "express"
import rateLimit from "express-rate-limit"
import { IntegracaoController } from "../controllers/integracao.controller"
import { exigirApiKey } from "../middlewares/api-key.middleware"

const integracaoRoutes = Router()
const integracaoController = new IntegracaoController()

// Chamadas entre servidores: 120 por minuto por IP, todas com a API Key do módulo.
const integracaoLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { status: "error", message: "Muitas requisições. Tente novamente em instantes." },
})

integracaoRoutes.use(integracaoLimiter, exigirApiKey)

integracaoRoutes.get("/health", integracaoController.saude)
integracaoRoutes.post("/auth/validar-token", integracaoController.validarToken)
integracaoRoutes.get("/alunos", integracaoController.listarAlunos)
integracaoRoutes.get("/alunos/:id", integracaoController.obterAluno)
integracaoRoutes.get("/alunos/:id/frequencia", integracaoController.frequenciaAluno)
integracaoRoutes.get("/turmas", integracaoController.listarTurmas)
integracaoRoutes.post("/eventos/registrar", integracaoController.registrarEvento)

export default integracaoRoutes
