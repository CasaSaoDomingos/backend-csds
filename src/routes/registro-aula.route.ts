import { Router } from "express"
import { RegistroAulaController } from "../controllers/registro-aula.controller"
import { authenticateUser } from "../middlewares/auth.middleware"

const registroAulaRoutes = Router()
const registroAulaController = new RegistroAulaController()

// Autenticação em TODAS as rotas deste router, inclusive as que forem adicionadas depois.
registroAulaRoutes.use(authenticateUser)

// Professor só vê/edita os próprios registros; coordenação vê todos (regra no service).
registroAulaRoutes.get("/", (req, res, next) => registroAulaController.getAll(req, res, next))
registroAulaRoutes.get("/:id", (req, res, next) => registroAulaController.getById(req, res, next))
registroAulaRoutes.post("/", (req, res, next) => registroAulaController.create(req, res, next))
registroAulaRoutes.put("/:id", (req, res, next) => registroAulaController.update(req, res, next))
registroAulaRoutes.delete("/:id", (req, res, next) => registroAulaController.delete(req, res, next))

export default registroAulaRoutes
