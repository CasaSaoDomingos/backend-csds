import { Request, Response, NextFunction } from "express"
import { RegistroAulaService } from "../services/registro-aula.service"
import { getActor } from "../lib/request"

const registroAulaService = new RegistroAulaService()

export class RegistroAulaController {
  public async getAll(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await registroAulaService.getAllRegistros(getActor(req), req.query))
    } catch (error) {
      next(error)
    }
  }

  public async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await registroAulaService.getRegistroById(getActor(req), req.params.id as string))
    } catch (error) {
      next(error)
    }
  }

  public async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await registroAulaService.createRegistro(getActor(req), req.body)
      res.status(201).json({ message: "Registro de aula criado com sucesso.", registro: result })
    } catch (error) {
      next(error)
    }
  }

  public async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await registroAulaService.updateRegistro(getActor(req), req.params.id as string, req.body)
      res.status(200).json({ message: "Registro de aula atualizado com sucesso.", registro: result })
    } catch (error) {
      next(error)
    }
  }

  public async delete(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await registroAulaService.deleteRegistro(getActor(req), req.params.id as string))
    } catch (error) {
      next(error)
    }
  }
}
