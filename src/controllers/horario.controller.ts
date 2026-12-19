import { Request, Response, NextFunction } from "express"
import { HorarioService } from "../services/horario.service"
import { getActor } from "../lib/request"

const horarioService = new HorarioService()

export class HorarioController {
  public async getAll(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await horarioService.getAllHorarios(req.query))
    } catch (error) {
      next(error)
    }
  }

  public async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await horarioService.getHorarioById(req.params.id as string))
    } catch (error) {
      next(error)
    }
  }

  public async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await horarioService.createHorario(req.body)
      res.status(201).json({ message: "Horário criado com sucesso.", horario: result })
    } catch (error) {
      next(error)
    }
  }

  public async agendar(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await horarioService.agendarAulas(getActor(req), req.body)
      const total = result.aulas.criadas
      res.status(201).json({ message: `${total} aula(s) agendada(s).`, ...result })
    } catch (error) {
      next(error)
    }
  }

  public async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await horarioService.updateHorario(req.params.id as string, req.body)
      res.status(200).json({ message: "Horário atualizado com sucesso.", ...result })
    } catch (error) {
      next(error)
    }
  }

  public async setProfessores(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await horarioService.setProfessores(req.params.id as string, req.body)
      res.status(200).json({ message: "Professores do horário atualizados com sucesso.", horario: result })
    } catch (error) {
      next(error)
    }
  }

  public async delete(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await horarioService.deactivateHorario(req.params.id as string))
    } catch (error) {
      next(error)
    }
  }
}
