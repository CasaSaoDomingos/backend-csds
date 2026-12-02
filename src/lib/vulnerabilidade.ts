import { NivelVulnerabilidade, VULNERABILIDADE } from "./ficha"

// Dados mínimos do aluno para calcular o índice (minuta, "Índice de Vulnerabilidade Social").
export interface DadosVulnerabilidade {
  recebeBolsaFamilia: boolean
  totalPessoasCasa: number | null
  precisaTransporteEscolar: boolean
  escolaridadeMae: { baixa: boolean } | null
  escolaridadePai: { baixa: boolean } | null
  tipoMoradia: { precaria: boolean } | null
}

export interface ResultadoVulnerabilidade {
  pontos: number
  nivel: NivelVulnerabilidade
  criterios: {
    bolsaFamilia: boolean
    maisDeCincoPessoas: boolean
    baixaEscolaridadePais: boolean
    moradiaPrecaria: boolean
    transporteEscolar: boolean
  }
}

// Baixa escolaridade dos pais: há ao menos uma escolaridade informada e TODAS as
// informadas são "baixas" (ou seja, nenhum dos pais passou do nível baixo).
const baixaEscolaridadePais = (d: DadosVulnerabilidade): boolean => {
  const informadas = [d.escolaridadeMae, d.escolaridadePai].filter((e): e is { baixa: boolean } => e !== null)
  return informadas.length > 0 && informadas.every((e) => e.baixa)
}

export const nivelPorPontos = (pontos: number): NivelVulnerabilidade => {
  if (pontos <= VULNERABILIDADE.MAX_BAIXA) return "BAIXA"
  if (pontos <= VULNERABILIDADE.MAX_MEDIA) return "MEDIA"
  return "ALTA"
}

export const calcularVulnerabilidade = (d: DadosVulnerabilidade): ResultadoVulnerabilidade => {
  const criterios = {
    bolsaFamilia: d.recebeBolsaFamilia,
    maisDeCincoPessoas: d.totalPessoasCasa !== null && d.totalPessoasCasa > VULNERABILIDADE.PESSOAS_CASA_MAIOR_QUE,
    baixaEscolaridadePais: baixaEscolaridadePais(d),
    moradiaPrecaria: d.tipoMoradia?.precaria === true,
    transporteEscolar: d.precisaTransporteEscolar,
  }
  const pontos = Object.values(criterios).filter(Boolean).length
  return { pontos, nivel: nivelPorPontos(pontos), criterios }
}
