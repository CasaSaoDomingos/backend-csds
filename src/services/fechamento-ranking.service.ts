import { Prisma, StatusPresenca, StatusSessao, TipoFechamentoRanking } from "@prisma/client"
import { prisma } from "../lib/prisma"
import { env } from "../lib/env"
import { AppError } from "../middlewares/error.middleware"
import { AuthUser } from "../middlewares/auth.middleware"
import { todayDateOnly } from "../lib/datetime"
import { registrarAuditoria } from "../lib/auditoria"
import { parseIntQuery, parseStringQuery, validateText } from "../lib/validators"
import { buildPage, parsePagination } from "../lib/pagination"
import { RankingService } from "./ranking.service"

const ranking = new RankingService()
// O fechamento guarda o top 10 oficial de cada turma.
const LIMITE_FECHAMENTO = 10

const tipoBaixo = (tipo: TipoFechamentoRanking): "mensal" | "anual" =>
  tipo === TipoFechamentoRanking.MENSAL ? "mensal" : "anual"

const parseTipoFiltro = (valor: unknown): TipoFechamentoRanking | undefined => {
  const texto = parseStringQuery(valor, "tipo", 10)
  if (texto === undefined) return undefined
  if (texto === "mensal") return TipoFechamentoRanking.MENSAL
  if (texto === "anual") return TipoFechamentoRanking.ANUAL
  throw new AppError("O filtro 'tipo' deve ser 'mensal' ou 'anual'.", 400)
}

const itemSelect = {
  turmaId: true,
  turmaNome: true,
  posicao: true,
  criancaId: true,
  media: true,
  avaliacoes: true,
  taxaPresenca: true,
  crianca: { select: { nome: true } },
} satisfies Prisma.FechamentoRankingItemSelect

export class FechamentoRankingService {
  // POST /rankings/comportamento/fechamentos — tira a fotografia oficial do período.
  public async fechar(actor: AuthUser, body: unknown) {
    const { ano, mes } = this.lerPeriodo(body)
    const tipo = mes ? TipoFechamentoRanking.MENSAL : TipoFechamentoRanking.ANUAL

    const impedimento = await this.impedimento(ano, mes)
    if (impedimento) throw new AppError(impedimento.mensagem, impedimento.status)

    const minimoAvaliacoes = mes ? env.rankingMinAvaliacoesMes : env.rankingMinAvaliacoesAno
    const calculo = await ranking.calcular({ ano, mes, limite: LIMITE_FECHAMENTO })
    const itens = calculo.turmas.flatMap((turma) =>
      turma.ranking.map((r) => ({
        turmaId: turma.turmaId,
        turmaNome: turma.turma,
        posicao: r.posicao,
        criancaId: r.criancaId,
        media: r.media,
        avaliacoes: r.avaliacoes,
        taxaPresenca: r.taxaPresenca,
      })),
    )

    const criado = await prisma.$transaction(async (tx) => {
      // O índice parcial garante um único fechamento ativo por período (corrida => P2002 => 409).
      const fechamento = await tx.fechamentoRanking.create({
        data: { tipo, ano, mes, minimoAvaliacoes, criadoPorId: actor.id, itens: { create: itens } },
        select: { id: true },
      })
      await registrarAuditoria(tx, {
        acao: "FECHAR",
        entidade: "fechamento_ranking",
        entidadeId: fechamento.id,
        descricao: mes ? `Fechamento mensal ${String(mes).padStart(2, "0")}/${ano}` : `Fechamento anual ${ano}`,
      })
      return fechamento
    })

    return this.detalhar(criado.id)
  }

  // POST /rankings/comportamento/fechamentos/:id/reabertura — ADMIN; libera a edição de estrelas.
  public async reabrir(actor: AuthUser, id: string, body: unknown) {
    const dados = (body ?? {}) as Record<string, unknown>
    const motivo = validateText(dados.motivo, "O motivo da reabertura", 3, 500)

    const fechamento = await prisma.fechamentoRanking.findUnique({
      where: { id },
      select: { id: true, reabertoEm: true },
    })
    if (!fechamento) throw new AppError("Fechamento não encontrado.", 404)
    if (fechamento.reabertoEm) throw new AppError("Este fechamento já foi reaberto.", 409)

    await prisma.$transaction(async (tx) => {
      await tx.fechamentoRanking.update({
        where: { id },
        data: { reabertoEm: new Date(), reabertoPorId: actor.id, motivoReabertura: motivo },
      })
      await registrarAuditoria(tx, {
        acao: "REABRIR",
        entidade: "fechamento_ranking",
        entidadeId: id,
        descricao: motivo,
      })
    })

    return this.detalhar(id)
  }

  // GET /rankings/comportamento/fechamentos
  public async listar(query: Record<string, unknown>) {
    const { page, limit, skip, take } = parsePagination(query)
    const ano = parseIntQuery(query.ano, "ano", 2000, 2100)
    const tipo = parseTipoFiltro(query.tipo)
    const where: Prisma.FechamentoRankingWhereInput = {
      ...(ano !== undefined ? { ano } : {}),
      ...(tipo ? { tipo } : {}),
    }

    const [total, dados] = await prisma.$transaction([
      prisma.fechamentoRanking.count({ where }),
      prisma.fechamentoRanking.findMany({
        where,
        skip,
        take,
        orderBy: [{ ano: "desc" }, { mes: "desc" }, { createdAt: "desc" }],
        select: {
          id: true,
          tipo: true,
          ano: true,
          mes: true,
          minimoAvaliacoes: true,
          createdAt: true,
          reabertoEm: true,
          criadoPor: { select: { nome: true } },
          _count: { select: { itens: true } },
        },
      }),
    ])

    const lista = dados.map((f) => ({
      id: f.id,
      tipo: tipoBaixo(f.tipo),
      ano: f.ano,
      mes: f.mes,
      minimoAvaliacoes: f.minimoAvaliacoes,
      criadoEm: f.createdAt,
      criadoPor: f.criadoPor?.nome ?? null,
      ativo: f.reabertoEm === null,
      reabertoEm: f.reabertoEm,
      totalColocados: f._count.itens,
    }))

    return buildPage(lista, total, page, limit)
  }

  // GET /rankings/comportamento/fechamentos/:id
  public async detalhar(id: string) {
    const fechamento = await prisma.fechamentoRanking.findUnique({
      where: { id },
      select: {
        id: true,
        tipo: true,
        ano: true,
        mes: true,
        minimoAvaliacoes: true,
        createdAt: true,
        criadoPor: { select: { nome: true } },
        reabertoEm: true,
        motivoReabertura: true,
        reabertoPor: { select: { nome: true } },
        itens: { select: itemSelect, orderBy: [{ turmaNome: "asc" }, { posicao: "asc" }] },
      },
    })
    if (!fechamento) throw new AppError("Fechamento não encontrado.", 404)

    const turmas = new Map<string, { turmaId: string; turma: string; ranking: unknown[] }>()
    for (const item of fechamento.itens) {
      let turma = turmas.get(item.turmaId)
      if (!turma) {
        turma = { turmaId: item.turmaId, turma: item.turmaNome, ranking: [] }
        turmas.set(item.turmaId, turma)
      }
      turma.ranking.push({
        posicao: item.posicao,
        criancaId: item.criancaId,
        nome: item.crianca.nome,
        media: item.media,
        avaliacoes: item.avaliacoes,
        taxaPresenca: item.taxaPresenca,
      })
    }

    return {
      id: fechamento.id,
      tipo: tipoBaixo(fechamento.tipo),
      ano: fechamento.ano,
      mes: fechamento.mes,
      minimoAvaliacoes: fechamento.minimoAvaliacoes,
      criadoEm: fechamento.createdAt,
      criadoPor: fechamento.criadoPor?.nome ?? null,
      ativo: fechamento.reabertoEm === null,
      reabertoEm: fechamento.reabertoEm,
      reabertoPor: fechamento.reabertoPor?.nome ?? null,
      motivoReabertura: fechamento.motivoReabertura,
      turmas: [...turmas.values()],
    }
  }

  // GET /rankings/comportamento/fechamentos/situacao — a tela pergunta antes de oferecer o fechamento,
  // para mostrar o motivo em vez de mandar um pedido que a API vai recusar.
  public async situacao(query: Record<string, unknown>) {
    const { ano, mes } = this.lerPeriodo(query)
    const impedimento = await this.impedimento(ano, mes)
    return {
      tipo: mes ? ("mensal" as const) : ("anual" as const),
      ano,
      mes,
      podeFechar: impedimento === null,
      motivo: impedimento?.mensagem ?? null,
    }
  }

  private lerPeriodo(origem: unknown): { ano: number; mes: number | null } {
    const dados = (origem ?? {}) as Record<string, unknown>
    const ano = parseIntQuery(dados.ano, "ano", 2000, 2100)
    if (ano === undefined) throw new AppError("Informe o 'ano' do fechamento.", 400)
    const mes = parseIntQuery(dados.mes, "mes", 1, 12) ?? null
    return { ano, mes }
  }

  // Por que o período não pode ser fechado agora (null = pode). As mesmas regras valem para o
  // POST e para a consulta de situação.
  private async impedimento(ano: number, mes: number | null): Promise<{ mensagem: string; status: number } | null> {
    // Só fecha período já terminado (fim no fuso America/Fortaleza).
    const hoje = todayDateOnly()
    const fim = mes ? new Date(Date.UTC(ano, mes, 0)) : new Date(Date.UTC(ano, 11, 31))
    if (fim.getTime() >= hoje.getTime()) {
      return { mensagem: "O período ainda não terminou; o fechamento só é possível depois do fim.", status: 400 }
    }

    const tipo = mes ? TipoFechamentoRanking.MENSAL : TipoFechamentoRanking.ANUAL
    const ativo = await prisma.fechamentoRanking.findFirst({
      where: { tipo, ano, mes, reabertoEm: null },
      select: { id: true },
    })
    if (ativo) return { mensagem: "Este período já está fechado.", status: 409 }

    // O anual exige que todos os meses com aulas já estejam fechados.
    if (!mes) {
      const pendentes = await this.mesesPendentes(ano)
      if (pendentes.length > 0) {
        return { mensagem: `Feche antes os meses com aulas ainda abertos: ${pendentes.join(", ")}.`, status: 409 }
      }
    }
    return null
  }

  // Meses do ano com aulas avaliadas que ainda não têm fechamento mensal ativo ("03", "04"...).
  private async mesesPendentes(ano: number): Promise<string[]> {
    const inicio = new Date(Date.UTC(ano, 0, 1))
    const fim = new Date(Date.UTC(ano, 11, 31))
    const presencas = await prisma.presenca.findMany({
      where: {
        status: StatusPresenca.PRESENTE,
        comportamento: { not: null },
        sessao: { status: { not: StatusSessao.CANCELADA }, data: { gte: inicio, lte: fim } },
      },
      select: { sessao: { select: { data: true } } },
    })
    const comAulas = new Set(presencas.map((p) => p.sessao.data.getUTCMonth() + 1))
    if (comAulas.size === 0) return []

    const fechados = await prisma.fechamentoRanking.findMany({
      where: { tipo: TipoFechamentoRanking.MENSAL, ano, reabertoEm: null, mes: { in: [...comAulas] } },
      select: { mes: true },
    })
    const fechadosSet = new Set(fechados.map((f) => f.mes))
    return [...comAulas]
      .filter((mes) => !fechadosSet.has(mes))
      .sort((a, b) => a - b)
      .map((mes) => String(mes).padStart(2, "0"))
  }
}
