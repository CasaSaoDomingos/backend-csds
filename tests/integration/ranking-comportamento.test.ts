import request from "supertest"
import { beforeEach, describe, expect, it } from "vitest"
import app from "../../src/app"
import { prisma } from "../../src/lib/prisma"
import { resetDatabase } from "../support/database"
import { criarCrianca, criarOficina, criarSessao, criarTurma, criarUsuario, dataUtc } from "../support/factories"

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
})
