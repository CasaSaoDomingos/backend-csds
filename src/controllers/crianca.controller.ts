import { Request, Response, NextFunction } from "express"
import { CriancaService } from "../services/crianca.service"
import { getActor } from "../lib/request"

const criancaService = new CriancaService()

export class CriancaController {
  public async getAll(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await criancaService.getAllCriancas(getActor(req), req.query))
    } catch (error) {
      next(error)
    }
  }

  public async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await criancaService.getCriancaById(getActor(req), req.params.id as string))
    } catch (error) {
      next(error)
    }
  }

  public async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const crianca = await criancaService.createCrianca(getActor(req), req.body)
      res.status(201).json({ message: "Aluno cadastrado com sucesso.", crianca })
    } catch (error) {
      next(error)
    }
  }

  public async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const crianca = await criancaService.updateCrianca(getActor(req), req.params.id as string, req.body)
      res.status(200).json({ message: "Dados do aluno atualizados com sucesso.", crianca })
    } catch (error) {
      next(error)
    }
  }

  public async delete(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await criancaService.deactivateCrianca(getActor(req), req.params.id as string))
    } catch (error) {
      next(error)
    }
  }

  public async transferir(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const transferencia = await criancaService.transferirCrianca(getActor(req), req.params.id as string, req.body)
      res.status(201).json({ message: "Criança transferida com sucesso.", transferencia })
    } catch (error) {
      next(error)
    }
  }

  public async getTransferencias(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await criancaService.getTransferencias(req.params.id as string))
    } catch (error) {
      next(error)
    }
  }

  public async addResponsavel(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const vinculo = await criancaService.addResponsavel(req.params.id as string, req.body)
      res.status(201).json({ message: "Responsável vinculado com sucesso.", vinculo })
    } catch (error) {
      next(error)
    }
  }

  public async updateVinculo(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const vinculo = await criancaService.updateVinculo(
        req.params.id as string,
        req.params.responsavelId as string,
        req.body,
      )
      res.status(200).json({ message: "Vínculo atualizado com sucesso.", vinculo })
    } catch (error) {
      next(error)
    }
  }

  public async removeResponsavel(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res
        .status(200)
        .json(await criancaService.removeResponsavel(req.params.id as string, req.params.responsavelId as string))
    } catch (error) {
      next(error)
    }
  }
}
