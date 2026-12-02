import request from "supertest"
import { beforeEach, describe, expect, it } from "vitest"
import app from "../../src/app"
import { prisma } from "../../src/lib/prisma"
import { todayDateOnly } from "../../src/lib/datetime"
import { resetDatabase } from "../support/database"
import { criarCrianca, criarOficina, criarSessao, criarTurma, criarUsuario, matricular } from "../support/factories"

beforeEach(resetDatabase)

// Aula de hoje com duas crianças e a lista de chamada aberta.
const montar = async () => {
  const professor = await criarUsuario("PROFESSOR")
  const [turma, oficina] = await Promise.all([criarTurma("Manhã"), criarOficina("Judô")])
  const [ana, bia] = await Promise.all(["Ana", "Bia"].map((nome) => criarCrianca({ nome, turmaId: turma.id })))
  await Promise.all([ana, bia].map((c) => matricular(c.id, oficina.id)))
  const sessao = await criarSessao({
    oficinaId: oficina.id,
    turmaId: turma.id,
    data: todayDateOnly(),
    professorIds: [professor.usuario.id],
  })
  await request(app).post(`/sessoes/${sessao.id}/chamada`).set("Authorization", professor.auth).expect(200)

  const marcar = (presencas: Record<string, unknown>[], auth = professor.auth) =>
    request(app).put(`/sessoes/${sessao.id}/presencas`).set("Authorization", auth).send({ presencas })
  const estrelas = async (criancaId: string) =>
    (await prisma.presenca.findFirstOrThrow({ where: { sessaoId: sessao.id, criancaId } })).comportamento
  const statusSessao = async () => (await prisma.sessaoOficina.findUniqueOrThrow({ where: { id: sessao.id } })).status

  return { professor, ana, bia, sessao, marcar, estrelas, statusSessao }
}

describe("estrelas de comportamento na chamada", () => {
  it("rejeita valores fora de 1 a 5 ou não inteiros", async () => {
    const { ana, marcar } = await montar()
    for (const comportamento of [0, 6, 2.5, "3", true]) {
      const res = await marcar([{ criancaId: ana.id, status: "PRESENTE", comportamento }])
      expect(res.status).toBe(400)
    }
  })

  it("só presentes recebem estrelas", async () => {
    const { ana, marcar } = await montar()
    expect((await marcar([{ criancaId: ana.id, status: "FALTOU", comportamento: 3 }])).status).toBe(400)
    expect((await marcar([{ criancaId: ana.id, status: "PENDENTE", comportamento: 3 }])).status).toBe(400)
  })

  it("mostra quantos presentes faltam avaliar e conclui ao avaliar o último", async () => {
    const { ana, bia, marcar, statusSessao } = await montar()

    const parcial = await marcar([
      { criancaId: ana.id, status: "PRESENTE", comportamento: 5 },
      { criancaId: bia.id, status: "PRESENTE" },
    ])
    expect(parcial.status).toBe(200)
    expect(parcial.body.resumo).toMatchObject({ presentes: 2, pendentes: 0, semAvaliacao: 1 })
    expect(await statusSessao()).toBe("AGENDADA")

    const final = await marcar([{ criancaId: bia.id, status: "PRESENTE", comportamento: 3 }])
    expect(final.body.resumo.semAvaliacao).toBe(0)
    const porNome = Object.fromEntries(
      final.body.presencas.map((p: { crianca: { nome: string }; comportamento: number | null }) => [
        p.crianca.nome,
        p.comportamento,
      ]),
    )
    expect(porNome).toEqual({ Ana: 5, Bia: 3 })
    expect(await statusSessao()).toBe("REALIZADA")
  })

  it("salvar sem o campo mantém as estrelas; virar falta apaga; null apaga", async () => {
    const { ana, marcar, estrelas } = await montar()
    await marcar([{ criancaId: ana.id, status: "PRESENTE", comportamento: 4 }]).expect(200)

    await marcar([{ criancaId: ana.id, status: "PRESENTE" }]).expect(200)
    expect(await estrelas(ana.id)).toBe(4)

    await marcar([{ criancaId: ana.id, status: "PRESENTE", comportamento: 2 }]).expect(200)
    expect(await estrelas(ana.id)).toBe(2)

    await marcar([{ criancaId: ana.id, status: "FALTOU" }]).expect(200)
    expect(await estrelas(ana.id)).toBeNull()

    // Voltar a presente não recupera a avaliação antiga.
    await marcar([{ criancaId: ana.id, status: "PRESENTE" }]).expect(200)
    expect(await estrelas(ana.id)).toBeNull()

    await marcar([{ criancaId: ana.id, status: "PRESENTE", comportamento: 5 }]).expect(200)
    await marcar([{ criancaId: ana.id, status: "PRESENTE", comportamento: null }]).expect(200)
    expect(await estrelas(ana.id)).toBeNull()
  })

  it("professor não escalado recebe 403", async () => {
    const { ana, marcar } = await montar()
    const outro = await criarUsuario("PROFESSOR")
    const res = await marcar([{ criancaId: ana.id, status: "PRESENTE", comportamento: 5 }], outro.auth)
    expect(res.status).toBe(403)
  })

  it("a auditoria registra a mudança das estrelas", async () => {
    const { ana, sessao, marcar } = await montar()
    await marcar([{ criancaId: ana.id, status: "PRESENTE", comportamento: 4 }]).expect(200)

    const linha = await prisma.auditoria.findFirstOrThrow({
      where: { acao: "REGISTRAR_PRESENCA", entidadeId: sessao.id },
    })
    expect(linha.alteracoes).toEqual({
      [ana.id]: { de: "PENDENTE", para: "PRESENTE" },
      [`${ana.id}.comportamento`]: { de: null, para: 4 },
    })
  })
})

describe("restrições no banco", () => {
  it("o banco recusa estrelas fora de 1 a 5 e estrelas para quem não está presente", async () => {
    const { ana, sessao } = await montar()
    const onde = { criancaId_sessaoId: { criancaId: ana.id, sessaoId: sessao.id } }

    for (const comportamento of [0, 6]) {
      await expect(
        prisma.presenca.update({ where: onde, data: { status: "PRESENTE", comportamento } }),
      ).rejects.toThrow()
    }
    await expect(
      prisma.presenca.update({ where: onde, data: { status: "FALTOU", comportamento: 3 } }),
    ).rejects.toThrow()
  })

  it("sessões já realizadas antes da funcionalidade continuam REALIZADA", async () => {
    const [turma, oficina] = await Promise.all([criarTurma("Tarde"), criarOficina("Xadrez")])
    const crianca = await criarCrianca({ turmaId: turma.id })
    const antiga = await criarSessao({
      oficinaId: oficina.id,
      turmaId: turma.id,
      data: todayDateOnly(),
      status: "REALIZADA",
    })
    await prisma.presenca.create({ data: { sessaoId: antiga.id, criancaId: crianca.id, status: "PRESENTE" } })

    const coord = await criarUsuario("COORDENADOR")
    const res = await request(app).get(`/sessoes/${antiga.id}/presencas`).set("Authorization", coord.auth)
    expect(res.body.sessao.status).toBe("REALIZADA")
    expect(res.body.resumo.semAvaliacao).toBe(1)
  })
})
