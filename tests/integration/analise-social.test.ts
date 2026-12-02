import request from "supertest"
import { beforeEach, describe, expect, it } from "vitest"
import app from "../../src/app"
import { prisma } from "../../src/lib/prisma"
import { resetDatabase } from "../support/database"
import {
  criarCrianca,
  criarDominios,
  criarOficina,
  criarSessao,
  criarTurma,
  criarUsuario,
  dataUtc,
} from "../support/factories"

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
      frequencia: { taxaMedia: null, abaixoDoLimite: 0, limite: 75, alunosComChamada: 0 },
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
    // 7 pontos de 20 possíveis (4 alunos x 5 critérios).
    expect(body.vulnerabilidade.indiceMedioPercentual).toBe(35)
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
    expect(body.vulnerabilidade.indiceMedioPercentual).toBeNull()
    expect(body.cards.frequencia).toEqual({ taxaMedia: null, abaixoDoLimite: 0, limite: 75, alunosComChamada: 0 })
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

  it("calcula a frequência média e quem está abaixo de 75%, respeitando ano e filtros", async () => {
    await montarCenario()
    const [turma, oficina] = await Promise.all([criarTurma("Manhã"), criarOficina("Judô")])
    const id = async (nome: string) => (await prisma.crianca.findFirstOrThrow({ where: { nome } })).id
    const [a, b, c] = await Promise.all([id("A"), id("B"), id("C")])

    // Uma aula por data; marca o status de cada criança informada.
    const aula = async (data: string, marcacoes: [string, "PRESENTE" | "FALTOU" | "PENDENTE"][], cancelada = false) => {
      const sessao = await criarSessao({
        oficinaId: oficina.id,
        turmaId: turma.id,
        data: dataUtc(data),
        status: cancelada ? "CANCELADA" : "AGENDADA",
      })
      await prisma.presenca.createMany({
        data: marcacoes.map(([criancaId, status]) => ({ criancaId, sessaoId: sessao.id, status })),
      })
    }

    // A: 4 de 4 (100%). B: 2 de 3 (66,7%, abaixo). C: 3 de 4 (75%, no limite, não entra).
    await aula("2025-03-03", [
      [a, "PRESENTE"],
      [b, "PRESENTE"],
      [c, "PRESENTE"],
    ])
    await aula("2025-03-10", [
      [a, "PRESENTE"],
      [b, "FALTOU"],
      [c, "FALTOU"],
    ])
    await aula("2025-03-17", [
      [a, "PRESENTE"],
      [b, "PRESENTE"],
      [c, "PRESENTE"],
    ])
    await aula("2025-03-24", [
      [a, "PRESENTE"],
      [c, "PRESENTE"],
    ])
    // Não contam: aula cancelada, presença pendente e aula de outro ano.
    await aula("2025-03-31", [[b, "FALTOU"]], true)
    await aula("2025-04-07", [[b, "PENDENTE"]])
    await aula("2024-05-06", [
      [b, "FALTOU"],
      [c, "FALTOU"],
    ])

    const geral = (await analise()).body.cards.frequencia
    // Média das taxas individuais: (100 + 66,7 + 75) / 3.
    expect(geral).toEqual({ taxaMedia: 80.6, abaixoDoLimite: 1, limite: 75, alunosComChamada: 3 })

    const liberdade = (await analise(`ano=${ANO}&bairro=Liberdade`)).body.cards.frequencia
    expect(liberdade).toEqual({ taxaMedia: 75, abaixoDoLimite: 0, limite: 75, alunosComChamada: 1 })
  })

  it("responde em tempo adequado com 500 alunos e 5.000 presenças", async () => {
    await prisma.crianca.createMany({
      data: Array.from({ length: 500 }, (_, i) => ({
        nome: `Aluno ${i}`,
        dataNascimento: dataUtc("2015-01-01"),
        nomeMae: "Mãe",
        bairro: i % 2 === 0 ? "Centro" : "Liberdade",
        cidade: "Campina Grande",
        dataIngresso: dataUtc("2025-01-10"),
        consentimentoLgpd: true,
        recebeBolsaFamilia: i % 3 === 0,
      })),
    })
    const criancas = await prisma.crianca.findMany({ select: { id: true } })
    const [turma, oficina] = await Promise.all([criarTurma("Manhã"), criarOficina("Judô")])
    for (let semana = 0; semana < 10; semana++) {
      const sessao = await criarSessao({
        oficinaId: oficina.id,
        turmaId: turma.id,
        data: dataUtc(`2025-03-${String(semana + 1).padStart(2, "0")}`),
      })
      await prisma.presenca.createMany({
        data: criancas.map(({ id }, i) => ({
          criancaId: id,
          sessaoId: sessao.id,
          status: (i + semana) % 4 === 0 ? ("FALTOU" as const) : ("PRESENTE" as const),
        })),
      })
    }

    const inicio = performance.now()
    const { body } = await analise()
    const duracao = performance.now() - inicio

    expect(body.cards.totalAlunos).toBe(500)
    expect(body.cards.frequencia.alunosComChamada).toBe(500)
    expect(duracao).toBeLessThan(3000)
  })
})
