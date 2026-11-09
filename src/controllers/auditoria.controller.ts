import { Request, Response, NextFunction } from "express"
import { AuditoriaService } from "../services/auditoria.service"

const auditoriaService = new AuditoriaService()

export class AuditoriaController {
  public async listar(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await auditoriaService.listar(req.query))
    } catch (error) {
      next(error)
    }
  }
}
