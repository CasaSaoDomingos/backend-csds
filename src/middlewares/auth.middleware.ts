import { NextFunction, Request, Response } from "express"
import jwt from "jsonwebtoken"
import { AppError } from "./error.middleware"

export type Role = "PROFESSOR" | "COORDENADOR" | "ADMIN"

export interface JwtUserPayload {
  id: string
  email: string
  role: Role
}

export interface AuthenticatedRequest extends Request {
  user?: JwtUserPayload
}

export const authenticateUser = (
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): void => {
  const authHeader = req.headers.authorization

  if (!authHeader) {
    throw new AppError("Cabeçalho de autorização ausente.", 401)
  }

  const [scheme, token] = authHeader.split(" ")

  if (scheme !== "Bearer" || !token) {
    throw new AppError("Formato de autorização inválido. Use 'Bearer <token>'.", 401)
  }

  const jwtSecret = process.env.JWT_SECRET
  if (!jwtSecret) {
    throw new AppError("JWT_SECRET não configurado.", 500)
  }

  try {
    const decoded = jwt.verify(token, jwtSecret) as JwtUserPayload
    req.user = decoded
  } catch {
    throw new AppError("Token de autenticação inválido ou expirado.", 401)
  }

  next()
}

// Uso: router.get("/", authenticateUser, authorizeRoles("ADMIN", "COORDENADOR"), controller.getAll)
export const authorizeRoles = (...roles: Role[]) => {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      throw new AppError("Usuário não autenticado.", 401)
    }

    if (!roles.includes(req.user.role)) {
      throw new AppError("Você não possui permissão para acessar este recurso.", 403)
    }

    next()
  }
}