import { Parentesco, Prisma } from "@prisma/client"
import { prisma } from "../lib/prisma"
import { AppError } from "../middlewares/error.middleware"
import { AuthUser } from "../middlewares/auth.middleware"
import { buildPage, parsePagination } from "../lib/pagination"
import { isCoordenacao } from "../lib/access"
import { todayDateOnly } from "../lib/datetime"
import { calcularIdade } from "../lib/idade"
import { calcularVulnerabilidade } from "../lib/vulnerabilidade"
import {
  CORES_RACA,
  SEXOS,
  TIPO_HISTORICO_DESLIGAMENTO,
  TIPO_HISTORICO_ENTRADA,
  TIPO_HISTORICO_MUDANCA_ESCOLA,
  TIPO_HISTORICO_MUDANCA_SERIE,
  TIPO_HISTORICO_RETORNO,
} from "../lib/ficha"
import {
  normalizeSpaces,
  parseBooleanQuery,
  parseIntQuery,
  parseStringQuery,
  validateBoolean,
  validateDateOnly,
  validateEnum,
  validateOptionalCep,
  validateOptionalCelular,
  validateOptionalCpf,
  validateOptionalInt,
  validateOptionalOneOf,
  validateOptionalShortText,
  validateOptionalTelefoneFixo,
  validateOptionalText,
  validateOptionalUf,
  validateRequiredId,
  validateText,
} from "../lib/validators"
import { responsavelSelect } from "./responsavel.service"
import {
  alteracoesEntre,
  nomeDaCrianca,
  nomeDoResponsavel,
  PARENTESCO_LEGIVEL,
  registrarAuditoria,
} from "../lib/auditoria"

const PARENTESCOS = Object.values(Parentesco)

export interface TransferirCriancaData {
  turmaId: string
  motivo?: string | null
}

export interface VinculoData {
  responsavelId?: string
  parentesco?: string
  principal?: boolean
  contatoEmergencia?: boolean
  autorizadoBuscar?: boolean
}

// Filtros compartilhados entre a listagem de alunos e o dashboard de análise social.
export interface AlunosFiltroQuery {
  q?: unknown
  ano?: unknown
  serie?: unknown
  bairro?: unknown
  turmaId?: unknown
  semTurma?: unknown
  ativo?: unknown
  recebeBolsaFamilia?: unknown
  possuiDeficiencia?: unknown
}

export interface CriancaListQuery extends AlunosFiltroQuery {
  ordenarPor?: unknown
  direcao?: unknown
  page?: unknown
  limit?: unknown
}

// Corpo aceito em POST/PUT /criancas (tudo `unknown`: a validação é feita aqui).
export type CriancaFichaInput = Record<string, unknown>

// ---------------------------------------------------------------------------
// Selects
// ---------------------------------------------------------------------------

const refSelect = { select: { id: true, nome: true } } as const

const turmaSelect = { select: { id: true, nome: true } } as const

// Listagem: professores veem só o necessário para a chamada.
const listaBasicaSelect = {
  id: true,
  nome: true,
  dataNascimento: true,
  serie: true,
  ativo: true,
  turmaId: true,
  turma: turmaSelect,
  createdAt: true,
} satisfies Prisma.CriancaSelect

// Coordenação: colunas da minuta (nome, idade, série, bairro, Bolsa Família,
// deficiência, data de cadastro).
const listaCoordenacaoSelect = {
  ...listaBasicaSelect,
  bairro: true,
  recebeBolsaFamilia: true,
  possuiDeficiencia: true,
  dataIngresso: true,
} satisfies Prisma.CriancaSelect

const vinculoSelect = {
  id: true,
  parentesco: true,
  principal: true,
  contatoEmergencia: true,
  autorizadoBuscar: true,
  createdAt: true,
  responsavel: { select: responsavelSelect },
} satisfies Prisma.CriancaResponsavelSelect

const saudeSelect = {
  possuiDeficiencia: true,
  descricaoDeficiencia: true,
  convenioMedico: true,
  hipertensao: true,
  diabetes: true,
  asma: true,
  tratamentoMedico: true,
  providenciasTratamento: true,
  restricaoMedicamentos: true,
  usoMedicamentosControlados: true,
  medicamentoControlado: true,
  medicamentoDosagem: true,
  medicamentoHorario: true,
  restricoesAlimentares: { select: { restricao: refSelect } },
} satisfies Prisma.CriancaSelect

// O professor também precisa saber quem chamar numa emergência e se pode fotografar
// a criança ou levá-la a atividades fora do projeto.
const cuidadoSelect = {
  autorizaUsoImagem: true,
  autorizaDeslocamento: true,
  emergenciaNome: true,
  emergenciaParentesco: true,
  emergenciaTelefones: true,
} satisfies Prisma.CriancaSelect

// Professor: ficha reduzida (sem CPF, RG, endereço, renda/família).
const detalheProfessorSelect = {
  ...listaBasicaSelect,
  ...saudeSelect,
  ...cuidadoSelect,
  pessoasAutorizadasBuscar: true,
  responsaveis: {
    select: vinculoSelect,
    orderBy: [{ principal: "desc" }, { createdAt: "asc" }],
  },
} satisfies Prisma.CriancaSelect

// Coordenação/ADMIN: ficha cadastral completa + auditoria.
const detalheCoordenacaoSelect = {
  ...listaCoordenacaoSelect,
  ...saudeSelect,
  ...cuidadoSelect,
  dataDesligamento: true,
  consentimentoLgpd: true,
  consentimentoLgpdData: true,
  cpf: true,
  rg: true,
  nacionalidade: true,
  paisOrigem: true,
  sexo: true,
  corRaca: true,
  municipioNascimento: true,
  ufNascimento: true,
  nomeMae: true,
  nomeSocialMae: true,
  escolaridadeMae: { select: { id: true, nome: true, baixa: true } },
  profissaoMae: true,
  localTrabalhoMae: true,
  nomePai: true,
  nomeSocialPai: true,
  escolaridadePai: { select: { id: true, nome: true, baixa: true } },
  profissaoPai: true,
  localTrabalhoPai: true,
  responsavelNome: true,
  nomeSocialResponsavel: true,
  parentescoResponsavel: true,
  resideCom: true,
  totalPessoasCasa: true,
  tipoMoradia: { select: { id: true, nome: true, precaria: true } },
  rua: true,
  numero: true,
  cidade: true,
  uf: true,
  cep: true,
  zonaRural: true,
  telefoneFixo: true,
  telefoneCelular: true,
  escolaOrigem: true,
  cidadeEscola: true,
  anoConclusao: true,
  precisaTransporteEscolar: true,
  irmaosGemeos: true,
  pessoasAutorizadasBuscar: true,
  criadoPor: refSelect,
  atualizadoPor: refSelect,
  updatedAt: true,
  responsaveis: {
    select: vinculoSelect,
    orderBy: [{ principal: "desc" }, { createdAt: "asc" }],
  },
} satisfies Prisma.CriancaSelect

const transferenciaSelect = {
  id: true,
  motivo: true,
  createdAt: true,
  deTurma: { select: { id: true, nome: true } },
  paraTurma: { select: { id: true, nome: true } },
  alteradoPor: { select: { id: true, nome: true } },
} satisfies Prisma.TransferenciaTurmaSelect

// ---------------------------------------------------------------------------
// Apresentação: o banco guarda a data de nascimento; a API devolve também a idade
// (e, para a coordenação, o índice de vulnerabilidade social).
// ---------------------------------------------------------------------------

const comIdade = <T extends { dataNascimento: Date }>(aluno: T) => ({
  ...aluno,
  idade: calcularIdade(aluno.dataNascimento),
})

const achatarRestricoes = <T extends { restricoesAlimentares?: { restricao: { id: string; nome: string } }[] }>(
  aluno: T,
) => ({
  ...aluno,
  restricoesAlimentares: (aluno.restricoesAlimentares ?? []).map((r) => r.restricao),
})

type DetalheCoordenacao = Prisma.CriancaGetPayload<{ select: typeof detalheCoordenacaoSelect }>

const apresentarDetalheCoordenacao = (aluno: DetalheCoordenacao) => ({
  ...achatarRestricoes(comIdade(aluno)),
  vulnerabilidade: calcularVulnerabilidade(aluno),
})

// ---------------------------------------------------------------------------
// Filtros
// ---------------------------------------------------------------------------

// Alunos "atendidos no ano": entraram até 31/12 e ainda não tinham saído antes de 01/01.
export const filtroPorAno = (ano: number): Prisma.CriancaWhereInput => ({
  dataIngresso: { lte: new Date(Date.UTC(ano, 11, 31)) },
  OR: [{ dataDesligamento: null }, { dataDesligamento: { gte: new Date(Date.UTC(ano, 0, 1)) } }],
})

export const buildAlunosWhere = (query: AlunosFiltroQuery): Prisma.CriancaWhereInput => {
  const q = parseStringQuery(query.q, "q")
  const ano = parseIntQuery(query.ano, "ano", 2000, 2100)
  const serie = parseStringQuery(query.serie, "serie", 50)
  const bairro = parseStringQuery(query.bairro, "bairro")
  const turmaId = parseStringQuery(query.turmaId, "turmaId")
  const semTurma = parseBooleanQuery(query.semTurma, "semTurma")
  const ativo = parseBooleanQuery(query.ativo, "ativo")
  const bolsa = parseBooleanQuery(query.recebeBolsaFamilia, "recebeBolsaFamilia")
  const deficiencia = parseBooleanQuery(query.possuiDeficiencia, "possuiDeficiencia")

  if (turmaId && semTurma) {
    throw new AppError("Use 'turmaId' ou 'semTurma', não os dois juntos.", 400)
  }

  const and: Prisma.CriancaWhereInput[] = []
  if (q)
    and.push({
      nome: { contains: q, mode: "insensitive" },
    })
  if (ano !== undefined) and.push(filtroPorAno(ano))
  if (serie) and.push({ serie: { equals: serie, mode: "insensitive" } })
  if (bairro) and.push({ bairro: { equals: bairro, mode: "insensitive" } })
  if (turmaId) and.push({ turmaId })
  if (semTurma) and.push({ turmaId: null })
  if (ativo !== undefined) and.push({ ativo })
  if (bolsa !== undefined) and.push({ recebeBolsaFamilia: bolsa })
  if (deficiencia !== undefined) and.push({ possuiDeficiencia: deficiencia })

  return and.length > 0 ? { AND: and } : {}
}

// Colunas ordenáveis da tabela. "idade" ordena pela data de nascimento (invertida).
const ORDENACOES = ["nome", "idade", "serie", "bairro", "dataIngresso", "createdAt"] as const

const buildOrderBy = (query: CriancaListQuery, coordenacao: boolean): Prisma.CriancaOrderByWithRelationInput[] => {
  const campo = query.ordenarPor === undefined ? "nome" : validateEnum(query.ordenarPor, ORDENACOES, "ordenarPor")
  const direcao = query.direcao === undefined ? "asc" : validateEnum(query.direcao, ["asc", "desc"] as const, "direcao")

  if (!coordenacao && (campo === "bairro" || campo === "dataIngresso")) {
    throw new AppError("Você não possui permissão para ordenar por este campo.", 403)
  }

  const desempate: Prisma.CriancaOrderByWithRelationInput = { nome: "asc" }
  if (campo === "nome") return [{ nome: direcao }]
  if (campo === "idade") return [{ dataNascimento: direcao === "asc" ? "desc" : "asc" }, desempate]
  // Colunas opcionais (série, bairro) mandam os vazios para o fim da lista.
  if (campo === "serie" || campo === "bairro") {
    return [{ [campo]: { sort: direcao, nulls: "last" } } as Prisma.CriancaOrderByWithRelationInput, desempate]
  }
  return [{ [campo]: direcao } as Prisma.CriancaOrderByWithRelationInput, desempate]
}

// ---------------------------------------------------------------------------
// Validação da ficha cadastral (minuta)
// ---------------------------------------------------------------------------

const validateDataNascimento = (value: unknown): Date => {
  const date = validateDateOnly(value, "A data de nascimento")
  if (date.getTime() > Date.now()) {
    throw new AppError("A data de nascimento não pode ser no futuro.", 400)
  }
  if (date.getUTCFullYear() < 1900) {
    throw new AppError("A data de nascimento é inválida.", 400)
  }
  return date
}

const validateDataIngresso = (value: unknown): Date => {
  const date = validateDateOnly(value, "A data de ingresso")
  if (date.getTime() > todayDateOnly().getTime()) {
    throw new AppError("A data de ingresso não pode ser no futuro.", 400)
  }
  if (date.getUTCFullYear() < 2000) {
    throw new AppError("A data de ingresso é inválida.", 400)
  }
  return date
}

// Campo obrigatório de texto (nome da criança, nome da mãe, bairro, cidade).
const requiredText = (value: unknown, label: string, max: number): string =>
  normalizeSpaces(validateText(value, label, 2, max))

const optionalBool = (value: unknown, label: string): boolean | undefined =>
  value === undefined ? undefined : validateBoolean(value, label)

interface FichaParseada {
  scalars: Prisma.CriancaUncheckedUpdateInput
  escolaridadeMaeId?: string | null
  escolaridadePaiId?: string | null
  tipoMoradiaId?: string | null
  restricoes?: string[]
}

// Valida apenas as chaves presentes no corpo (serve para POST e PUT parcial).
// Valor vazio em campo opcional limpa o campo (vira null).
const parseFicha = (data: CriancaFichaInput): FichaParseada => {
  const has = (key: string) => data[key] !== undefined
  const s: Record<string, unknown> = {}
  const out: FichaParseada = { scalars: s }

  // Dados pessoais
  if (has("nome")) s.nome = requiredText(data.nome, "O nome do aluno", 150)
  if (has("dataNascimento")) s.dataNascimento = validateDataNascimento(data.dataNascimento)
  if (has("cpf")) s.cpf = validateOptionalCpf(data.cpf)
  if (has("rg")) s.rg = validateOptionalShortText(data.rg, "O RG", 30)
  if (has("nacionalidade")) s.nacionalidade = validateOptionalShortText(data.nacionalidade, "A nacionalidade", 60)
  if (has("paisOrigem")) s.paisOrigem = validateOptionalShortText(data.paisOrigem, "O país de origem", 60)
  if (has("sexo")) s.sexo = validateOptionalOneOf(data.sexo, SEXOS, "sexo")
  if (has("corRaca")) s.corRaca = validateOptionalOneOf(data.corRaca, CORES_RACA, "corRaca")
  if (has("municipioNascimento"))
    s.municipioNascimento = validateOptionalShortText(data.municipioNascimento, "O município de nascimento", 100)
  if (has("ufNascimento")) s.ufNascimento = validateOptionalUf(data.ufNascimento, "A UF de nascimento")

  // Informações sociais
  if (has("recebeBolsaFamilia")) s.recebeBolsaFamilia = validateBoolean(data.recebeBolsaFamilia, "recebeBolsaFamilia")
  if (has("possuiDeficiencia")) s.possuiDeficiencia = validateBoolean(data.possuiDeficiencia, "possuiDeficiencia")
  if (has("descricaoDeficiencia"))
    s.descricaoDeficiencia = validateOptionalText(data.descricaoDeficiencia, "A descrição da deficiência", 1000)

  // Informações familiares
  if (has("nomeMae")) s.nomeMae = requiredText(data.nomeMae, "O nome da mãe", 150)
  if (has("nomeSocialMae")) s.nomeSocialMae = validateOptionalShortText(data.nomeSocialMae, "O nome social da mãe", 150)
  if (has("profissaoMae")) s.profissaoMae = validateOptionalShortText(data.profissaoMae, "A profissão da mãe", 100)
  if (has("localTrabalhoMae"))
    s.localTrabalhoMae = validateOptionalShortText(data.localTrabalhoMae, "O local de trabalho da mãe", 150)
  if (has("nomePai")) s.nomePai = validateOptionalShortText(data.nomePai, "O nome do pai", 150)
  if (has("nomeSocialPai")) s.nomeSocialPai = validateOptionalShortText(data.nomeSocialPai, "O nome social do pai", 150)
  if (has("profissaoPai")) s.profissaoPai = validateOptionalShortText(data.profissaoPai, "A profissão do pai", 100)
  if (has("localTrabalhoPai"))
    s.localTrabalhoPai = validateOptionalShortText(data.localTrabalhoPai, "O local de trabalho do pai", 150)
  if (has("responsavelNome"))
    s.responsavelNome = validateOptionalShortText(data.responsavelNome, "O nome do responsável", 150)
  if (has("nomeSocialResponsavel"))
    s.nomeSocialResponsavel = validateOptionalShortText(data.nomeSocialResponsavel, "O nome social do responsável", 150)
  if (has("parentescoResponsavel"))
    s.parentescoResponsavel = validateOptionalShortText(data.parentescoResponsavel, "O parentesco do responsável", 40)
  if (has("resideCom")) s.resideCom = validateOptionalShortText(data.resideCom, "Com quem o aluno reside", 150)
  if (has("totalPessoasCasa"))
    s.totalPessoasCasa = validateOptionalInt(data.totalPessoasCasa, "O total de pessoas na casa", 1, 30)

  const idOpcional = (key: string, label: string): string | null | undefined =>
    !has(key) ? undefined : data[key] === null || data[key] === "" ? null : validateRequiredId(data[key], label)
  out.escolaridadeMaeId = idOpcional("escolaridadeMaeId", "escolaridadeMaeId")
  out.escolaridadePaiId = idOpcional("escolaridadePaiId", "escolaridadePaiId")
  out.tipoMoradiaId = idOpcional("tipoMoradiaId", "tipoMoradiaId")

  // Endereço (bairro/cidade obrigatórios: conferidos depois, junto com o registro atual)
  if (has("rua")) s.rua = validateOptionalShortText(data.rua, "A rua", 150)
  if (has("numero")) s.numero = validateOptionalShortText(data.numero, "O número", 10)
  if (has("bairro")) s.bairro = requiredText(data.bairro, "O bairro", 100)
  if (has("cidade")) s.cidade = requiredText(data.cidade, "A cidade", 100)
  if (has("uf")) s.uf = validateOptionalUf(data.uf)
  if (has("cep")) s.cep = validateOptionalCep(data.cep)
  if (has("zonaRural")) s.zonaRural = validateBoolean(data.zonaRural, "zonaRural")
  if (has("telefoneFixo")) s.telefoneFixo = validateOptionalTelefoneFixo(data.telefoneFixo)
  if (has("telefoneCelular")) s.telefoneCelular = validateOptionalCelular(data.telefoneCelular)

  // Informações educacionais
  if (has("escolaOrigem")) s.escolaOrigem = validateOptionalShortText(data.escolaOrigem, "A escola de origem", 150)
  if (has("cidadeEscola")) s.cidadeEscola = validateOptionalShortText(data.cidadeEscola, "A cidade da escola", 100)
  if (has("serie")) s.serie = validateOptionalShortText(data.serie, "A série", 50)
  if (has("anoConclusao")) s.anoConclusao = validateOptionalInt(data.anoConclusao, "O ano de conclusão", 1990, 2100)

  // Informações adicionais
  if (has("precisaTransporteEscolar"))
    s.precisaTransporteEscolar = validateBoolean(data.precisaTransporteEscolar, "precisaTransporteEscolar")
  if (has("pessoasAutorizadasBuscar"))
    s.pessoasAutorizadasBuscar = validateOptionalText(
      data.pessoasAutorizadasBuscar,
      "As pessoas autorizadas a buscar o aluno",
      1000,
    )
  if (has("irmaosGemeos"))
    s.irmaosGemeos = validateOptionalText(data.irmaosGemeos, "As informações de irmãos ou gêmeos", 1000)

  // Termo de uso de imagem e deslocamento
  if (has("autorizaUsoImagem")) s.autorizaUsoImagem = validateBoolean(data.autorizaUsoImagem, "autorizaUsoImagem")
  if (has("autorizaDeslocamento"))
    s.autorizaDeslocamento = validateBoolean(data.autorizaDeslocamento, "autorizaDeslocamento")

  // Contato de emergência
  if (has("emergenciaNome"))
    s.emergenciaNome = validateOptionalShortText(data.emergenciaNome, "O nome do contato de emergência", 150)
  if (has("emergenciaParentesco"))
    s.emergenciaParentesco = validateOptionalShortText(
      data.emergenciaParentesco,
      "O parentesco do contato de emergência",
      40,
    )
  if (has("emergenciaTelefones"))
    s.emergenciaTelefones = validateOptionalShortText(
      data.emergenciaTelefones,
      "Os telefones do contato de emergência",
      150,
    )

  // Histórico médico
  if (has("convenioMedico")) s.convenioMedico = validateOptionalShortText(data.convenioMedico, "O convênio médico", 100)
  const hip = optionalBool(data.hipertensao, "hipertensao")
  const dia = optionalBool(data.diabetes, "diabetes")
  const asm = optionalBool(data.asma, "asma")
  const uso = optionalBool(data.usoMedicamentosControlados, "usoMedicamentosControlados")
  if (hip !== undefined) s.hipertensao = hip
  if (dia !== undefined) s.diabetes = dia
  if (asm !== undefined) s.asma = asm
  if (uso !== undefined) s.usoMedicamentosControlados = uso
  if (has("tratamentoMedico"))
    s.tratamentoMedico = validateOptionalText(data.tratamentoMedico, "O tratamento médico", 1000)
  if (has("providenciasTratamento"))
    s.providenciasTratamento = validateOptionalText(data.providenciasTratamento, "As providências do tratamento", 1000)
  if (has("medicamentoControlado"))
    s.medicamentoControlado = validateOptionalShortText(data.medicamentoControlado, "O medicamento controlado", 150)
  if (has("medicamentoDosagem"))
    s.medicamentoDosagem = validateOptionalShortText(data.medicamentoDosagem, "A dosagem do medicamento", 100)
  if (has("medicamentoHorario"))
    s.medicamentoHorario = validateOptionalShortText(data.medicamentoHorario, "O horário do medicamento", 100)
  if (has("restricaoMedicamentos"))
    s.restricaoMedicamentos = validateOptionalText(data.restricaoMedicamentos, "A restrição de medicamentos", 1000)

  if (has("restricoesAlimentares")) {
    if (!Array.isArray(data.restricoesAlimentares) || data.restricoesAlimentares.length > 20) {
      throw new AppError("'restricoesAlimentares' deve ser uma lista de até 20 itens.", 400)
    }
    const vistos = new Map<string, string>()
    for (const item of data.restricoesAlimentares) {
      const nome = normalizeSpaces(validateText(item, "A restrição alimentar", 2, 60))
      const nomeCapitalizado = nome.charAt(0).toUpperCase() + nome.slice(1)
      vistos.set(nomeCapitalizado.toLowerCase(), nomeCapitalizado)
    }
    out.restricoes = Array.from(vistos.values())
  }

  return out
}

const assertDominios = async (ficha: FichaParseada): Promise<void> => {
  for (const id of [ficha.escolaridadeMaeId, ficha.escolaridadePaiId]) {
    if (id && !(await prisma.escolaridade.findUnique({ where: { id }, select: { id: true } }))) {
      throw new AppError("Escolaridade não encontrada.", 404)
    }
  }
  if (
    ficha.tipoMoradiaId &&
    !(await prisma.tipoMoradia.findUnique({ where: { id: ficha.tipoMoradiaId }, select: { id: true } }))
  ) {
    throw new AppError("Tipo de moradia não encontrado.", 404)
  }
}

const assertTurmaAtiva = async (turmaId: string): Promise<void> => {
  const turma = await prisma.turma.findUnique({ where: { id: turmaId } })
  if (!turma) {
    throw new AppError("Turma não encontrada.", 404)
  }
  if (!turma.ativa) {
    throw new AppError("A turma está desativada.", 400)
  }
}

const assertCriancaExists = async (id: string) => {
  const crianca = await prisma.crianca.findUnique({ where: { id } })
  if (!crianca) {
    throw new AppError("Criança não encontrada.", 404)
  }
  return crianca
}

// Mesmo nome + mesma data de nascimento + mesma mãe = cadastro duplicado.
const assertSemDuplicidade = async (
  nome: string,
  dataNascimento: Date,
  nomeMae: string,
  ignorarId?: string,
): Promise<void> => {
  const existente = await prisma.crianca.findFirst({
    where: {
      nome: { equals: nome, mode: "insensitive" },
      dataNascimento,
      nomeMae: { equals: nomeMae, mode: "insensitive" },
      ...(ignorarId ? { id: { not: ignorarId } } : {}),
    },
    select: { id: true },
  })
  if (existente) {
    throw new AppError("Já existe um aluno cadastrado com este nome, data de nascimento e nome da mãe.", 409)
  }
}

const assertCpfLivre = async (cpf: string | null | undefined, ignorarId?: string): Promise<void> => {
  if (!cpf) return
  const existente = await prisma.crianca.findUnique({ where: { cpf }, select: { id: true } })
  if (existente && existente.id !== ignorarId) {
    throw new AppError("Já existe um aluno cadastrado com este CPF.", 409)
  }
}

// Grava os tipos de restrição (criando os que ainda não existem) e vincula ao aluno.
const salvarRestricoes = async (tx: Prisma.TransactionClient, criancaId: string, nomes: string[]): Promise<void> => {
  const ids: string[] = []
  for (const nome of nomes) {
    const existente = await tx.restricaoAlimentar.findFirst({
      where: { nome: { equals: nome, mode: "insensitive" } },
      select: { id: true },
    })
    const restricao = existente ?? (await tx.restricaoAlimentar.create({ data: { nome }, select: { id: true } }))
    ids.push(restricao.id)
  }
  await tx.criancaRestricaoAlimentar.deleteMany({ where: { criancaId } })
  if (ids.length > 0) {
    await tx.criancaRestricaoAlimentar.createMany({ data: ids.map((restricaoId) => ({ criancaId, restricaoId })) })
  }
}

const registrarHistoricoAutomatico = (
  tx: Prisma.TransactionClient,
  criancaId: string,
  actor: AuthUser,
  tipo: string,
  descricao: string,
  dataEvento: Date = todayDateOnly(),
) =>
  tx.historicoAluno.create({
    data: { criancaId, tipo, descricao, dataEvento, automatico: true, registradoPorId: actor.id },
  })

const mudou = (antes: string | null, depois: string | null | undefined): depois is string | null =>
  depois !== undefined && (antes ?? "").toLowerCase() !== (depois ?? "").toLowerCase()

export class CriancaService {
  public async getAllCriancas(actor: AuthUser, query: CriancaListQuery = {}) {
    const coordenacao = isCoordenacao(actor.role)
    const { page, limit, skip, take } = parsePagination(query)
    const where = buildAlunosWhere(query)
    const orderBy = buildOrderBy(query, coordenacao)

    // Professor não filtra por dados socioeconômicos (Bolsa Família, bairro, deficiência).
    if (
      !coordenacao &&
      (query.recebeBolsaFamilia !== undefined || query.bairro !== undefined || query.possuiDeficiencia !== undefined)
    ) {
      throw new AppError("Você não possui permissão para usar estes filtros.", 403)
    }

    const [items, total] = await prisma.$transaction([
      prisma.crianca.findMany({
        where,
        select: coordenacao ? listaCoordenacaoSelect : listaBasicaSelect,
        orderBy,
        skip,
        take,
      }),
      prisma.crianca.count({ where }),
    ])

    return buildPage(items.map(comIdade), total, page, limit)
  }

  public async getCriancaById(actor: AuthUser, id: string) {
    if (isCoordenacao(actor.role)) {
      const aluno = await prisma.crianca.findUnique({ where: { id }, select: detalheCoordenacaoSelect })
      if (!aluno) {
        throw new AppError("Criança não encontrada.", 404)
      }
      return apresentarDetalheCoordenacao(aluno)
    }

    const aluno = await prisma.crianca.findUnique({ where: { id }, select: detalheProfessorSelect })
    if (!aluno) {
      throw new AppError("Criança não encontrada.", 404)
    }
    return achatarRestricoes(comIdade(aluno))
  }

  public async createCrianca(actor: AuthUser, data: CriancaFichaInput) {
    // LGPD: o cadastro só acontece depois do consentimento dos responsáveis legais.
    if (data?.consentimentoLgpd !== true) {
      throw new AppError("É necessário o consentimento LGPD dos responsáveis legais para cadastrar a criança.", 400)
    }

    const ficha = parseFicha(data ?? {})
    const s = ficha.scalars as Record<string, unknown>

    // Obrigatórios da minuta: nome, data de nascimento, nome da mãe, bairro e cidade.
    for (const [campo, rotulo] of [
      ["nome", "O nome do aluno"],
      ["dataNascimento", "A data de nascimento"],
      ["nomeMae", "O nome da mãe"],
      ["bairro", "O bairro"],
      ["cidade", "A cidade"],
    ] as const) {
      if (s[campo] === undefined || s[campo] === null) {
        throw new AppError(`${rotulo} é obrigatório(a).`, 400)
      }
    }

    // Regra: descrição só faz sentido para quem tem deficiência.
    if (s.possuiDeficiencia !== true) s.descricaoDeficiencia = null

    let turmaId: string | null = null
    if (data.turmaId !== undefined && data.turmaId !== null) {
      turmaId = validateRequiredId(data.turmaId, "turmaId")
      await assertTurmaAtiva(turmaId)
    }

    const dataIngresso = data.dataIngresso === undefined ? todayDateOnly() : validateDataIngresso(data.dataIngresso)

    await assertDominios(ficha)
    await assertCpfLivre(s.cpf as string | null | undefined)
    await assertSemDuplicidade(s.nome as string, s.dataNascimento as Date, s.nomeMae as string)

    const criada = await prisma.$transaction(async (tx) => {
      const crianca = await tx.crianca.create({
        data: {
          ...(s as Prisma.CriancaUncheckedCreateInput),
          dataIngresso,
          consentimentoLgpd: true,
          consentimentoLgpdData: new Date(),
          turmaId,
          escolaridadeMaeId: ficha.escolaridadeMaeId ?? null,
          escolaridadePaiId: ficha.escolaridadePaiId ?? null,
          tipoMoradiaId: ficha.tipoMoradiaId ?? null,
          criadoPorId: actor.id,
          atualizadoPorId: actor.id,
        },
        select: { id: true },
      })

      if (ficha.restricoes && ficha.restricoes.length > 0) {
        await salvarRestricoes(tx, crianca.id, ficha.restricoes)
      }
      await registrarHistoricoAutomatico(
        tx,
        crianca.id,
        actor,
        TIPO_HISTORICO_ENTRADA,
        "Aluno cadastrado no sistema.",
        dataIngresso,
      )
      await registrarAuditoria(tx, {
        acao: "CRIAR",
        entidade: "crianca",
        entidadeId: crianca.id,
        descricao: `Ficha de ${s.nome as string} cadastrada.`,
      })
      return crianca
    })

    return this.getCriancaById(actor, criada.id)
  }

  public async updateCrianca(actor: AuthUser, id: string, data: CriancaFichaInput) {
    const atual = await assertCriancaExists(id)

    // Trocar de turma tem rota própria para registrar o histórico.
    if (data?.turmaId !== undefined) {
      throw new AppError("Para mudar a turma use a rota de transferência.", 400)
    }

    const ficha = parseFicha(data ?? {})
    const s = ficha.scalars as Record<string, unknown>

    // Mesmas exigências do cadastro, considerando o que já está salvo
    // (registros antigos sem mãe/bairro/cidade precisam ser completados aqui).
    const final = { ...atual, ...s } as Record<string, unknown>
    for (const [campo, rotulo] of [
      ["nomeMae", "O nome da mãe"],
      ["bairro", "O bairro"],
      ["cidade", "A cidade"],
    ] as const) {
      if (final[campo] === undefined || final[campo] === null || final[campo] === "") {
        throw new AppError(`${rotulo} é obrigatório(a).`, 400)
      }
    }

    if (final.possuiDeficiencia !== true) s.descricaoDeficiencia = null

    let ativoMudou: boolean | undefined
    if (data?.ativo !== undefined) {
      const ativo = validateBoolean(data.ativo, "ativo")
      if (ativo !== atual.ativo) {
        ativoMudou = ativo
        s.ativo = ativo
        s.dataDesligamento = ativo ? null : todayDateOnly()
      }
    }
    if (data?.dataIngresso !== undefined) s.dataIngresso = validateDataIngresso(data.dataIngresso)

    await assertDominios(ficha)
    if (s.cpf !== undefined) await assertCpfLivre(s.cpf as string | null, id)
    if (s.nome !== undefined || s.dataNascimento !== undefined || s.nomeMae !== undefined) {
      await assertSemDuplicidade(final.nome as string, final.dataNascimento as Date, final.nomeMae as string, id)
    }

    const dominios = {
      ...(ficha.escolaridadeMaeId !== undefined ? { escolaridadeMaeId: ficha.escolaridadeMaeId } : {}),
      ...(ficha.escolaridadePaiId !== undefined ? { escolaridadePaiId: ficha.escolaridadePaiId } : {}),
      ...(ficha.tipoMoradiaId !== undefined ? { tipoMoradiaId: ficha.tipoMoradiaId } : {}),
    }

    await prisma.$transaction(async (tx) => {
      await tx.crianca.update({
        where: { id },
        data: { ...(s as Prisma.CriancaUncheckedUpdateInput), ...dominios, atualizadoPorId: actor.id },
      })

      // Quem alterou e quais campos. CPF, RG, raça/cor, deficiência e saúde aparecem sem valores.
      await registrarAuditoria(tx, {
        acao: "EDITAR",
        entidade: "crianca",
        entidadeId: id,
        alteracoes: alteracoesEntre(atual, {
          ...s,
          ...dominios,
          ...(ficha.restricoes ? { restricoes: ficha.restricoes } : {}),
        }),
      })

      if (ficha.restricoes) {
        await salvarRestricoes(tx, id, ficha.restricoes)
      }

      // Linha do tempo automática para mudanças relevantes (rastreabilidade).
      if (atual.serie !== null && mudou(atual.serie, s.serie as string | null | undefined)) {
        await registrarHistoricoAutomatico(
          tx,
          id,
          actor,
          TIPO_HISTORICO_MUDANCA_SERIE,
          `Série alterada de "${atual.serie}" para "${(s.serie as string | null) ?? "não informada"}".`,
        )
      }
      if (atual.escolaOrigem !== null && mudou(atual.escolaOrigem, s.escolaOrigem as string | null | undefined)) {
        await registrarHistoricoAutomatico(
          tx,
          id,
          actor,
          TIPO_HISTORICO_MUDANCA_ESCOLA,
          `Escola alterada de "${atual.escolaOrigem}" para "${(s.escolaOrigem as string | null) ?? "não informada"}".`,
        )
      }
      if (ativoMudou === false) {
        await registrarHistoricoAutomatico(tx, id, actor, TIPO_HISTORICO_DESLIGAMENTO, "Aluno desligado do projeto.")
      }
      if (ativoMudou === true) {
        await registrarHistoricoAutomatico(tx, id, actor, TIPO_HISTORICO_RETORNO, "Aluno reativado no projeto.")
      }
    })

    return this.getCriancaById(actor, id)
  }

  // Histórico de presenças/registros depende da criança: desativa em vez de apagar.
  public async deactivateCrianca(actor: AuthUser, id: string) {
    const atual = await assertCriancaExists(id)
    if (!atual.ativo) {
      return { message: "Criança já estava desativada." }
    }

    await prisma.$transaction(async (tx) => {
      await tx.crianca.update({
        where: { id },
        data: { ativo: false, dataDesligamento: todayDateOnly(), atualizadoPorId: actor.id },
      })
      await registrarHistoricoAutomatico(tx, id, actor, TIPO_HISTORICO_DESLIGAMENTO, "Aluno desligado do projeto.")
      await registrarAuditoria(tx, {
        acao: "DESATIVAR",
        entidade: "crianca",
        entidadeId: id,
        descricao: `${atual.nome} desligado(a) do projeto.`,
      })
    })
    return { message: "Criança desativada com sucesso." }
  }

  // Transferência de turma

  public async transferirCrianca(actor: AuthUser, id: string, data: TransferirCriancaData) {
    const crianca = await assertCriancaExists(id)

    if (!crianca.ativo) {
      throw new AppError("Não é possível transferir uma criança desativada.", 400)
    }

    const turmaId = validateRequiredId(data?.turmaId, "turmaId")
    const motivo = validateOptionalText(data?.motivo, "O motivo", 500)

    if (crianca.turmaId === turmaId) {
      throw new AppError("A criança já pertence a esta turma.", 400)
    }
    await assertTurmaAtiva(turmaId)

    return prisma.$transaction(async (tx) => {
      await tx.crianca.update({ where: { id }, data: { turmaId } })
      await registrarAuditoria(tx, {
        acao: "TRANSFERIR",
        entidade: "crianca",
        entidadeId: id,
        alteracoes: { turmaId: { de: crianca.turmaId, para: turmaId } },
      })

      return tx.transferenciaTurma.create({
        data: {
          criancaId: id,
          deTurmaId: crianca.turmaId,
          paraTurmaId: turmaId,
          motivo,
          alteradoPorId: actor.id,
        },
        select: transferenciaSelect,
      })
    })
  }

  public async getTransferencias(id: string) {
    await assertCriancaExists(id)

    return prisma.transferenciaTurma.findMany({
      where: { criancaId: id },
      select: transferenciaSelect,
      orderBy: { createdAt: "desc" },
    })
  }

  // Vínculos com responsáveis (sempre existe no máximo um "principal" por criança)

  public async addResponsavel(criancaId: string, data: VinculoData) {
    const crianca = await assertCriancaExists(criancaId)

    const responsavelId = validateRequiredId(data?.responsavelId, "responsavelId")
    const parentesco = validateEnum(data?.parentesco, PARENTESCOS, "parentesco")

    const responsavel = await prisma.responsavel.findUnique({ where: { id: responsavelId }, select: { nome: true } })
    if (!responsavel) {
      throw new AppError("Responsável não encontrado.", 404)
    }

    const jaVinculado = await prisma.criancaResponsavel.findUnique({
      where: { criancaId_responsavelId: { criancaId, responsavelId } },
    })
    if (jaVinculado) {
      throw new AppError("Este responsável já está vinculado à criança.", 400)
    }

    const contatoEmergencia =
      data.contatoEmergencia === undefined ? false : validateBoolean(data.contatoEmergencia, "contatoEmergencia")
    const autorizadoBuscar =
      data.autorizadoBuscar === undefined ? true : validateBoolean(data.autorizadoBuscar, "autorizadoBuscar")

    // O primeiro responsável é sempre o principal.
    const totalVinculos = await prisma.criancaResponsavel.count({
      where: { criancaId },
    })
    const principal =
      totalVinculos === 0 ? true : data.principal === undefined ? false : validateBoolean(data.principal, "principal")

    return prisma.$transaction(async (tx) => {
      if (principal) {
        await tx.criancaResponsavel.updateMany({
          where: { criancaId },
          data: { principal: false },
        })
      }

      await registrarAuditoria(tx, {
        acao: "VINCULAR",
        entidade: "vinculo_responsavel",
        entidadeId: criancaId,
        descricao:
          `${responsavel.nome} vinculado(a) a ${crianca.nome} como ${PARENTESCO_LEGIVEL[parentesco]}` +
          `${principal ? ", contato principal" : ""}.`,
      })
      return tx.criancaResponsavel.create({
        data: {
          criancaId,
          responsavelId,
          parentesco,
          principal,
          contatoEmergencia,
          autorizadoBuscar,
        },
        select: vinculoSelect,
      })
    })
  }

  public async updateVinculo(criancaId: string, responsavelId: string, data: VinculoData) {
    const vinculo = await prisma.criancaResponsavel.findUnique({
      where: { criancaId_responsavelId: { criancaId, responsavelId } },
    })
    if (!vinculo) {
      throw new AppError("Vínculo não encontrado.", 404)
    }

    const payload: Prisma.CriancaResponsavelUpdateInput = {}
    let tornarPrincipal = false

    if (data?.parentesco !== undefined) payload.parentesco = validateEnum(data.parentesco, PARENTESCOS, "parentesco")
    if (data?.contatoEmergencia !== undefined) {
      payload.contatoEmergencia = validateBoolean(data.contatoEmergencia, "contatoEmergencia")
    }
    if (data?.autorizadoBuscar !== undefined) {
      payload.autorizadoBuscar = validateBoolean(data.autorizadoBuscar, "autorizadoBuscar")
    }

    if (data?.principal !== undefined) {
      const principal = validateBoolean(data.principal, "principal")
      if (!principal && vinculo.principal) {
        throw new AppError("Para trocar o contato principal, defina outro responsável como principal.", 400)
      }
      if (principal && !vinculo.principal) {
        tornarPrincipal = true
        payload.principal = true
      }
    }

    const [nomeResponsavel, nomeAluno] = await Promise.all([nomeDoResponsavel(responsavelId), nomeDaCrianca(criancaId)])

    return prisma.$transaction(async (tx) => {
      if (tornarPrincipal) {
        await tx.criancaResponsavel.updateMany({
          where: { criancaId, id: { not: vinculo.id } },
          data: { principal: false },
        })
      }

      await registrarAuditoria(tx, {
        acao: "EDITAR",
        entidade: "vinculo_responsavel",
        entidadeId: criancaId,
        descricao: `Vínculo de ${nomeResponsavel} com ${nomeAluno}.`,
        alteracoes: alteracoesEntre(vinculo, payload),
      })
      return tx.criancaResponsavel.update({
        where: { id: vinculo.id },
        data: payload,
        select: vinculoSelect,
      })
    })
  }

  public async removeResponsavel(criancaId: string, responsavelId: string) {
    const vinculo = await prisma.criancaResponsavel.findUnique({
      where: { criancaId_responsavelId: { criancaId, responsavelId } },
    })
    if (!vinculo) {
      throw new AppError("Vínculo não encontrado.", 404)
    }

    const [nomeResponsavel, nomeAluno] = await Promise.all([nomeDoResponsavel(responsavelId), nomeDaCrianca(criancaId)])

    await prisma.$transaction(async (tx) => {
      await tx.criancaResponsavel.delete({ where: { id: vinculo.id } })
      await registrarAuditoria(tx, {
        acao: "DESVINCULAR",
        entidade: "vinculo_responsavel",
        entidadeId: criancaId,
        descricao: `${nomeResponsavel} deixou de ser responsável por ${nomeAluno}.`,
      })

      // Se saiu o principal, o vínculo mais antigo que sobrar assume.
      if (vinculo.principal) {
        const proximo = await tx.criancaResponsavel.findFirst({
          where: { criancaId },
          orderBy: { createdAt: "asc" },
        })
        if (proximo) {
          await tx.criancaResponsavel.update({
            where: { id: proximo.id },
            data: { principal: true },
          })
        }
      }
    })

    return { message: "Vínculo removido com sucesso." }
  }
}
