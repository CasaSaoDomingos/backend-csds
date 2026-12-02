import { Request, Response, NextFunction } from "express"
import { RelatorioComportamentoService } from "../services/relatorio-comportamento.service"
import { getActor } from "../lib/request"

const relatoService = new RelatorioComportamentoService()

export class RelatorioComportamentoController {
  public async getAll(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await relatoService.listar(getActor(req), req.query))
    } catch (error) {
      next(error)
    }
  }

  public async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await relatoService.detalhar(getActor(req), req.params.id as string))
    } catch (error) {
      next(error)
    }
  }

  public async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const relato = await relatoService.criar(getActor(req), req.body)
      res.status(201).json({ message: "Relato registrado com sucesso.", relato })
    } catch (error) {
      next(error)
    }
  }

  public async leitura(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const relato = await relatoService.registrarLeitura(getActor(req), req.params.id as string)
      res.status(200).json({ message: "Leitura registrada.", relato })
    } catch (error) {
      next(error)
    }
  }

  public async contato(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const relato = await relatoService.registrarContato(getActor(req), req.params.id as string, req.body)
      res.status(200).json({ message: "Contato com a família registrado.", relato })
    } catch (error) {
      next(error)
    }
  }
}
