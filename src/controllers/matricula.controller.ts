import { Request, Response, NextFunction } from "express"
import { MatriculaService } from "../services/matricula.service"
import { getActor } from "../lib/request"

const matriculaService = new MatriculaService()

export class MatriculaController {
  public async getAll(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await matriculaService.getAllMatriculas(req.query))
    } catch (error) {
      next(error)
    }
  }

  public async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await matriculaService.getMatriculaById(req.params.id as string))
    } catch (error) {
      next(error)
    }
  }

  public async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await matriculaService.createMatricula(getActor(req), req.body)
      res.status(201).json({ message: "Matrícula realizada com sucesso.", matricula: result })
    } catch (error) {
      next(error)
    }
  }

  public async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await matriculaService.updateMatricula(getActor(req), req.params.id as string, req.body)
      res.status(200).json({ message: "Matrícula atualizada com sucesso.", matricula: result })
    } catch (error) {
      next(error)
    }
  }
}
