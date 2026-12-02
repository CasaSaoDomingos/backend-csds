// Regras fixas da ficha cadastral e da análise social (minuta descritiva).
// Valores que a minuta define como fechados ficam aqui; o que a instituição pode
// mudar (escolaridade, tipo de moradia, restrições) mora em tabelas de domínio.

export const SEXOS = ["M", "F"] as const

export const CORES_RACA = ["Amarela", "Parda", "Branca", "Preta", "Indígena", "Não declarado"] as const

// Sugestões para o campo livre "tipo" do histórico (o usuário pode digitar outro).
export const TIPOS_HISTORICO_SUGERIDOS = [
  "Entrada no projeto",
  "Mudança de escola",
  "Mudança de série",
  "Acompanhamento pedagógico",
  "Acompanhamento social",
  "Ocorrência relevante",
  "Participação em atividade",
  "Observação de professor",
  "Observação de coordenação",
] as const

export const TIPO_HISTORICO_ENTRADA = "Entrada no projeto"
export const TIPO_HISTORICO_MUDANCA_ESCOLA = "Mudança de escola"
export const TIPO_HISTORICO_MUDANCA_SERIE = "Mudança de série"

// Índice de vulnerabilidade social (cada critério atendido soma 1 ponto)
export const VULNERABILIDADE = {
  // "residência com mais de cinco pessoas"
  PESSOAS_CASA_MAIOR_QUE: 5,
  // 0-1 baixa | 2-3 média | 4-5 alta
  MAX_BAIXA: 1,
  MAX_MEDIA: 3,
} as const

export type NivelVulnerabilidade = "BAIXA" | "MEDIA" | "ALTA"

export const TIPO_HISTORICO_DESLIGAMENTO = "Desligamento do projeto"
export const TIPO_HISTORICO_RETORNO = "Retorno ao projeto"
