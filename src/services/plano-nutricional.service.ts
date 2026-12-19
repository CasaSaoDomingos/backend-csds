import { Prisma, SituacaoMetaNutricional, TipoMetaNutricional } from "@prisma/client"
import { prisma } from "../lib/prisma"
import { AppError } from "../middlewares/error.middleware"
import { AuthUser } from "../middlewares/auth.middleware"
import { todayDateOnly } from "../lib/datetime"
import { alteracoesEntre, comAuditoria, SITUACAO_META_LEGIVEL } from "../lib/auditoria"
import {
  parseBooleanQuery,
  parseStringQuery,
  validateDateOnly,
  validateEnum,
  validateNumber,
  validateOptionalText,
  validateRequiredId,
  validateText,
} from "../lib/validators"

const TIPOS = Object.values(TipoMetaNutricional)
const SITUACOES = Object.values(SituacaoMetaNutricional)
const SITUACOES_FINAIS = SITUACOES.filter((s) => s !== "EM_ANDAMENTO")
// Faixas aceitas para o valor-alvo de cada tipo de meta.
const FAIXA_ALVO: Record<TipoMetaNutricional, [number, number, string]> = {
  PESO: [2, 200, "O peso-alvo (kg)"],
  IMC: [8, 60, "O IMC-alvo"],
}

const autor = { select: { id: true, nome: true } }

const planoSelect = {
  id: true,
  orientacoes: true,
  restricoes: true,
  vigenteDe: true,
  vigenteAte: true,
  ativo: true,
  encerradoEm: true,
  createdAt: true,
  updatedAt: true,
  crianca: { select: { id: true, nome: true } },
  criadoPor: autor,
  encerradoPor: autor,
} satisfies Prisma.PlanoAlimentarSelect

const metaSelect = {
  id: true,
  tipo: true,
  valorInicial: true,
  valorAlvo: true,
  prazo: true,
  situacao: true,
  observacao: true,
  encerradaEm: true,
  createdAt: true,
  updatedAt: true,
  criancaId: true,
  crianca: { select: { id: true, nome: true } },
  criadoPor: autor,
  encerradaPor: autor,
} satisfies Prisma.MetaNutricionalSelect

type Meta = Prisma.MetaNutricionalGetPayload<{ select: typeof metaSelect }>
type Medicao = { data: Date; pesoKg: Prisma.Decimal; alturaM: Prisma.Decimal }

const imcDe = (m: Medicao): number => {
  const altura = Number(m.alturaM)
  return Math.round((Number(m.pesoKg) / (altura * altura)) * 10) / 10
}
const valorDe = (tipo: TipoMetaNutricional, m: Medicao): number => (tipo === "PESO" ? Number(m.pesoKg) : imcDe(m))

// Progresso: quanto do caminho entre o valor inicial e o alvo já foi percorrido (0 a 100).
// `alvoAlcancado` diz se a última medição já chegou ao alvo, na direção certa.
const formatarMeta = (meta: Meta, ultima: Medicao | undefined) => {
  const { criancaId: _criancaId, ...resto } = meta
  const inicial = meta.valorInicial === null ? null : Number(meta.valorInicial)
  const alvo = Number(meta.valorAlvo)
  const atual = ultima ? valorDe(meta.tipo, ultima) : null

  let progresso: number | null = null
  let alvoAlcancado = false
  if (atual !== null && inicial !== null) {
    const subir = alvo >= inicial
    alvoAlcancado = subir ? atual >= alvo : atual <= alvo
    progresso =
      alvo === inicial ? 100 : Math.round(Math.min(Math.max(((atual - inicial) / (alvo - inicial)) * 100, 0), 100))
  }
  return {
    ...resto,
    valorInicial: inicial,
    valorAlvo: alvo,
    valorAtual: atual,
    medidoEm: ultima?.data ?? null,
    progresso,
    alvoAlcancado,
    prazoVencido: meta.situacao === "EM_ANDAMENTO" && meta.prazo.getTime() < todayDateOnly().getTime(),
  }
}

const ultimaMedicao = (criancaId: string) =>
  prisma.registroNutricional.findFirst({
    where: { criancaId },
    select: { data: true, pesoKg: true, alturaM: true },
    orderBy: [{ data: "desc" }, { createdAt: "desc" }],
  })

const assertCriancaAtiva = async (id: string) => {
  const crianca = await prisma.crianca.findUnique({ where: { id }, select: { id: true, nome: true, ativo: true } })
  if (!crianca) throw new AppError("Criança não encontrada.", 404)
  if (!crianca.ativo) throw new AppError("A criança está desativada.", 400)
  return crianca
}

const validarVigencia = (de: Date, ate: Date | null) => {
  if (ate && ate.getTime() < de.getTime()) {
    throw new AppError("O fim da vigência não pode ser antes do início.", 400)
  }
}

export class PlanoNutricionalService {
  // ---- Planos alimentares ----

  public async listarPlanos(query: { criancaId?: unknown; ativo?: unknown }) {
    const criancaId = parseStringQuery(query.criancaId, "criancaId", 36)
    const ativo = parseBooleanQuery(query.ativo, "ativo")
    const planos = await prisma.planoAlimentar.findMany({
      where: { ...(criancaId ? { criancaId } : {}), ...(ativo === undefined ? {} : { ativo }) },
      select: planoSelect,
      orderBy: [{ ativo: "desc" }, { vigenteDe: "desc" }, { createdAt: "desc" }],
      take: 200,
    })
    return planos
  }

  // Criar um plano encerra, na mesma transação, o plano ativo anterior da criança.
  public async criarPlano(actor: AuthUser, data: Record<string, unknown>) {
    const criancaId = validateRequiredId(data?.criancaId, "criancaId")
    const orientacoes = validateText(data?.orientacoes, "As orientações", 10, 5000)
    const restricoes = validateOptionalText(data?.restricoes, "As restrições", 2000)
    const vigenteDe =
      data?.vigenteDe === undefined ? todayDateOnly() : validateDateOnly(data.vigenteDe, "O início da vigência")
    const vigenteAte =
      data?.vigenteAte === undefined || data.vigenteAte === null || data.vigenteAte === ""
        ? null
        : validateDateOnly(data.vigenteAte, "O fim da vigência")
    validarVigencia(vigenteDe, vigenteAte)
    const crianca = await assertCriancaAtiva(criancaId)

    const plano = await comAuditoria(
      async (tx) => {
        const anterior = await tx.planoAlimentar.findFirst({ where: { criancaId, ativo: true }, select: { id: true } })
        if (anterior) {
          await tx.planoAlimentar.update({
            where: { id: anterior.id },
            data: { ativo: false, encerradoEm: new Date(), encerradoPorId: actor.id },
          })
        }
        const criado = await tx.planoAlimentar.create({
          data: { criancaId, orientacoes, restricoes, vigenteDe, vigenteAte, criadoPorId: actor.id },
          select: planoSelect,
        })
        return { criado, anteriorId: anterior?.id ?? null }
      },
      ({ criado, anteriorId }) => [
        ...(anteriorId
          ? [
              {
                acao: "ENCERRAR" as const,
                entidade: "plano_alimentar" as const,
                entidadeId: anteriorId,
                descricao: `Plano alimentar de ${crianca.nome} encerrado por um plano novo.`,
              },
            ]
          : []),
        {
          acao: "CRIAR" as const,
          entidade: "plano_alimentar" as const,
          entidadeId: criado.id,
          descricao: `Plano alimentar de ${crianca.nome} criado.`,
        },
      ],
    )
    return plano.criado
  }

  // Só o plano ativo pode ser editado: o histórico não muda.
  public async atualizarPlano(id: string, data: Record<string, unknown>) {
    const plano = await prisma.planoAlimentar.findUnique({
      where: { id },
      include: { crianca: { select: { nome: true } } },
    })
    if (!plano) throw new AppError("Plano alimentar não encontrado.", 404)
    if (!plano.ativo) throw new AppError("Este plano já foi encerrado e não pode ser editado.", 409)

    const payload: Prisma.PlanoAlimentarUpdateInput = {}
    if (data?.orientacoes !== undefined)
      payload.orientacoes = validateText(data.orientacoes, "As orientações", 10, 5000)
    if (data?.restricoes !== undefined)
      payload.restricoes = validateOptionalText(data.restricoes, "As restrições", 2000)
    if (data?.vigenteDe !== undefined) payload.vigenteDe = validateDateOnly(data.vigenteDe, "O início da vigência")
    if (data?.vigenteAte !== undefined) {
      payload.vigenteAte =
        data.vigenteAte === null || data.vigenteAte === ""
          ? null
          : validateDateOnly(data.vigenteAte, "O fim da vigência")
    }
    validarVigencia(
      (payload.vigenteDe as Date | undefined) ?? plano.vigenteDe,
      payload.vigenteAte === undefined ? plano.vigenteAte : (payload.vigenteAte as Date | null),
    )

    const atualizado = await comAuditoria(
      (tx) => tx.planoAlimentar.update({ where: { id }, data: payload, select: planoSelect }),
      () => ({
        acao: "EDITAR",
        entidade: "plano_alimentar",
        entidadeId: id,
        descricao: `Plano alimentar de ${plano.crianca.nome} editado.`,
        alteracoes: alteracoesEntre(plano, payload),
      }),
    )
    return atualizado
  }

  public async encerrarPlano(actor: AuthUser, id: string) {
    const plano = await prisma.planoAlimentar.findUnique({
      where: { id },
      include: { crianca: { select: { nome: true } } },
    })
    if (!plano) throw new AppError("Plano alimentar não encontrado.", 404)
    if (!plano.ativo) throw new AppError("Este plano já foi encerrado.", 409)

    const encerrado = await comAuditoria(
      (tx) =>
        tx.planoAlimentar.update({
          where: { id },
          data: { ativo: false, encerradoEm: new Date(), encerradoPorId: actor.id },
          select: planoSelect,
        }),
      () => ({
        acao: "ENCERRAR",
        entidade: "plano_alimentar",
        entidadeId: id,
        descricao: `Plano alimentar de ${plano.crianca.nome} encerrado.`,
      }),
    )
    return encerrado
  }

  // ---- Metas ----

  public async listarMetas(query: { criancaId?: unknown; situacao?: unknown }) {
    const criancaId = parseStringQuery(query.criancaId, "criancaId", 36)
    const situacao = parseStringQuery(query.situacao, "situacao")
    const metas = await prisma.metaNutricional.findMany({
      where: {
        ...(criancaId ? { criancaId } : {}),
        ...(situacao ? { situacao: validateEnum(situacao, SITUACOES, "situacao") } : {}),
      },
      select: metaSelect,
      orderBy: [{ situacao: "asc" }, { prazo: "asc" }],
      take: 200,
    })

    // Uma consulta para as últimas medições de todas as crianças da lista (sem N+1).
    const ids = [...new Set(metas.map((m) => m.criancaId))]
    const medicoes = ids.length
      ? await prisma.registroNutricional.findMany({
          where: { criancaId: { in: ids } },
          select: { criancaId: true, data: true, pesoKg: true, alturaM: true },
          orderBy: [{ data: "desc" }, { createdAt: "desc" }],
          distinct: ["criancaId"],
        })
      : []
    const porCrianca = new Map(medicoes.map((m) => [m.criancaId, m]))
    return metas.map((meta) => formatarMeta(meta, porCrianca.get(meta.criancaId)))
  }

  public async criarMeta(actor: AuthUser, data: Record<string, unknown>) {
    const criancaId = validateRequiredId(data?.criancaId, "criancaId")
    const tipo = validateEnum(data?.tipo, TIPOS, "tipo")
    const [min, max, rotulo] = FAIXA_ALVO[tipo]
    const valorAlvo = validateNumber(data?.valorAlvo, rotulo, min, max, tipo === "PESO" ? 2 : 1)
    const prazo = validateDateOnly(data?.prazo, "O prazo")
    if (prazo.getTime() < todayDateOnly().getTime()) throw new AppError("O prazo não pode estar no passado.", 400)
    const observacao = validateOptionalText(data?.observacao, "A observação", 2000)
    const crianca = await assertCriancaAtiva(criancaId)

    const ultima = await ultimaMedicao(criancaId)
    const valorInicial = ultima ? valorDe(tipo, ultima) : null

    const meta = await comAuditoria(
      (tx) =>
        tx.metaNutricional.create({
          data: { criancaId, tipo, valorInicial, valorAlvo, prazo, observacao, criadoPorId: actor.id },
          select: metaSelect,
        }),
      (criada) => ({
        acao: "CRIAR",
        entidade: "meta_nutricional",
        entidadeId: criada.id,
        descricao: `Meta de ${tipo === "PESO" ? "peso" : "IMC"} de ${crianca.nome} criada.`,
      }),
    )
    return formatarMeta(meta, ultima ?? undefined)
  }

  // Só metas em andamento podem ser editadas. O tipo e o valor inicial não mudam.
  public async atualizarMeta(id: string, data: Record<string, unknown>) {
    const meta = await prisma.metaNutricional.findUnique({
      where: { id },
      include: { crianca: { select: { nome: true } } },
    })
    if (!meta) throw new AppError("Meta não encontrada.", 404)
    if (meta.situacao !== "EM_ANDAMENTO") throw new AppError("Esta meta já foi encerrada e não pode ser editada.", 409)

    const payload: Prisma.MetaNutricionalUpdateInput = {}
    if (data?.valorAlvo !== undefined) {
      const [min, max, rotulo] = FAIXA_ALVO[meta.tipo]
      payload.valorAlvo = validateNumber(data.valorAlvo, rotulo, min, max, meta.tipo === "PESO" ? 2 : 1)
    }
    if (data?.prazo !== undefined) {
      const prazo = validateDateOnly(data.prazo, "O prazo")
      if (prazo.getTime() < todayDateOnly().getTime()) throw new AppError("O prazo não pode estar no passado.", 400)
      payload.prazo = prazo
    }
    if (data?.observacao !== undefined) payload.observacao = validateOptionalText(data.observacao, "A observação", 2000)

    const atualizada = await comAuditoria(
      (tx) => tx.metaNutricional.update({ where: { id }, data: payload, select: metaSelect }),
      () => ({
        acao: "EDITAR",
        entidade: "meta_nutricional",
        entidadeId: id,
        descricao: `Meta nutricional de ${meta.crianca.nome} editada.`,
        alteracoes: alteracoesEntre(meta, payload),
      }),
    )
    return formatarMeta(atualizada, (await ultimaMedicao(meta.criancaId)) ?? undefined)
  }

  // Encerra a meta com a situação final escolhida pela coordenação.
  public async encerrarMeta(actor: AuthUser, id: string, data: Record<string, unknown>) {
    const meta = await prisma.metaNutricional.findUnique({
      where: { id },
      include: { crianca: { select: { nome: true } } },
    })
    if (!meta) throw new AppError("Meta não encontrada.", 404)
    if (meta.situacao !== "EM_ANDAMENTO") throw new AppError("Esta meta já foi encerrada.", 409)
    const situacao = validateEnum(data?.situacao, SITUACOES_FINAIS, "situacao")
    const observacao =
      data?.observacao === undefined ? undefined : validateOptionalText(data.observacao, "A observação", 2000)

    const encerrada = await comAuditoria(
      (tx) =>
        tx.metaNutricional.update({
          where: { id },
          data: {
            situacao,
            encerradaEm: new Date(),
            encerradaPorId: actor.id,
            ...(observacao !== undefined ? { observacao } : {}),
          },
          select: metaSelect,
        }),
      () => ({
        acao: "ENCERRAR",
        entidade: "meta_nutricional",
        entidadeId: id,
        descricao: `Meta nutricional de ${meta.crianca.nome} encerrada como ${SITUACAO_META_LEGIVEL[situacao]}.`,
        alteracoes: { situacao: { de: "EM_ANDAMENTO", para: situacao } },
      }),
    )
    return formatarMeta(encerrada, (await ultimaMedicao(meta.criancaId)) ?? undefined)
  }
}
