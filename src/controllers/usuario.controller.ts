import { Request, Response, NextFunction } from "express"
import { UserService } from "../services/usuario.service"
import { AuthenticatedRequest } from "../middlewares/auth.middleware"
import { AppError } from "../middlewares/error.middleware"

const userService = new UserService()

export class UsuarioController {
  public async getAll(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const usuarios = await userService.getAllUsers()
      res.status(200).json(usuarios)
    } catch (error) {
      next(error)
    }
  }

  public async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = req.params.id as string
      const usuario = await userService.getUserById(id)
      res.status(200).json(usuario)
    } catch (error) {
      next(error)
    }
  }

  public async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const usuario = await userService.CreatedUser(req.body)
      res.status(201).json({
        message: "Usuário criado com sucesso.",
        usuario,
      })
    } catch (error) {
      next(error)
    }
  }

  public async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = req.params.id as string
      const authReq = req as AuthenticatedRequest

      if (!authReq.user?.id) {
        throw new AppError("Contexto de autenticação ausente.", 401)
      }

      const usuario = await userService.updateUser(authReq.user.id, id, req.body)
      res.status(200).json({
        message: "Usuário atualizado com sucesso.",
        usuario,
      })
    } catch (error) {
      next(error)
    }
  }

  public async delete(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = req.params.id as string
      const result = await userService.deleteUser(id)
      res.status(200).json(result)
    } catch (error) {
      next(error)
    }
  }
}