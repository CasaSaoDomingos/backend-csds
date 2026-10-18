import { Request, Response, NextFunction } from "express"
import { RelatorioService } from "../services/relatorio.service"
import { getActor } from "../lib/request"

const relatorioService = new RelatorioService()

export class RelatorioController {
  public async getDashboard(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await relatorioService.getDashboard(getActor(req)))
    } catch (error) {
      next(error)
    }
  }

  public async getFrequencia(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await relatorioService.getFrequencia(req.query))
    } catch (error) {
      next(error)
    }
  }

  public async getHistoricoCrianca(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await relatorioService.getHistoricoCrianca(req.params.id as string, req.query))
    } catch (error) {
      next(error)
    }
  }
}
