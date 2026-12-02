import { Request, Response, NextFunction } from "express"
import { HistoricoService } from "../services/historico.service"
import { getActor } from "../lib/request"

const historicoService = new HistoricoService()

export class HistoricoController {
  public async listar(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await historicoService.listar(req.params.id as string, req.query))
    } catch (error) {
      next(error)
    }
  }

  public async criar(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const registro = await historicoService.criar(getActor(req), req.params.id as string, req.body)
      res.status(201).json({ message: "Registro adicionado ao histórico do aluno.", registro })
    } catch (error) {
      next(error)
    }
  }
}
