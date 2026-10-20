// Idade calculada a partir da data de nascimento (coluna @db.Date, em UTC).

export const calcularIdade = (nascimento: Date, referencia: Date = new Date()): number => {
  let idade = referencia.getUTCFullYear() - nascimento.getUTCFullYear()
  const aindaNaoFezAniversario =
    referencia.getUTCMonth() < nascimento.getUTCMonth() ||
    (referencia.getUTCMonth() === nascimento.getUTCMonth() && referencia.getUTCDate() < nascimento.getUTCDate())
  if (aindaNaoFezAniversario) idade -= 1
  return Math.max(idade, 0)
}

// Faixas do dashboard (minuta): 5-7, 8-10, 11-13, 14+. "Menos de 5" evita sumir aluno do total.
export const FAIXAS_ETARIAS = [
  { rotulo: "Menos de 5 anos", min: 0, max: 4 },
  { rotulo: "5 a 7 anos", min: 5, max: 7 },
  { rotulo: "8 a 10 anos", min: 8, max: 10 },
  { rotulo: "11 a 13 anos", min: 11, max: 13 },
  { rotulo: "14 anos ou mais", min: 14, max: Infinity },
] as const

export const faixaEtaria = (idade: number): string =>
  (FAIXAS_ETARIAS.find((f) => idade >= f.min && idade <= f.max) ?? FAIXAS_ETARIAS[0]).rotulo
