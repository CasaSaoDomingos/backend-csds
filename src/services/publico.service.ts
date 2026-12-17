import { prisma } from "../lib/prisma"
import { todayDateOnly } from "../lib/datetime"
import { env } from "../lib/env"
import { PILARES, SOBRE } from "../lib/institucional"

export class PublicoService {
  // Dados da página institucional. Só textos fixos e totais agregados: nenhum dado pessoal (LGPD).
  public async institucional() {
    const hoje = todayDateOnly()

    const [criancasAtendidas, oficinas, turmasAtivas, dias] = await Promise.all([
      prisma.crianca.count({ where: { ativo: true } }),
      prisma.oficina.findMany({
        where: { ativa: true },
        orderBy: { nome: "asc" },
        select: { nome: true, slug: true, descricao: true },
      }),
      prisma.turma.count({ where: { ativa: true } }),
      // Dias da semana com aula prevista hoje: horários ativos e vigentes, de oficina e turma ativas.
      prisma.horarioRecorrente.findMany({
        where: {
          ativo: true,
          vigenteDe: { lte: hoje },
          OR: [{ vigenteAte: null }, { vigenteAte: { gte: hoje } }],
          oficina: { ativa: true },
          turma: { ativa: true },
        },
        select: { diaSemana: true },
        distinct: ["diaSemana"],
      }),
    ])

    return {
      sobre: SOBRE,
      pilares: PILARES,
      atividades: oficinas,
      estatisticasGerais: {
        criancasAtendidas,
        oficinasAtivas: oficinas.length,
        turmasAtivas,
        diasDeAtividadePorSemana: dias.length,
      },
      contato: env.contato,
    }
  }
}
