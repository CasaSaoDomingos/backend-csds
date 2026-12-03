import { Request, Response, NextFunction } from "express"
import { RankingService } from "../services/ranking.service"
import { getActor } from "../lib/request"

const rankingService = new RankingService()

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
}
