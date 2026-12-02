import { Request, Response, NextFunction } from "express"
import { JustificativaService } from "../services/justificativa.service"
import { getActor } from "../lib/request"

const justificativaService = new JustificativaService()

export class JustificativaController {
  public async getAll(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await justificativaService.getAllJustificativas(req.query))
    } catch (error) {
      next(error)
    }
  }

  public async justificarFalta(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await justificativaService.justificarFalta(
        getActor(req),
        req.params.presencaId as string,
        req.body,
      )
      res.status(200).json({ message: "Justificativa registrada com sucesso.", justificativa: result })
    } catch (error) {
      next(error)
    }
  }

  public async avaliar(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await justificativaService.avaliarJustificativa(getActor(req), req.params.id as string, req.body)
      res.status(200).json({ message: "Justificativa avaliada com sucesso.", justificativa: result })
    } catch (error) {
      next(error)
    }
  }
}
