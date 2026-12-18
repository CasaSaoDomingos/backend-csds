import { prisma } from "../lib/prisma"
import { AppError } from "../middlewares/error.middleware"
import { AuthUser } from "../middlewares/auth.middleware"
import { comAuditoria } from "../lib/auditoria"
import { formatarParametros, lerParametros, Parametros } from "../lib/parametros"
import { validateDateOnly, validateOptionalInt } from "../lib/validators"

export interface AtualizarParametrosData {
  anoLetivo?: unknown
  limiteFaltas?: unknown
  categoriasOficina?: unknown
  regrasMatricula?: unknown
}

const objeto = (valor: unknown, label: string): Record<string, unknown> => {
  if (typeof valor !== "object" || valor === null || Array.isArray(valor)) {
    throw new AppError(`${label} deve ser um objeto.`, 400)
  }
  return valor as Record<string, unknown>
}

const dataOpcional = (valor: unknown, label: string): Date | null =>
  valor === null || valor === "" ? null : validateDateOnly(valor, label)

const validarCategorias = (valor: unknown): string[] => {
  if (!Array.isArray(valor)) throw new AppError("categoriasOficina deve ser uma lista de nomes.", 400)
  if (valor.length > 30) throw new AppError("Cadastre no máximo 30 categorias de oficina.", 400)
  const vistas = new Set<string>()
  return valor.map((item) => {
    if (typeof item !== "string" || item.trim().length < 2 || item.trim().length > 60) {
      throw new AppError("Cada categoria de oficina deve ter de 2 a 60 caracteres.", 400)
    }
    const nome = item.trim().replace(/\s+/g, " ")
    const chave = nome.toLocaleLowerCase("pt-BR")
    if (vistas.has(chave)) throw new AppError(`A categoria "${nome}" está repetida.`, 400)
    vistas.add(chave)
    return nome
  })
}

export class ParametroService {
  public async obter() {
    const [parametros, linha] = await Promise.all([
      lerParametros(),
      prisma.parametrosSistema.findUnique({
        where: { id: 1 },
        select: { updatedAt: true, atualizadoPor: { select: { id: true, nome: true } } },
      }),
    ])
    return formatarParametros(parametros, {
      atualizadoEm: linha?.updatedAt ?? null,
      atualizadoPor: linha?.atualizadoPor ?? null,
    })
  }

  // Atualização parcial: só o que vier no corpo muda. Dentro de anoLetivo e regrasMatricula,
  // as chaves também são opcionais.
  public async atualizar(actor: AuthUser, data: AtualizarParametrosData) {
    const corpo = objeto(data, "O corpo")
    const atual = await lerParametros()
    const novo: Parametros = { ...atual }

    if (corpo.anoLetivo !== undefined) {
      const ano = objeto(corpo.anoLetivo, "anoLetivo")
      if (ano.inicio !== undefined) novo.anoLetivoInicio = dataOpcional(ano.inicio, "O início do ano letivo")
      if (ano.fim !== undefined) novo.anoLetivoFim = dataOpcional(ano.fim, "O fim do ano letivo")
    }
    if (novo.anoLetivoInicio && novo.anoLetivoFim && novo.anoLetivoInicio >= novo.anoLetivoFim) {
      throw new AppError("O início do ano letivo deve ser antes do fim.", 400)
    }

    if (corpo.limiteFaltas !== undefined) {
      const limite = validateOptionalInt(corpo.limiteFaltas, "limiteFaltas (% de faltas)", 0, 100)
      if (limite === null) throw new AppError("Informe limiteFaltas, de 0 a 100.", 400)
      novo.limiteFaltasPercentual = limite
    }

    if (corpo.categoriasOficina !== undefined) {
      novo.categoriasOficina = validarCategorias(corpo.categoriasOficina)
      // Uma categoria em uso por alguma oficina não pode sair da lista.
      const removidas = atual.categoriasOficina.filter((c) => !novo.categoriasOficina.includes(c))
      if (removidas.length > 0) {
        const emUso = await prisma.oficina.findFirst({
          where: { categoria: { in: removidas } },
          select: { nome: true, categoria: true },
        })
        if (emUso) {
          throw new AppError(
            `A categoria "${emUso.categoria}" está em uso pela oficina "${emUso.nome}". Troque a categoria da oficina antes.`,
            409,
          )
        }
      }
    }

    if (corpo.regrasMatricula !== undefined) {
      const regras = objeto(corpo.regrasMatricula, "regrasMatricula")
      if (regras.idadeMinima !== undefined) {
        novo.idadeMinimaMatricula = validateOptionalInt(regras.idadeMinima, "A idade mínima", 0, 25)
      }
      if (regras.idadeMaxima !== undefined) {
        novo.idadeMaximaMatricula = validateOptionalInt(regras.idadeMaxima, "A idade máxima", 0, 25)
      }
      if (regras.maxOficinasPorCrianca !== undefined) {
        novo.maxOficinasPorCrianca = validateOptionalInt(regras.maxOficinasPorCrianca, "O máximo de oficinas", 1, 20)
      }
    }
    if (
      novo.idadeMinimaMatricula !== null &&
      novo.idadeMaximaMatricula !== null &&
      novo.idadeMinimaMatricula > novo.idadeMaximaMatricula
    ) {
      throw new AppError("A idade mínima deve ser menor ou igual à idade máxima.", 400)
    }

    const alteracoes = Object.fromEntries(
      (Object.keys(novo) as (keyof Parametros)[])
        .map((campo) => [campo, { de: paraAuditoria(atual[campo]), para: paraAuditoria(novo[campo]) }] as const)
        .filter(([, { de, para }]) => de !== para),
    )

    await comAuditoria(
      (tx) =>
        tx.parametrosSistema.upsert({
          where: { id: 1 },
          create: { id: 1, ...novo, atualizadoPorId: actor.id },
          update: { ...novo, atualizadoPorId: actor.id },
        }),
      () =>
        Object.keys(alteracoes).length === 0
          ? null
          : {
              acao: "EDITAR",
              entidade: "parametros",
              entidadeId: "1",
              descricao: "Parametrizações do sistema alteradas.",
              alteracoes,
            },
    )
    return this.obter()
  }
}

// A auditoria guarda valores simples: datas como AAAA-MM-DD e listas como texto.
const paraAuditoria = (valor: unknown): string | number | null => {
  if (valor === null || valor === undefined) return null
  if (valor instanceof Date) return valor.toISOString().slice(0, 10)
  if (Array.isArray(valor)) return valor.join(", ")
  return valor as string | number
}
