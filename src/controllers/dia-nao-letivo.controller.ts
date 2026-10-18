import { Request, Response, NextFunction } from "express"
import { DiaNaoLetivoService } from "../services/dia-nao-letivo.service"

const diaNaoLetivoService = new DiaNaoLetivoService()

export class DiaNaoLetivoController {
  public async getAll(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await diaNaoLetivoService.getAllDiasNaoLetivos(req.query))
    } catch (error) {
      next(error)
    }
  }

  public async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await diaNaoLetivoService.createDiaNaoLetivo(req.body)
      res.status(201).json({ message: "Dia não letivo cadastrado com sucesso.", ...result })
    } catch (error) {
      next(error)
    }
  }

  public async delete(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await diaNaoLetivoService.deleteDiaNaoLetivo(req.params.id as string))
    } catch (error) {
      next(error)
    }
  }
}
