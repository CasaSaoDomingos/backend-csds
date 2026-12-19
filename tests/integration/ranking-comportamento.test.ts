import request from "supertest"
import { beforeEach, describe, expect, it } from "vitest"
import app from "../../src/app"
import { prisma } from "../../src/lib/prisma"
import { resetDatabase } from "../support/database"
import {
  criarCrianca,
  criarOficina,
  criarSessao,
  criarTurma,
  criarUsuario,
  dataUtc,
  matricular,
} from "../support/factories"

beforeEach(resetDatabase)

const getRanking = (auth: string, query = "") =>
  request(app).get(`/rankings/comportamento${query}`).set("Authorization", auth)

const criarSessoes = async (
  turmaId: string,
  oficinaId: string,
  datas: Date[],
  status?: "AGENDADA" | "REALIZADA" | "CANCELADA",
): Promise<string[]> => {
  const ids: string[] = []
  for (const data of datas) {
    const sessao = await criarSessao({ oficinaId, turmaId, data, status })
    ids.push(sessao.id)
  }
  return ids
}

const presenca = (
  sessaoId: string,
  criancaId: string,
  status: "PRESENTE" | "FALTOU",
  comportamento: number | null = null,
) => prisma.presenca.create({ data: { sessaoId, criancaId, status, comportamento } })

// 4 estrelas (cada uma de 1 a 5) que somam `soma` (entre 4 e 20), para gerar médias distintas.
const quatroEstrelas = (soma: number): number[] => {
  const estrelas = [5, 5, 5, 5]
  let resto = 20 - soma
  let i = 3
  while (resto > 0) {
    const dec = Math.min(4, resto)
    estrelas[i] -= dec
    resto -= dec
    i -= 1
  }
  return estrelas
}

type Ranking = { posicao: number; nome: string; media: number; avaliacoes: number; taxaPresenca: number | null }
const porTurma = (body: { turmas: { turma: string; ranking: Ranking[] }[] }): Record<string, Ranking[]> =>
  Object.fromEntries(body.turmas.map((t) => [t.turma, t.ranking]))

const MARCO = ["2026-03-03", "2026-03-05", "2026-03-10", "2026-03-12", "2026-03-17"].map(dataUtc)

describe("ranking de comportamento (tempo real)", () => {
  it("exige autenticação", async () => {
    expect((await request(app).get("/rankings/comportamento")).status).toBe(401)
  })

  it("rejeita filtros inválidos", async () => {
    const coord = await criarUsuario("COORDENADOR")
    expect((await getRanking(coord.auth, "?mes=13")).status).toBe(400)
    expect((await getRanking(coord.auth, "?ano=1800")).status).toBe(400)
    expect((await getRanking(coord.auth, "?limite=0")).status).toBe(400)
    expect((await getRanking(coord.auth, "?ano=2026&dia=10")).status).toBe(400)
    expect((await getRanking(coord.auth, "?ano=2026&mes=2&dia=30")).status).toBe(400)
  })

  it("separa por turma, aplica o mínimo de avaliações do mês e ordena por média", async () => {
    const coord = await criarUsuario("COORDENADOR")
    const [manha, tarde] = await Promise.all([criarTurma("Manhã"), criarTurma("Tarde")])
    const oficina = await criarOficina("Judô")
    const [ana, bia, caio] = await Promise.all(
      ["Ana", "Bia", "Caio"].map((nome) => criarCrianca({ nome, turmaId: manha.id })),
    )
    const duda = await criarCrianca({ nome: "Duda", turmaId: tarde.id })

    const sessManha = await criarSessoes(manha.id, oficina.id, MARCO)
    const sessTarde = await criarSessoes(tarde.id, oficina.id, MARCO)

    // Manhã: Ana média 5 (5 aval.), Bia média 3 (5 aval.), Caio só 2 avaliações (abaixo do mínimo 4).
    for (const s of sessManha) {
      await presenca(s, ana.id, "PRESENTE", 5)
      await presenca(s, bia.id, "PRESENTE", 3)
    }
    await presenca(sessManha[0], caio.id, "PRESENTE", 5)
    await presenca(sessManha[1], caio.id, "PRESENTE", 5)
    // Tarde: Duda média 4 (4 aval.).
    for (const s of sessTarde.slice(0, 4)) await presenca(s, duda.id, "PRESENTE", 4)

    const res = await getRanking(coord.auth, "?ano=2026&mes=3")
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ tipo: "mensal", ano: 2026, mes: 3, parcial: false })

    const turmas = porTurma(res.body)
    expect(turmas["Manhã"].map((r) => r.nome)).toEqual(["Ana", "Bia"]) // Caio fica de fora
    expect(turmas["Manhã"][0]).toMatchObject({ posicao: 1, nome: "Ana", media: 5, avaliacoes: 5 })
    expect(turmas["Manhã"][1]).toMatchObject({ posicao: 2, nome: "Bia", media: 3 })
    // A Tarde é uma lista independente.
    expect(turmas["Tarde"].map((r) => r.nome)).toEqual(["Duda"])
  })

  it("ignora sessão cancelada e presença sem estrela, e desempata por nº de avaliações", async () => {
    const coord = await criarUsuario("COORDENADOR")
    const turma = await criarTurma("Manhã")
    const oficina = await criarOficina("Xadrez")
    const [ana, bia] = await Promise.all(["Ana", "Bia"].map((nome) => criarCrianca({ nome, turmaId: turma.id })))

    const datas = ["2026-03-02", "2026-03-04", "2026-03-06", "2026-03-08", "2026-03-10"].map(dataUtc)
    const sess = await criarSessoes(turma.id, oficina.id, datas)
    // Ana: 5 avaliações nota 4 (média 4).
    for (const s of sess) await presenca(s, ana.id, "PRESENTE", 4)
    // Bia: 4 avaliações nota 4 (mesma média, menos avaliações -> perde o desempate).
    for (const s of sess.slice(0, 4)) await presenca(s, bia.id, "PRESENTE", 4)
    // Uma presença sem estrela não altera a média da Ana (continua 5 avaliações).
    const [extra] = await criarSessoes(turma.id, oficina.id, [dataUtc("2026-03-15")])
    await presenca(extra, ana.id, "PRESENTE")
    // Sessão cancelada com nota 1 para a Ana não pode baixar a média dela.
    const [cancelada] = await criarSessoes(turma.id, oficina.id, [dataUtc("2026-03-20")], "CANCELADA")
    await presenca(cancelada, ana.id, "PRESENTE", 1)

    const manha = porTurma((await getRanking(coord.auth, "?ano=2026&mes=3")).body)["Manhã"]
    expect(manha.map((r) => r.nome)).toEqual(["Ana", "Bia"])
    expect(manha[0]).toMatchObject({ posicao: 1, nome: "Ana", media: 4, avaliacoes: 5 })
    expect(manha[1]).toMatchObject({ posicao: 2, nome: "Bia", media: 4, avaliacoes: 4 })
  })

  it("sem mes, calcula o ranking anual com o mínimo anual", async () => {
    const coord = await criarUsuario("COORDENADOR")
    const turma = await criarTurma("Manhã")
    const oficina = await criarOficina("Judô")
    const ana = await criarCrianca({ nome: "Ana", turmaId: turma.id })
    const bia = await criarCrianca({ nome: "Bia", turmaId: turma.id })

    // 20 sessões espalhadas por 2026: Ana atinge o mínimo anual (20); Bia fica em 19.
    const datasAno = Array.from({ length: 20 }, (_, i) =>
      dataUtc(`2026-${String((i % 12) + 1).padStart(2, "0")}-${String((i % 28) + 1).padStart(2, "0")}`),
    )
    const sess = await criarSessoes(turma.id, oficina.id, datasAno)
    for (const s of sess) await presenca(s, ana.id, "PRESENTE", 4)
    for (const s of sess.slice(0, 19)) await presenca(s, bia.id, "PRESENTE", 5)

    const res = await getRanking(coord.auth, "?ano=2026")
    expect(res.body).toMatchObject({ tipo: "anual", mes: null })
    const manha = porTurma(res.body)["Manhã"]
    // Bia tem média maior, mas não atinge o mínimo anual, então sai da lista.
    expect(manha.map((r) => r.nome)).toEqual(["Ana"])
    expect(manha[0]).toMatchObject({ nome: "Ana", avaliacoes: 20 })
  })

  it("com dia, calcula o ranking só daquele dia, com uma avaliação de mínimo", async () => {
    const coord = await criarUsuario("COORDENADOR")
    const turma = await criarTurma("Manhã")
    const oficina = await criarOficina("Judô")
    const [ana, bia, caio] = await Promise.all(
      ["Ana", "Bia", "Caio"].map((nome) => criarCrianca({ nome, turmaId: turma.id })),
    )
    // Dia 3: Ana 3 estrelas, Bia 5, Caio só presente (sem estrela). Dia 5: Ana 5, Bia 1.
    const [dia3, dia5] = await criarSessoes(turma.id, oficina.id, MARCO.slice(0, 2))
    await presenca(dia3, ana.id, "PRESENTE", 3)
    await presenca(dia3, bia.id, "PRESENTE", 5)
    await presenca(dia3, caio.id, "PRESENTE")
    await presenca(dia5, ana.id, "PRESENTE", 5)
    await presenca(dia5, bia.id, "PRESENTE", 1)

    const res = await getRanking(coord.auth, "?ano=2026&mes=3&dia=3")
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ tipo: "diario", ano: 2026, mes: 3, dia: 3, minimoAvaliacoes: 1, parcial: false })
    expect(porTurma(res.body)["Manhã"].map((r) => [r.nome, r.media])).toEqual([
      ["Bia", 5],
      ["Ana", 3],
    ])
    // Caio esteve na aula, mas sem estrela: aparece entre quem ainda não entrou.
    expect(res.body.turmas[0].abaixoDoMinimo).toEqual([{ criancaId: caio.id, nome: "Caio", avaliacoes: 0 }])

    const dia5Res = await getRanking(coord.auth, "?ano=2026&mes=3&dia=5")
    expect(porTurma(dia5Res.body)["Manhã"].map((r) => r.nome)).toEqual(["Ana", "Bia"])

    // Sem dia, continua mensal.
    expect((await getRanking(coord.auth, "?ano=2026&mes=3")).body).toMatchObject({ tipo: "mensal", dia: null })
  })

  it("professor vê só o top 10 por turma; a coordenação vê a lista completa", async () => {
    const coord = await criarUsuario("COORDENADOR")
    const prof = await criarUsuario("PROFESSOR")
    const turma = await criarTurma("Manhã")
    const oficina = await criarOficina("Judô")
    const sess = await criarSessoes(turma.id, oficina.id, MARCO.slice(0, 4))

    // 12 crianças com médias distintas (somas 20..9), para posições de 1 a 12 sem empate.
    const somas = [20, 19, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9]
    for (let i = 0; i < somas.length; i++) {
      const crianca = await criarCrianca({ nome: `C${String(i).padStart(2, "0")}`, turmaId: turma.id })
      const estrelas = quatroEstrelas(somas[i])
      for (let j = 0; j < 4; j++) await presenca(sess[j], crianca.id, "PRESENTE", estrelas[j])
    }

    const comoProf = await getRanking(prof.auth, "?ano=2026&mes=3&limite=50")
    expect(comoProf.body.limite).toBe(10)
    const rankProf: Ranking[] = comoProf.body.turmas[0].ranking
    expect(rankProf).toHaveLength(10)
    expect(Math.max(...rankProf.map((r) => r.posicao))).toBeLessThanOrEqual(10)

    const comoCoord = await getRanking(coord.auth, "?ano=2026&mes=3&limite=50")
    expect(comoCoord.body.turmas[0].ranking).toHaveLength(12)
  })

  it("mostra a turma sem ninguém no mínimo e, só à coordenação, quem ainda não entrou", async () => {
    const coord = await criarUsuario("COORDENADOR")
    const prof = await criarUsuario("PROFESSOR")
    const turma = await criarTurma("Manhã")
    const oficina = await criarOficina("Judô")
    const [bia, ana, caio] = await Promise.all(
      ["Bia", "Ana", "Caio"].map((nome) => criarCrianca({ nome, turmaId: turma.id })),
    )
    const sess = await criarSessoes(turma.id, oficina.id, MARCO.slice(0, 2))
    // Ninguém chega às 4 avaliações do mês. Caio só teve presença sem estrela.
    await presenca(sess[0], bia.id, "PRESENTE", 5)
    await presenca(sess[1], bia.id, "PRESENTE", 5)
    await presenca(sess[0], ana.id, "PRESENTE", 2)
    await presenca(sess[0], caio.id, "PRESENTE")

    const comoCoord = await getRanking(coord.auth, "?ano=2026&mes=3")
    expect(comoCoord.body.turmas).toHaveLength(1)
    expect(comoCoord.body.turmas[0]).toMatchObject({ turma: "Manhã", ranking: [] })
    expect(comoCoord.body.turmas[0].abaixoDoMinimo).toEqual([
      { criancaId: ana.id, nome: "Ana", avaliacoes: 1 },
      { criancaId: bia.id, nome: "Bia", avaliacoes: 2 },
      { criancaId: caio.id, nome: "Caio", avaliacoes: 0 },
    ])

    const comoProf = await getRanking(prof.auth, "?ano=2026&mes=3")
    expect(comoProf.body.turmas[0].ranking).toEqual([])
    expect(comoProf.body.turmas[0]).not.toHaveProperty("abaixoDoMinimo")
  })

  it("as estrelas salvas na chamada mudam o ranking na hora, inclusive quando corrigidas", async () => {
    const coord = await criarUsuario("COORDENADOR")
    const prof = await criarUsuario("PROFESSOR")
    const turma = await criarTurma("Manhã")
    const oficina = await criarOficina("Judô")
    const [ana, bia, caio] = await Promise.all(
      ["Ana", "Bia", "Caio"].map((nome) => criarCrianca({ nome, turmaId: turma.id })),
    )
    await Promise.all([ana, bia, caio].map((c) => matricular(c.id, oficina.id)))

    // Quatro aulas já feitas: Ana média 4,75, Bia média 4 e Caio com só 3 avaliações (fora do ranking).
    const feitas = await criarSessoes(turma.id, oficina.id, MARCO.slice(0, 4), "REALIZADA")
    for (const [i, s] of feitas.entries()) {
      await presenca(s, ana.id, "PRESENTE", i === 3 ? 4 : 5)
      await presenca(s, bia.id, "PRESENTE", 4)
      await presenca(s, caio.id, i === 3 ? "FALTOU" : "PRESENTE", i === 3 ? null : 5)
    }
    const ranking = async () => porTurma((await getRanking(coord.auth, "?ano=2026&mes=3")).body)["Manhã"]

    const antes = await getRanking(coord.auth, "?ano=2026&mes=3")
    expect(porTurma(antes.body)["Manhã"].map((r) => r.nome)).toEqual(["Ana", "Bia"])
    expect(antes.body.turmas[0].abaixoDoMinimo).toEqual([{ criancaId: caio.id, nome: "Caio", avaliacoes: 3 }])

    // O professor escalado faz a chamada da quinta aula pela API, como na tela de chamada.
    const aula = await criarSessao({
      oficinaId: oficina.id,
      turmaId: turma.id,
      data: MARCO[4],
      professorIds: [prof.usuario.id],
    })
    await request(app).post(`/sessoes/${aula.id}/chamada`).set("Authorization", prof.auth).expect(200)
    const salvarChamada = (presencas: { criancaId: string; status: string; comportamento?: number }[]) =>
      request(app).put(`/sessoes/${aula.id}/presencas`).set("Authorization", prof.auth).send({ presencas }).expect(200)

    await salvarChamada([
      { criancaId: ana.id, status: "PRESENTE", comportamento: 1 },
      { criancaId: bia.id, status: "PRESENTE", comportamento: 5 },
      { criancaId: caio.id, status: "PRESENTE", comportamento: 5 },
    ])
    // Caio chega às 4 avaliações e entra em 1º; Ana cai para (19 + 1) / 5 = 4.
    expect(await ranking()).toMatchObject([
      { posicao: 1, nome: "Caio", media: 5, avaliacoes: 4 },
      { posicao: 2, nome: "Bia", media: 4.2, avaliacoes: 5 },
      { posicao: 3, nome: "Ana", media: 4, avaliacoes: 5 },
    ])

    // Corrigir a estrela da Ana na mesma chamada também reflete na hora.
    await salvarChamada([{ criancaId: ana.id, status: "PRESENTE", comportamento: 5 }])
    expect((await ranking()).map((r) => [r.posicao, r.nome, r.media])).toEqual([
      [1, "Caio", 5],
      [2, "Ana", 4.8],
      [3, "Bia", 4.2],
    ])
  })
})
