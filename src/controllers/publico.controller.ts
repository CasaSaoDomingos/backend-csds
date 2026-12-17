import { Request, Response, NextFunction } from "express"
import { PublicoService } from "../services/publico.service"

const publicoService = new PublicoService()

export class PublicoController {
  public institucional = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      // Os números mudam pouco: o navegador e proxies podem reaproveitar a resposta por 5 minutos.
      res.set("Cache-Control", "public, max-age=300")
      res.status(200).json(await publicoService.institucional())
    } catch (error) {
      next(error)
    }
  }
}
