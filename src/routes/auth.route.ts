import { Router } from "express"
import rateLimit from "express-rate-limit"
import { AuthController } from "../controllers/auth.controller"
import { authenticateUser } from "../middlewares/auth.middleware"

const authRoutes = Router()
const authController = new AuthController()

// Freia força bruta: 10 tentativas de login / 15 min por IP.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { status: "error", message: "Muitas tentativas. Tente novamente mais tarde." },
})

// Renovação e logout: 30 pedidos / 15 min por IP. O frontend renova a cada ~15 minutos.
const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { status: "error", message: "Muitas tentativas. Tente novamente mais tarde." },
})

// Recuperação de senha: 5 pedidos de link e 10 redefinições a cada 15 min por IP.
const esqueciSenhaLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { status: "error", message: "Muitas tentativas. Tente novamente mais tarde." },
})
const redefinirSenhaLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { status: "error", message: "Muitas tentativas. Tente novamente mais tarde." },
})

// Cadastro público removido: contas são criadas por um ADMIN (POST /usuarios).
authRoutes.post("/login", loginLimiter, (req, res, next) => authController.login(req, res, next))
// Sem token de acesso: valem pelo refresh token do corpo (o de acesso pode já ter expirado).
authRoutes.post("/refresh", refreshLimiter, (req, res, next) => authController.refresh(req, res, next))
authRoutes.post("/logout", refreshLimiter, (req, res, next) => authController.logout(req, res, next))
authRoutes.post("/esqueci-senha", esqueciSenhaLimiter, (req, res, next) => authController.esqueciSenha(req, res, next))
authRoutes.post("/redefinir-senha", redefinirSenhaLimiter, (req, res, next) =>
  authController.redefinirSenha(req, res, next),
)
authRoutes.get("/me", authenticateUser, (req, res, next) => authController.me(req, res, next))

export default authRoutes
