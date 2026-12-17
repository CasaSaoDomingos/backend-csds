import { NextFunction, Response } from "express"
import { IntegracaoService } from "../services/integracao.service"
import { ModuloRequest } from "../middlewares/api-key.middleware"

const integracaoService = new IntegracaoService()

type Handler = (req: ModuloRequest, modulo: string) => Promise<{ status: number; body: unknown }>

// O middleware exigirApiKey sempre preenche req.modulo antes de chegar aqui.
const handle =
  (fn: Handler) =>
  async (req: ModuloRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { status, body } = await fn(req, req.modulo!.moduloOrigem)
      res.status(status).json(body)
    } catch (error) {
      next(error)
    }
  }

export class IntegracaoController {
  public saude = handle(async () => ({ status: 200, body: integracaoService.saude() }))

  public validarToken = handle(async (req, modulo) => ({
    status: 200,
    body: await integracaoService.validarToken(modulo, req.headers.authorization, req.body),
  }))

  public listarAlunos = handle(async (req) => ({ status: 200, body: await integracaoService.listarAlunos(req.query) }))

  public obterAluno = handle(async (req) => ({
    status: 200,
    body: await integracaoService.obterAluno(req.params.id as string),
  }))

  public frequenciaAluno = handle(async (req) => ({
    status: 200,
    body: await integracaoService.frequenciaAluno(req.params.id as string, req.query),
  }))

  public listarTurmas = handle(async () => ({ status: 200, body: await integracaoService.listarTurmas() }))

  public registrarEvento = handle(async (req, modulo) => ({
    status: 201,
    body: await integracaoService.registrarEvento(modulo, req.body),
  }))
}
