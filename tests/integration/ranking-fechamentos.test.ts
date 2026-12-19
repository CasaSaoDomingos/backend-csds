import request from "supertest"
import { beforeEach, describe, expect, it } from "vitest"
import app from "../../src/app"
import { prisma } from "../../src/lib/prisma"
import { resetDatabase } from "../support/database"
import { criarCrianca, criarOficina, criarSessao, criarTurma, criarUsuario, dataUtc } from "../support/factories"

beforeEach(resetDatabase)

const BASE = "/rankings/comportamento/fechamentos"

const fechar = (auth: string, body: unknown) =>
  request(app)
    .post(BASE)
    .set("Authorization", auth)
    .send(body as object)
const listar = (auth: string, query = "") => request(app).get(`${BASE}${query}`).set("Authorization", auth)
const detalhar = (auth: string, id: string) => request(app).get(`${BASE}/${id}`).set("Authorization", auth)
const reabrir = (auth: string, id: string, body: unknown) =>
  request(app)
    .post(`${BASE}/${id}/reabertura`)
    .set("Authorization", auth)
    .send(body as object)
const putPresencas = (auth: string, sessaoId: string, presencas: unknown) =>
  request(app).put(`/sessoes/${sessaoId}/presencas`).set("Authorization", auth).send({ presencas })

const presenca = (sessaoId: string, criancaId: string, comportamento: number | null = null) =>
  prisma.presenca.create({ data: { sessaoId, criancaId, status: "PRESENTE", comportamento } })

// Mínimo mensal padrão é 4 avaliações: 5 sessões de março já garantem a elegibilidade.
const MARCO = ["2026-03-03", "2026-03-05", "2026-03-10", "2026-03-12", "2026-03-17"].map(dataUtc)

// Turma com uma criança avaliada em março, pronta para entrar no fechamento mensal.
const cenarioMarco = async () => {
  const turma = await criarTurma("Manhã")
  const oficina = await criarOficina("Judô")
  const ana = await criarCrianca({ nome: "Ana", turmaId: turma.id })
  const sessoes = []
  for (const data of MARCO) {
    const s = await criarSessao({ oficinaId: oficina.id, turmaId: turma.id, data })
    await presenca(s.id, ana.id, 5)
    sessoes.push(s.id)
  }
  return { turma, oficina, ana, sessoes }
}

describe("fechamentos do ranking de comportamento", () => {
  it("exige autenticação e respeita os perfis", async () => {
    const prof = await criarUsuario("PROFESSOR")
    const coord = await criarUsuario("COORDENADOR")

    expect((await request(app).post(BASE).send({ ano: 2026, mes: 3 })).status).toBe(401)
    expect((await fechar(prof.auth, { ano: 2026, mes: 3 })).status).toBe(403)
    expect((await listar(prof.auth)).status).toBe(403)
    // Reabertura é exclusiva do ADMIN: nem a coordenação pode.
    expect((await reabrir(coord.auth, "qualquer", { motivo: "teste de permissão" })).status).toBe(403)
  })

  it("fecha o mês congelando o top da turma e recusa fechar duas vezes", async () => {
    const coord = await criarUsuario("COORDENADOR")
    await cenarioMarco()

    const criado = await fechar(coord.auth, { ano: 2026, mes: 3 })
    expect(criado.status).toBe(201)
    expect(criado.body).toMatchObject({ tipo: "mensal", ano: 2026, mes: 3, ativo: true, reabertoEm: null })
    const manha = criado.body.turmas.find((t: { turma: string }) => t.turma === "Manhã")
    expect(manha.ranking[0]).toMatchObject({ posicao: 1, nome: "Ana", media: 5, avaliacoes: 5 })

    // O período já tem fechamento ativo.
    expect((await fechar(coord.auth, { ano: 2026, mes: 3 })).status).toBe(409)

    const lista = await listar(coord.auth, "?ano=2026")
    expect(lista.status).toBe(200)
    expect(lista.body.data).toHaveLength(1)
    expect(lista.body.data[0]).toMatchObject({ id: criado.body.id, ativo: true, totalColocados: 1 })

    const detalhe = await detalhar(coord.auth, criado.body.id)
    expect(detalhe.status).toBe(200)
    expect(detalhe.body.turmas[0].ranking[0].nome).toBe("Ana")
  })

  it("só fecha período que já terminou", async () => {
    const coord = await criarUsuario("COORDENADOR")
    // Hoje é dezembro de 2026: dezembro ainda não acabou, nem o ano.
    expect((await fechar(coord.auth, { ano: 2026, mes: 12 })).status).toBe(400)
    expect((await fechar(coord.auth, { ano: 2026 })).status).toBe(400)
    expect((await fechar(coord.auth, {})).status).toBe(400)
  })

  it("o fechamento anual exige os meses com aulas já fechados", async () => {
    const coord = await criarUsuario("COORDENADOR")
    const turma = await criarTurma("Manhã")
    const oficina = await criarOficina("Judô")
    const ana = await criarCrianca({ nome: "Ana", turmaId: turma.id })

    // Aulas avaliadas em março e abril de 2025 (ano já encerrado).
    for (const data of ["2025-03-03", "2025-03-05"].map(dataUtc)) {
      const s = await criarSessao({ oficinaId: oficina.id, turmaId: turma.id, data })
      await presenca(s.id, ana.id, 5)
    }
    for (const data of ["2025-04-02", "2025-04-04"].map(dataUtc)) {
      const s = await criarSessao({ oficinaId: oficina.id, turmaId: turma.id, data })
      await presenca(s.id, ana.id, 4)
    }

    // Anual sem os meses fechados: 409 listando 03 e 04.
    const bloqueado = await fechar(coord.auth, { ano: 2025 })
    expect(bloqueado.status).toBe(409)
    expect(bloqueado.body.message).toMatch(/03.*04|04.*03/)

    expect((await fechar(coord.auth, { ano: 2025, mes: 3 })).status).toBe(201)
    expect((await fechar(coord.auth, { ano: 2025, mes: 4 })).status).toBe(201)

    const anual = await fechar(coord.auth, { ano: 2025 })
    expect(anual.status).toBe(201)
    expect(anual.body).toMatchObject({ tipo: "anual", mes: null })
  })

  it("a situação diz antes se o período pode ser fechado e por quê", async () => {
    const prof = await criarUsuario("PROFESSOR")
    const coord = await criarUsuario("COORDENADOR")
    const situacao = (auth: string, query: string) =>
      request(app).get(`${BASE}/situacao?${query}`).set("Authorization", auth)

    expect((await situacao(prof.auth, "ano=2026&mes=3")).status).toBe(403)
    expect((await situacao(coord.auth, "mes=3")).status).toBe(400)

    // Dezembro de 2026 ainda não terminou.
    const andamento = await situacao(coord.auth, "ano=2026&mes=12")
    expect(andamento.status).toBe(200)
    expect(andamento.body).toMatchObject({ tipo: "mensal", ano: 2026, mes: 12, podeFechar: false })
    expect(andamento.body.motivo).toMatch(/ainda não terminou/)

    await cenarioMarco()
    const livre = await situacao(coord.auth, "ano=2026&mes=3")
    expect(livre.body).toEqual({ tipo: "mensal", ano: 2026, mes: 3, podeFechar: true, motivo: null })

    // A resposta bate com o POST: depois de fechar, a situação passa a recusar.
    expect((await fechar(coord.auth, { ano: 2026, mes: 3 })).status).toBe(201)
    const fechado = await situacao(coord.auth, "ano=2026&mes=3")
    expect(fechado.body).toMatchObject({ podeFechar: false, motivo: "Este período já está fechado." })

    // Anual de 2025 sem aulas avaliadas: pode fechar. O de 2026 ainda não terminou.
    expect((await situacao(coord.auth, "ano=2025")).body).toMatchObject({ tipo: "anual", mes: null, podeFechar: true })
    expect((await situacao(coord.auth, "ano=2026")).body.podeFechar).toBe(false)
  })

  it("a situação do anual lista os meses que faltam fechar", async () => {
    const coord = await criarUsuario("COORDENADOR")
    const turma = await criarTurma("Manhã")
    const oficina = await criarOficina("Judô")
    const ana = await criarCrianca({ nome: "Ana", turmaId: turma.id })
    const s = await criarSessao({ oficinaId: oficina.id, turmaId: turma.id, data: dataUtc("2025-05-06") })
    await presenca(s.id, ana.id, 5)

    const pendente = await request(app).get(`${BASE}/situacao?ano=2025`).set("Authorization", coord.auth)
    expect(pendente.body).toMatchObject({
      podeFechar: false,
      motivo: "Feche antes os meses com aulas ainda abertos: 05.",
    })
  })

  it("bloqueia a correção de estrelas em período fechado e libera após reabrir", async () => {
    const admin = await criarUsuario("ADMIN")
    const coord = await criarUsuario("COORDENADOR")
    const { ana, sessoes } = await cenarioMarco()
    const sessao = sessoes[0]

    // Antes do fechamento, corrigir estrela é permitido.
    expect(
      (await putPresencas(coord.auth, sessao, [{ criancaId: ana.id, status: "PRESENTE", comportamento: 4 }])).status,
    ).toBe(200)

    const fechamento = await fechar(coord.auth, { ano: 2026, mes: 3 })
    expect(fechamento.status).toBe(201)

    // Mudar a estrela do período fechado: 409.
    const bloqueada = await putPresencas(coord.auth, sessao, [
      { criancaId: ana.id, status: "PRESENTE", comportamento: 2 },
    ])
    expect(bloqueada.status).toBe(409)
    // Reenviar a mesma estrela não é mudança: continua permitido.
    expect(
      (await putPresencas(coord.auth, sessao, [{ criancaId: ana.id, status: "PRESENTE", comportamento: 4 }])).status,
    ).toBe(200)

    // Reabrir (ADMIN) libera a edição de novo.
    const reaberto = await reabrir(admin.auth, fechamento.body.id, { motivo: "Corrigir lançamento indevido." })
    expect(reaberto.status).toBe(200)
    expect(reaberto.body).toMatchObject({ ativo: false })
    expect(reaberto.body.reabertoPor).toBe(admin.usuario.nome)

    expect(
      (await putPresencas(coord.auth, sessao, [{ criancaId: ana.id, status: "PRESENTE", comportamento: 2 }])).status,
    ).toBe(200)

    // Reabrir de novo o mesmo fechamento: 409.
    expect((await reabrir(admin.auth, fechamento.body.id, { motivo: "De novo não." })).status).toBe(409)
  })

  it("o banco impede apagar ou alterar um fechamento congelado", async () => {
    const coord = await criarUsuario("COORDENADOR")
    await cenarioMarco()
    const fechamento = await fechar(coord.auth, { ano: 2026, mes: 3 })
    const id = fechamento.body.id as string

    // Trigger de imutabilidade: nem apagar o fechamento, nem mexer nos itens congelados.
    await expect(prisma.fechamentoRanking.delete({ where: { id } })).rejects.toThrow()
    await expect(
      prisma.fechamentoRankingItem.updateMany({ where: { fechamentoId: id }, data: { media: 1 } }),
    ).rejects.toThrow()
  })
})
