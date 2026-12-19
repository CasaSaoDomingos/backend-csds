import { Router } from "express"
import { HorarioController } from "../controllers/horario.controller"
import { authenticateUser, authorizeRoles } from "../middlewares/auth.middleware"

const horarioRoutes = Router()
const horarioController = new HorarioController()

// Autenticação em TODAS as rotas deste router, inclusive as que forem adicionadas depois.
horarioRoutes.use(authenticateUser)

// Leitura: qualquer usuário autenticado.
horarioRoutes.get("/", (req, res, next) => horarioController.getAll(req, res, next))
horarioRoutes.get("/:id", (req, res, next) => horarioController.getById(req, res, next))
// Escrita: só coordenação.
horarioRoutes.post("/", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) =>
  horarioController.create(req, res, next),
)
// Agenda a oficina em vários dias da semana dentro de um período e já gera as aulas.
horarioRoutes.post("/agendamento", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) =>
  horarioController.agendar(req, res, next),
)
horarioRoutes.put("/:id", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) =>
  horarioController.update(req, res, next),
)
horarioRoutes.put("/:id/professores", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) =>
  horarioController.setProfessores(req, res, next),
)
horarioRoutes.delete("/:id", authorizeRoles("COORDENADOR", "ADMIN"), (req, res, next) =>
  horarioController.delete(req, res, next),
)

export default horarioRoutes
