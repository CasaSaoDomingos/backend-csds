import { Prisma } from "@prisma/client"
import { prisma } from "../lib/prisma"
import { AppError } from "../middlewares/error.middleware"
import { AuthUser } from "../middlewares/auth.middleware"
import { isCoordenacao } from "../lib/access"
import {
  addDays,
  currentMonthRange,
  DateRange,
  parseDateRange,
  todayDateOnly,
  toDateString,
  toMonthString,
} from "../lib/datetime"
import { parseStringQuery, validateEnum } from "../lib/validators"
import { formatRegistroNutricional } from "./nutricao.service"
import { frequenciaBaixa, taxaPresenca } from "../lib/frequencia"
import { lerParametros, limitePresenca } from "../lib/parametros"
import { calcularVulnerabilidade } from "../lib/vulnerabilidade"

const AGRUPAMENTOS = ["crianca", "oficina", "turma", "mes"] as const
type Agrupamento = (typeof AGRUPAMENTOS)[number]

export interface FrequenciaQuery {
  de?: unknown
  ate?: unknown
  agrupar?: unknown
  turmaId?: unknown
  oficinaId?: unknown
  criancaId?: unknown
}

export interface HistoricoCriancaQuery {
  de?: unknown
  ate?: unknown
}

interface LinhaFrequencia {
  chave: string
  nome: string
  presentes: number
  faltas: number
  faltasJustificadas: number
  pendentes: number
  taxaPresenca: number | null
}

const sessaoResumoSelect = {
  id: true,
  data: true,
  horaInicio: true,
  horaFim: true,
  status: true,
  oficina: { select: { id: true, nome: true } },
  turma: { select: { id: true, nome: true } },
  _count: { select: { presencas: true } },
} satisfies Prisma.SessaoOficinaSelect

const taxa = taxaPresenca

export class RelatorioService {
  // Painel inicial: o conteúdo muda conforme o perfil.
  public async getDashboard(actor: AuthUser) {
    return isCoordenacao(actor.role) ? this.dashboardCoordenacao(actor) : this.dashboardProfessor(actor)
  }

  // Frequência agrupada por criança, oficina, turma ou mês (padrão: criança, mês atual).
  public async getFrequencia(query: FrequenciaQuery = {}) {
    const periodo = parseDateRange(query, 366)
    const agrupar = this.parseAgrupamento(query.agrupar)
    const turmaId = parseStringQuery(query.turmaId, "turmaId", 36)
    const oficinaId = parseStringQuery(query.oficinaId, "oficinaId", 36)
    const criancaId = parseStringQuery(query.criancaId, "criancaId", 36)

    const linhas = await this.calcularFrequencia(periodo, agrupar, { turmaId, oficinaId, criancaId })

    const totais = linhas.reduce(
      (acc, linha) => ({
        presentes: acc.presentes + linha.presentes,
        faltas: acc.faltas + linha.faltas,
        faltasJustificadas: acc.faltasJustificadas + linha.faltasJustificadas,
        pendentes: acc.pendentes + linha.pendentes,
      }),
      { presentes: 0, faltas: 0, faltasJustificadas: 0, pendentes: 0 },
    )

    return {
      periodo: { de: toDateString(periodo.de), ate: toDateString(periodo.ate) },
      agrupadoPor: agrupar,
      totais: { ...totais, taxaPresenca: taxa(totais.presentes, totais.faltas) },
      linhas,
    }
  }

  // Ficha completa da criança: frequência por oficina, últimos registros de aula e nutrição.
  // Sem período informado, considera os últimos 12 meses.
  public async getHistoricoCrianca(id: string, query: HistoricoCriancaQuery = {}) {
    const registro = await prisma.crianca.findUnique({
      where: { id },
      select: {
        // Só para o índice de vulnerabilidade (não vão na resposta).
        recebeBolsaFamilia: true,
        totalPessoasCasa: true,
        precisaTransporteEscolar: true,
        escolaridadeMae: { select: { baixa: true } },
        escolaridadePai: { select: { baixa: true } },
        tipoMoradia: { select: { precaria: true } },
        id: true,
        nome: true,
        dataNascimento: true,
        ativo: true,
        turma: { select: { id: true, nome: true } },
        matriculas: {
          select: {
            id: true,
            status: true,
            inicioEm: true,
            encerradaEm: true,
            oficina: { select: { id: true, nome: true } },
          },
          orderBy: { inicioEm: "desc" },
        },
      },
    })
    if (!registro) {
      throw new AppError("Criança não encontrada.", 404)
    }
    const {
      recebeBolsaFamilia,
      totalPessoasCasa,
      precisaTransporteEscolar,
      escolaridadeMae,
      escolaridadePai,
      tipoMoradia,
      ...crianca
    } = registro
    const vulnerabilidade = calcularVulnerabilidade({
      recebeBolsaFamilia,
      totalPessoasCasa,
      precisaTransporteEscolar,
      escolaridadeMae,
      escolaridadePai,
      tipoMoradia,
    })

    const hoje = todayDateOnly()
    const periodo =
      query.de === undefined && query.ate === undefined
        ? { de: addDays(hoje, -365), ate: hoje }
        : parseDateRange(query, 366)

    const mes = currentMonthRange()
    const ano = { de: new Date(Date.UTC(hoje.getUTCFullYear(), 0, 1)), ate: hoje }
    // Estrelas de aulas não canceladas. Presenças sem estrelas não entram na média.
    const mediaEstrelas = (intervalo: DateRange) =>
      prisma.presenca.aggregate({
        where: {
          criancaId: id,
          comportamento: { not: null },
          sessao: { status: { not: "CANCELADA" }, data: { gte: intervalo.de, lte: intervalo.ate } },
        },
        _avg: { comportamento: true },
        _count: { comportamento: true },
      })

    const [
      frequenciaPorOficina,
      registrosAula,
      medidas,
      alertasAbertos,
      chamadas,
      estrelasMes,
      estrelasAno,
      relatos,
      colocacoes,
    ] = await Promise.all([
      this.calcularFrequencia(periodo, "oficina", { criancaId: id }),
      prisma.registroAula.findMany({
        where: { criancaId: id },
        select: {
          id: true,
          data: true,
          nota: true,
          observacao: true,
          oficina: { select: { id: true, nome: true } },
          professor: { select: { id: true, nome: true } },
        },
        orderBy: { data: "desc" },
        take: 20,
      }),
      prisma.registroNutricional.findMany({
        where: { criancaId: id },
        select: { id: true, data: true, pesoKg: true, alturaM: true },
        orderBy: { data: "desc" },
        take: 5,
      }),
      prisma.alertaNutricional.findMany({
        where: { criancaId: id, resolvido: false },
        select: { id: true, descricao: true, createdAt: true },
        orderBy: { createdAt: "desc" },
      }),
      // Últimas chamadas feitas (sem pendentes e sem aulas canceladas), mais recentes primeiro.
      prisma.presenca.findMany({
        where: { criancaId: id, status: { not: "PENDENTE" }, sessao: { status: { not: "CANCELADA" } } },
        select: {
          status: true,
          comportamento: true,
          justificativa: { select: { status: true } },
          sessao: {
            select: { id: true, data: true, horaInicio: true, oficina: { select: { id: true, nome: true } } },
          },
        },
        orderBy: [{ sessao: { data: "desc" } }, { sessao: { horaInicio: "desc" } }],
        take: 10,
      }),
      mediaEstrelas(mes),
      mediaEstrelas(ano),
      // Relatos de comportamento mais recentes (a rota é só da coordenação).
      prisma.relatorioComportamento.findMany({
        where: { criancaId: id },
        select: {
          id: true,
          texto: true,
          status: true,
          observacaoCoordenacao: true,
          contatoEm: true,
          createdAt: true,
          professor: { select: { id: true, nome: true } },
          sessao: { select: { id: true, data: true, oficina: { select: { id: true, nome: true } } } },
        },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
      // Colocações em rankings oficiais (fechados e não reabertos), mais recentes primeiro.
      prisma.fechamentoRankingItem.findMany({
        where: { criancaId: id, fechamento: { reabertoEm: null } },
        select: {
          posicao: true,
          media: true,
          avaliacoes: true,
          turmaId: true,
          turmaNome: true,
          fechamento: { select: { id: true, tipo: true, ano: true, mes: true, createdAt: true } },
        },
        orderBy: [{ fechamento: { ano: "desc" } }, { fechamento: { mes: { sort: "desc", nulls: "first" } } }],
      }),
    ])

    const totais = frequenciaPorOficina.reduce(
      (acc, linha) => ({
        presentes: acc.presentes + linha.presentes,
        faltas: acc.faltas + linha.faltas,
        faltasJustificadas: acc.faltasJustificadas + linha.faltasJustificadas,
        pendentes: acc.pendentes + linha.pendentes,
      }),
      { presentes: 0, faltas: 0, faltasJustificadas: 0, pendentes: 0 },
    )
    const taxaTotal = taxa(totais.presentes, totais.faltas)
    const limite = limitePresenca(await lerParametros())
    const media = (resultado: Awaited<ReturnType<typeof mediaEstrelas>>) => ({
      media: resultado._avg.comportamento === null ? null : Math.round(resultado._avg.comportamento * 10) / 10,
      avaliacoes: resultado._count.comportamento,
    })

    return {
      crianca,
      periodo: { de: toDateString(periodo.de), ate: toDateString(periodo.ate) },
      // Alerta abaixo do limite das parametrizações (padrão 75%). Sem chamada no período, não há alerta.
      frequenciaPorOficina: frequenciaPorOficina.map((linha) => ({
        ...linha,
        frequenciaBaixa: frequenciaBaixa(linha.taxaPresenca, limite),
      })),
      frequenciaTotal: { ...totais, taxaPresenca: taxaTotal, frequenciaBaixa: frequenciaBaixa(taxaTotal, limite) },
      ultimasChamadas: chamadas.map((chamada) => ({
        sessaoId: chamada.sessao.id,
        data: chamada.sessao.data,
        horaInicio: chamada.sessao.horaInicio,
        oficina: chamada.sessao.oficina,
        status: chamada.status,
        comportamento: chamada.comportamento,
        faltaJustificada: chamada.status === "FALTOU" && chamada.justificativa?.status === "APROVADA",
      })),
      comportamento: {
        mes: media(estrelasMes),
        ano: media(estrelasAno),
        colocacoes: colocacoes.map((item) => ({
          fechamentoId: item.fechamento.id,
          tipo: item.fechamento.tipo,
          ano: item.fechamento.ano,
          mes: item.fechamento.mes,
          fechadoEm: item.fechamento.createdAt,
          turma: { id: item.turmaId, nome: item.turmaNome },
          posicao: item.posicao,
          media: item.media,
          avaliacoes: item.avaliacoes,
        })),
      },
      relatoriosComportamento: relatos,
      vulnerabilidade,
      registrosAula: registrosAula.map((registro) => ({
        ...registro,
        nota: registro.nota === null ? null : Number(registro.nota),
      })),
      nutricao: { ultimasMedidas: medidas.map(formatRegistroNutricional), alertasAbertos },
    }
  }

  private parseAgrupamento(value: unknown): Agrupamento {
    const texto = parseStringQuery(value, "agrupar")
    return texto === undefined ? "crianca" : validateEnum(texto, AGRUPAMENTOS, "agrupar")
  }

  // Conta só aulas não canceladas. Presença PENDENTE não entra na taxa (a chamada ainda não foi feita).
  private async calcularFrequencia(
    periodo: DateRange,
    agrupar: Agrupamento,
    filtros: { turmaId?: string; oficinaId?: string; criancaId?: string },
  ): Promise<LinhaFrequencia[]> {
    const presencas = await prisma.presenca.findMany({
      where: {
        ...(filtros.criancaId ? { criancaId: filtros.criancaId } : {}),
        sessao: {
          data: { gte: periodo.de, lte: periodo.ate },
          status: { not: "CANCELADA" },
          ...(filtros.turmaId ? { turmaId: filtros.turmaId } : {}),
          ...(filtros.oficinaId ? { oficinaId: filtros.oficinaId } : {}),
        },
      },
      select: {
        status: true,
        criancaId: true,
        crianca: { select: { nome: true } },
        justificativa: { select: { status: true } },
        sessao: {
          select: {
            data: true,
            oficinaId: true,
            turmaId: true,
            oficina: { select: { nome: true } },
            turma: { select: { nome: true } },
          },
        },
      },
    })

    const grupos = new Map<string, LinhaFrequencia>()

    for (const presenca of presencas) {
      let chave: string
      let nome: string

      if (agrupar === "crianca") {
        chave = presenca.criancaId
        nome = presenca.crianca.nome
      } else if (agrupar === "oficina") {
        chave = presenca.sessao.oficinaId
        nome = presenca.sessao.oficina.nome
      } else if (agrupar === "turma") {
        chave = presenca.sessao.turmaId
        nome = presenca.sessao.turma.nome
      } else {
        chave = toMonthString(presenca.sessao.data)
        nome = chave
      }

      let linha = grupos.get(chave)
      if (!linha) {
        linha = { chave, nome, presentes: 0, faltas: 0, faltasJustificadas: 0, pendentes: 0, taxaPresenca: null }
        grupos.set(chave, linha)
      }

      if (presenca.status === "PRESENTE") linha.presentes += 1
      else if (presenca.status === "PENDENTE") linha.pendentes += 1
      else {
        linha.faltas += 1
        if (presenca.justificativa?.status === "APROVADA") linha.faltasJustificadas += 1
      }
    }

    const linhas = Array.from(grupos.values())
    for (const linha of linhas) {
      linha.taxaPresenca = taxa(linha.presentes, linha.faltas)
    }

    return linhas.sort((a, b) =>
      agrupar === "mes" ? a.chave.localeCompare(b.chave) : a.nome.localeCompare(b.nome, "pt-BR"),
    )
  }

  private async dashboardProfessor(actor: AuthUser) {
    const hoje = todayDateOnly()
    const minhas: Prisma.SessaoOficinaWhereInput = { professores: { some: { professorId: actor.id } } }

    const [sessoesHoje, proximasSessoes, chamadasPendentes] = await Promise.all([
      prisma.sessaoOficina.findMany({
        where: { ...minhas, data: hoje, status: { not: "CANCELADA" } },
        select: sessaoResumoSelect,
        orderBy: { horaInicio: "asc" },
      }),
      prisma.sessaoOficina.findMany({
        where: { ...minhas, data: { gt: hoje, lte: addDays(hoje, 7) }, status: "AGENDADA" },
        select: sessaoResumoSelect,
        orderBy: [{ data: "asc" }, { horaInicio: "asc" }],
        take: 50,
      }),
      // Aulas dos últimos 30 dias cuja chamada ainda não foi concluída.
      prisma.sessaoOficina.findMany({
        where: { ...minhas, data: { lt: hoje, gte: addDays(hoje, -30) }, status: "AGENDADA" },
        select: sessaoResumoSelect,
        orderBy: [{ data: "desc" }, { horaInicio: "asc" }],
        take: 50,
      }),
    ])

    return { perfil: "PROFESSOR", hoje: toDateString(hoje), sessoesHoje, proximasSessoes, chamadasPendentes }
  }

  private async dashboardCoordenacao(actor: AuthUser) {
    const hoje = todayDateOnly()
    const mes = currentMonthRange()

    const [
      criancasAtivas,
      criancasSemTurma,
      turmasAtivas,
      oficinasAtivas,
      professoresAtivos,
      sessoesHoje,
      chamadasPendentes,
      sessoesSemProfessor,
      justificativasPendentes,
      alertasNutricionaisAbertos,
      relatosNovos,
      frequenciaMes,
    ] = await Promise.all([
      prisma.crianca.count({ where: { ativo: true } }),
      prisma.crianca.count({ where: { ativo: true, turmaId: null } }),
      prisma.turma.count({ where: { ativa: true } }),
      prisma.oficina.count({ where: { ativa: true } }),
      prisma.usuario.count({ where: { role: "PROFESSOR", ativo: true } }),
      prisma.sessaoOficina.count({ where: { data: hoje, status: { not: "CANCELADA" } } }),
      prisma.sessaoOficina.count({
        where: { data: { lt: hoje, gte: addDays(hoje, -30) }, status: "AGENDADA" },
      }),
      prisma.sessaoOficina.count({
        where: { data: { gte: hoje, lte: addDays(hoje, 30) }, status: "AGENDADA", professores: { none: {} } },
      }),
      prisma.justificativa.count({ where: { status: "PENDENTE" } }),
      prisma.alertaNutricional.count({ where: { resolvido: false } }),
      prisma.relatorioComportamento.count({ where: { status: "NOVO" } }),
      prisma.presenca.groupBy({
        by: ["status"],
        where: { sessao: { data: { gte: mes.de, lte: mes.ate }, status: { not: "CANCELADA" } } },
        _count: { _all: true },
      }),
    ])

    const contagem = (status: string): number => frequenciaMes.find((item) => item.status === status)?._count._all ?? 0
    const presentes = contagem("PRESENTE")
    const faltas = contagem("FALTOU")

    const base = {
      perfil: actor.role,
      hoje: toDateString(hoje),
      totais: { criancasAtivas, criancasSemTurma, turmasAtivas, oficinasAtivas, professoresAtivos },
      aulas: { sessoesHoje, chamadasPendentes, sessoesSemProfessorProximos30Dias: sessoesSemProfessor },
      pendencias: { justificativasPendentes, alertasNutricionaisAbertos, relatosComportamentoNovos: relatosNovos },
      frequenciaMes: {
        periodo: { de: toDateString(mes.de), ate: toDateString(mes.ate) },
        presentes,
        faltas,
        pendentes: contagem("PENDENTE"),
        taxaPresenca: taxa(presentes, faltas),
      },
    }

    if (actor.role !== "ADMIN") return base

    const [usuariosPorPerfil, usuariosInativos] = await Promise.all([
      prisma.usuario.groupBy({ by: ["role"], where: { ativo: true }, _count: { _all: true } }),
      prisma.usuario.count({ where: { ativo: false } }),
    ])

    return {
      ...base,
      usuarios: {
        ativosPorPerfil: usuariosPorPerfil.map((item) => ({ role: item.role, total: item._count._all })),
        inativos: usuariosInativos,
      },
    }
  }
}
