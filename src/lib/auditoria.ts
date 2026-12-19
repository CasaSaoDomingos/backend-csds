import { Prisma } from "@prisma/client"
import { prisma } from "./prisma"
import { usuarioAutenticadoId } from "./contexto"
import { toDateString } from "./datetime"

// Auditoria das ações do sistema. Regras:
// - grava na MESMA transação da operação: se uma falhar, nenhuma das duas fica;
// - senhas, hashes e tokens nunca entram em `alteracoes`;
// - em dados sensíveis (CPF, RG, raça/cor, deficiência e saúde) só o nome do campo é guardado.

export const ACOES_AUDITORIA = [
  "CRIAR",
  "EDITAR",
  "DESATIVAR",
  "EXCLUIR",
  "TRANSFERIR",
  "VINCULAR",
  "DESVINCULAR",
  "GERAR",
  "REMARCAR",
  "CANCELAR",
  "ABRIR_CHAMADA",
  "REGISTRAR_PRESENCA",
  "AVALIAR",
  "REGISTRAR_LEITURA",
  "REGISTRAR_CONTATO",
  "FECHAR",
  "REABRIR",
  "LOGIN",
  "LOGIN_FALHOU",
  "LOGOUT",
  "TOKEN_REUTILIZADO",
  "SOLICITAR_RECUPERACAO",
  "REDEFINIR_SENHA",
  "ENCERRAR",
] as const
export type AcaoAuditoria = (typeof ACOES_AUDITORIA)[number]

export const ENTIDADES_AUDITORIA = [
  "usuario",
  "crianca",
  "responsavel",
  "vinculo_responsavel",
  "turma",
  "oficina",
  "matricula",
  "horario",
  "dia_nao_letivo",
  "sessao",
  "presenca",
  "justificativa",
  "registro_aula",
  "registro_nutricional",
  "alerta_nutricional",
  "historico",
  "relatorio_comportamento",
  "fechamento_ranking",
  "escolaridade",
  "tipo_moradia",
  "parametros",
  "plano_alimentar",
  "meta_nutricional",
] as const
export type EntidadeAuditoria = (typeof ENTIDADES_AUDITORIA)[number]

// Nunca gravados, nem o nome com valor.
const PROIBIDO = /senha|hash|token|secret/i

// Gravados só como { sensivel: true }.
export const CAMPOS_SENSIVEIS = new Set([
  "cpf",
  "rg",
  "corRaca",
  "possuiDeficiencia",
  "descricaoDeficiencia",
  "convenioMedico",
  "hipertensao",
  "diabetes",
  "asma",
  "tratamentoMedico",
  "providenciasTratamento",
  "restricaoMedicamentos",
  "usoMedicamentosControlados",
  "medicamentoControlado",
  "medicamentoDosagem",
  "medicamentoHorario",
  "restricoes",
  "pesoKg",
  "alturaM",
])

// Metadados que a própria auditoria já registra.
const IGNORADOS = new Set(["atualizadoPorId", "alteradoPorId", "alteradaPorId", "alteradaEm", "updatedAt", "createdAt"])

type Valor = string | number | boolean | null
export type Alteracoes = Record<string, { de: Valor; para: Valor } | { sensivel: true }>

const normalizar = (valor: unknown): Valor | undefined => {
  if (valor === undefined) return undefined
  if (valor === null) return null
  if (valor instanceof Date) return valor.toISOString()
  if (typeof valor === "string" || typeof valor === "number" || typeof valor === "boolean") return valor
  if (typeof valor === "object" && "toNumber" in valor) return String(valor) // Prisma.Decimal
  return undefined // objetos aninhados (escritas relacionais) ficam de fora
}

// Compara o registro antes da edição com o que foi enviado ao banco e devolve só o que mudou.
export const alteracoesEntre = (antes: object, depois: object): Alteracoes | null => {
  const anterior = antes as Record<string, unknown>
  const saida: Alteracoes = {}
  for (const [campo, bruto] of Object.entries(depois)) {
    if (PROIBIDO.test(campo) || IGNORADOS.has(campo)) continue
    const para = normalizar(bruto)
    if (para === undefined) {
      if (CAMPOS_SENSIVEIS.has(campo) && bruto !== undefined) saida[campo] = { sensivel: true }
      continue
    }
    const de = normalizar(anterior[campo]) ?? null
    if (de === para) continue
    saida[campo] = CAMPOS_SENSIVEIS.has(campo) ? { sensivel: true } : { de, para }
  }
  return Object.keys(saida).length > 0 ? saida : null
}

// Para registrar quais campos foram enviados, sem valores (ex.: cadastro completo de uma ficha).
export const camposInformados = (dados: object): string[] =>
  Object.entries(dados)
    .filter(([campo, valor]) => valor !== undefined && !PROIBIDO.test(campo) && !IGNORADOS.has(campo))
    .map(([campo]) => campo)
    .sort()

export interface EntradaAuditoria {
  acao: AcaoAuditoria
  entidade: EntidadeAuditoria
  entidadeId?: string | null
  descricao?: string | null
  alteracoes?: Alteracoes | null
  // Padrão: o usuário autenticado na requisição. No login, quem tentou entrar.
  usuarioId?: string | null
}

type Cliente = Prisma.TransactionClient | typeof prisma

export const registrarAuditoria = async (cliente: Cliente, entrada: EntradaAuditoria): Promise<void> => {
  await cliente.auditoria.create({
    data: {
      acao: entrada.acao,
      entidade: entrada.entidade,
      entidadeId: entrada.entidadeId ?? null,
      descricao: entrada.descricao ?? null,
      alteracoes: entrada.alteracoes ?? Prisma.DbNull,
      usuarioId: entrada.usuarioId === undefined ? usuarioAutenticadoId() : entrada.usuarioId,
    },
  })
}

// Executa a operação e grava a auditoria na mesma transação.
// `entradas` recebe o resultado da operação (ex.: para saber o id criado).
export const comAuditoria = <T>(
  operacao: (tx: Prisma.TransactionClient) => Promise<T>,
  entradas: (resultado: T) => EntradaAuditoria | EntradaAuditoria[] | null,
  opcoes: { timeout?: number } = {},
): Promise<T> =>
  prisma.$transaction(async (tx) => {
    const resultado = await operacao(tx)
    const lista = entradas(resultado)
    for (const entrada of lista === null ? [] : Array.isArray(lista) ? lista : [lista]) {
      await registrarAuditoria(tx, entrada)
    }
    return resultado
  }, opcoes)

// Textos das descrições. Quem lê a auditoria não programa: nada de códigos, datas no formato
// do banco ou valores em maiúsculas. O nome entra no texto como era na hora da ação.
export const dataBr = (data: Date): string => toDateString(data).split("-").reverse().join("/")

export const DIAS_SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"]

export const PARENTESCO_LEGIVEL: Record<string, string> = {
  MAE: "mãe",
  PAI: "pai",
  AVO: "avô",
  AVOZINHA: "avó",
  TIO: "tio",
  TIA: "tia",
  RESPONSAVEL_LEGAL: "responsável legal",
  OUTRO: "outro parentesco",
}

export const PERFIL_LEGIVEL: Record<string, string> = {
  ADMIN: "administração",
  COORDENADOR: "coordenação",
  PROFESSOR: "professor",
}

export const SITUACAO_META_LEGIVEL: Record<string, string> = {
  EM_ANDAMENTO: "em andamento",
  ATINGIDA: "atingida",
  NAO_ATINGIDA: "não atingida",
  CANCELADA: "cancelada",
}

// "1 aula removida" / "3 aulas removidas".
export const quantidade = (total: number, singular: string, plural: string): string =>
  `${total} ${total === 1 ? singular : plural}`

export const nomeDaCrianca = async (id: string): Promise<string> =>
  (await prisma.crianca.findUnique({ where: { id }, select: { nome: true } }))?.nome ?? "aluno removido"

export const nomeDoResponsavel = async (id: string): Promise<string> =>
  (await prisma.responsavel.findUnique({ where: { id }, select: { nome: true } }))?.nome ?? "responsável removido"

// "Futsal · Manhã B · 18/12/2026 às 09:45"
export const rotuloDaAula = (aula: {
  data: Date
  horaInicio: string
  oficina: { nome: string }
  turma: { nome: string }
}): string => `${aula.oficina.nome} · ${aula.turma.nome} · ${dataBr(aula.data)} às ${aula.horaInicio}`

export const selectRotuloDaAula = {
  data: true,
  horaInicio: true,
  oficina: { select: { nome: true } },
  turma: { select: { nome: true } },
} as const
