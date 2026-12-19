import { prisma } from "../lib/prisma"
import { AppError } from "../middlewares/error.middleware"
import { CORES_RACA, SEXOS, TIPOS_HISTORICO_SUGERIDOS } from "../lib/ficha"
import { normalizeSpaces, validateBoolean, validateNumber, validateText } from "../lib/validators"
import { alteracoesEntre, comAuditoria } from "../lib/auditoria"

export interface DominioData {
  nome?: unknown
  ordem?: unknown
  baixa?: unknown
  precaria?: unknown
}

const naturalCompare = (a: string, b: string): number =>
  a.localeCompare(b, "pt-BR", { numeric: true, sensitivity: "base" })

// Valores distintos (sem diferenciar maiúsculas) de uma coluna de texto dos alunos.
const distinctTexto = async (campo: "serie" | "bairro"): Promise<string[]> => {
  const valores: (string | null)[] =
    campo === "serie"
      ? (
          await prisma.crianca.findMany({
            where: { serie: { not: null } },
            select: { serie: true },
            distinct: ["serie"],
          })
        ).map((row) => row.serie)
      : (
          await prisma.crianca.findMany({
            where: { bairro: { not: null } },
            select: { bairro: true },
            distinct: ["bairro"],
          })
        ).map((row) => row.bairro)

  const mapa = new Map<string, string>()
  for (const valor of valores) {
    if (valor && !mapa.has(valor.toLowerCase())) mapa.set(valor.toLowerCase(), valor)
  }
  return Array.from(mapa.values()).sort(naturalCompare)
}

// "Alugada" e "alugada" seriam duas opções iguais na ficha: o nome não pode repetir,
// sem diferenciar maiúsculas. Na edição, o próprio registro não conta.
const garantirNomeLivre = async (lista: "escolaridade" | "tipoMoradia", nome: string, ignorarId?: string) => {
  const where = {
    nome: { equals: nome, mode: "insensitive" as const },
    ...(ignorarId ? { NOT: { id: ignorarId } } : {}),
  }
  const existente =
    lista === "escolaridade"
      ? await prisma.escolaridade.findFirst({ where, select: { nome: true } })
      : await prisma.tipoMoradia.findFirst({ where, select: { nome: true } })
  if (existente) throw new AppError(`Já existe a opção "${existente.nome}" nesta lista.`, 409)
}

export class DominioService {
  // Tudo que os formulários e filtros do front precisam, em uma chamada só.
  public async listar() {
    const [escolaridades, tiposMoradia, restricoesAlimentares, series, bairros] = await Promise.all([
      prisma.escolaridade.findMany({ orderBy: { ordem: "asc" } }),
      prisma.tipoMoradia.findMany({ orderBy: { nome: "asc" } }),
      prisma.restricaoAlimentar.findMany({ orderBy: { nome: "asc" }, select: { id: true, nome: true } }),
      distinctTexto("serie"),
      distinctTexto("bairro"),
    ])

    return {
      sexos: SEXOS,
      coresRaca: CORES_RACA,
      tiposHistorico: TIPOS_HISTORICO_SUGERIDOS,
      escolaridades,
      tiposMoradia,
      restricoesAlimentares,
      series,
      bairros,
    }
  }

  public async criarEscolaridade(data: DominioData) {
    const nome = normalizeSpaces(validateText(data?.nome, "O nome", 2, 60))
    const ordem = validateNumber(data?.ordem, "A ordem", 0, 1000, 0)
    const baixa = data?.baixa === undefined ? false : validateBoolean(data.baixa, "baixa")
    await garantirNomeLivre("escolaridade", nome)
    return comAuditoria(
      (tx) => tx.escolaridade.create({ data: { nome, ordem, baixa } }),
      (item) => ({
        acao: "CRIAR",
        entidade: "escolaridade",
        entidadeId: item.id,
        descricao: `Escolaridade "${nome}".`,
      }),
    )
  }

  public async atualizarEscolaridade(id: string, data: DominioData) {
    const atual = await prisma.escolaridade.findUnique({ where: { id } })
    if (!atual) {
      throw new AppError("Escolaridade não encontrada.", 404)
    }
    const payload = {
      ...(data?.nome !== undefined ? { nome: normalizeSpaces(validateText(data.nome, "O nome", 2, 60)) } : {}),
      ...(data?.ordem !== undefined ? { ordem: validateNumber(data.ordem, "A ordem", 0, 1000, 0) } : {}),
      ...(data?.baixa !== undefined ? { baixa: validateBoolean(data.baixa, "baixa") } : {}),
    }
    if (payload.nome !== undefined) await garantirNomeLivre("escolaridade", payload.nome, id)
    return comAuditoria(
      (tx) => tx.escolaridade.update({ where: { id }, data: payload }),
      () => ({ acao: "EDITAR", entidade: "escolaridade", entidadeId: id, alteracoes: alteracoesEntre(atual, payload) }),
    )
  }

  public async criarTipoMoradia(data: DominioData) {
    const nome = normalizeSpaces(validateText(data?.nome, "O nome", 2, 60))
    const precaria = data?.precaria === undefined ? false : validateBoolean(data.precaria, "precaria")
    await garantirNomeLivre("tipoMoradia", nome)
    return comAuditoria(
      (tx) => tx.tipoMoradia.create({ data: { nome, precaria } }),
      (item) => ({
        acao: "CRIAR",
        entidade: "tipo_moradia",
        entidadeId: item.id,
        descricao: `Tipo de moradia "${nome}".`,
      }),
    )
  }

  public async atualizarTipoMoradia(id: string, data: DominioData) {
    const atual = await prisma.tipoMoradia.findUnique({ where: { id } })
    if (!atual) {
      throw new AppError("Tipo de moradia não encontrado.", 404)
    }
    const payload = {
      ...(data?.nome !== undefined ? { nome: normalizeSpaces(validateText(data.nome, "O nome", 2, 60)) } : {}),
      ...(data?.precaria !== undefined ? { precaria: validateBoolean(data.precaria, "precaria") } : {}),
    }
    if (payload.nome !== undefined) await garantirNomeLivre("tipoMoradia", payload.nome, id)
    return comAuditoria(
      (tx) => tx.tipoMoradia.update({ where: { id }, data: payload }),
      () => ({ acao: "EDITAR", entidade: "tipo_moradia", entidadeId: id, alteracoes: alteracoesEntre(atual, payload) }),
    )
  }
}
