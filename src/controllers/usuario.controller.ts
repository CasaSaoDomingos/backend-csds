import { Request, Response, NextFunction } from "express"
import { UserService } from "../services/usuario.service"
import { AuthenticatedRequest } from "../middlewares/auth.middleware"
import { AppError } from "../middlewares/error.middleware"

const userService = new UserService()

const getActor = (req: Request) => {
  const user = (req as AuthenticatedRequest).user
  if (!user) {
    throw new AppError("Contexto de autenticação ausente.", 401)
  }
  return user
}

export class UsuarioController {
  public async getAll(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await userService.getAllUsers())
    } catch (error) {
      next(error)
    }
  }

  public async getProfessores(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await userService.getProfessores())
    } catch (error) {
      next(error)
    }
  }

  public async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await userService.getUserById(req.params.id as string))
    } catch (error) {
      next(error)
    }
  }

  public async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const usuario = await userService.createUser(getActor(req), req.body)
      res.status(201).json({ message: "Usuário criado com sucesso.", usuario })
    } catch (error) {
      next(error)
    }
  }

  public async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const usuario = await userService.updateUser(getActor(req), req.params.id as string, req.body)
      res.status(200).json({ message: "Usuário atualizado com sucesso.", usuario })
    } catch (error) {
      next(error)
    }
  }

  public async delete(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await userService.deactivateUser(getActor(req), req.params.id as string))
    } catch (error) {
      next(error)
    }
  }
}
