import { Request, Response, NextFunction } from "express"
import { ResponsavelService } from "../services/responsavel.service"

const responsavelService = new ResponsavelService()

export class ResponsavelController {
  public async getAll(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await responsavelService.getAllResponsaveis(req.query))
    } catch (error) {
      next(error)
    }
  }

  public async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await responsavelService.getResponsavelById(req.params.id as string))
    } catch (error) {
      next(error)
    }
  }

  public async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const responsavel = await responsavelService.createResponsavel(req.body)
      res.status(201).json({ message: "Responsável criado com sucesso.", responsavel })
    } catch (error) {
      next(error)
    }
  }

  public async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const responsavel = await responsavelService.updateResponsavel(req.params.id as string, req.body)
      res.status(200).json({ message: "Responsável atualizado com sucesso.", responsavel })
    } catch (error) {
      next(error)
    }
  }

  public async delete(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await responsavelService.deleteResponsavel(req.params.id as string))
    } catch (error) {
      next(error)
    }
  }
}
