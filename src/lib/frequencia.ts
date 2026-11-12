// Regras de frequência compartilhadas pelos relatórios e pela análise social.

// Abaixo deste percentual de presença a criança entra em alerta (minuta e protótipo).
export const LIMITE_FREQUENCIA_BAIXA = 75

// Presenças sobre aulas com chamada feita, em % com 1 casa decimal. Sem chamada, não há taxa.
export const taxaPresenca = (presentes: number, faltas: number): number | null => {
  const base = presentes + faltas
  return base === 0 ? null : Math.round((presentes / base) * 1000) / 10
}

// Alerta só com dados: sem chamada (taxa null) não há frequência baixa.
export const frequenciaBaixa = (taxa: number | null): boolean => taxa !== null && taxa < LIMITE_FREQUENCIA_BAIXA
