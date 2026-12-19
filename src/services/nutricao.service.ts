import { Prisma } from "@prisma/client"
import { prisma } from "../lib/prisma"
import { AppError } from "../middlewares/error.middleware"
import { AuthUser } from "../middlewares/auth.middleware"
import { parseDateQuery, toDateString, todayDateOnly } from "../lib/datetime"
import { buildPage, parsePagination } from "../lib/pagination"
import {
  parseBooleanQuery,
  parseStringQuery,
  validateDateOnly,
  validateEnum,
  validateNumber,
  validateRequiredId,
  validateText,
} from "../lib/validators"
import { comAuditoria, nomeDaCrianca, registrarAuditoria } from "../lib/auditoria"

export interface CreateRegistroNutricionalData {
  criancaId: string
  data?: string // padrão: hoje
  pesoKg: number
  alturaM: number
}

export interface CreateAlertaData {
  criancaId: string
  descricao: string
}

export interface RegistroNutricionalListQuery {
  criancaId?: unknown
  de?: unknown
  ate?: unknown
  ordem?: unknown
  page?: unknown
  limit?: unknown
}

export interface AlertaListQuery {
  criancaId?: unknown
  resolvido?: unknown
  page?: unknown
  limit?: unknown
}

const ORDENS = ["asc", "desc"] as const

// IMC (peso / altura²) com uma casa decimal, como aparece nas telas. É esse valor que se compara
// para o alerta automático: queda que não aparece na tela não abre alerta.
export const calcularImc = (pesoKg: number, alturaM: number): number | null =>
  alturaM > 0 ? Math.round((pesoKg / (alturaM * alturaM)) * 10) / 10 : null

const numero = (valor: number, casas: number) =>
  valor.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas })
const dataBr = (data: Date) => toDateString(data).split("-").reverse().join("/")

const registroSelect = {
  id: true,
  data: true,
  pesoKg: true,
  alturaM: true,
  createdAt: true,
  crianca: { select: { id: true, nome: true } },
  registradoPor: { select: { id: true, nome: true } },
} satisfies Prisma.RegistroNutricionalSelect

const alertaSelect = {
  id: true,
  descricao: true,
  resolvido: true,
  resolvidoEm: true,
  createdAt: true,
  crianca: { select: { id: true, nome: true } },
  resolvidoPor: { select: { id: true, nome: true } },
} satisfies Prisma.AlertaNutricionalSelect

type RegistroComMedidas = { pesoKg: Prisma.Decimal; alturaM: Prisma.Decimal }

// Decimal vira number e o IMC (peso / altura²) é calculado na resposta.
export const formatRegistroNutricional = <T extends RegistroComMedidas>(registro: T) => {
  const pesoKg = Number(registro.pesoKg)
  const alturaM = Number(registro.alturaM)
  return {
    ...registro,
    pesoKg,
    alturaM,
    imc: calcularImc(pesoKg, alturaM),
  }
}

const assertCriancaAtiva = async (id: string): Promise<{ nome: string }> => {
  const crianca = await prisma.crianca.findUnique({ where: { id } })
  if (!crianca) throw new AppError("Criança não encontrada.", 404)
  if (!crianca.ativo) throw new AppError("A criança está desativada.", 400)
  return crianca
}

export class NutricaoService {
  public async getRegistros(query: RegistroNutricionalListQuery = {}) {
    const { page, limit, skip, take } = parsePagination(query)
    const criancaId = parseStringQuery(query.criancaId, "criancaId", 36)
    const de = parseDateQuery(query.de, "de")
    const ate = parseDateQuery(query.ate, "ate")
    const ordemTexto = parseStringQuery(query.ordem, "ordem")
    const ordem = ordemTexto ? validateEnum(ordemTexto, ORDENS, "ordem") : "desc"

    const where: Prisma.RegistroNutricionalWhereInput = {}
    if (criancaId) where.criancaId = criancaId
    if (de || ate) where.data = { ...(de ? { gte: de } : {}), ...(ate ? { lte: ate } : {}) }

    const [data, total] = await Promise.all([
      prisma.registroNutricional.findMany({
        where,
        select: registroSelect,
        orderBy: [{ data: ordem }, { createdAt: ordem }],
        skip,
        take,
      }),
      prisma.registroNutricional.count({ where }),
    ])

    return buildPage(data.map(formatRegistroNutricional), total, page, limit)
  }

  public async createRegistro(actor: AuthUser, data: CreateRegistroNutricionalData) {
    const criancaId = validateRequiredId(data?.criancaId, "criancaId")
    const dia = data?.data === undefined ? todayDateOnly() : validateDateOnly(data.data, "A data")
    const pesoKg = validateNumber(data?.pesoKg, "O peso (kg)", 2, 200, 2)
    const alturaM = validateNumber(data?.alturaM, "A altura (m)", 0.4, 2.5, 2)

    if (dia.getTime() > todayDateOnly().getTime()) {
      throw new AppError("A data da medição não pode ser no futuro.", 400)
    }
    const crianca = await assertCriancaAtiva(criancaId)

    const { registro, alerta } = await prisma.$transaction(async (tx) => {
      const criado = await tx.registroNutricional.create({
        data: { criancaId, data: dia, pesoKg, alturaM, registradoPorId: actor.id },
        select: registroSelect,
      })
      await registrarAuditoria(tx, {
        acao: "CRIAR",
        entidade: "registro_nutricional",
        entidadeId: criado.id,
        descricao: `Medição de peso e altura de ${crianca.nome} em ${dataBr(dia)}.`,
      })

      // Compara o IMC com o da medição anterior (pela data): qualquer queda abre um alerta.
      const anterior = await tx.registroNutricional.findFirst({
        where: { criancaId, id: { not: criado.id }, data: { lte: dia } },
        orderBy: [{ data: "desc" }, { createdAt: "desc" }],
        select: { data: true, pesoKg: true, alturaM: true },
      })
      if (!anterior) return { registro: criado, alerta: null }

      const pesoAnterior = Number(anterior.pesoKg)
      const alturaAnterior = Number(anterior.alturaM)
      const imcAnterior = calcularImc(pesoAnterior, alturaAnterior)
      const imcAtual = calcularImc(pesoKg, alturaM)
      if (imcAnterior === null || imcAtual === null || imcAtual >= imcAnterior) {
        return { registro: criado, alerta: null }
      }
      const queda = Math.round(((imcAnterior - imcAtual) / imcAnterior) * 1000) / 10

      // Peso e altura vão junto: o IMC também cai quando a criança cresce sem ganhar peso.
      const novoAlerta = await tx.alertaNutricional.create({
        data: {
          criancaId,
          descricao:
            `Queda do IMC: ${numero(imcAnterior, 1)} em ${dataBr(anterior.data)} e ` +
            `${numero(imcAtual, 1)} em ${dataBr(dia)} (${queda.toLocaleString("pt-BR")}% a menos). ` +
            `Peso de ${numero(pesoAnterior, 2)} kg para ${numero(pesoKg, 2)} kg e altura de ` +
            `${numero(alturaAnterior, 2)} m para ${numero(alturaM, 2)} m. Alerta aberto automaticamente pelo sistema.`,
        },
        select: alertaSelect,
      })
      await registrarAuditoria(tx, {
        acao: "CRIAR",
        entidade: "alerta_nutricional",
        entidadeId: novoAlerta.id,
        descricao: `Alerta automático: o IMC de ${crianca.nome} caiu de ${numero(imcAnterior, 1)} para ${numero(imcAtual, 1)}.`,
      })
      return { registro: criado, alerta: novoAlerta }
    })

    return { registro: formatRegistroNutricional(registro), alerta }
  }

  // Remoção real: serve para corrigir um lançamento errado.
  public async deleteRegistro(id: string) {
    const existe = await prisma.registroNutricional.findUnique({ where: { id } })
    if (!existe) {
      throw new AppError("Registro nutricional não encontrado.", 404)
    }
    const nomeAluno = await nomeDaCrianca(existe.criancaId)
    await comAuditoria(
      (tx) => tx.registroNutricional.delete({ where: { id } }),
      () => ({
        acao: "EXCLUIR",
        entidade: "registro_nutricional",
        entidadeId: id,
        descricao: `Medição de ${nomeAluno} de ${dataBr(existe.data)} removida.`,
      }),
    )
    return { message: "Registro nutricional removido com sucesso." }
  }

  public async getAlertas(query: AlertaListQuery = {}) {
    const { page, limit, skip, take } = parsePagination(query)
    const criancaId = parseStringQuery(query.criancaId, "criancaId", 36)
    const resolvido = parseBooleanQuery(query.resolvido, "resolvido")

    const where: Prisma.AlertaNutricionalWhereInput = {}
    if (criancaId) where.criancaId = criancaId
    if (resolvido !== undefined) where.resolvido = resolvido

    const [data, total] = await Promise.all([
      prisma.alertaNutricional.findMany({
        where,
        select: alertaSelect,
        orderBy: [{ resolvido: "asc" }, { createdAt: "desc" }],
        skip,
        take,
      }),
      prisma.alertaNutricional.count({ where }),
    ])

    return buildPage(data, total, page, limit)
  }

  public async createAlerta(data: CreateAlertaData) {
    const criancaId = validateRequiredId(data?.criancaId, "criancaId")
    const descricao = validateText(data?.descricao, "A descrição do alerta", 3, 1000)
    const crianca = await assertCriancaAtiva(criancaId)

    return comAuditoria(
      (tx) => tx.alertaNutricional.create({ data: { criancaId, descricao }, select: alertaSelect }),
      (alerta) => ({
        acao: "CRIAR",
        entidade: "alerta_nutricional",
        entidadeId: alerta.id,
        descricao: `Alerta nutricional de ${crianca.nome}.`,
      }),
    )
  }

  public async resolverAlerta(actor: AuthUser, id: string) {
    const alerta = await prisma.alertaNutricional.findUnique({ where: { id } })
    if (!alerta) {
      throw new AppError("Alerta não encontrado.", 404)
    }
    if (alerta.resolvido) {
      throw new AppError("O alerta já foi resolvido.", 400)
    }

    return comAuditoria(
      (tx) =>
        tx.alertaNutricional.update({
          where: { id },
          data: { resolvido: true, resolvidoEm: new Date(), resolvidoPorId: actor.id },
          select: alertaSelect,
        }),
      () => ({
        acao: "EDITAR",
        entidade: "alerta_nutricional",
        entidadeId: id,
        alteracoes: { resolvido: { de: false, para: true } },
      }),
    )
  }
}
