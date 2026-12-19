import request from "supertest"
import { beforeEach, describe, expect, it } from "vitest"
import app from "../../src/app"
import { prisma } from "../../src/lib/prisma"
import { comAuditoria } from "../../src/lib/auditoria"
import { todayDateOnly, toDateString } from "../../src/lib/datetime"
import { resetDatabase } from "../support/database"
import {
  criarCrianca,
  criarOficina,
  criarSessao,
  criarTurma,
  criarUsuario,
  matricular,
  SENHA_PADRAO,
} from "../support/factories"

beforeEach(resetDatabase)

const fichaMinima = {
  nome: "Ana Clara Souza",
  dataNascimento: "2016-04-12",
  nomeMae: "Joana Souza",
  bairro: "Centro",
  cidade: "Campina Grande",
  consentimentoLgpd: true,
}

const todasAsLinhas = async () => JSON.stringify(await prisma.auditoria.findMany())

describe("gravação na mesma transação", () => {
  it("se a operação falha, nenhuma auditoria é gravada", async () => {
    const coord = await criarUsuario("COORDENADOR")
    await criarTurma("Manhã")
    const res = await request(app).post("/turmas").set("Authorization", coord.auth).send({ nome: "Manhã" })
    expect(res.status).toBe(400)

    await expect(
      comAuditoria(
        async () => {
          throw new Error("falha na operação")
        },
        () => ({ acao: "CRIAR", entidade: "turma" }),
      ),
    ).rejects.toThrow("falha na operação")
    expect(await prisma.auditoria.count()).toBe(0)
  })

  it("se a auditoria falha, a operação é desfeita", async () => {
    await expect(
      comAuditoria(
        (tx) => tx.turma.create({ data: { nome: "Tarde" } }),
        // entidade maior que a coluna (40): o INSERT da auditoria falha.
        () => ({ acao: "CRIAR", entidade: "x".repeat(41) as "turma" }),
      ),
    ).rejects.toThrow()
    expect(await prisma.turma.count({ where: { nome: "Tarde" } })).toBe(0)
  })

  it("o banco impede alterar ou apagar a auditoria", async () => {
    const coord = await criarUsuario("COORDENADOR")
    await request(app).post("/turmas").set("Authorization", coord.auth).send({ nome: "Manhã" }).expect(201)
    const linha = await prisma.auditoria.findFirstOrThrow()

    await expect(prisma.auditoria.update({ where: { id: linha.id }, data: { descricao: "x" } })).rejects.toThrow(
      /não pode ser alterada/,
    )
    await expect(prisma.auditoria.delete({ where: { id: linha.id } })).rejects.toThrow(/não pode ser alterada/)
    expect(await prisma.auditoria.count()).toBe(1)
  })
})

describe("o que é registrado", () => {
  it("editar a ficha registra quem alterou e quais campos, sem valores sensíveis", async () => {
    const coord = await criarUsuario("COORDENADOR")
    const criada = await request(app).post("/criancas").set("Authorization", coord.auth).send(fichaMinima)
    const id = criada.body.crianca.id

    await request(app)
      .put(`/criancas/${id}`)
      .set("Authorization", coord.auth)
      .send({ bairro: "Liberdade", cpf: "529.982.247-25", asma: true, tratamentoMedico: "Bombinha diária" })
      .expect(200)

    const edicao = await prisma.auditoria.findFirstOrThrow({ where: { entidade: "crianca", acao: "EDITAR" } })
    expect(edicao.usuarioId).toBe(coord.usuario.id)
    expect(edicao.entidadeId).toBe(id)
    expect(edicao.alteracoes).toEqual({
      bairro: { de: "Centro", para: "Liberdade" },
      cpf: { sensivel: true },
      asma: { sensivel: true },
      tratamentoMedico: { sensivel: true },
    })

    const tudo = await todasAsLinhas()
    expect(tudo).not.toContain("52998224725")
    expect(tudo).not.toContain("Bombinha")
  })

  it("os dados do medicamento controlado entram na auditoria sem o valor", async () => {
    const coord = await criarUsuario("COORDENADOR")
    const criada = await request(app).post("/criancas").set("Authorization", coord.auth).send(fichaMinima)

    await request(app)
      .put(`/criancas/${criada.body.crianca.id}`)
      .set("Authorization", coord.auth)
      .send({ medicamentoControlado: "Remédio Y", medicamentoDosagem: "10 mg", providenciasTratamento: "Repouso" })
      .expect(200)

    const edicao = await prisma.auditoria.findFirstOrThrow({ where: { entidade: "crianca", acao: "EDITAR" } })
    expect(edicao.alteracoes).toEqual({
      medicamentoControlado: { sensivel: true },
      medicamentoDosagem: { sensivel: true },
      providenciasTratamento: { sensivel: true },
    })
    expect(await todasAsLinhas()).not.toContain("Remédio Y")
  })

  it("nenhuma senha nem hash vai para a auditoria", async () => {
    const admin = await criarUsuario("ADMIN")
    const senha = "senha-secreta-123"
    const novo = await request(app)
      .post("/usuarios")
      .set("Authorization", admin.auth)
      .send({ nome: "Pedro Lima", email: "pedro@teste.org", senha, confirmarSenha: senha })
      .expect(201)

    const novaSenha = "outra-senha-456"
    await request(app)
      .put(`/usuarios/${novo.body.usuario.id}`)
      .set("Authorization", admin.auth)
      .send({ senha: novaSenha, confirmarSenha: novaSenha, nome: "Pedro Lima Neto" })
      .expect(200)

    const { senhaHash } = await prisma.usuario.findUniqueOrThrow({ where: { id: novo.body.usuario.id } })
    const tudo = await todasAsLinhas()
    for (const proibido of [senha, novaSenha, senhaHash, "senhaHash"]) expect(tudo).not.toContain(proibido)

    const edicao = await prisma.auditoria.findFirstOrThrow({ where: { entidade: "usuario", acao: "EDITAR" } })
    expect(edicao.descricao).toBe("Senha alterada.")
    expect(edicao.alteracoes).toEqual({ nome: { de: "Pedro Lima", para: "Pedro Lima Neto" } })
  })

  it("registra login com sucesso e com falha", async () => {
    const prof = await criarUsuario("PROFESSOR")
    const login = (email: string, senha: string) => request(app).post("/auth/login").send({ email, senha })

    await login(prof.usuario.email, SENHA_PADRAO).expect(200)
    await login(prof.usuario.email, "senha-errada").expect(401)
    await login("ninguem@teste.org", "senha-errada").expect(401)

    const linhas = await prisma.auditoria.findMany({ orderBy: { createdAt: "asc" } })
    expect(linhas.map((l) => [l.acao, l.usuarioId, l.descricao])).toEqual([
      ["LOGIN", prof.usuario.id, null],
      ["LOGIN_FALHOU", prof.usuario.id, "Senha incorreta."],
      ["LOGIN_FALHOU", null, "E-mail não cadastrado."],
    ])
    // A senha digitada e o e-mail inexistente não são guardados.
    const tudo = JSON.stringify(linhas)
    expect(tudo).not.toContain("senha-errada")
    expect(tudo).not.toContain("ninguem@teste.org")
  })

  it("registra quem marcou a chamada", async () => {
    const prof = await criarUsuario("PROFESSOR")
    const [turma, oficina] = await Promise.all([criarTurma("Manhã"), criarOficina("Judô")])
    const crianca = await criarCrianca({ turmaId: turma.id })
    await matricular(crianca.id, oficina.id)
    const sessao = await criarSessao({
      oficinaId: oficina.id,
      turmaId: turma.id,
      data: todayDateOnly(),
      professorIds: [prof.usuario.id],
    })

    await request(app).post(`/sessoes/${sessao.id}/chamada`).set("Authorization", prof.auth).expect(200)
    await request(app)
      .put(`/sessoes/${sessao.id}/presencas`)
      .set("Authorization", prof.auth)
      .send({ presencas: [{ criancaId: crianca.id, status: "FALTOU" }] })
      .expect(200)

    const registro = await prisma.auditoria.findFirstOrThrow({ where: { acao: "REGISTRAR_PRESENCA" } })
    expect(registro).toMatchObject({ usuarioId: prof.usuario.id, entidade: "sessao", entidadeId: sessao.id })
    expect(registro.alteracoes).toEqual({ [crianca.id]: { de: "PENDENTE", para: "FALTOU" } })
  })
})

describe("GET /auditoria", () => {
  it("é exclusivo de ADMIN", async () => {
    for (const role of ["COORDENADOR", "PROFESSOR"] as const) {
      const { auth } = await criarUsuario(role)
      expect((await request(app).get("/auditoria").set("Authorization", auth)).status).toBe(403)
    }
    expect((await request(app).get("/auditoria")).status).toBe(401)
  })

  it("não há rota para editar nem apagar", async () => {
    const admin = await criarUsuario("ADMIN")
    for (const metodo of ["post", "put", "delete"] as const) {
      expect((await request(app)[metodo]("/auditoria").set("Authorization", admin.auth)).status).toBe(404)
    }
  })

  it("filtra por usuário, entidade, ação e período, com paginação", async () => {
    const admin = await criarUsuario("ADMIN")
    const coord = await criarUsuario("COORDENADOR")
    await request(app).post("/turmas").set("Authorization", coord.auth).send({ nome: "Manhã" }).expect(201)
    await request(app).post("/oficinas").set("Authorization", coord.auth).send({ nome: "Judô" }).expect(201)
    await request(app).post("/oficinas").set("Authorization", admin.auth).send({ nome: "Xadrez" }).expect(201)

    const listar = (query: string) => request(app).get(`/auditoria?${query}`).set("Authorization", admin.auth)

    const todas = await listar("")
    expect(todas.status).toBe(200)
    expect(todas.body.meta.total).toBe(3)
    expect(todas.body.data[0]).toMatchObject({ acao: "CRIAR", entidade: "oficina", usuario: { id: admin.usuario.id } })

    expect((await listar(`usuarioId=${coord.usuario.id}`)).body.meta.total).toBe(2)
    expect((await listar("entidade=oficina")).body.meta.total).toBe(2)
    expect((await listar("acao=CRIAR&entidade=turma")).body.meta.total).toBe(1)

    const hoje = toDateString(todayDateOnly())
    expect((await listar(`de=${hoje}&ate=${hoje}`)).body.meta.total).toBe(3)
    expect((await listar("de=2020-01-01&ate=2020-01-31")).body.meta.total).toBe(0)

    const pagina = await listar("limit=2&page=2")
    expect(pagina.body.data).toHaveLength(1)
    expect(pagina.body.meta).toMatchObject({ page: 2, limit: 2, total: 3, totalPages: 2 })
  })

  it("traz o nome de cada registro citado, para a tela não mostrar códigos", async () => {
    const admin = await criarUsuario("ADMIN")
    const coord = await criarUsuario("COORDENADOR")
    const [manha, tarde] = await Promise.all([criarTurma("Manhã"), criarTurma("Tarde")])
    const crianca = await criarCrianca({ nome: "Ana Lima", turmaId: manha.id })
    await request(app)
      .post(`/criancas/${crianca.id}/transferencias`)
      .set("Authorization", coord.auth)
      .send({ turmaId: tarde.id, motivo: "Mudou de horário na escola." })
      .expect(201)

    const res = await request(app).get("/auditoria?acao=TRANSFERIR").set("Authorization", admin.auth)
    expect(res.status).toBe(200)
    expect(res.body.data[0].alteracoes).toEqual({ turmaId: { de: manha.id, para: tarde.id } })
    expect(res.body.data[0].nomes).toEqual({ [crianca.id]: "Ana Lima", [manha.id]: "Manhã", [tarde.id]: "Tarde" })
  })

  it("rejeita filtros inválidos", async () => {
    const admin = await criarUsuario("ADMIN")
    for (const query of ["acao=APAGAR_TUDO", "entidade=senhas", "de=ontem", "de=2026-02-10&ate=2026-02-01"]) {
      expect((await request(app).get(`/auditoria?${query}`).set("Authorization", admin.auth)).status).toBe(400)
    }
  })
})
