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

describe("geração de sessões", () => {
  it("gera as aulas do período e é idempotente", async () => {
    const coordenador = await criarUsuario("COORDENADOR")
    const professor = await criarUsuario("PROFESSOR")
    const [turma, oficina] = await Promise.all([criarTurma("Manhã"), criarOficina("Judô")])

    const horario = await request(app)
      .post("/horarios")
      .set("Authorization", coordenador.auth)
      .send({
        oficinaId: oficina.id,
        turmaId: turma.id,
        diaSemana: 1, // segunda-feira
        horaInicio: "08:00",
        horaFim: "09:00",
        vigenteDe: "2026-03-01",
        professorIds: [professor.usuario.id],
      })
    expect(horario.status).toBe(201)

    // Segundas de 01/03 a 15/03/2026: dias 2 e 9.
    const periodo = { de: "2026-03-01", ate: "2026-03-15" }
    const primeira = await request(app).post("/sessoes/gerar").set("Authorization", coordenador.auth).send(periodo)
    const segunda = await request(app).post("/sessoes/gerar").set("Authorization", coordenador.auth).send(periodo)

    expect(primeira.status).toBe(200)
    expect(primeira.body.criadas).toBe(2)
    expect(segunda.body.criadas).toBe(0)

    const sessoes = await prisma.sessaoOficina.findMany({ include: { professores: true }, orderBy: { data: "asc" } })
    expect(sessoes.map((s) => s.data.toISOString().slice(0, 10))).toEqual(["2026-03-02", "2026-03-09"])
    expect(sessoes.every((s) => s.professores[0]?.professorId === professor.usuario.id)).toBe(true)
  })

  it("pula os dias não letivos", async () => {
    const coordenador = await criarUsuario("COORDENADOR")
    const [turma, oficina] = await Promise.all([criarTurma("Tarde"), criarOficina("Artes")])
    await prisma.horarioRecorrente.create({
      data: {
        oficinaId: oficina.id,
        turmaId: turma.id,
        diaSemana: 1,
        horaInicio: "14:00",
        horaFim: "15:00",
        vigenteDe: dataUtc("2026-03-01"),
      },
    })
    await prisma.diaNaoLetivo.create({ data: { data: dataUtc("2026-03-02"), descricao: "Recesso" } })

    const res = await request(app)
      .post("/sessoes/gerar")
      .set("Authorization", coordenador.auth)
      .send({ de: "2026-03-01", ate: "2026-03-15" })

    expect(res.body.criadas).toBe(1)
  })
})

describe("agendamento de aulas", () => {
  const agendar = (auth: string, corpo: Record<string, unknown>) =>
    request(app).post("/horarios/agendamento").set("Authorization", auth).send(corpo)

  it("cria um horário por dia da semana e gera as aulas só do período", async () => {
    const coordenador = await criarUsuario("COORDENADOR")
    const professor = await criarUsuario("PROFESSOR")
    const [turma, oficina] = await Promise.all([criarTurma("Manhã"), criarOficina("Judô")])
    await prisma.diaNaoLetivo.create({ data: { data: dataUtc("2026-03-04"), descricao: "Recesso" } })

    // Segundas e quartas de 02/03 a 15/03/2026: dias 2, 4, 9 e 11; o dia 4 é não letivo.
    const res = await agendar(coordenador.auth, {
      oficinaId: oficina.id,
      turmaId: turma.id,
      diasSemana: [3, 1, 1],
      horaInicio: "08:00",
      horaFim: "09:00",
      vigenteDe: "2026-03-02",
      vigenteAte: "2026-03-15",
      professorIds: [professor.usuario.id],
    })

    expect(res.status).toBe(201)
    expect(res.body.horarios.map((h: { diaSemana: number }) => h.diaSemana)).toEqual([1, 3])
    expect(res.body.horarios.every((h: { vigenteAte: string }) => h.vigenteAte.startsWith("2026-03-15"))).toBe(true)
    expect(res.body.aulas).toEqual({ criadas: 3, jaExistentes: 0 })
    const sessoes = await prisma.sessaoOficina.findMany({ include: { professores: true }, orderBy: { data: "asc" } })
    expect(sessoes.map((s) => s.data.toISOString().slice(0, 10))).toEqual(["2026-03-02", "2026-03-09", "2026-03-11"])
    expect(sessoes.every((s) => s.professores[0]?.professorId === professor.usuario.id)).toBe(true)
  })

  it("não cria nada quando o professor tem conflito em um dos dias", async () => {
    const coordenador = await criarUsuario("COORDENADOR")
    const professor = await criarUsuario("PROFESSOR")
    const [turma, oficina] = await Promise.all([criarTurma("Tarde"), criarOficina("Artes")])
    const base = {
      oficinaId: oficina.id,
      turmaId: turma.id,
      horaInicio: "14:00",
      horaFim: "15:00",
      vigenteDe: "2026-03-02",
      vigenteAte: "2026-03-31",
      professorIds: [professor.usuario.id],
    }
    expect((await agendar(coordenador.auth, { ...base, diasSemana: [3] })).status).toBe(201)

    const conflito = await agendar(coordenador.auth, { ...base, diasSemana: [1, 3] })

    expect(conflito.status).toBe(409)
    expect(await prisma.horarioRecorrente.count()).toBe(1)
  })

  it("recusa período sem o dia escolhido, sem data final ou sem dias", async () => {
    const coordenador = await criarUsuario("COORDENADOR")
    const [turma, oficina] = await Promise.all([criarTurma("Manhã"), criarOficina("Música")])
    const base = { oficinaId: oficina.id, turmaId: turma.id, horaInicio: "08:00", horaFim: "09:00" }

    // 02/03/2026 é segunda; até quarta não há sábado.
    const semSabado = await agendar(coordenador.auth, {
      ...base,
      diasSemana: [6],
      vigenteDe: "2026-03-02",
      vigenteAte: "2026-03-04",
    })
    const semFim = await agendar(coordenador.auth, { ...base, diasSemana: [1], vigenteDe: "2026-03-02" })
    const semDias = await agendar(coordenador.auth, {
      ...base,
      diasSemana: [],
      vigenteDe: "2026-03-02",
      vigenteAte: "2026-03-31",
    })

    expect(semSabado.status).toBe(400)
    expect(semSabado.body.message).toMatch(/sábado/)
    expect(semFim.status).toBe(400)
    expect(semDias.status).toBe(400)
    expect(await prisma.horarioRecorrente.count()).toBe(0)
  })
})

describe("chamada e taxa de presença", () => {
  const prepararAula = async () => {
    const coordenador = await criarUsuario("COORDENADOR")
    const professor = await criarUsuario("PROFESSOR")
    const [turma, oficina] = await Promise.all([criarTurma("Manhã"), criarOficina("Música")])
    const criancas = await Promise.all(
      ["Alice", "Bento", "Caio", "Davi"].map((nome) => criarCrianca({ nome, turmaId: turma.id })),
    )
    await Promise.all(criancas.map((c) => matricular(c.id, oficina.id)))
    const sessao = await criarSessao({
      oficinaId: oficina.id,
      turmaId: turma.id,
      data: dataUtc("2026-03-02"),
      professorIds: [professor.usuario.id],
    })
    return { coordenador, professor, turma, oficina, criancas, sessao }
  }

  it("a chamada lista as crianças da turma com matrícula ativa", async () => {
    const { coordenador, turma, oficina, sessao } = await prepararAula()
    const semMatricula = await criarCrianca({ nome: "Sem matrícula", turmaId: turma.id })
    const outraTurma = await criarCrianca({ nome: "Outra turma" })
    await matricular(outraTurma.id, oficina.id)

    const res = await request(app).post(`/sessoes/${sessao.id}/chamada`).set("Authorization", coordenador.auth)

    expect(res.status).toBe(200)
    const nomes = res.body.presencas.map((p: { crianca: { nome: string } }) => p.crianca.nome)
    expect(nomes).toEqual(["Alice", "Bento", "Caio", "Davi"])
    expect(nomes).not.toContain(semMatricula.nome)
    expect(res.body.resumo).toEqual({ total: 4, presentes: 0, faltas: 0, pendentes: 4, semAvaliacao: 0 })
  })

  it("professor não escalado não opera a sessão", async () => {
    const { sessao } = await prepararAula()
    const outroProfessor = await criarUsuario("PROFESSOR")

    const res = await request(app).post(`/sessoes/${sessao.id}/chamada`).set("Authorization", outroProfessor.auth)
    expect(res.status).toBe(403)
  })

  it("calcula a taxa como presentes ÷ (presentes + faltas), ignorando pendentes", async () => {
    const { coordenador, professor, turma, criancas, sessao } = await prepararAula()
    await request(app).post(`/sessoes/${sessao.id}/chamada`).set("Authorization", professor.auth).expect(200)

    const [alice, bento, caio] = criancas
    const marcacao = await request(app)
      .put(`/sessoes/${sessao.id}/presencas`)
      .set("Authorization", professor.auth)
      .send({
        presencas: [
          { criancaId: alice.id, status: "PRESENTE" },
          { criancaId: bento.id, status: "PRESENTE" },
          { criancaId: caio.id, status: "FALTOU" },
        ],
      })
    expect(marcacao.status).toBe(200)
    expect(marcacao.body.resumo).toEqual({ total: 4, presentes: 2, faltas: 1, pendentes: 1, semAvaliacao: 2 })

    const freq = await request(app)
      .get(`/relatorios/frequencia?de=2026-03-01&ate=2026-03-31&agrupar=turma&turmaId=${turma.id}`)
      .set("Authorization", coordenador.auth)

    expect(freq.status).toBe(200)
    expect(freq.body.totais).toMatchObject({ presentes: 2, faltas: 1, pendentes: 1, taxaPresenca: 66.7 })
  })

  it("a sessão só vira REALIZADA sem presença pendente e com todos os presentes avaliados", async () => {
    const { professor, criancas, sessao } = await prepararAula()
    await request(app).post(`/sessoes/${sessao.id}/chamada`).set("Authorization", professor.auth).expect(200)

    const marcar = (status: string, comportamento?: number) =>
      request(app)
        .put(`/sessoes/${sessao.id}/presencas`)
        .set("Authorization", professor.auth)
        .send({ presencas: criancas.map((c) => ({ criancaId: c.id, status, comportamento })) })
    const statusSessao = async () => (await prisma.sessaoOficina.findUniqueOrThrow({ where: { id: sessao.id } })).status

    await marcar("PRESENTE").expect(200)
    expect(await statusSessao()).toBe("AGENDADA") // faltam as estrelas

    await marcar("PRESENTE", 4).expect(200)
    expect(await statusSessao()).toBe("REALIZADA")

    await marcar("PENDENTE").expect(200)
    expect((await prisma.sessaoOficina.findUniqueOrThrow({ where: { id: sessao.id } })).status).toBe("AGENDADA")
  })

  it("aulas canceladas não entram na frequência", async () => {
    const { coordenador, professor, turma, oficina, criancas, sessao } = await prepararAula()
    await request(app).post(`/sessoes/${sessao.id}/chamada`).set("Authorization", professor.auth).expect(200)
    await request(app)
      .put(`/sessoes/${sessao.id}/presencas`)
      .set("Authorization", professor.auth)
      .send({ presencas: [{ criancaId: criancas[0].id, status: "FALTOU" }] })
      .expect(200)

    const cancelada = await criarSessao({
      oficinaId: oficina.id,
      turmaId: turma.id,
      data: dataUtc("2026-03-09"),
      status: "CANCELADA",
    })
    await prisma.presenca.create({ data: { sessaoId: cancelada.id, criancaId: criancas[0].id, status: "PRESENTE" } })

    const freq = await request(app)
      .get(`/relatorios/frequencia?de=2026-03-01&ate=2026-03-31&criancaId=${criancas[0].id}`)
      .set("Authorization", coordenador.auth)

    expect(freq.body.totais).toMatchObject({ presentes: 0, faltas: 1, taxaPresenca: 0 })
  })
})
