import { Request, Response, NextFunction } from "express"

export class AppError extends Error {
  public readonly statusCode: number

  constructor(message: string, statusCode = 400) {
    super(message)
    this.statusCode = statusCode
    Object.setPrototypeOf(this, new.target.prototype)
  }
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

  console.error("Aconteceu um erro inesperado.", error)

  res.status(500).json({
    status: "error",
    message: "Erro interno do servidor.",
  })
}