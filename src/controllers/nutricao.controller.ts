import { Request, Response, NextFunction } from "express"
import { NutricaoService } from "../services/nutricao.service"
import { PlanoNutricionalService } from "../services/plano-nutricional.service"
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
      const { registro, alerta } = await nutricaoService.createRegistro(getActor(req), req.body)
      const message = alerta
        ? "Medição registrada. O IMC caiu desde a medição anterior e um alerta foi aberto."
        : "Medição registrada com sucesso."
      res.status(201).json({ message, registro, alerta })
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

const planoService = new PlanoNutricionalService()

type Resposta = { status: number; body: unknown }
const responder =
  (fn: (req: Request) => Promise<Resposta>) =>
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { status, body } = await fn(req)
      res.status(status).json(body)
    } catch (error) {
      next(error)
    }
  }

// Planos alimentares e metas nutricionais (#45).
export const planosController = {
  listarPlanos: responder(async (req) => ({ status: 200, body: await planoService.listarPlanos(req.query) })),
  criarPlano: responder(async (req) => ({
    status: 201,
    body: {
      message: "Plano alimentar criado com sucesso.",
      plano: await planoService.criarPlano(getActor(req), req.body),
    },
  })),
  atualizarPlano: responder(async (req) => ({
    status: 200,
    body: {
      message: "Plano alimentar atualizado.",
      plano: await planoService.atualizarPlano(req.params.id as string, req.body),
    },
  })),
  encerrarPlano: responder(async (req) => ({
    status: 200,
    body: {
      message: "Plano alimentar encerrado.",
      plano: await planoService.encerrarPlano(getActor(req), req.params.id as string),
    },
  })),
  listarMetas: responder(async (req) => ({ status: 200, body: await planoService.listarMetas(req.query) })),
  criarMeta: responder(async (req) => ({
    status: 201,
    body: { message: "Meta criada com sucesso.", meta: await planoService.criarMeta(getActor(req), req.body) },
  })),
  atualizarMeta: responder(async (req) => ({
    status: 200,
    body: { message: "Meta atualizada.", meta: await planoService.atualizarMeta(req.params.id as string, req.body) },
  })),
  encerrarMeta: responder(async (req) => ({
    status: 200,
    body: {
      message: "Meta encerrada.",
      meta: await planoService.encerrarMeta(getActor(req), req.params.id as string, req.body),
    },
  })),
}
