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

  public async refresh(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json({ message: "Sessão renovada.", ...(await authService.refresh(req.body)) })
    } catch (error) {
      next(error)
    }
  }

  public async logout(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await authService.logout(req.body)
      res.status(200).json({ message: "Sessão encerrada." })
    } catch (error) {
      next(error)
    }
  }

  public async esqueciSenha(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await authService.esqueciSenha(req.body)
      res.status(200).json({
        message: "Se o e-mail estiver cadastrado, enviaremos as instruções para redefinir a senha.",
      })
    } catch (error) {
      next(error)
    }
  }

  public async redefinirSenha(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await authService.redefinirSenha(req.body)
      res.status(200).json({ message: "Senha redefinida. Entre com a nova senha." })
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
