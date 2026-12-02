import { Request, Response, NextFunction } from "express"
import { DominioService } from "../services/dominio.service"

const dominioService = new DominioService()

type Handler = (req: Request) => Promise<{ status: number; body: unknown }>

const handle =
  (fn: Handler) =>
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { status, body } = await fn(req)
      res.status(status).json(body)
    } catch (error) {
      next(error)
    }
  }

export class DominioController {
  public listar = handle(async () => ({ status: 200, body: await dominioService.listar() }))

  public criarEscolaridade = handle(async (req) => ({
    status: 201,
    body: {
      message: "Escolaridade criada com sucesso.",
      escolaridade: await dominioService.criarEscolaridade(req.body),
    },
  }))

  public atualizarEscolaridade = handle(async (req) => ({
    status: 200,
    body: {
      message: "Escolaridade atualizada com sucesso.",
      escolaridade: await dominioService.atualizarEscolaridade(req.params.id as string, req.body),
    },
  }))

  public criarTipoMoradia = handle(async (req) => ({
    status: 201,
    body: {
      message: "Tipo de moradia criado com sucesso.",
      tipoMoradia: await dominioService.criarTipoMoradia(req.body),
    },
  }))

  public atualizarTipoMoradia = handle(async (req) => ({
    status: 200,
    body: {
      message: "Tipo de moradia atualizado com sucesso.",
      tipoMoradia: await dominioService.atualizarTipoMoradia(req.params.id as string, req.body),
    },
  }))
}
