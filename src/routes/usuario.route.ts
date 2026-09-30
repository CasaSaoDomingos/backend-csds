import { Router } from "express"
import { UsuarioController } from "../controllers/usuario.controller"
import { authenticateUser } from "../middlewares/auth.middleware"

const usuarioRoutes = Router()
const usuarioController = new UsuarioController()

usuarioRoutes.get("/", authenticateUser, (req, res, next) => usuarioController.getAll(req, res, next))
usuarioRoutes.get("/:id", authenticateUser, (req, res, next) => usuarioController.getById(req, res, next))
usuarioRoutes.post("/", (req, res, next) => usuarioController.create(req, res, next))
usuarioRoutes.put("/:id", authenticateUser, (req, res, next) => usuarioController.update(req, res, next))
usuarioRoutes.delete("/:id", authenticateUser, (req, res, next) => usuarioController.delete(req, res, next))

export default usuarioRoutes