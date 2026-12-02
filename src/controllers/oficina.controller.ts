import { Request, Response, NextFunction } from "express"
import { OficinaService } from "../services/oficina.service"

const oficinaService = new OficinaService()

export class OficinaController {
  public async getAll(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await oficinaService.getAllOficinas(req.query))
    } catch (error) {
      next(error)
    }
  }

  public async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await oficinaService.getOficinaById(req.params.id as string))
    } catch (error) {
      next(error)
    }
  }

  public async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const oficina = await oficinaService.createOficina(req.body)
      res.status(201).json({ message: "Oficina criada com sucesso.", oficina })
    } catch (error) {
      next(error)
    }
  }

  public async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const oficina = await oficinaService.updateOficina(req.params.id as string, req.body)
      res.status(200).json({ message: "Oficina atualizada com sucesso.", oficina })
    } catch (error) {
      next(error)
    }
  }

  public async delete(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await oficinaService.deactivateOficina(req.params.id as string))
    } catch (error) {
      next(error)
    }
  }
}
