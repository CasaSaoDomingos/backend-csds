import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { prisma } from "../../src/lib/prisma"
import { sessaoSelect } from "../../src/services/sessao.service"
import { resetDatabase } from "../support/database"
import { criarOficina, criarSessao, criarTurma, criarUsuario, dataUtc } from "../support/factories"

// O pg avisa (DeprecationWarning) quando uma conexão recebe uma consulta enquanto ainda executa outra.
// Numa transação isso acontecia sempre que o Prisma carregava relações; src/lib/prisma.ts põe as
// consultas de cada transação em fila.
const AVISO_DO_PG = "Calling client.query() when the client is already executing a query"

let avisos: string[] = []
const guardarAviso = (aviso: Error) => {
  avisos.push(aviso.message)
}

beforeEach(async () => {
  await resetDatabase()
  avisos = []
  process.on("warning", guardarAviso)
})

afterEach(() => {
  process.off("warning", guardarAviso)
})

// O Node entrega o aviso no ciclo seguinte do event loop: espera antes de conferir.
const avisosDoPg = async () => {
  await new Promise((resolve) => setImmediate(resolve))
  return avisos.filter((mensagem) => mensagem.includes(AVISO_DO_PG))
}

describe("consultas dentro de uma transação", () => {
  it("carregam as relações do select sem consultas simultâneas na mesma conexão", async () => {
    const { usuario } = await criarUsuario("PROFESSOR")
    const oficina = await criarOficina()
    const turma = await criarTurma()
    const sessao = await criarSessao({
      oficinaId: oficina.id,
      turmaId: turma.id,
      data: dataUtc("2026-03-10"),
      professorIds: [usuario.id],
    })

    const atualizada = await prisma.$transaction((tx) =>
      tx.sessaoOficina.update({
        where: { id: sessao.id },
        data: { observacao: "Trazer quimono.", alteradaPorId: usuario.id },
        select: sessaoSelect,
      }),
    )

    expect(atualizada.observacao).toBe("Trazer quimono.")
    expect(atualizada.oficina.id).toBe(oficina.id)
    expect(atualizada.turma.id).toBe(turma.id)
    expect(atualizada.alteradaPor?.id).toBe(usuario.id)
    expect(atualizada.professores.map((item) => item.professor.id)).toEqual([usuario.id])
    expect(await avisosDoPg()).toEqual([])
  })

  it("várias consultas pedidas ao mesmo tempo rodam uma depois da outra", async () => {
    const resultados = await prisma.$transaction((tx) =>
      Promise.all([1, 2, 3, 4].map((n) => tx.$queryRaw<{ n: number }[]>`SELECT ${n}::int AS n`)),
    )

    expect(resultados.map(([linha]) => linha.n)).toEqual([1, 2, 3, 4])
    expect(await avisosDoPg()).toEqual([])
  })

  it("uma consulta com erro desfaz a transação sem travar as que estavam na fila", async () => {
    const turma = await criarTurma("Turma original")

    const transacao = prisma.$transaction((tx) =>
      Promise.all([
        tx.turma.update({ where: { id: turma.id }, data: { nome: "Turma alterada" } }),
        tx.$queryRaw`SELECT 1 / 0`,
        tx.$queryRaw`SELECT 1`,
      ]),
    )

    await expect(transacao).rejects.toThrow()
    const depois = await prisma.turma.findUniqueOrThrow({ where: { id: turma.id } })
    expect(depois.nome).toBe("Turma original")
  })
})
