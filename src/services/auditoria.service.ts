import { Prisma } from "@prisma/client"
import { prisma } from "../lib/prisma"
import { ACOES_AUDITORIA, DIAS_SEMANA, ENTIDADES_AUDITORIA, rotuloDaAula, selectRotuloDaAula } from "../lib/auditoria"
import { buildPage, parsePagination } from "../lib/pagination"
import { addDays, inicioDoDiaLocal, parseDateQuery } from "../lib/datetime"
import { AppError } from "../middlewares/error.middleware"
import { parseStringQuery, validateEnum } from "../lib/validators"

export interface AuditoriaListQuery {
  page?: unknown
  limit?: unknown
  usuarioId?: unknown
  entidade?: unknown
  entidadeId?: unknown
  acao?: unknown
  de?: unknown
  ate?: unknown
}

const auditoriaSelect = {
  id: true,
  acao: true,
  entidade: true,
  entidadeId: true,
  descricao: true,
  alteracoes: true,
  createdAt: true,
  usuario: { select: { id: true, nome: true } },
} satisfies Prisma.AuditoriaSelect

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const UUID_NO_TEXTO = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi

type RegistroLido = { entidadeId: string | null; alteracoes: Prisma.JsonValue; descricao: string | null }

// Ids que um registro cita: o registro alterado, as chaves de `alteracoes` (a chamada usa o id da
// criança como chave, e "<id>.comportamento" para as estrelas), os valores de campos de vínculo,
// como turmaId ou professorIds (vários ids separados por vírgula), e os ids escritos na descrição
// pelas versões antigas do sistema ("histórico da criança <id>").
const idsCitados = ({ entidadeId, alteracoes, descricao }: RegistroLido): string[] => {
  const ids = new Set<string>()
  const juntar = (valor: unknown) => {
    if (typeof valor !== "string") return
    for (const parte of valor.split(",")) if (UUID.test(parte.trim())) ids.add(parte.trim())
  }
  juntar(entidadeId)
  for (const id of descricao?.match(UUID_NO_TEXTO) ?? []) ids.add(id.toLowerCase())
  if (alteracoes && typeof alteracoes === "object" && !Array.isArray(alteracoes)) {
    for (const [campo, alteracao] of Object.entries(alteracoes)) {
      juntar(campo.split(".")[0])
      if (alteracao && typeof alteracao === "object" && !Array.isArray(alteracao)) {
        juntar(alteracao.de)
        juntar(alteracao.para)
      }
    }
  }
  return [...ids]
}

// Nome legível de cada id: aluno, usuário, turma, oficina, responsável, aula, horário ou presença.
// Um id que não é de nenhum deles (ou de um registro apagado) fica de fora.
const nomesDosIds = async (ids: string[]): Promise<Map<string, string>> => {
  const nomes = new Map<string, string>()
  if (ids.length === 0) return nomes
  const where = { id: { in: ids } }
  const doRotulo = { oficina: { select: { nome: true } }, turma: { select: { nome: true } } }
  const [criancas, usuarios, turmas, oficinas, responsaveis, sessoes, horarios, presencas] = await Promise.all([
    prisma.crianca.findMany({ where, select: { id: true, nome: true } }),
    prisma.usuario.findMany({ where, select: { id: true, nome: true } }),
    prisma.turma.findMany({ where, select: { id: true, nome: true } }),
    prisma.oficina.findMany({ where, select: { id: true, nome: true } }),
    prisma.responsavel.findMany({ where, select: { id: true, nome: true } }),
    prisma.sessaoOficina.findMany({ where, select: { id: true, ...selectRotuloDaAula } }),
    prisma.horarioRecorrente.findMany({ where, select: { id: true, diaSemana: true, horaInicio: true, ...doRotulo } }),
    prisma.presenca.findMany({
      where,
      select: { id: true, crianca: { select: { nome: true } }, sessao: { select: selectRotuloDaAula } },
    }),
  ])
  for (const item of [...criancas, ...usuarios, ...turmas, ...oficinas, ...responsaveis]) nomes.set(item.id, item.nome)
  for (const s of sessoes) nomes.set(s.id, rotuloDaAula(s))
  for (const h of horarios) {
    nomes.set(h.id, `${h.oficina.nome} · ${h.turma.nome} · ${DIAS_SEMANA[h.diaSemana]} às ${h.horaInicio}`)
  }
  for (const p of presencas) nomes.set(p.id, `${p.crianca.nome} · ${rotuloDaAula(p.sessao)}`)
  return nomes
}

// Somente leitura: não existe rota para editar ou apagar a auditoria (e o banco também impede).
export class AuditoriaService {
  public async listar(query: AuditoriaListQuery = {}) {
    const { page, limit, skip, take } = parsePagination(query)
    const usuarioId = parseStringQuery(query.usuarioId, "usuarioId", 36)
    const entidadeId = parseStringQuery(query.entidadeId, "entidadeId", 36)
    const entidade = parseStringQuery(query.entidade, "entidade", 40)
    const acao = parseStringQuery(query.acao, "acao", 30)
    const de = parseDateQuery(query.de, "de")
    const ate = parseDateQuery(query.ate, "ate")
    if (de && ate && ate.getTime() < de.getTime()) {
      throw new AppError("A data final não pode ser anterior à data inicial.", 400)
    }

    const where: Prisma.AuditoriaWhereInput = {}
    if (usuarioId) where.usuarioId = usuarioId
    if (entidadeId) where.entidadeId = entidadeId
    if (entidade) where.entidade = validateEnum(entidade, ENTIDADES_AUDITORIA, "entidade")
    if (acao) where.acao = validateEnum(acao, ACOES_AUDITORIA, "acao")
    // Dias no fuso de Fortaleza; `ate` inclui o dia inteiro.
    if (de || ate) {
      where.createdAt = {
        ...(de ? { gte: inicioDoDiaLocal(de) } : {}),
        ...(ate ? { lt: inicioDoDiaLocal(addDays(ate, 1)) } : {}),
      }
    }

    const [data, total] = await Promise.all([
      prisma.auditoria.findMany({ where, select: auditoriaSelect, orderBy: { createdAt: "desc" }, skip, take }),
      prisma.auditoria.count({ where }),
    ])
    // Cada registro leva os nomes dos ids que cita, para a tela mostrar "Judô" em vez de um código.
    const nomes = await nomesDosIds([...new Set(data.flatMap(idsCitados))])
    const comNomes = data.map((registro) => ({
      ...registro,
      nomes: Object.fromEntries(
        idsCitados(registro).flatMap((id) => (nomes.has(id) ? [[id, nomes.get(id) as string]] : [])),
      ),
    }))
    return buildPage(comNomes, total, page, limit)
  }
}
