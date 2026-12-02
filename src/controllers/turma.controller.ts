import { Request, Response, NextFunction } from "express"
import { TurmaService } from "../services/turma.service"

const turmaService = new TurmaService()

export class TurmaController {
  public async getAll(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await turmaService.getAllTurmas(req.query))
    } catch (error) {
      next(error)
    }
  }

  public async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await turmaService.getTurmaById(req.params.id as string))
    } catch (error) {
      next(error)
    }
  }

  public async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const turma = await turmaService.createTurma(req.body)
      res.status(201).json({ message: "Turma criada com sucesso.", turma })
    } catch (error) {
      next(error)
    }
  }

  public async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const turma = await turmaService.updateTurma(req.params.id as string, req.body)
      res.status(200).json({ message: "Turma atualizada com sucesso.", turma })
    } catch (error) {
      next(error)
    }
  }

  public async delete(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await turmaService.deactivateTurma(req.params.id as string))
    } catch (error) {
      next(error)
    }
  }
}
