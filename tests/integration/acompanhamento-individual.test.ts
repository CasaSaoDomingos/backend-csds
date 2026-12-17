import request from "supertest"
import { beforeEach, describe, expect, it } from "vitest"
import app from "../../src/app"
import { prisma } from "../../src/lib/prisma"
import { addDays, todayDateOnly } from "../../src/lib/datetime"
import { resetDatabase } from "../support/database"
import { criarCrianca, criarDominios, criarOficina, criarSessao, criarTurma, criarUsuario } from "../support/factories"

beforeEach(resetDatabase)

type Marcacao = { status: "PRESENTE" | "FALTOU" | "PENDENTE"; comportamento?: number; cancelada?: boolean }

const montar = async () => {
  const [turma, judo, xadrez] = await Promise.all([criarTurma("Manhã"), criarOficina("Judô"), criarOficina("Xadrez")])
  const crianca = await criarCrianca({ turmaId: turma.id })

  // Uma aula por marcação, cada uma um dia antes da anterior (a primeira é hoje).
  // Com `mesmoDia`, todas ficam hoje (para não atravessar a virada do mês).
  let dia = 0
  const aulas = async (oficinaId: string, marcacoes: Marcacao[], mesmoDia = false) => {
    for (const { status, comportamento, cancelada } of marcacoes) {
      const data = addDays(todayDateOnly(), mesmoDia ? 0 : -dia++)
      const sessao = await criarSessao({
        oficinaId,
        turmaId: turma.id,
        data,
        status: cancelada ? "CANCELADA" : "AGENDADA",
      })
      await prisma.presenca.create({
        data: { criancaId: crianca.id, sessaoId: sessao.id, status, comportamento: comportamento ?? null },
      })
    }
  }

  const consultar = async () => {
    const { auth } = await criarUsuario("COORDENADOR")
    const res = await request(app).get(`/relatorios/criancas/${crianca.id}`).set("Authorization", auth)
    expect(res.status).toBe(200)
    return res.body
  }

  return { crianca, judo, xadrez, aulas, consultar }
}

describe("GET /relatorios/criancas/:id (acompanhamento individual)", () => {
  it("marca frequência baixa abaixo de 75%: 74% sim, 75% não", async () => {
    const { judo, xadrez, aulas, consultar } = await montar()
    // Judô: 3 de 4 = 75%. Xadrez: 37 de 50 = 74%.
    await aulas(judo.id, [{ status: "PRESENTE" }, { status: "PRESENTE" }, { status: "PRESENTE" }, { status: "FALTOU" }])
    await aulas(xadrez.id, [
      ...Array.from({ length: 37 }, () => ({ status: "PRESENTE" as const })),
      ...Array.from({ length: 13 }, () => ({ status: "FALTOU" as const })),
    ])

    const body = await consultar()
    const porOficina = Object.fromEntries(
      body.frequenciaPorOficina.map((l: { nome: string; taxaPresenca: number; frequenciaBaixa: boolean }) => [
        l.nome,
        [l.taxaPresenca, l.frequenciaBaixa],
      ]),
    )
    expect(porOficina).toEqual({ Judô: [75, false], Xadrez: [74, true] })
    // Total: 40 de 54 = 74,1%.
    expect(body.frequenciaTotal).toEqual({
      presentes: 40,
      faltas: 14,
      faltasJustificadas: 0,
      pendentes: 0,
      taxaPresenca: 74.1,
      frequenciaBaixa: true,
    })
  })

  it("lista as últimas chamadas feitas, com estrelas, sem pendentes nem canceladas", async () => {
    const { judo, aulas, consultar } = await montar()
    await aulas(judo.id, [
      { status: "PRESENTE", comportamento: 5 }, // hoje
      { status: "PENDENTE" },
      { status: "FALTOU" },
      { status: "PRESENTE", cancelada: true },
      ...Array.from({ length: 12 }, () => ({ status: "PRESENTE" as const, comportamento: 3 })),
    ])

    const { ultimasChamadas } = await consultar()
    expect(ultimasChamadas).toHaveLength(10)
    expect(ultimasChamadas[0]).toMatchObject({
      status: "PRESENTE",
      comportamento: 5,
      oficina: { nome: "Judô" },
      faltaJustificada: false,
    })
    expect(ultimasChamadas[1]).toMatchObject({ status: "FALTOU", comportamento: null })
    expect(ultimasChamadas.map((c: { status: string }) => c.status)).not.toContain("PENDENTE")
  })

  it("calcula a média de estrelas do mês e do ano, ignorando presenças sem avaliação", async () => {
    const { judo, aulas, consultar } = await montar()
    await aulas(
      judo.id,
      [
        { status: "PRESENTE", comportamento: 5 },
        { status: "PRESENTE", comportamento: 4 },
        { status: "PRESENTE" }, // sem estrelas
        { status: "PRESENTE", comportamento: 4, cancelada: true },
      ],
      true,
    )

    const { comportamento } = await consultar()
    expect(comportamento).toMatchObject({ mes: { media: 4.5, avaliacoes: 2 }, ano: { media: 4.5, avaliacoes: 2 } })
  })

  it("traz o índice de vulnerabilidade com os critérios", async () => {
    const { escolaridade, moradia } = await criarDominios()
    const crianca = await criarCrianca({
      recebeBolsaFamilia: true,
      totalPessoasCasa: 7,
      escolaridadeMaeId: escolaridade.baixa.id,
      tipoMoradiaId: moradia.precaria.id,
    })
    const { auth } = await criarUsuario("COORDENADOR")
    const { body } = await request(app).get(`/relatorios/criancas/${crianca.id}`).set("Authorization", auth)

    expect(body.vulnerabilidade).toEqual({
      pontos: 4,
      nivel: "ALTA",
      criterios: {
        bolsaFamilia: true,
        maisDeCincoPessoas: true,
        baixaEscolaridadePais: true,
        moradiaPrecaria: true,
        transporteEscolar: false,
      },
    })
    // Os campos usados no cálculo não vazam no bloco `crianca`.
    expect(body.crianca).not.toHaveProperty("recebeBolsaFamilia")
  })

  it("criança sem chamadas devolve listas vazias e nenhum alerta", async () => {
    const { consultar } = await montar()
    const body = await consultar()

    expect(body.frequenciaPorOficina).toEqual([])
    expect(body.ultimasChamadas).toEqual([])
    expect(body.frequenciaTotal).toMatchObject({ taxaPresenca: null, frequenciaBaixa: false })
    expect(body.comportamento).toEqual({
      mes: { media: null, avaliacoes: 0 },
      ano: { media: null, avaliacoes: 0 },
      colocacoes: [],
    })
  })

  it("mostra as colocações em rankings fechados, sem contar os reabertos", async () => {
    const { crianca, consultar } = await montar()
    const turma = await prisma.turma.findFirstOrThrow({ where: { id: crianca.turmaId! } })
    const item = (fechamentoId: string, posicao: number) => ({
      fechamentoId,
      turmaId: turma.id,
      turmaNome: "Manhã",
      posicao,
      criancaId: crianca.id,
      media: 4.5,
      avaliacoes: 6,
    })
    const outubro = await prisma.fechamentoRanking.create({
      data: { tipo: "MENSAL", ano: 2026, mes: 10, minimoAvaliacoes: 4 },
    })
    const anual = await prisma.fechamentoRanking.create({ data: { tipo: "ANUAL", ano: 2025, minimoAvaliacoes: 4 } })
    const reaberto = await prisma.fechamentoRanking.create({
      data: {
        tipo: "MENSAL",
        ano: 2026,
        mes: 11,
        minimoAvaliacoes: 4,
        reabertoEm: new Date(),
        motivoReabertura: "Correção",
      },
    })
    await prisma.fechamentoRankingItem.createMany({
      data: [item(outubro.id, 2), item(anual.id, 5), item(reaberto.id, 1)],
    })
    await prisma.turma.update({ where: { id: turma.id }, data: { nome: "Manhã (renomeada)" } })

    const body = await consultar()

    expect(body.comportamento.colocacoes).toHaveLength(2)
    expect(body.comportamento.colocacoes[0]).toMatchObject({
      fechamentoId: outubro.id,
      tipo: "MENSAL",
      ano: 2026,
      mes: 10,
      posicao: 2,
      turma: { id: turma.id, nome: "Manhã" },
    })
    expect(body.comportamento.colocacoes[1]).toMatchObject({ tipo: "ANUAL", ano: 2025, mes: null, posicao: 5 })
  })

  it("continua restrito à coordenação", async () => {
    const { crianca } = await montar()
    const { auth } = await criarUsuario("PROFESSOR")
    expect((await request(app).get(`/relatorios/criancas/${crianca.id}`).set("Authorization", auth)).status).toBe(403)
  })
})
