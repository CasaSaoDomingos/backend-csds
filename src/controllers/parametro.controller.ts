import { Response, NextFunction } from "express"
import { ParametroService } from "../services/parametro.service"
import { AuthenticatedRequest } from "../middlewares/auth.middleware"

const parametroService = new ParametroService()

export class ParametroController {
  public async obter(_req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json({ parametros: await parametroService.obter() })
    } catch (error) {
      next(error)
    }
  }

  public async atualizar(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const parametros = await parametroService.atualizar(req.user!, req.body)
      res.status(200).json({ message: "Parametrizações atualizadas com sucesso.", parametros })
    } catch (error) {
      next(error)
    }
  }
}
