import request from "supertest"
import { beforeEach, describe, expect, it } from "vitest"
import app from "../../src/app"
import { prisma } from "../../src/lib/prisma"
import { resetDatabase } from "../support/database"
import { criarCrianca, criarDominios, criarUsuario, dataUtc } from "../support/factories"

beforeEach(resetDatabase)

const ANO = 2025

// Cenário conhecido, atendido em 2025:
//   A: todos os 5 critérios                         -> 5 pontos (ALTA)
//   B: só a mãe com escolaridade baixa, pai não     -> 0 pontos (BAIXA, regra da minuta)
//   C: Bolsa Família + só a mãe informada, baixa    -> 2 pontos (MÉDIA)
//   D: nenhum critério, sem dados de família        -> 0 pontos (BAIXA)
//   E: desligado em 2024                            -> fora de 2025
const montarCenario = async () => {
  const { escolaridade, moradia } = await criarDominios()
  const restricao = await prisma.restricaoAlimentar.create({ data: { nome: "Intolerância à lactose" } })
  const base = { dataIngresso: dataUtc("2025-02-01") }

  const a = await criarCrianca({
    ...base,
    nome: "A",
    sexo: "F",
    corRaca: "Parda",
    bairro: "Centro",
    serie: "5º ano",
    dataNascimento: dataUtc("2015-03-01"),
    recebeBolsaFamilia: true,
    totalPessoasCasa: 6,
    precisaTransporteEscolar: true,
    escolaridadeMaeId: escolaridade.baixa.id,
    escolaridadePaiId: escolaridade.baixa.id,
    tipoMoradiaId: moradia.precaria.id,
    profissaoMae: "Diarista",
    escolaOrigem: "Escola Municipal X",
    asma: true,
  })
  await prisma.criancaRestricaoAlimentar.create({ data: { criancaId: a.id, restricaoId: restricao.id } })

  await criarCrianca({
    ...base,
    nome: "B",
    sexo: "M",
    bairro: "centro",
    serie: "4º ano",
    dataNascimento: dataUtc("2017-08-20"),
    totalPessoasCasa: 3,
    escolaridadeMaeId: escolaridade.baixa.id,
    escolaridadePaiId: escolaridade.alta.id,
    tipoMoradiaId: moradia.propria.id,
    profissaoMae: "diarista ",
    profissaoPai: "Pedreiro",
  })
  await criarCrianca({
    ...base,
    nome: "C",
    sexo: "M",
    bairro: "Liberdade",
    serie: "5º ano",
    dataNascimento: dataUtc("2013-01-15"),
    recebeBolsaFamilia: true,
    totalPessoasCasa: 4,
    escolaridadeMaeId: escolaridade.baixa.id,
    diabetes: true,
  })
  await criarCrianca({ ...base, nome: "D", bairro: "Liberdade", dataNascimento: dataUtc("2019-10-01") })
  await criarCrianca({
    nome: "E",
    dataIngresso: dataUtc("2023-02-01"),
    dataDesligamento: dataUtc("2024-11-30"),
    recebeBolsaFamilia: true,
  })
}

const analise = async (query = `ano=${ANO}`) => {
  const { auth } = await criarUsuario("COORDENADOR")
  const res = await request(app).get(`/relatorios/analise-social?${query}`).set("Authorization", auth)
  expect(res.status).toBe(200)
  return res
}

describe("GET /relatorios/analise-social", () => {
  it("calcula os indicadores principais do ano", async () => {
    await montarCenario()
    const res = await analise()

    expect(res.headers["cache-control"]).toBe("no-store")
    expect(res.body.filtros).toEqual({ ano: ANO, serie: null, bairro: null })
    expect(res.body.cards).toEqual({
      totalAlunos: 4,
      bolsaFamilia: { quantidade: 2, percentual: 50 },
      comDeficiencia: { quantidade: 0, percentual: 0 },
      mediaPessoasPorCasa: { valor: 4.3, informados: 3 },
      precisamTransporte: { quantidade: 1, percentual: 25 },
    })
  })

  it("distribui a vulnerabilidade seguindo a regra da minuta", async () => {
    await montarCenario()
    const { body } = await analise()

    const porNivel = Object.fromEntries(
      body.vulnerabilidade.distribuicao.map((n: { nivel: string; quantidade: number; percentual: number }) => [
        n.nivel,
        [n.quantidade, n.percentual],
      ]),
    )
    expect(porNivel).toEqual({ BAIXA: [2, 50], MEDIA: [1, 25], ALTA: [1, 25] })
    expect(body.vulnerabilidade.mediaPontos).toBe(1.8)
  })

  it("monta o perfil de alunos, famílias, origem e saúde", async () => {
    await montarCenario()
    const { body } = await analise()

    const quantidade = (lista: { rotulo: string; quantidade: number }[], rotulo: string) =>
      lista.find((item) => item.rotulo === rotulo)?.quantidade

    // Idade em 31/12/2025.
    expect(quantidade(body.perfilAlunos.idade, "5 a 7 anos")).toBe(1)
    expect(quantidade(body.perfilAlunos.idade, "8 a 10 anos")).toBe(2)
    expect(quantidade(body.perfilAlunos.idade, "11 a 13 anos")).toBe(1)
    expect(quantidade(body.perfilAlunos.genero, "Masculino")).toBe(2)
    expect(quantidade(body.perfilAlunos.genero, "Não informado")).toBe(1)
    expect(quantidade(body.perfilAlunos.racaCor, "Parda")).toBe(1)
    expect(quantidade(body.perfilAlunos.racaCor, "Não declarado")).toBe(3)

    // Mãe e pai somados; textos livres agrupados sem diferenciar maiúsculas e espaços.
    expect(quantidade(body.perfilFamilias.escolaridadePais, "Fundamental incompleto")).toBe(4)
    expect(quantidade(body.perfilFamilias.escolaridadePais, "Ensino médio")).toBe(1)
    expect(body.perfilFamilias.profissoes[0]).toEqual({ rotulo: "Diarista", quantidade: 2 })
    expect(quantidade(body.perfilFamilias.tamanhoFamilias, "Não informado")).toBe(1)

    expect(body.origem.porBairro[0]).toMatchObject({ rotulo: "Centro", quantidade: 2 })
    expect(quantidade(body.saude.condicoes, "Asma")).toBe(1)
    expect(quantidade(body.saude.condicoes, "Diabetes")).toBe(1)
    expect(body.saude.comAlgumaCondicao.quantidade).toBe(2)
    expect(body.saude.restricoesAlimentares).toEqual([
      { rotulo: "Intolerância à lactose", quantidade: 1, percentual: 25 },
    ])
  })

  it("aplica os filtros de série e bairro sem diferenciar maiúsculas", async () => {
    await montarCenario()

    expect((await analise(`ano=${ANO}&serie=5º ano`)).body.cards.totalAlunos).toBe(2)
    expect((await analise(`ano=${ANO}&bairro=CENTRO`)).body.cards.totalAlunos).toBe(2)
  })

  it("considera o período de atendimento no filtro de ano", async () => {
    await montarCenario()
    expect((await analise("ano=2024")).body.cards.totalAlunos).toBe(1)
  })

  it("não falha sem alunos no filtro", async () => {
    const { body } = await analise(`ano=${ANO}`)

    expect(body.cards.totalAlunos).toBe(0)
    expect(body.cards.bolsaFamilia.percentual).toBe(0)
    expect(body.cards.mediaPessoasPorCasa.valor).toBeNull()
    expect(body.vulnerabilidade.mediaPontos).toBeNull()
  })

  it("devolve as opções de filtro e rejeita ano inválido", async () => {
    await montarCenario()
    const { body } = await analise()

    expect(body.opcoes.anos).toContain(2025)
    expect(body.opcoes.anos).toContain(2023)

    const { auth } = await criarUsuario("ADMIN")
    const invalido = await request(app).get("/relatorios/analise-social?ano=1990").set("Authorization", auth)
    expect(invalido.status).toBe(400)
  })
})
