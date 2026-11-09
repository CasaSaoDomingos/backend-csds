import { NextFunction, Request, Response } from "express"
import { prisma } from "../lib/prisma"
import { verifyToken } from "../lib/jwt"
import { definirUsuarioAutenticado } from "../lib/contexto"
import { AppError } from "./error.middleware"

export type Role = "PROFESSOR" | "COORDENADOR" | "ADMIN"

export interface AuthUser {
  id: string
  email: string
  role: Role
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUser
}

export const authenticateUser = async (
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization
    if (!authHeader) {
      throw new AppError("Cabeçalho de autorização ausente.", 401)
    }

    const [scheme, token, ...extra] = authHeader.split(" ")
    if (scheme !== "Bearer" || !token || extra.length > 0) {
      throw new AppError("Formato de autorização inválido. Use 'Bearer <token>'.", 401)
    }

    let userId: string
    try {
      userId = verifyToken(token)
    } catch {
      throw new AppError("Token de autenticação inválido ou expirado.", 401)
    }

    // Fonte da verdade é o banco: usuário desativado perde acesso na hora.
    const user = await prisma.usuario.findUnique({
      where: { id: userId },
      select: { id: true, email: true, role: true, ativo: true },
    })

    if (!user || !user.ativo) {
      throw new AppError("Token de autenticação inválido ou expirado.", 401)
    }

    req.user = { id: user.id, email: user.email, role: user.role as Role }
    definirUsuarioAutenticado(user.id)
    next()
  } catch (error) {
    next(error)
  }
}

export const authorizeRoles = (...roles: Role[]) => {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(new AppError("Usuário não autenticado.", 401))
    }
    if (!roles.includes(req.user.role)) {
      return next(new AppError("Você não possui permissão para acessar este recurso.", 403))
    }
    next()
  }
}

// Passa se for o próprio usuário (:id) ou se tiver uma das roles informadas.
export const authorizeSelfOrRoles = (...roles: Role[]) => {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(new AppError("Usuário não autenticado.", 401))
    }
    if (req.user.id === req.params.id || roles.includes(req.user.role)) {
      return next()
    }
    next(new AppError("Você não possui permissão para acessar este recurso.", 403))
  }
}
