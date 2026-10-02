import { Router } from "express"
import authRoutes from "./auth.route"
import usuarioRoutes from "./usuario.route"
import turmaRoutes from "./turma.route"
import oficinaRoutes from "./oficina.route"
import responsavelRoutes from "./responsavel.route"
import criancaRoutes from "./crianca.route"

const router = Router()

router.use("/auth", authRoutes)
router.use("/usuarios", usuarioRoutes)
router.use("/turmas", turmaRoutes)
router.use("/oficinas", oficinaRoutes)
router.use("/responsaveis", responsavelRoutes)
router.use("/criancas", criancaRoutes)

export default router