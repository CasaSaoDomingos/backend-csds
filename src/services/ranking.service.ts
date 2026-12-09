import { StatusPresenca, StatusSessao } from "@prisma/client"
import { prisma } from "../lib/prisma"
import { env } from "../lib/env"
import { todayDateOnly } from "../lib/datetime"
import { taxaPresenca } from "../lib/frequencia"
import { parseIntQuery, parseStringQuery } from "../lib/validators"
import { isCoordenacao } from "../lib/access"
import { AuthUser } from "../middlewares/auth.middleware"

const LIMITE_PADRAO = 10
const LIMITE_MAXIMO = 50
// Privacidade: o professor enxerga apenas o top 10 de cada turma.
const LIMITE_PROFESSOR = 10

export interface ItemRanking {
  posicao: number
  criancaId: string
  nome: string
  media: number
  avaliacoes: number
  taxaPresenca: number | null
}

export interface TurmaRanking {
  turmaId: string
  turma: string
  ranking: ItemRanking[]
}

export interface RankingComportamento {
  tipo: "mensal" | "anual"
  ano: number
  mes: number | null
  parcial: boolean
  limite: number
  minimoAvaliacoes: number
  turmas: TurmaRanking[]
}

export interface RankingParams {
  ano: number
  mes: number | null
  turmaId?: string
  limite: number
}

interface Acumulado {
  criancaId: string
  nome: string
  turmaId: string
  turma: string
  soma: number
  avaliacoes: number
  presentes: number
  faltas: number
}

// Desempate: maior média, depois mais avaliações, depois maior taxa de presença.
// Nunca pelo nome: empate persistente divide a posição.
type Ordenavel = { media: number; avaliacoes: number; taxa: number | null }
const comparar = (a: Ordenavel, b: Ordenavel): number => {
  if (b.media !== a.media) return b.media - a.media
  if (b.avaliacoes !== a.avaliacoes) return b.avaliacoes - a.avaliacoes
  return (b.taxa ?? 0) - (a.taxa ?? 0)
}

export class RankingService {
  // GET /rankings/comportamento: parseia a query e aplica a privacidade do professor.
  public async getRanking(query: Record<string, unknown>, actor: AuthUser): Promise<RankingComportamento> {
    const hoje = todayDateOnly()
    const ano = parseIntQuery(query.ano, "ano", 2000, 2100) ?? hoje.getUTCFullYear()
    const mes = parseIntQuery(query.mes, "mes", 1, 12) ?? null
    const turmaId = parseStringQuery(query.turmaId, "turmaId", 36)

    const limiteSolicitado = parseIntQuery(query.limite, "limite", 1, LIMITE_MAXIMO) ?? LIMITE_PADRAO
    const limite = isCoordenacao(actor.role) ? limiteSolicitado : Math.min(limiteSolicitado, LIMITE_PROFESSOR)

    return this.calcular({ ano, mes, turmaId, limite })
  }

  // Cálculo puro do ranking por turma, reutilizado pelo fechamento. Sem `mes` => anual.
  public async calcular({ ano, mes, turmaId, limite }: RankingParams): Promise<RankingComportamento> {
    const hoje = todayDateOnly()
    const inicio = new Date(Date.UTC(ano, (mes ?? 1) - 1, 1))
    const fim = mes ? new Date(Date.UTC(ano, mes, 0)) : new Date(Date.UTC(ano, 11, 31))
    const minimoAvaliacoes = mes ? env.rankingMinAvaliacoesMes : env.rankingMinAvaliacoesAno
    // Enquanto o período não terminou, o resultado ainda pode mudar.
    const parcial = fim.getTime() >= hoje.getTime()

    const presencas = await prisma.presenca.findMany({
      where: {
        status: { in: [StatusPresenca.PRESENTE, StatusPresenca.FALTOU] },
        sessao: {
          status: { not: StatusSessao.CANCELADA },
          data: { gte: inicio, lte: fim },
          ...(turmaId ? { turmaId } : {}),
        },
      },
      select: {
        criancaId: true,
        status: true,
        comportamento: true,
        crianca: { select: { nome: true, nomeSocial: true } },
        sessao: { select: { turmaId: true, turma: { select: { nome: true } } } },
      },
    })

    // Uma avaliação conta para a turma da SESSÃO, não para a turma atual da criança.
    const acumulados = new Map<string, Acumulado>()
    for (const p of presencas) {
      const chave = `${p.sessao.turmaId}::${p.criancaId}`
      let acc = acumulados.get(chave)
      if (!acc) {
        acc = {
          criancaId: p.criancaId,
          nome: p.crianca.nomeSocial ?? p.crianca.nome,
          turmaId: p.sessao.turmaId,
          turma: p.sessao.turma.nome,
          soma: 0,
          avaliacoes: 0,
          presentes: 0,
          faltas: 0,
        }
        acumulados.set(chave, acc)
      }
      if (p.status === StatusPresenca.PRESENTE) {
        acc.presentes += 1
        // Presença sem estrelas não entra na média.
        if (p.comportamento !== null) {
          acc.soma += p.comportamento
          acc.avaliacoes += 1
        }
      } else {
        acc.faltas += 1
      }
    }

    // Agrupa por turma, mantendo só quem atingiu o mínimo de avaliações.
    const porTurma = new Map<string, { turmaId: string; turma: string; itens: Acumulado[] }>()
    for (const acc of acumulados.values()) {
      if (acc.avaliacoes < minimoAvaliacoes) continue
      let turma = porTurma.get(acc.turmaId)
      if (!turma) {
        turma = { turmaId: acc.turmaId, turma: acc.turma, itens: [] }
        porTurma.set(acc.turmaId, turma)
      }
      turma.itens.push(acc)
    }

    const turmas: TurmaRanking[] = []
    for (const grupo of porTurma.values()) {
      const ordenados = grupo.itens
        .map((a) => ({
          criancaId: a.criancaId,
          nome: a.nome,
          avaliacoes: a.avaliacoes,
          media: Math.round((a.soma / a.avaliacoes) * 100) / 100,
          taxa: taxaPresenca(a.presentes, a.faltas),
        }))
        .sort(comparar)

      const ranking: ItemRanking[] = []
      let posicao = 0
      let anterior: (typeof ordenados)[number] | null = null
      ordenados.forEach((item, indice) => {
        // Empate => mesma posição; senão a posição pula para o índice atual (1-based).
        if (!anterior || comparar(anterior, item) !== 0) {
          posicao = indice + 1
        }
        if (posicao > limite) return
        ranking.push({
          posicao,
          criancaId: item.criancaId,
          nome: item.nome,
          media: item.media,
          avaliacoes: item.avaliacoes,
          taxaPresenca: item.taxa,
        })
        anterior = item
      })

      turmas.push({ turmaId: grupo.turmaId, turma: grupo.turma, ranking })
    }

    // Saída estável: turmas em ordem alfabética (não decide ranking, só a apresentação).
    turmas.sort((a, b) => a.turma.localeCompare(b.turma, "pt-BR"))

    return {
      tipo: mes ? "mensal" : "anual",
      ano,
      mes: mes ?? null,
      parcial,
      limite,
      minimoAvaliacoes,
      turmas,
    }
  }
}
