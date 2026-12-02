import { Request } from "express"
import { AppError } from "../middlewares/error.middleware"
import { AuthenticatedRequest } from "../middlewares/auth.middleware"

// Usuário autenticado da requisição (preenchido por authenticateUser).
export const getActor = (req: Request) => {
  const user = (req as AuthenticatedRequest).user
  if (!user) {
    throw new AppError("Contexto de autenticação ausente.", 401)
  }
  return user
}
