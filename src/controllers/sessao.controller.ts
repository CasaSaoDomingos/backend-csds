import { Request, Response, NextFunction } from "express"
import { SessaoService } from "../services/sessao.service"
import { getActor } from "../lib/request"

const sessaoService = new SessaoService()

export class SessaoController {
  public async getAll(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await sessaoService.getAllSessoes(getActor(req), req.query))
    } catch (error) {
      next(error)
    }
  }

  public async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await sessaoService.getSessaoById(getActor(req), req.params.id as string))
    } catch (error) {
      next(error)
    }
  }

  public async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await sessaoService.createSessao(getActor(req), req.body)
      res.status(201).json({ message: "Sessão criada com sucesso.", sessao: result })
    } catch (error) {
      next(error)
    }
  }

  public async gerar(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await sessaoService.gerarSessoes(getActor(req), req.body))
    } catch (error) {
      next(error)
    }
  }

  public async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await sessaoService.updateSessao(req.params.id as string, req.body)
      res.status(200).json({ message: "Sessão atualizada com sucesso.", sessao: result })
    } catch (error) {
      next(error)
    }
  }

  public async remarcar(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await sessaoService.remarcarSessao(getActor(req), req.params.id as string, req.body)
      res.status(200).json({ message: "Aula remarcada com sucesso.", sessao: result })
    } catch (error) {
      next(error)
    }
  }

  public async cancelar(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await sessaoService.cancelarSessao(getActor(req), req.params.id as string, req.body)
      res.status(200).json({ message: "Aula cancelada com sucesso.", sessao: result })
    } catch (error) {
      next(error)
    }
  }

  public async setProfessores(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await sessaoService.setProfessores(req.params.id as string, req.body)
      res.status(200).json({ message: "Professores da sessão atualizados com sucesso.", sessao: result })
    } catch (error) {
      next(error)
    }
  }

  public async delete(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await sessaoService.deleteSessao(req.params.id as string))
    } catch (error) {
      next(error)
    }
  }
}
