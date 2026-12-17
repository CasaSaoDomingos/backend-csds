import { NextFunction, Request, Response } from "express"
import { prisma } from "../lib/prisma"
import { hashApiKey } from "../lib/integracao"
import { AppError } from "./error.middleware"

export interface ModuloRequest extends Request {
  modulo?: { id: string; moduloOrigem: string }
}

// Rotas /integracao/*: o módulo se identifica pela API Key no cabeçalho X-API-Key.
export const exigirApiKey = async (req: ModuloRequest, _res: Response, next: NextFunction): Promise<void> => {
  try {
    const chave = req.header("X-API-Key")
    if (!chave || chave.length > 200) {
      throw new AppError("Informe a API Key no cabeçalho X-API-Key.", 401)
    }
    const registro = await prisma.chaveIntegracao.findUnique({
      where: { apiKeyHash: hashApiKey(chave) },
      select: { id: true, moduloOrigem: true, ativo: true },
    })
    if (!registro?.ativo) {
      throw new AppError("API Key inválida ou desativada.", 401)
    }
    await prisma.chaveIntegracao.update({ where: { id: registro.id }, data: { ultimoUsoEm: new Date() } })
    req.modulo = { id: registro.id, moduloOrigem: registro.moduloOrigem }
    next()
  } catch (error) {
    next(error)
  }
}
