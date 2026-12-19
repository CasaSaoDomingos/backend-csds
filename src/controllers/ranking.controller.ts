import { Request, Response, NextFunction } from "express"
import { RankingService } from "../services/ranking.service"
import { FechamentoRankingService } from "../services/fechamento-ranking.service"
import { getActor } from "../lib/request"

const rankingService = new RankingService()
const fechamentoService = new FechamentoRankingService()

export class RankingController {
  public async getComportamento(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      // Sempre calculado na hora: nada de cache, para refletir as estrelas recém-lançadas.
      res.setHeader("Cache-Control", "no-store")
      res.status(200).json(await rankingService.getRanking(req.query, getActor(req)))
    } catch (error) {
      next(error)
    }
  }

  public async fechar(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(201).json(await fechamentoService.fechar(getActor(req), req.body))
    } catch (error) {
      next(error)
    }
  }

  public async situacaoFechamento(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.setHeader("Cache-Control", "no-store")
      res.status(200).json(await fechamentoService.situacao(req.query))
    } catch (error) {
      next(error)
    }
  }

  public async listarFechamentos(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await fechamentoService.listar(req.query))
    } catch (error) {
      next(error)
    }
  }

  public async detalharFechamento(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await fechamentoService.detalhar(req.params.id as string))
    } catch (error) {
      next(error)
    }
  }

  public async reabrir(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await fechamentoService.reabrir(getActor(req), req.params.id as string, req.body))
    } catch (error) {
      next(error)
    }
  }
}
