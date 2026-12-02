import { Request, Response, NextFunction } from "express"
import { AuthService } from "../services/auth.service"
import { AuthenticatedRequest } from "../middlewares/auth.middleware"
import { AppError } from "../middlewares/error.middleware"

const authService = new AuthService()

export class AuthController {
  public async login(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await authService.login(req.body)
      res.status(200).json({ message: "Login realizado com sucesso.", ...result })
    } catch (error) {
      next(error)
    }
  }

  public async me(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.id) {
        throw new AppError("Contexto de autenticação ausente.", 401)
      }
      res.status(200).json(await authService.getProfile(req.user.id))
    } catch (error) {
      next(error)
    }
  }
}
