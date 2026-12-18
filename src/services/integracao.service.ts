import { Prisma } from "@prisma/client"
import { prisma } from "../lib/prisma"
import { AppError } from "../middlewares/error.middleware"
import { Role } from "../middlewares/auth.middleware"
import { verifyToken } from "../lib/jwt"
import { PERMISSOES_POR_PERFIL } from "../lib/integracao"
import { buildPage, parsePagination } from "../lib/pagination"
import { addDays, parseDateRange, toDateString, todayDateOnly } from "../lib/datetime"
import { frequenciaBaixa, taxaPresenca } from "../lib/frequencia"
import { lerParametros, limitePresenca } from "../lib/parametros"
import { parseStringQuery, validateEnum, validateText } from "../lib/validators"
import fs from "node:fs"
import path from "node:path"

// Versão da API, lida uma vez do package.json (mesmo caminho em src/ e em dist/).
const VERSAO: string = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../package.json"), "utf8")).version

// Só os dados combinados no contrato das equipes: nada de documentos, família, endereço ou saúde.
const alunoSelect = {
  id: true,
  nome: true,
  dataNascimento: true,
  dataIngresso: true,
  ativo: true,
  turma: { select: { id: true, nome: true } },
} satisfies Prisma.CriancaSelect

type AlunoBasico = Prisma.CriancaGetPayload<{ select: typeof alunoSelect }>

const formatarAluno = (aluno: AlunoBasico) => ({
  ...aluno,
  dataNascimento: toDateString(aluno.dataNascimento),
  dataIngresso: aluno.dataIngresso ? toDateString(aluno.dataIngresso) : null,
})

const STATUS_ALUNO = ["ativo", "inativo"] as const
const TIPO_EVENTO = /^[A-Za-z0-9_.-]{2,60}$/
const MAX_PAYLOAD = 10_000

const conferirModulo = (moduloOrigem: unknown, modulo: string): void => {
  const informado = validateText(moduloOrigem, "O moduloOrigem", 2, 60)
  if (informado !== modulo) {
    throw new AppError("O moduloOrigem não corresponde à API Key enviada.", 403)
  }
}

export class IntegracaoService {
  public saude() {
    return { status: "ok", versao: VERSAO, timestamp: new Date().toISOString() }
  }

  // Valida o token de um usuário do Sistema Principal. Token inválido não é erro da chamada:
  // a resposta diz `valido: false`.
  public async validarToken(modulo: string, authorization: string | undefined, corpo: { moduloOrigem?: unknown }) {
    conferirModulo(corpo?.moduloOrigem, modulo)
    const invalido = { valido: false, usuarioId: null, perfil: null, permissoes: [] as string[] }

    const [esquema, token, ...resto] = (authorization ?? "").split(" ")
    if (esquema !== "Bearer" || !token || resto.length > 0) return invalido

    let acesso: ReturnType<typeof verifyToken>
    try {
      acesso = verifyToken(token)
    } catch {
      return invalido
    }
    const usuario = await prisma.usuario.findUnique({
      where: { id: acesso.usuarioId },
      select: {
        id: true,
        role: true,
        ativo: true,
        sessoes: { where: { familiaId: acesso.sessaoId, revogadaEm: null }, select: { id: true }, take: 1 },
      },
    })
    if (!usuario?.ativo || usuario.sessoes.length === 0) return invalido

    const perfil = usuario.role as Role
    return { valido: true, usuarioId: usuario.id, perfil, permissoes: PERMISSOES_POR_PERFIL[perfil] }
  }

  public async listarAlunos(query: { turmaId?: unknown; status?: unknown; page?: unknown; limit?: unknown }) {
    const { page, limit, skip, take } = parsePagination(query)
    const turmaId = parseStringQuery(query.turmaId, "turmaId", 36)
    const status = parseStringQuery(query.status, "status")
    const where: Prisma.CriancaWhereInput = {}
    if (turmaId) where.turmaId = turmaId
    if (status) where.ativo = validateEnum(status, STATUS_ALUNO, "status") === "ativo"

    const [alunos, total] = await Promise.all([
      prisma.crianca.findMany({ where, select: alunoSelect, orderBy: { nome: "asc" }, skip, take }),
      prisma.crianca.count({ where }),
    ])
    return buildPage(alunos.map(formatarAluno), total, page, limit)
  }

  public async obterAluno(id: string) {
    const aluno = await prisma.crianca.findUnique({
      where: { id },
      select: {
        ...alunoSelect,
        matriculas: {
          where: { status: "ATIVA" },
          select: { inicioEm: true, oficina: { select: { id: true, nome: true } } },
          orderBy: { oficina: { nome: "asc" } },
        },
      },
    })
    if (!aluno) throw new AppError("Aluno não encontrado.", 404)
    const { matriculas, ...basico } = aluno
    return {
      ...formatarAluno(basico),
      oficinas: matriculas.map((m) => ({ ...m.oficina, inicioEm: toDateString(m.inicioEm) })),
    }
  }

  // Turmas ativas, com as oficinas e os professores dos horários vigentes.
  public async listarTurmas() {
    const hoje = todayDateOnly()
    const turmas = await prisma.turma.findMany({
      where: { ativa: true },
      select: {
        id: true,
        nome: true,
        horarios: {
          where: { ativo: true, OR: [{ vigenteAte: null }, { vigenteAte: { gte: hoje } }] },
          select: {
            oficina: { select: { id: true, nome: true, ativa: true } },
            professores: { select: { professor: { select: { id: true, nome: true, ativo: true } } } },
          },
        },
      },
      orderBy: { nome: "asc" },
    })

    return turmas.map((turma) => {
      const oficinas = new Map<string, { id: string; nome: string; professores: Map<string, string> }>()
      for (const horario of turma.horarios) {
        if (!horario.oficina.ativa) continue
        const oficina = oficinas.get(horario.oficina.id) ?? {
          id: horario.oficina.id,
          nome: horario.oficina.nome,
          professores: new Map<string, string>(),
        }
        for (const { professor } of horario.professores) {
          if (professor.ativo) oficina.professores.set(professor.id, professor.nome)
        }
        oficinas.set(oficina.id, oficina)
      }
      return {
        id: turma.id,
        nome: turma.nome,
        oficinas: Array.from(oficinas.values())
          .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
          .map((o) => ({
            id: o.id,
            nome: o.nome,
            professores: Array.from(o.professores, ([id, nome]) => ({ id, nome })).sort((a, b) =>
              a.nome.localeCompare(b.nome, "pt-BR"),
            ),
          })),
      }
    })
  }

  // Frequência consolidada no período (padrão: últimos 12 meses), total e por oficina.
  public async frequenciaAluno(id: string, query: { de?: unknown; ate?: unknown }) {
    const aluno = await prisma.crianca.findUnique({ where: { id }, select: { id: true, nome: true } })
    if (!aluno) throw new AppError("Aluno não encontrado.", 404)

    const hoje = todayDateOnly()
    const periodo =
      query.de === undefined && query.ate === undefined
        ? { de: addDays(hoje, -365), ate: hoje }
        : parseDateRange(query, 366)

    const [presencas, parametros] = await Promise.all([
      prisma.presenca.findMany({
        where: {
          criancaId: id,
          status: { in: ["PRESENTE", "FALTOU"] },
          sessao: { status: { not: "CANCELADA" }, data: { gte: periodo.de, lte: periodo.ate } },
        },
        select: {
          status: true,
          justificativa: { select: { status: true } },
          sessao: { select: { oficina: { select: { id: true, nome: true } } } },
        },
      }),
      lerParametros(),
    ])
    const limite = limitePresenca(parametros)

    type Conta = { presentes: number; faltas: number; faltasJustificadas: number }
    const somar = (conta: Conta, p: (typeof presencas)[number]) => {
      if (p.status === "PRESENTE") conta.presentes += 1
      else {
        conta.faltas += 1
        if (p.justificativa?.status === "APROVADA") conta.faltasJustificadas += 1
      }
    }
    const total: Conta = { presentes: 0, faltas: 0, faltasJustificadas: 0 }
    const porOficina = new Map<string, Conta & { nome: string }>()
    for (const presenca of presencas) {
      somar(total, presenca)
      const { id: oficinaId, nome } = presenca.sessao.oficina
      const conta = porOficina.get(oficinaId) ?? { nome, presentes: 0, faltas: 0, faltasJustificadas: 0 }
      somar(conta, presenca)
      porOficina.set(oficinaId, conta)
    }
    const resumo = (conta: Conta) => {
      const taxa = taxaPresenca(conta.presentes, conta.faltas)
      return { ...conta, taxaPresenca: taxa, frequenciaBaixa: frequenciaBaixa(taxa, limite) }
    }

    return {
      aluno,
      periodo: { de: toDateString(periodo.de), ate: toDateString(periodo.ate) },
      limitePresenca: limite,
      total: resumo(total),
      porOficina: Array.from(porOficina, ([oficinaId, { nome, ...conta }]) => ({
        oficina: { id: oficinaId, nome },
        ...resumo(conta),
      })).sort((a, b) => a.oficina.nome.localeCompare(b.oficina.nome, "pt-BR")),
    }
  }

  public async registrarEvento(
    modulo: string,
    corpo: { moduloOrigem?: unknown; tipoEvento?: unknown; alunoId?: unknown; payload?: unknown; dataHora?: unknown },
  ) {
    conferirModulo(corpo?.moduloOrigem, modulo)
    if (typeof corpo.tipoEvento !== "string" || !TIPO_EVENTO.test(corpo.tipoEvento)) {
      throw new AppError(
        "O tipoEvento deve ter de 2 a 60 caracteres: letras, números, ponto, hífen ou sublinhado.",
        400,
      )
    }
    if (typeof corpo.payload !== "object" || corpo.payload === null || Array.isArray(corpo.payload)) {
      throw new AppError("O payload deve ser um objeto JSON.", 400)
    }
    if (JSON.stringify(corpo.payload).length > MAX_PAYLOAD) {
      throw new AppError(`O payload deve ter no máximo ${MAX_PAYLOAD} caracteres.`, 400)
    }
    const dataHora = typeof corpo.dataHora === "string" ? new Date(corpo.dataHora) : null
    if (!dataHora || Number.isNaN(dataHora.getTime()) || !/^\d{4}-\d{2}-\d{2}T/.test(corpo.dataHora as string)) {
      throw new AppError("A dataHora deve estar no formato ISO 8601 (ex.: 2026-12-17T14:30:00-03:00).", 400)
    }

    let criancaId: string | null = null
    if (corpo.alunoId !== undefined && corpo.alunoId !== null) {
      if (typeof corpo.alunoId !== "string" || corpo.alunoId.length > 36) {
        throw new AppError("O alunoId deve ser um identificador.", 400)
      }
      const aluno = await prisma.crianca.findUnique({ where: { id: corpo.alunoId }, select: { id: true } })
      if (!aluno) throw new AppError("Aluno não encontrado.", 404)
      criancaId = aluno.id
    }

    const evento = await prisma.eventoIntegracao.create({
      data: {
        moduloOrigem: modulo,
        tipoEvento: corpo.tipoEvento,
        criancaId,
        payload: corpo.payload as Prisma.InputJsonObject,
        dataHora,
      },
      select: { id: true, recebidoEm: true, status: true },
    })
    return { protocolo: evento.id, recebidoEm: evento.recebidoEm, status: evento.status }
  }
}
