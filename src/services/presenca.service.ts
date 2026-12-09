import { Prisma, StatusPresenca } from "@prisma/client"
import { prisma } from "../lib/prisma"
import { AppError } from "../middlewares/error.middleware"
import { AuthUser } from "../middlewares/auth.middleware"
import { assertPodeOperarSessao } from "../lib/access"
import { todayDateOnly } from "../lib/datetime"
import { validateEnum, validateRequiredId } from "../lib/validators"
import { registrarAuditoria } from "../lib/auditoria"
import { periodoRankingFechado } from "../lib/fechamento-ranking"

const STATUS_PRESENCA = Object.values(StatusPresenca)
const MAX_ITENS_CHAMADA = 300

export interface RegistrarPresencasData {
  presencas?: unknown // [{ criancaId, status: "PRESENTE" | "FALTOU" | "PENDENTE", comportamento?: 1..5 | null }]
}

const MIN_ESTRELAS = 1
const MAX_ESTRELAS = 5

// undefined = não enviado (mantém o que estava); null = apaga; 1 a 5 = estrelas.
const parseComportamento = (value: unknown): number | null | undefined => {
  if (value === undefined || value === null) return value
  if (typeof value !== "number" || !Number.isInteger(value) || value < MIN_ESTRELAS || value > MAX_ESTRELAS) {
    throw new AppError(`O comportamento deve ser um número inteiro de ${MIN_ESTRELAS} a ${MAX_ESTRELAS} estrelas.`, 400)
  }
  return value
}

const presencaSelect = {
  id: true,
  status: true,
  comportamento: true,
  registradaEm: true,
  crianca: { select: { id: true, nome: true, dataNascimento: true } },
  registradaPor: { select: { id: true, nome: true } },
  justificativa: { select: { id: true, motivo: true, status: true, avaliadaEm: true } },
} satisfies Prisma.PresencaSelect

const getSessaoOrFail = async (id: string) => {
  const sessao = await prisma.sessaoOficina.findUnique({
    where: { id },
    select: {
      id: true,
      data: true,
      horaInicio: true,
      horaFim: true,
      status: true,
      oficinaId: true,
      turmaId: true,
      oficina: { select: { id: true, nome: true } },
      turma: { select: { id: true, nome: true } },
    },
  })
  if (!sessao) {
    throw new AppError("Sessão não encontrada.", 404)
  }
  return sessao
}

// REALIZADA = chamada completa: nenhuma presença pendente e todo presente com estrelas.
// Cancelada nunca muda sozinha.
const sincronizarStatusSessao = async (tx: Prisma.TransactionClient, sessaoId: string): Promise<void> => {
  const sessao = await tx.sessaoOficina.findUnique({ where: { id: sessaoId }, select: { status: true } })
  if (!sessao || sessao.status === "CANCELADA") return

  const total = await tx.presenca.count({ where: { sessaoId } })
  const pendentes = await tx.presenca.count({ where: { sessaoId, status: "PENDENTE" } })
  const semAvaliacao = await tx.presenca.count({ where: { sessaoId, status: "PRESENTE", comportamento: null } })
  const status = total > 0 && pendentes === 0 && semAvaliacao === 0 ? "REALIZADA" : "AGENDADA"

  if (status !== sessao.status) {
    await tx.sessaoOficina.update({ where: { id: sessaoId }, data: { status } })
  }
}

// Vale para todos os perfis: não há chamada de aula que ainda não aconteceu ("hoje" em Fortaleza).
const assertNaoFutura = (data: Date): void => {
  if (data.getTime() > todayDateOnly().getTime()) {
    throw new AppError("A chamada só pode ser feita a partir do dia da aula.", 400)
  }
}

export class PresencaService {
  // Monta (ou atualiza) a lista: crianças ativas da turma com matrícula ATIVA na oficina
  // desde antes da aula. Pode ser chamada de novo: só acrescenta/remove quem ainda está PENDENTE.
  public async abrirChamada(actor: AuthUser, sessaoId: string) {
    const sessao = await getSessaoOrFail(sessaoId)
    await assertPodeOperarSessao(actor, sessaoId)

    if (sessao.status === "CANCELADA") {
      throw new AppError("A sessão está cancelada.", 400)
    }
    assertNaoFutura(sessao.data)

    const elegiveis = await prisma.crianca.findMany({
      where: {
        ativo: true,
        turmaId: sessao.turmaId,
        matriculas: {
          some: { oficinaId: sessao.oficinaId, status: "ATIVA", inicioEm: { lte: sessao.data } },
        },
      },
      select: { id: true },
    })
    const ids = elegiveis.map((crianca) => crianca.id)

    await prisma.$transaction(async (tx) => {
      await tx.presenca.deleteMany({ where: { sessaoId, status: "PENDENTE", criancaId: { notIn: ids } } })
      if (ids.length > 0) {
        await tx.presenca.createMany({ data: ids.map((criancaId) => ({ criancaId, sessaoId })), skipDuplicates: true })
      }
      await sincronizarStatusSessao(tx, sessaoId)
      await registrarAuditoria(tx, {
        acao: "ABRIR_CHAMADA",
        entidade: "sessao",
        entidadeId: sessaoId,
        descricao: `Lista de chamada com ${ids.length} criança(s).`,
      })
    })

    return this.getPresencas(actor, sessaoId)
  }

  public async getPresencas(actor: AuthUser, sessaoId: string) {
    const sessao = await getSessaoOrFail(sessaoId)
    await assertPodeOperarSessao(actor, sessaoId)

    const presencas = await prisma.presenca.findMany({
      where: { sessaoId },
      select: presencaSelect,
      orderBy: { crianca: { nome: "asc" } },
    })

    const resumo = {
      total: presencas.length,
      presentes: presencas.filter((p) => p.status === "PRESENTE").length,
      faltas: presencas.filter((p) => p.status === "FALTOU").length,
      pendentes: presencas.filter((p) => p.status === "PENDENTE").length,
      // Presentes ainda sem estrelas: a chamada só fica concluída quando chega a 0.
      semAvaliacao: presencas.filter((p) => p.status === "PRESENTE" && p.comportamento === null).length,
    }

    return { sessao, resumo, presencas }
  }

  // Marca várias crianças de uma vez. Voltar para PENDENTE desfaz a marcação.
  public async registrarPresencas(actor: AuthUser, sessaoId: string, data: RegistrarPresencasData) {
    const sessao = await getSessaoOrFail(sessaoId)
    await assertPodeOperarSessao(actor, sessaoId)

    if (sessao.status === "CANCELADA") {
      throw new AppError("A sessão está cancelada.", 400)
    }
    assertNaoFutura(sessao.data)

    const lista = data?.presencas
    if (!Array.isArray(lista) || lista.length === 0) {
      throw new AppError("Informe a lista 'presencas' com criancaId e status.", 400)
    }
    if (lista.length > MAX_ITENS_CHAMADA) {
      throw new AppError(`A chamada aceita no máximo ${MAX_ITENS_CHAMADA} crianças por envio.`, 400)
    }

    // Se a mesma criança aparecer duas vezes, vale a última marcação.
    const enviados = new Map<string, { status: StatusPresenca; comportamento: number | null | undefined }>()
    for (const item of lista) {
      const status = validateEnum(item?.status, STATUS_PRESENCA, "status")
      const comportamento = parseComportamento(item?.comportamento)
      if (status !== "PRESENTE" && comportamento !== undefined && comportamento !== null) {
        throw new AppError("Só crianças presentes recebem estrelas de comportamento.", 400)
      }
      enviados.set(validateRequiredId(item?.criancaId, "criancaId"), { status, comportamento })
    }

    const criancaIds = Array.from(enviados.keys())
    const atuais = await prisma.presenca.findMany({
      where: { sessaoId, criancaId: { in: criancaIds } },
      select: { criancaId: true, status: true, comportamento: true },
    })
    const anteriores = new Map(atuais.map((p) => [p.criancaId, p]))
    if (atuais.length !== criancaIds.length) {
      throw new AppError(
        "Há crianças que não fazem parte da lista desta sessão. Abra a chamada para atualizar a lista.",
        400,
      )
    }

    // Estrelas finais: quem deixa de estar presente perde a avaliação; presente sem o campo
    // mantém a que já tinha (salvar a chamada pela metade não apaga nada).
    const porCrianca = new Map<string, { status: StatusPresenca; comportamento: number | null }>()
    for (const [criancaId, { status, comportamento }] of enviados) {
      const anterior = anteriores.get(criancaId)
      let estrelas: number | null = null
      if (status === "PRESENTE") {
        if (comportamento !== undefined) estrelas = comportamento
        else if (anterior?.status === "PRESENTE") estrelas = anterior.comportamento
      }
      porCrianca.set(criancaId, { status, comportamento: estrelas })
    }

    // Período com ranking já fechado não aceita correção de estrelas: reabra o fechamento antes.
    const mudaEstrela = [...porCrianca].some(
      ([criancaId, { comportamento }]) => (anteriores.get(criancaId)?.comportamento ?? null) !== comportamento,
    )
    if (mudaEstrela && (await periodoRankingFechado(prisma, sessao.data))) {
      throw new AppError("O ranking deste período está fechado. Reabra o fechamento para corrigir as estrelas.", 409)
    }

    await prisma.$transaction(
      async (tx) => {
        for (const [criancaId, { status, comportamento }] of porCrianca) {
          await tx.presenca.update({
            where: { criancaId_sessaoId: { criancaId, sessaoId } },
            data: {
              status,
              comportamento,
              registradaPorId: status === "PENDENTE" ? null : actor.id,
              registradaEm: status === "PENDENTE" ? null : new Date(),
            },
          })
        }

        // Justificativa só faz sentido para falta.
        const naoFaltaram = criancaIds.filter((id) => porCrianca.get(id)?.status !== "FALTOU")
        if (naoFaltaram.length > 0) {
          await tx.justificativa.deleteMany({
            where: { presenca: { sessaoId, criancaId: { in: naoFaltaram } } },
          })
        }

        await sincronizarStatusSessao(tx, sessaoId)

        const contagem = { PRESENTE: 0, FALTOU: 0, PENDENTE: 0 }
        for (const { status } of porCrianca.values()) contagem[status] += 1
        await registrarAuditoria(tx, {
          acao: "REGISTRAR_PRESENCA",
          entidade: "sessao",
          entidadeId: sessaoId,
          descricao:
            `${porCrianca.size} marcação(ões): ${contagem.PRESENTE} presente(s), ${contagem.FALTOU} falta(s), ` +
            `${contagem.PENDENTE} desfeita(s).`,
          // Por criança: o status e, quando mudam, as estrelas (chave "<criancaId>.comportamento").
          alteracoes: Object.fromEntries(
            Array.from(porCrianca).flatMap(([criancaId, { status, comportamento }]) => {
              const anterior = anteriores.get(criancaId)
              const entradas: [string, { de: string | number | null; para: string | number | null }][] = [
                [criancaId, { de: anterior?.status ?? null, para: status }],
              ]
              if ((anterior?.comportamento ?? null) !== comportamento) {
                entradas.push([
                  `${criancaId}.comportamento`,
                  { de: anterior?.comportamento ?? null, para: comportamento },
                ])
              }
              return entradas
            }),
          ),
        })
      },
      { timeout: 30000 },
    )

    return this.getPresencas(actor, sessaoId)
  }
}
