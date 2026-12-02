import { Request, Response, NextFunction } from "express"
import { RelatorioService } from "../services/relatorio.service"
import { AnaliseSocialService } from "../services/analise-social.service"
import { getActor } from "../lib/request"

const relatorioService = new RelatorioService()
const analiseSocialService = new AnaliseSocialService()

export class RelatorioController {
  public async getDashboard(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await relatorioService.getDashboard(getActor(req)))
    } catch (error) {
      next(error)
    }
  }

  public async getAnaliseSocial(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      // Painel sempre calculado na hora: nada de cache, para refletir cadastros recentes.
      res.setHeader("Cache-Control", "no-store")
      res.status(200).json(await analiseSocialService.getAnaliseSocial(req.query))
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
