import { Request, Response, NextFunction } from "express"
import { NutricaoService } from "../services/nutricao.service"
import { getActor } from "../lib/request"

const nutricaoService = new NutricaoService()

export class NutricaoController {
  public async getRegistros(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await nutricaoService.getRegistros(req.query))
    } catch (error) {
      next(error)
    }
  }

  public async createRegistro(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await nutricaoService.createRegistro(getActor(req), req.body)
      res.status(201).json({ message: "Medição registrada com sucesso.", registro: result })
    } catch (error) {
      next(error)
    }
  }

  public async deleteRegistro(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await nutricaoService.deleteRegistro(req.params.id as string))
    } catch (error) {
      next(error)
    }
  }

  public async getAlertas(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await nutricaoService.getAlertas(req.query))
    } catch (error) {
      next(error)
    }
  }

  public async createAlerta(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await nutricaoService.createAlerta(req.body)
      res.status(201).json({ message: "Alerta criado com sucesso.", alerta: result })
    } catch (error) {
      next(error)
    }
  }

  public async resolverAlerta(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await nutricaoService.resolverAlerta(getActor(req), req.params.id as string)
      res.status(200).json({ message: "Alerta resolvido com sucesso.", alerta: result })
    } catch (error) {
      next(error)
    }
  }
}
