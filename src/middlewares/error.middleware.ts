import { Request, Response, NextFunction } from "express"
import { Prisma } from "@prisma/client"

export class AppError extends Error {
  public readonly statusCode: number

  constructor(message: string, statusCode = 400) {
    super(message)
    this.statusCode = statusCode
    Object.setPrototypeOf(this, new.target.prototype)
  }
}

// Rede de segurança: os services validam antes, mas em corrida de requisições
// ou FK com onDelete: Restrict o banco é quem barra. Evita virar 500.
const prismaErrors: Record<string, { status: number; message: string }> = {
  P2002: { status: 409, message: "Já existe um registro com estes dados." },
  P2003: { status: 409, message: "Operação bloqueada: existem registros vinculados." },
  P2025: { status: 404, message: "Registro não encontrado." },
}

export const errorHandler = (
  error: Error,
  _req: Request,
  res: Response,
  _next: NextFunction
): void => {
  if (error instanceof AppError) {
    res.status(error.statusCode).json({
      status: "error",
      message: error.message,
    })
    return
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError && prismaErrors[error.code]) {
    const { status, message } = prismaErrors[error.code]
    res.status(status).json({ status: "error", message })
    return
  }

  // Erros do express.json(): JSON malformado ou corpo acima do limite.
  const bodyError = error as Error & { type?: string }
  if (bodyError.type === "entity.parse.failed") {
    res.status(400).json({ status: "error", message: "JSON inválido no corpo da requisição." })
    return
  }
  if (bodyError.type === "entity.too.large") {
    res.status(413).json({ status: "error", message: "Corpo da requisição muito grande." })
    return
  }

  console.error("Aconteceu um erro inesperado.", error)

  res.status(500).json({
    status: "error",
    message: "Erro interno do servidor.",
  })
}