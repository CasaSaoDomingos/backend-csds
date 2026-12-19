import { Prisma, StatusRelatorioComportamento } from "@prisma/client"
import { prisma } from "../lib/prisma"
import { AppError } from "../middlewares/error.middleware"
import { AuthUser } from "../middlewares/auth.middleware"
import { assertPodeOperarSessao, isCoordenacao } from "../lib/access"
import { parseDateQuery, todayDateOnly } from "../lib/datetime"
import { buildPage, parsePagination } from "../lib/pagination"
import { parseStringQuery, validateEnum, validateRequiredId, validateText } from "../lib/validators"
import { comAuditoria, nomeDaCrianca, rotuloDaAula, selectRotuloDaAula } from "../lib/auditoria"

const STATUS_RELATO = Object.values(StatusRelatorioComportamento)

// Tipo do registro automático no histórico da criança quando a coordenação fala com a família.
export const TIPO_HISTORICO_CONTATO = "Acompanhamento social"

export interface CreateRelatoData {
  criancaId?: unknown
  sessaoId?: unknown
  texto?: unknown
}

export interface ContatoRelatoData {
  observacao?: unknown
}

export interface RelatoListQuery {
  status?: unknown
  criancaId?: unknown
  professorId?: unknown
  sessaoId?: unknown
  de?: unknown
  ate?: unknown
  page?: unknown
  limit?: unknown
}

const relatoSelect = {
  id: true,
  texto: true,
  status: true,
  observacaoCoordenacao: true,
  lidoEm: true,
  contatoEm: true,
  createdAt: true,
  crianca: { select: { id: true, nome: true } },
  professor: { select: { id: true, nome: true } },
  lidoPor: { select: { id: true, nome: true } },
  contatoPor: { select: { id: true, nome: true } },
  sessao: {
    select: {
      id: true,
      data: true,
      oficina: { select: { id: true, nome: true } },
      turma: { select: { id: true, nome: true } },
    },
  },
} satisfies Prisma.RelatorioComportamentoSelect

type Relato = Prisma.RelatorioComportamentoGetPayload<{ select: typeof relatoSelect }>

// O professor não vê o que a coordenação anotou sobre o contato com a família.
const paraPerfil = (actor: AuthUser, relato: Relato) => {
  if (isCoordenacao(actor.role)) return relato
  const { observacaoCoordenacao: _oculta, ...resto } = relato
  return resto
}

// Relatos de comportamento: o professor escreve durante a aula, a coordenação lê,
// fala com a família e registra o contato. O texto nunca muda (trigger no banco).
export class RelatorioComportamentoService {
  public async listar(actor: AuthUser, query: RelatoListQuery = {}) {
    const { page, limit, skip, take } = parsePagination(query)
    const status = parseStringQuery(query.status, "status")
    const criancaId = parseStringQuery(query.criancaId, "criancaId", 36)
    const professorId = parseStringQuery(query.professorId, "professorId", 36)
    const sessaoId = parseStringQuery(query.sessaoId, "sessaoId", 36)
    const de = parseDateQuery(query.de, "de")
    const ate = parseDateQuery(query.ate, "ate")
    if (de && ate && ate.getTime() < de.getTime()) {
      throw new AppError("A data final não pode ser anterior à data inicial.", 400)
    }

    const where: Prisma.RelatorioComportamentoWhereInput = {}
    if (status) where.status = validateEnum(status, STATUS_RELATO, "status")
    if (criancaId) where.criancaId = criancaId
    if (sessaoId) where.sessaoId = sessaoId
    // Período pela data da aula.
    if (de || ate) where.sessao = { data: { ...(de ? { gte: de } : {}), ...(ate ? { lte: ate } : {}) } }

    // Professor só vê os próprios relatos.
    if (!isCoordenacao(actor.role)) where.professorId = actor.id
    else if (professorId) where.professorId = professorId

    const [data, total] = await Promise.all([
      prisma.relatorioComportamento.findMany({
        where,
        select: relatoSelect,
        orderBy: { createdAt: "desc" },
        skip,
        take,
      }),
      prisma.relatorioComportamento.count({ where }),
    ])
    return buildPage(
      data.map((relato) => paraPerfil(actor, relato)),
      total,
      page,
      limit,
    )
  }

  // Detalhe. A coordenação recebe também os telefones do responsável principal e dos
  // contatos de emergência, para ligar ou mandar mensagem à família.
  public async detalhar(actor: AuthUser, id: string) {
    const relato = await this.buscar(actor, id)
    if (!isCoordenacao(actor.role)) return paraPerfil(actor, relato)

    const vinculos = await prisma.criancaResponsavel.findMany({
      where: { criancaId: relato.crianca.id, OR: [{ principal: true }, { contatoEmergencia: true }] },
      select: {
        parentesco: true,
        principal: true,
        contatoEmergencia: true,
        responsavel: { select: { id: true, nome: true, celular: true } },
      },
      orderBy: [{ principal: "desc" }, { createdAt: "asc" }],
    })

    return {
      ...relato,
      contatosResponsaveis: vinculos.map((vinculo) => ({
        ...vinculo.responsavel,
        parentesco: vinculo.parentesco,
        principal: vinculo.principal,
        contatoEmergencia: vinculo.contatoEmergencia,
      })),
    }
  }

  public async criar(actor: AuthUser, data: CreateRelatoData) {
    const criancaId = validateRequiredId(data?.criancaId, "criancaId")
    const sessaoId = validateRequiredId(data?.sessaoId, "sessaoId")
    const texto = validateText(data?.texto, "O texto do relato", 10, 2000)

    const sessao = await prisma.sessaoOficina.findUnique({
      where: { id: sessaoId },
      select: { status: true, ...selectRotuloDaAula },
    })
    if (!sessao) throw new AppError("Sessão não encontrada.", 404)
    await assertPodeOperarSessao(actor, sessaoId)
    if (sessao.status === "CANCELADA") throw new AppError("A sessão está cancelada.", 400)

    const naLista = await prisma.presenca.findUnique({
      where: { criancaId_sessaoId: { criancaId, sessaoId } },
      select: { id: true },
    })
    if (!naLista) {
      throw new AppError("A criança não está na lista desta sessão. Abra a chamada primeiro.", 400)
    }

    const nomeAluno = await nomeDaCrianca(criancaId)
    // Autor, status e datas são definidos pelo sistema, nunca pelo corpo da requisição.
    const relato = await comAuditoria(
      (tx) =>
        tx.relatorioComportamento.create({
          data: { criancaId, sessaoId, texto, professorId: actor.id },
          select: relatoSelect,
        }),
      (criado) => ({
        acao: "CRIAR",
        entidade: "relatorio_comportamento",
        entidadeId: criado.id,
        descricao: `Relato de comportamento de ${nomeAluno} (${rotuloDaAula(sessao)}).`,
      }),
    )
    return paraPerfil(actor, relato)
  }

  // Marca como lido. Abrir o detalhe (GET) não muda nada: o frontend chama esta rota.
  // Repetir a leitura, ou ler um relato que já teve contato, não altera o registro.
  public async registrarLeitura(actor: AuthUser, id: string) {
    const atual = await this.buscar(actor, id)
    if (atual.status !== "NOVO") return atual

    return comAuditoria(
      (tx) =>
        tx.relatorioComportamento.update({
          where: { id },
          data: { status: "LIDO", lidoPorId: actor.id, lidoEm: new Date() },
          select: relatoSelect,
        }),
      () => ({
        acao: "REGISTRAR_LEITURA",
        entidade: "relatorio_comportamento",
        entidadeId: id,
        alteracoes: { status: { de: "NOVO", para: "LIDO" } },
      }),
    )
  }

  // Registra o contato com a família e, na mesma transação, cria o item no histórico da criança.
  public async registrarContato(actor: AuthUser, id: string, data: ContatoRelatoData) {
    const atual = await this.buscar(actor, id)
    const observacao = validateText(data?.observacao, "A observação do contato", 5, 2000)
    if (atual.status === "CONTATO_REALIZADO") {
      throw new AppError("O contato deste relato já foi registrado.", 409)
    }

    const agora = new Date()
    const leitura = atual.lidoEm ? {} : { lidoPorId: actor.id, lidoEm: agora }

    return comAuditoria(
      async (tx) => {
        const relato = await tx.relatorioComportamento.update({
          where: { id },
          data: {
            status: "CONTATO_REALIZADO",
            observacaoCoordenacao: observacao,
            contatoPorId: actor.id,
            contatoEm: agora,
            ...leitura,
          },
          select: relatoSelect,
        })
        const historico = await tx.historicoAluno.create({
          data: {
            criancaId: atual.crianca.id,
            tipo: TIPO_HISTORICO_CONTATO,
            descricao: `Contato com a família sobre o relato de comportamento de ${toDataBr(atual.sessao.data)} (${atual.sessao.oficina.nome}): ${observacao}`,
            dataEvento: todayDateOnly(),
            automatico: true,
            registradoPorId: actor.id,
          },
          select: { id: true },
        })
        return { relato, historicoId: historico.id }
      },
      ({ historicoId }) => [
        {
          acao: "REGISTRAR_CONTATO",
          entidade: "relatorio_comportamento",
          entidadeId: id,
          alteracoes: { status: { de: atual.status, para: "CONTATO_REALIZADO" } },
        },
        {
          acao: "CRIAR",
          entidade: "historico",
          entidadeId: historicoId,
          descricao: `Registro automático "${TIPO_HISTORICO_CONTATO}" no histórico de ${atual.crianca.nome}.`,
        },
      ],
    ).then(({ relato }) => relato)
  }

  // 404 se não existe; 403 se o professor não é o autor.
  private async buscar(actor: AuthUser, id: string): Promise<Relato> {
    const relato = await prisma.relatorioComportamento.findUnique({
      where: { id },
      select: { ...relatoSelect, professorId: true },
    })
    if (!relato) throw new AppError("Relato não encontrado.", 404)
    if (!isCoordenacao(actor.role) && relato.professorId !== actor.id) {
      throw new AppError("Você só pode acessar os próprios relatos.", 403)
    }
    const { professorId: _autor, ...resto } = relato
    return resto
  }
}

const toDataBr = (data: Date): string => data.toISOString().slice(0, 10).split("-").reverse().join("/")
