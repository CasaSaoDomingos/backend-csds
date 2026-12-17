import { Prisma } from "@prisma/client"
import { prisma } from "../lib/prisma"
import { todayDateOnly } from "../lib/datetime"
import { frequenciaBaixa, taxaPresenca } from "../lib/frequencia"
import { lerParametros, limitePresenca } from "../lib/parametros"
import { CORES_RACA, NivelVulnerabilidade } from "../lib/ficha"
import { FAIXAS_ETARIAS, calcularIdade, faixaEtaria } from "../lib/idade"
import { calcularVulnerabilidade } from "../lib/vulnerabilidade"
import { parseIntQuery, parseStringQuery } from "../lib/validators"
import { buildAlunosWhere } from "./crianca.service"
import { DominioService } from "./dominio.service"

// Dashboard de Análise Social (minuta). Os números saem sempre do banco, a cada
// chamada: cadastrar/editar um aluno e recarregar o painel já reflete a mudança.

export interface AnaliseSocialQuery {
  ano?: unknown
  serie?: unknown
  bairro?: unknown
}

const alunoAnaliseSelect = {
  dataNascimento: true,
  sexo: true,
  corRaca: true,
  recebeBolsaFamilia: true,
  possuiDeficiencia: true,
  totalPessoasCasa: true,
  precisaTransporteEscolar: true,
  profissaoMae: true,
  profissaoPai: true,
  escolaOrigem: true,
  bairro: true,
  hipertensao: true,
  diabetes: true,
  asma: true,
  escolaridadeMae: { select: { nome: true, baixa: true } },
  escolaridadePai: { select: { nome: true, baixa: true } },
  tipoMoradia: { select: { precaria: true } },
  restricoesAlimentares: { select: { restricao: { select: { nome: true } } } },
} satisfies Prisma.CriancaSelect

const percentual = (parte: number, total: number): number => (total === 0 ? 0 : Math.round((parte / total) * 1000) / 10)

const item = (rotulo: string, quantidade: number, total: number) => ({
  rotulo,
  quantidade,
  percentual: percentual(quantidade, total),
})

// Conta ocorrências agrupando por texto sem diferenciar maiúsculas/espaços.
// Guarda a primeira grafia vista como rótulo.
class Contador {
  private readonly mapa = new Map<string, { rotulo: string; quantidade: number }>()

  add(valor: string | null | undefined): void {
    const rotulo = valor?.trim().replace(/\s+/g, " ")
    if (!rotulo) return
    const chave = rotulo.toLowerCase()
    const atual = this.mapa.get(chave)
    if (atual) atual.quantidade += 1
    else this.mapa.set(chave, { rotulo, quantidade: 1 })
  }

  // Mais frequentes primeiro; empate em ordem alfabética.
  top(limite?: number) {
    const lista = Array.from(this.mapa.values()).sort(
      (a, b) => b.quantidade - a.quantidade || a.rotulo.localeCompare(b.rotulo, "pt-BR"),
    )
    return limite ? lista.slice(0, limite) : lista
  }
}

const NIVEIS: { nivel: NivelVulnerabilidade; rotulo: string }[] = [
  { nivel: "BAIXA", rotulo: "Baixa (0 a 1 ponto)" },
  { nivel: "MEDIA", rotulo: "Média (2 a 3 pontos)" },
  { nivel: "ALTA", rotulo: "Alta (4 a 5 pontos)" },
]

// Frequência dos alunos do filtro no ano: aulas não canceladas, sem presença PENDENTE.
// Uma única consulta agrupada por criança e status (sem N+1).
// taxaMedia é a média das taxas individuais: cada aluno pesa igual, faça muitas ou poucas aulas.
export interface FrequenciaAnalise {
  taxaMedia: number | null
  abaixoDoLimite: number
  limite: number
  alunosComChamada: number
}

export class AnaliseSocialService {
  private async calcularFrequencia(alunos: Prisma.CriancaWhereInput, ano: number): Promise<FrequenciaAnalise> {
    const grupos = await prisma.presenca.groupBy({
      by: ["criancaId", "status"],
      where: {
        crianca: alunos,
        status: { in: ["PRESENTE", "FALTOU"] },
        sessao: {
          status: { not: "CANCELADA" },
          data: { gte: new Date(Date.UTC(ano, 0, 1)), lte: new Date(Date.UTC(ano, 11, 31)) },
        },
      },
      _count: { _all: true },
    })

    const porCrianca = new Map<string, { presentes: number; faltas: number }>()
    for (const grupo of grupos) {
      const atual = porCrianca.get(grupo.criancaId) ?? { presentes: 0, faltas: 0 }
      if (grupo.status === "PRESENTE") atual.presentes += grupo._count._all
      else atual.faltas += grupo._count._all
      porCrianca.set(grupo.criancaId, atual)
    }

    const taxas = Array.from(porCrianca.values(), ({ presentes, faltas }) => taxaPresenca(presentes, faltas) as number)
    const soma = taxas.reduce((total, taxa) => total + taxa, 0)
    const limite = limitePresenca(await lerParametros())

    return {
      taxaMedia: taxas.length === 0 ? null : Math.round((soma / taxas.length) * 10) / 10,
      abaixoDoLimite: taxas.filter((taxa) => frequenciaBaixa(taxa, limite)).length,
      limite,
      alunosComChamada: taxas.length,
    }
  }

  public async getAnaliseSocial(query: AnaliseSocialQuery = {}) {
    const hoje = todayDateOnly()
    const anoAtual = hoje.getUTCFullYear()
    const ano = parseIntQuery(query.ano, "ano", 2000, 2100) ?? anoAtual
    const serie = parseStringQuery(query.serie, "serie", 50)
    const bairro = parseStringQuery(query.bairro, "bairro")

    // Idade na data de referência: hoje (ano corrente) ou 31/12 do ano consultado.
    const referencia = ano >= anoAtual ? hoje : new Date(Date.UTC(ano, 11, 31))

    const where = buildAlunosWhere({ ano, serie, bairro })

    const [alunos, frequencia, limites, dominios] = await Promise.all([
      prisma.crianca.findMany({ where, select: alunoAnaliseSelect }),
      this.calcularFrequencia(where, ano),
      prisma.crianca.aggregate({ _min: { dataIngresso: true }, _max: { dataIngresso: true } }),
      new DominioService().listar(),
    ])
    const { escolaridades, series, bairros } = dominios

    const total = alunos.length

    // Anos do filtro: de 2024 (criação da instituição) ou do 1º ingresso, até o ano atual.
    const primeiroAno = Math.min(2024, limites._min.dataIngresso?.getUTCFullYear() ?? 2024)
    const ultimoAno = Math.max(anoAtual, limites._max.dataIngresso?.getUTCFullYear() ?? anoAtual)
    const anos: number[] = []
    for (let a = ultimoAno; a >= primeiroAno; a--) anos.push(a)

    let bolsa = 0
    let deficiencia = 0
    let transporte = 0
    let somaPessoas = 0
    let comPessoasInformadas = 0
    let comAlgumaCondicao = 0
    let asma = 0
    let diabetes = 0
    let hipertensao = 0
    let somaPontos = 0
    let somaPontosMaximos = 0

    const faixas = FAIXAS_ETARIAS.map((f) => ({ rotulo: f.rotulo, quantidade: 0 }))
    let masculino = 0
    let feminino = 0
    let sexoNaoInformado = 0
    const racas = new Map<string, number>(CORES_RACA.map((c) => [c, 0]))
    const escolaridadePais = new Map<string, number>(escolaridades.map((e) => [e.nome, 0]))
    let pequenas = 0
    let medias = 0
    let grandes = 0
    let tamanhoNaoInformado = 0
    const profissoes = new Contador()
    const bairrosContador = new Contador()
    const escolas = new Contador()
    const restricoes = new Contador()
    const niveis: Record<NivelVulnerabilidade, number> = { BAIXA: 0, MEDIA: 0, ALTA: 0 }

    for (const a of alunos) {
      if (a.recebeBolsaFamilia) bolsa++
      if (a.possuiDeficiencia) deficiencia++
      if (a.precisaTransporteEscolar) transporte++
      if (a.totalPessoasCasa !== null) {
        somaPessoas += a.totalPessoasCasa
        comPessoasInformadas++
        if (a.totalPessoasCasa <= 3) pequenas++
        else if (a.totalPessoasCasa <= 5) medias++
        else grandes++
      } else {
        tamanhoNaoInformado++
      }

      const idade = calcularIdade(a.dataNascimento, referencia)
      const faixa = faixas.find((f) => f.rotulo === faixaEtaria(idade))
      if (faixa) faixa.quantidade++

      if (a.sexo === "M") masculino++
      else if (a.sexo === "F") feminino++
      else sexoNaoInformado++

      const raca = a.corRaca ?? "Não declarado"
      racas.set(raca, (racas.get(raca) ?? 0) + 1)

      for (const e of [a.escolaridadeMae, a.escolaridadePai]) {
        if (e) escolaridadePais.set(e.nome, (escolaridadePais.get(e.nome) ?? 0) + 1)
      }
      profissoes.add(a.profissaoMae)
      profissoes.add(a.profissaoPai)
      bairrosContador.add(a.bairro)
      escolas.add(a.escolaOrigem)

      if (a.asma) asma++
      if (a.diabetes) diabetes++
      if (a.hipertensao) hipertensao++
      if (a.asma || a.diabetes || a.hipertensao) comAlgumaCondicao++
      for (const r of a.restricoesAlimentares) restricoes.add(r.restricao.nome)

      const v = calcularVulnerabilidade(a)
      niveis[v.nivel]++
      somaPontos += v.pontos
      somaPontosMaximos += Object.keys(v.criterios).length
    }

    return {
      filtros: { ano, serie: serie ?? null, bairro: bairro ?? null },
      opcoes: { anos, series, bairros },
      geradoEm: new Date().toISOString(),

      cards: {
        totalAlunos: total,
        bolsaFamilia: { quantidade: bolsa, percentual: percentual(bolsa, total) },
        comDeficiencia: { quantidade: deficiencia, percentual: percentual(deficiencia, total) },
        // Média sobre quem tem o total de pessoas informado (evita puxar a média para baixo
        // por cadastros incompletos). "informados" mostra a base do cálculo.
        mediaPessoasPorCasa: {
          valor: comPessoasInformadas === 0 ? null : Math.round((somaPessoas / comPessoasInformadas) * 10) / 10,
          informados: comPessoasInformadas,
        },
        precisamTransporte: { quantidade: transporte, percentual: percentual(transporte, total) },
        frequencia,
      },

      perfilAlunos: {
        idade: faixas.map((f) => item(f.rotulo, f.quantidade, total)),
        genero: [
          { ...item("Masculino", masculino, total), valor: "M" },
          { ...item("Feminino", feminino, total), valor: "F" },
          ...(sexoNaoInformado > 0 ? [{ ...item("Não informado", sexoNaoInformado, total), valor: null }] : []),
        ],
        racaCor: Array.from(racas.entries()).map(([rotulo, qtd]) => item(rotulo, qtd, total)),
      },

      perfilFamilias: {
        // Mãe e pai somados: cada escolaridade informada conta uma vez.
        escolaridadePais: Array.from(escolaridadePais.entries()).map(([rotulo, qtd]) => ({ rotulo, quantidade: qtd })),
        profissoes: profissoes.top(10),
        tamanhoFamilias: [
          item("Pequenas (1 a 3 pessoas)", pequenas, total),
          item("Médias (4 a 5 pessoas)", medias, total),
          item("Grandes (6 ou mais pessoas)", grandes, total),
          ...(tamanhoNaoInformado > 0 ? [item("Não informado", tamanhoNaoInformado, total)] : []),
        ],
      },

      origem: {
        porBairro: bairrosContador.top().map((b) => item(b.rotulo, b.quantidade, total)),
        escolas: escolas.top(30).map((e) => item(e.rotulo, e.quantidade, total)),
      },

      saude: {
        condicoes: [
          item("Asma", asma, total),
          item("Diabetes", diabetes, total),
          item("Hipertensão", hipertensao, total),
        ],
        comAlgumaCondicao: item("Com alguma condição", comAlgumaCondicao, total),
        restricoesAlimentares: restricoes.top().map((r) => item(r.rotulo, r.quantidade, total)),
      },

      vulnerabilidade: {
        distribuicao: NIVEIS.map(({ nivel, rotulo }) => ({ nivel, ...item(rotulo, niveis[nivel], total) })),
        mediaPontos: total === 0 ? null : Math.round((somaPontos / total) * 10) / 10,
        // Índice médio da Casa: pontos obtidos sobre o máximo possível (5 critérios por aluno).
        indiceMedioPercentual: somaPontosMaximos === 0 ? null : percentual(somaPontos, somaPontosMaximos),
      },
    }
  }
}
