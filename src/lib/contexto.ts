import { AsyncLocalStorage } from "node:async_hooks"
import { NextFunction, Request, Response } from "express"

// Contexto de cada requisição, acessível em qualquer camada sem passar parâmetros.
// Hoje guarda só quem está autenticado, para a auditoria saber o autor de cada ação.
export interface ContextoRequisicao {
  usuarioId: string | null
}

const armazenamento = new AsyncLocalStorage<ContextoRequisicao>()

// Primeiro middleware do app: abre um contexto novo por requisição.
export const contextoMiddleware = (_req: Request, _res: Response, next: NextFunction): void => {
  armazenamento.run({ usuarioId: null }, () => next())
}

// Chamado por authenticateUser depois de validar o token.
export const definirUsuarioAutenticado = (usuarioId: string): void => {
  const contexto = armazenamento.getStore()
  if (contexto) contexto.usuarioId = usuarioId
}

export const usuarioAutenticadoId = (): string | null => armazenamento.getStore()?.usuarioId ?? null
