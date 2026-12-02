import { Request, Response, NextFunction } from "express"
import { PresencaService } from "../services/presenca.service"
import { getActor } from "../lib/request"

const presencaService = new PresencaService()

export class PresencaController {
  public async abrirChamada(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await presencaService.abrirChamada(getActor(req), req.params.id as string))
    } catch (error) {
      next(error)
    }
  }

  public async getPresencas(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await presencaService.getPresencas(getActor(req), req.params.id as string))
    } catch (error) {
      next(error)
    }
  }

  public async registrar(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await presencaService.registrarPresencas(getActor(req), req.params.id as string, req.body))
    } catch (error) {
      next(error)
    }
  }
}
