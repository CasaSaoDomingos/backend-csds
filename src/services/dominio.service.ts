import { prisma } from "../lib/prisma"
import { AppError } from "../middlewares/error.middleware"
import { CORES_RACA, SEXOS, TIPOS_HISTORICO_SUGERIDOS } from "../lib/ficha"
import { normalizeSpaces, validateBoolean, validateNumber, validateText } from "../lib/validators"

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
    return prisma.escolaridade.create({ data: { nome, ordem, baixa } })
  }

  public async atualizarEscolaridade(id: string, data: DominioData) {
    if (!(await prisma.escolaridade.findUnique({ where: { id }, select: { id: true } }))) {
      throw new AppError("Escolaridade não encontrada.", 404)
    }
    return prisma.escolaridade.update({
      where: { id },
      data: {
        ...(data?.nome !== undefined ? { nome: normalizeSpaces(validateText(data.nome, "O nome", 2, 60)) } : {}),
        ...(data?.ordem !== undefined ? { ordem: validateNumber(data.ordem, "A ordem", 0, 1000, 0) } : {}),
        ...(data?.baixa !== undefined ? { baixa: validateBoolean(data.baixa, "baixa") } : {}),
      },
    })
  }

  public async criarTipoMoradia(data: DominioData) {
    const nome = normalizeSpaces(validateText(data?.nome, "O nome", 2, 60))
    const precaria = data?.precaria === undefined ? false : validateBoolean(data.precaria, "precaria")
    return prisma.tipoMoradia.create({ data: { nome, precaria } })
  }

  public async atualizarTipoMoradia(id: string, data: DominioData) {
    if (!(await prisma.tipoMoradia.findUnique({ where: { id }, select: { id: true } }))) {
      throw new AppError("Tipo de moradia não encontrado.", 404)
    }
    return prisma.tipoMoradia.update({
      where: { id },
      data: {
        ...(data?.nome !== undefined ? { nome: normalizeSpaces(validateText(data.nome, "O nome", 2, 60)) } : {}),
        ...(data?.precaria !== undefined ? { precaria: validateBoolean(data.precaria, "precaria") } : {}),
      },
    })
  }
}
