import request from "supertest"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import app from "../../src/app"
import { toDateString, todayDateOnly } from "../../src/lib/datetime"
import { resetDatabase } from "../support/database"
import { operacoesCobertas, operacoesDocumentadas, verificarContrato } from "../support/contrato"
import { criarUsuario, SENHA_PADRAO } from "../support/factories"
import { emailsDeTeste } from "../../src/lib/email"
import { gerarApiKey } from "../../src/lib/integracao"
import { prisma } from "../../src/lib/prisma"

// Percorre TODAS as rotas da API, em uma ordem que monta os dados necessários,
// e confere cada resposta contra docs/openapi.yaml em modo estrito.

type Usuario = Awaited<ReturnType<typeof criarUsuario>>
let admin: Usuario
let coordenador: Usuario
let professor: Usuario
const ids: Record<string, string> = {}
const hoje = toDateString(todayDateOnly())

type Metodo = "GET" | "POST" | "PUT" | "DELETE"

// Chama a rota e valida a resposta. `rota` é o caminho documentado, com {parâmetros}.
const chamar = async (
  metodo: Metodo,
  rota: string,
  opcoes: {
    auth?: Usuario | null
    params?: Record<string, string>
    query?: string
    body?: unknown
    status?: number
    headers?: Record<string, string>
  } = {},
) => {
  const url =
    rota.replace(/\{(\w+)\}/g, (_, nome: string) => {
      const valor = opcoes.params?.[nome]
      if (!valor) throw new Error(`Parâmetro ${nome} ausente para ${rota}`)
      return valor
    }) + (opcoes.query ? `?${opcoes.query}` : "")

  let req = request(app)[metodo.toLowerCase() as "get" | "post" | "put" | "delete"](url)
  const auth = opcoes.auth === undefined ? coordenador : opcoes.auth
  if (auth) req = req.set("Authorization", auth.auth)
  for (const [nome, valor] of Object.entries(opcoes.headers ?? {})) req = req.set(nome, valor)
  const res = opcoes.body === undefined ? await req : await req.send(opcoes.body as object)

  expect(res.status, `${metodo} ${url}: ${JSON.stringify(res.body)}`).toBe(opcoes.status ?? expect.any(Number))
  verificarContrato(res, metodo, rota)
  return res
}

beforeAll(async () => {
  await resetDatabase()
  ;[admin, coordenador, professor] = await Promise.all([
    criarUsuario("ADMIN"),
    criarUsuario("COORDENADOR"),
    criarUsuario("PROFESSOR"),
  ])
})

describe("contrato OpenAPI: todas as rotas", () => {
  it("autenticação e usuários", async () => {
    const entrada = await chamar("POST", "/auth/login", {
      auth: null,
      body: { email: coordenador.usuario.email, senha: SENHA_PADRAO },
      status: 200,
    })
    await chamar("POST", "/auth/login", { auth: null, body: { email: "x@y.org", senha: "errada" }, status: 401 })
    const renovada = await chamar("POST", "/auth/refresh", {
      auth: null,
      body: { refreshToken: entrada.body.refreshToken },
      status: 200,
    })
    await chamar("POST", "/auth/refresh", { auth: null, body: { refreshToken: "invalido" }, status: 401 })
    await chamar("POST", "/auth/refresh", { auth: null, body: {}, status: 400 })
    await chamar("POST", "/auth/logout", {
      auth: null,
      body: { refreshToken: renovada.body.refreshToken },
      status: 200,
    })
    await chamar("POST", "/auth/esqueci-senha", { auth: null, body: { email: professor.usuario.email }, status: 200 })
    await chamar("POST", "/auth/esqueci-senha", { auth: null, body: {}, status: 400 })
    await chamar("POST", "/auth/redefinir-senha", {
      auth: null,
      body: { tokenRecuperacao: "inexistente", novaSenha: "senha-nova-123", confirmarSenha: "senha-nova-123" },
      status: 400,
    })
    // Redefinir encerra as sessões: usa uma conta só para isto.
    const avulso = await criarUsuario("PROFESSOR")
    await chamar("POST", "/auth/esqueci-senha", { auth: null, body: { email: avulso.usuario.email }, status: 200 })
    const tokenRecuperacao = /token=([\w-]+)/.exec(emailsDeTeste.at(-1)?.texto ?? "")?.[1]
    await chamar("POST", "/auth/redefinir-senha", {
      auth: null,
      body: { tokenRecuperacao, novaSenha: "senha-nova-123", confirmarSenha: "senha-nova-123" },
      status: 200,
    })
    await chamar("GET", "/auth/me", { status: 200 })
    await chamar("GET", "/auth/me", { auth: null, status: 401 })

    await chamar("GET", "/usuarios", { auth: admin, status: 200 })
    await chamar("GET", "/usuarios", { auth: professor, status: 403 })
    await chamar("GET", "/usuarios/professores", { status: 200 })
    await chamar("GET", "/usuarios/professores", { auth: professor, status: 403 })
    const criado = await chamar("POST", "/usuarios", {
      auth: admin,
      body: {
        nome: "Nova Pessoa",
        email: "nova@teste.org",
        telefone: "(83) 99999-0000",
        senha: "senha-forte-1",
        confirmarSenha: "senha-forte-1",
      },
      status: 201,
    })
    ids.usuario = criado.body.usuario.id
    const p = { id: ids.usuario }
    await chamar("GET", "/usuarios/{id}", { auth: admin, params: p, status: 200 })
    await chamar("PUT", "/usuarios/{id}", { auth: admin, params: p, body: { nome: "Nova Pessoa Silva" }, status: 200 })
    await chamar("DELETE", "/usuarios/{id}", { auth: admin, params: p, status: 200 })
    await chamar("POST", "/usuarios", { auth: admin, body: { nome: "X" }, status: 400 })
  })

  it("turmas, oficinas e domínios", async () => {
    ids.turma = (await chamar("POST", "/turmas", { body: { nome: "Manhã" }, status: 201 })).body.turma.id
    ids.turma2 = (await chamar("POST", "/turmas", { body: { nome: "Tarde" }, status: 201 })).body.turma.id
    await chamar("GET", "/turmas", { status: 200 })
    await chamar("GET", "/turmas/{id}", { params: { id: ids.turma }, status: 200 })
    await chamar("PUT", "/turmas/{id}", { params: { id: ids.turma }, body: { nome: "Manhã A" }, status: 200 })

    ids.oficina = (
      await chamar("POST", "/oficinas", { body: { nome: "Judô", local: "Quadra" }, status: 201 })
    ).body.oficina.id
    const extra = (await chamar("POST", "/oficinas", { body: { nome: "Xadrez" }, status: 201 })).body.oficina.id
    await chamar("GET", "/oficinas", { status: 200 })
    await chamar("GET", "/oficinas/{id}", { params: { id: ids.oficina }, status: 200 })
    await chamar("PUT", "/oficinas/{id}", {
      params: { id: ids.oficina },
      body: { descricao: "Artes marciais" },
      status: 200,
    })
    await chamar("DELETE", "/oficinas/{id}", { params: { id: extra }, status: 200 })
    await chamar("GET", "/oficinas/{id}", { params: { id: "inexistente" }, status: 404 })

    const esc = await chamar("POST", "/dominios/escolaridades", {
      body: { nome: "Fundamental incompleto", ordem: 2, baixa: true },
      status: 201,
    })
    ids.escolaridade = esc.body.escolaridade.id
    await chamar("PUT", "/dominios/escolaridades/{id}", {
      params: { id: ids.escolaridade },
      body: { ordem: 3 },
      status: 200,
    })
    const mor = await chamar("POST", "/dominios/tipos-moradia", { body: { nome: "Cedida" }, status: 201 })
    ids.moradia = mor.body.tipoMoradia.id
    await chamar("PUT", "/dominios/tipos-moradia/{id}", {
      params: { id: ids.moradia },
      body: { precaria: true },
      status: 200,
    })
  })

  it("responsáveis e crianças", async () => {
    const resp = await chamar("POST", "/responsaveis", {
      body: { nome: "Joana Souza", celular: "(83) 99999-0000", email: "joana@exemplo.org" },
      status: 201,
    })
    ids.responsavel = resp.body.responsavel.id
    const avulso = (
      await chamar("POST", "/responsaveis", { body: { nome: "Avulso Lima", celular: "8333330000" }, status: 201 })
    ).body.responsavel.id
    await chamar("GET", "/responsaveis", { status: 200 })
    await chamar("PUT", "/responsaveis/{id}", {
      params: { id: ids.responsavel },
      body: { endereco: "Rua A, 10" },
      status: 200,
    })
    await chamar("DELETE", "/responsaveis/{id}", { params: { id: avulso }, status: 200 })

    const crianca = await chamar("POST", "/criancas", {
      status: 201,
      body: {
        consentimentoLgpd: true,
        nome: "Ana Clara Souza",
        dataNascimento: "2016-04-12",
        dataIngresso: hoje,
        nomeMae: "Joana Souza",
        bairro: "Centro",
        cidade: "Campina Grande",
        uf: "pb",
        cpf: "529.982.247-25",
        sexo: "F",
        corRaca: "Parda",
        turmaId: ids.turma,
        escolaridadeMaeId: ids.escolaridade,
        tipoMoradiaId: ids.moradia,
        totalPessoasCasa: 6,
        recebeBolsaFamilia: true,
        restricoesAlimentares: ["Intolerância à lactose"],
        asma: true,
      },
    })
    ids.crianca = crianca.body.crianca.id
    const p = { id: ids.crianca }
    ids.crianca2 = (
      await chamar("POST", "/criancas", {
        status: 201,
        body: {
          consentimentoLgpd: true,
          nome: "Bruno Lima",
          dataNascimento: "2014-01-20",
          nomeMae: "Rita Lima",
          bairro: "Liberdade",
          cidade: "Campina Grande",
        },
      })
    ).body.crianca.id

    await chamar("GET", "/criancas", { status: 200 })
    await chamar("GET", "/criancas", { auth: professor, status: 200 })
    await chamar("GET", "/criancas", { auth: professor, query: "bairro=Centro", status: 403 })
    await chamar("GET", "/criancas/{id}", { params: p, status: 200 })
    await chamar("GET", "/criancas/{id}", { auth: professor, params: p, status: 200 })
    await chamar("PUT", "/criancas/{id}", {
      params: p,
      body: { serie: "4º ano", escolaOrigem: "Escola X" },
      status: 200,
    })
    await chamar("POST", "/criancas", { body: { consentimentoLgpd: true }, status: 400 })

    await chamar("POST", "/criancas/{id}/historico", {
      params: p,
      body: { tipo: "Observação", descricao: "Participou bem.", dataEvento: hoje },
      status: 201,
    })
    await chamar("GET", "/criancas/{id}/historico", { params: p, status: 200 })

    await chamar("POST", "/criancas/{id}/responsaveis", {
      params: p,
      body: { responsavelId: ids.responsavel, parentesco: "MAE", principal: true },
      status: 201,
    })
    const v = { id: ids.crianca, responsavelId: ids.responsavel }
    await chamar("PUT", "/criancas/{id}/responsaveis/{responsavelId}", {
      params: v,
      body: { contatoEmergencia: true },
      status: 200,
    })
    await chamar("GET", "/responsaveis/{id}", { params: { id: ids.responsavel }, status: 200 })
    await chamar("GET", "/criancas/{id}", { auth: professor, params: p, status: 200 })
    await chamar("DELETE", "/criancas/{id}/responsaveis/{responsavelId}", { params: v, status: 200 })

    await chamar("DELETE", "/criancas/{id}", { params: { id: ids.crianca2 }, status: 200 })
  })

  it("matrículas, horários, dias não letivos e sessões", async () => {
    const mat = await chamar("POST", "/matriculas", {
      body: { criancaId: ids.crianca, oficinaId: ids.oficina },
      status: 201,
    })
    ids.matricula = mat.body.matricula.id
    await chamar("GET", "/matriculas", { status: 200 })
    await chamar("GET", "/matriculas/{id}", { params: { id: ids.matricula }, status: 200 })
    await chamar("PUT", "/matriculas/{id}", { params: { id: ids.matricula }, body: { status: "PAUSADA" }, status: 200 })
    await chamar("PUT", "/matriculas/{id}", { params: { id: ids.matricula }, body: { status: "ATIVA" }, status: 200 })

    const horario = await chamar("POST", "/horarios", {
      status: 201,
      body: {
        oficinaId: ids.oficina,
        turmaId: ids.turma,
        diaSemana: 1,
        horaInicio: "08:00",
        horaFim: "09:00",
        vigenteDe: "2026-01-01",
        professorIds: [professor.usuario.id],
      },
    })
    ids.horario = horario.body.horario.id
    const h = { id: ids.horario }
    await chamar("GET", "/horarios", { status: 200 })
    const detalhe = await chamar("GET", "/oficinas/{id}", { params: { id: ids.oficina }, status: 200 })
    expect(detalhe.body.professores).toEqual([{ id: professor.usuario.id, nome: professor.usuario.nome }])
    await chamar("GET", "/horarios/{id}", { params: h, status: 200 })
    await chamar("PUT", "/horarios/{id}", { params: h, body: { horaFim: "09:30" }, status: 200 })
    await chamar("PUT", "/horarios/{id}/professores", {
      params: h,
      body: { professorIds: [professor.usuario.id] },
      status: 200,
    })
    const agendamento = await chamar("POST", "/horarios/agendamento", {
      status: 201,
      body: {
        oficinaId: ids.oficina,
        turmaId: ids.turma,
        diasSemana: [3, 5],
        horaInicio: "14:00",
        horaFim: "15:00",
        vigenteDe: "2031-03-03",
        vigenteAte: "2031-03-09",
        professorIds: [professor.usuario.id],
      },
    })
    expect(agendamento.body.aulas.criadas).toBe(2)

    const dia = await chamar("POST", "/dias-nao-letivos", {
      body: { data: "2030-01-07", descricao: "Recesso" },
      status: 201,
    })
    await chamar("GET", "/dias-nao-letivos", { query: "de=2030-01-01&ate=2030-01-31", status: 200 })
    await chamar("DELETE", "/dias-nao-letivos/{id}", { params: { id: dia.body.diaNaoLetivo.id }, status: 200 })

    await chamar("POST", "/sessoes/gerar", { body: { de: "2030-01-01", ate: "2030-01-31" }, status: 200 })
    await chamar("GET", "/sessoes", { query: "de=2030-01-01&ate=2030-01-31", status: 200 })
    await chamar("GET", "/sessoes", { auth: professor, query: "de=2030-01-01&ate=2030-01-31", status: 200 })

    const sessao = await chamar("POST", "/sessoes", {
      status: 201,
      body: {
        oficinaId: ids.oficina,
        turmaId: ids.turma,
        data: hoje,
        horaInicio: "14:00",
        horaFim: "15:00",
        professorIds: [professor.usuario.id],
      },
    })
    ids.sessao = sessao.body.sessao.id
    const s = { id: ids.sessao }
    await chamar("GET", "/sessoes/{id}", { params: s, status: 200 })
    await chamar("GET", "/sessoes/{id}", { auth: professor, params: s, status: 200 })
    await chamar("PUT", "/sessoes/{id}", { params: s, body: { observacao: "Trazer quimono" }, status: 200 })
    await chamar("PUT", "/sessoes/{id}/professores", {
      params: s,
      body: { professorIds: [professor.usuario.id] },
      status: 200,
    })

    const avulsa = await chamar("POST", "/sessoes", {
      status: 201,
      body: { oficinaId: ids.oficina, turmaId: ids.turma, data: "2030-02-01", horaInicio: "10:00", horaFim: "11:00" },
    })
    const a = { id: avulsa.body.sessao.id }
    await chamar("GET", "/sessoes", { query: "de=2030-02-01&ate=2030-02-28&remarcadas=true", status: 200 })
    await chamar("PUT", "/sessoes/{id}", { params: a, body: { data: "2030-02-02" }, status: 400 })
    await chamar("POST", "/sessoes/{id}/remarcacao", {
      params: a,
      body: { data: "2030-02-03", horaInicio: "10:00", horaFim: "11:00", justificativa: "curta" },
      status: 400,
    })
    const remarcada = await chamar("POST", "/sessoes/{id}/remarcacao", {
      params: a,
      body: { data: "2030-02-03", horaInicio: "10:00", horaFim: "11:00", justificativa: "Quadra em reforma" },
      status: 200,
    })
    expect(remarcada.body.sessao.dataOriginal).toBe("2030-02-01T00:00:00.000Z")
    await chamar("POST", "/sessoes/{id}/cancelamento", {
      params: a,
      body: { justificativa: "Professor em formação externa" },
      status: 200,
    })
    await chamar("POST", "/sessoes/{id}/cancelamento", {
      params: a,
      body: { justificativa: "Professor em formação externa" },
      status: 409,
    })
    await chamar("DELETE", "/sessoes/{id}", { params: a, status: 200 })
  })

  it("chamada, justificativas e registros de aula", async () => {
    const s = { id: ids.sessao }
    await chamar("POST", "/sessoes/{id}/chamada", { auth: professor, params: s, status: 200 })
    const marcada = await chamar("PUT", "/sessoes/{id}/presencas", {
      auth: professor,
      params: s,
      body: { presencas: [{ criancaId: ids.crianca, status: "FALTOU" }] },
      status: 200,
    })
    const presencaId = marcada.body.presencas[0].id
    await chamar("POST", "/presencas/{presencaId}/justificativa", {
      auth: professor,
      params: { presencaId },
      body: { motivo: "Consulta médica" },
      status: 200,
    })
    await chamar("GET", "/sessoes/{id}/presencas", { params: s, status: 200 })
    const fila = await chamar("GET", "/justificativas", { status: 200 })
    await chamar("PUT", "/justificativas/{id}/avaliacao", {
      params: { id: fila.body.data[0].id },
      body: { status: "APROVADA" },
      status: 200,
    })
    await chamar("GET", "/justificativas", { auth: professor, status: 403 })

    await chamar("PUT", "/sessoes/{id}/presencas", {
      auth: professor,
      params: s,
      body: { presencas: [{ criancaId: ids.crianca, status: "PRESENTE", comportamento: 4 }] },
      status: 200,
    })
    const registro = await chamar("POST", "/registros-aula", {
      auth: professor,
      body: { criancaId: ids.crianca, sessaoId: ids.sessao, nota: 8.5, observacao: "Ótima participação." },
      status: 201,
    })
    const r = { id: registro.body.registro.id }
    await chamar("GET", "/registros-aula", { auth: professor, status: 200 })
    await chamar("GET", "/registros-aula/{id}", { params: r, status: 200 })
    await chamar("PUT", "/registros-aula/{id}", { auth: professor, params: r, body: { nota: 9 }, status: 200 })
    await chamar("DELETE", "/registros-aula/{id}", { params: r, status: 200 })

    const relato = await chamar("POST", "/relatorios-comportamento", {
      auth: professor,
      body: { criancaId: ids.crianca, sessaoId: ids.sessao, texto: "Ajudou os colegas a guardar o material." },
      status: 201,
    })
    const rel = { id: relato.body.relato.id }
    await chamar("GET", "/relatorios-comportamento", { auth: professor, status: 200 })
    await chamar("GET", "/relatorios-comportamento", { query: "status=NOVO", status: 200 })
    await chamar("GET", "/relatorios-comportamento/{id}", { auth: professor, params: rel, status: 200 })
    await chamar("GET", "/relatorios-comportamento/{id}", { params: rel, status: 200 })
    await chamar("POST", "/relatorios-comportamento/{id}/leitura", { params: rel, status: 200 })
    await chamar("POST", "/relatorios-comportamento/{id}/leitura", { auth: professor, params: rel, status: 403 })
    await chamar("POST", "/relatorios-comportamento/{id}/contato", {
      params: rel,
      body: { observacao: "Elogio repassado à família por telefone." },
      status: 200,
    })
    await chamar("POST", "/relatorios-comportamento/{id}/contato", {
      params: rel,
      body: { observacao: "De novo." },
      status: 409,
    })
  })

  it("nutrição e relatórios", async () => {
    const medida = await chamar("POST", "/nutricao/registros", {
      body: { criancaId: ids.crianca, pesoKg: 31.4, alturaM: 1.36, data: hoje },
      status: 201,
    })
    await chamar("GET", "/nutricao/registros", { query: `criancaId=${ids.crianca}`, status: 200 })
    await chamar("POST", "/nutricao/registros", {
      body: { criancaId: ids.crianca, pesoKg: 32, alturaM: 1.37 },
      status: 201,
    })
    await chamar("DELETE", "/nutricao/registros/{id}", { params: { id: medida.body.registro.id }, status: 200 })
    const alerta = await chamar("POST", "/nutricao/alertas", {
      body: { criancaId: ids.crianca, descricao: "Perda de peso após as férias." },
      status: 201,
    })
    await chamar("GET", "/nutricao/alertas", { status: 200 })
    await chamar("PUT", "/nutricao/alertas/{id}/resolucao", { params: { id: alerta.body.alerta.id }, status: 200 })
    await chamar("POST", "/nutricao/alertas", {
      body: { criancaId: ids.crianca, descricao: "Acompanhar." },
      status: 201,
    })

    const plano = await chamar("POST", "/nutricao/planos", {
      body: { criancaId: ids.crianca, orientacoes: "Cinco refeições por dia, com frutas.", restricoes: "Sem lactose" },
      status: 201,
    })
    await chamar("GET", "/nutricao/planos", { query: `criancaId=${ids.crianca}`, status: 200 })
    await chamar("PUT", "/nutricao/planos/{id}", {
      params: { id: plano.body.plano.id },
      body: { vigenteAte: null },
      status: 200,
    })
    await chamar("PUT", "/nutricao/planos/{id}/encerramento", { params: { id: plano.body.plano.id }, status: 200 })
    const meta = await chamar("POST", "/nutricao/metas", {
      body: { criancaId: ids.crianca, tipo: "PESO", valorAlvo: 34, prazo: "2099-12-31" },
      status: 201,
    })
    await chamar("GET", "/nutricao/metas", { query: `criancaId=${ids.crianca}`, status: 200 })
    await chamar("PUT", "/nutricao/metas/{id}", {
      params: { id: meta.body.meta.id },
      body: { observacao: "Ajuste" },
      status: 200,
    })
    await chamar("PUT", "/nutricao/metas/{id}/encerramento", {
      params: { id: meta.body.meta.id },
      body: { situacao: "ATINGIDA" },
      status: 200,
    })

    await chamar("GET", "/relatorios/dashboard", { auth: professor, status: 200 })
    await chamar("GET", "/relatorios/dashboard", { status: 200 })
    await chamar("GET", "/relatorios/dashboard", { auth: admin, status: 200 })
    await chamar("GET", "/relatorios/analise-social", { status: 200 })
    await chamar("GET", "/relatorios/analise-social", { auth: professor, status: 403 })
    await chamar("GET", "/relatorios/frequencia", { query: "agrupar=oficina", status: 200 })
    await chamar("GET", "/relatorios/criancas/{id}", { params: { id: ids.crianca }, status: 200 })
    await chamar("GET", "/dominios", { status: 200 })
  })

  it("transferência e desativação ao final", async () => {
    const p = { id: ids.crianca }
    await chamar("POST", "/criancas/{id}/transferencias", {
      params: p,
      body: { turmaId: ids.turma2, motivo: "Idade" },
      status: 201,
    })
    await chamar("GET", "/criancas/{id}/transferencias", { params: p, status: 200 })
    await chamar("DELETE", "/horarios/{id}", { params: { id: ids.horario }, status: 200 })
    await chamar("DELETE", "/turmas/{id}", { params: { id: ids.turma }, status: 200 })
  })

  it("ranking de comportamento", async () => {
    await chamar("GET", "/rankings/comportamento", { auth: coordenador, status: 200 })
    await chamar("GET", "/rankings/comportamento", { auth: professor, query: "ano=2026&mes=3&limite=5", status: 200 })
  })

  it("fechamentos do ranking", async () => {
    await chamar("GET", "/rankings/comportamento/fechamentos/situacao", {
      auth: coordenador,
      query: "ano=2026&mes=3",
      status: 200,
    })
    await chamar("GET", "/rankings/comportamento/fechamentos/situacao", { auth: coordenador, status: 400 })
    // Março de 2026 já terminou (hoje é dezembro de 2026): dá para fechar.
    const fechado = await chamar("POST", "/rankings/comportamento/fechamentos", {
      auth: coordenador,
      body: { ano: 2026, mes: 3 },
      status: 201,
    })
    const id = fechado.body.id as string
    await chamar("GET", "/rankings/comportamento/fechamentos", { auth: coordenador, query: "ano=2026", status: 200 })
    await chamar("GET", "/rankings/comportamento/fechamentos/{id}", { auth: coordenador, params: { id }, status: 200 })
    await chamar("POST", "/rankings/comportamento/fechamentos/{id}/reabertura", {
      auth: admin,
      params: { id },
      body: { motivo: "Correção de lançamento de estrelas." },
      status: 200,
    })
  })

  it("integração com outros módulos", async () => {
    const { chave, hash, prefixo } = gerarApiKey()
    await prisma.chaveIntegracao.create({ data: { moduloOrigem: "modulo-teste", apiKeyHash: hash, prefixo } })
    const headers = { "X-API-Key": chave }
    const modulo = { auth: null, headers }

    await chamar("GET", "/integracao/health", { ...modulo, status: 200 })
    await chamar("GET", "/integracao/health", { auth: null, status: 401 })
    await chamar("POST", "/integracao/auth/validar-token", {
      auth: professor,
      headers,
      body: { moduloOrigem: "modulo-teste" },
      status: 200,
    })
    await chamar("POST", "/integracao/auth/validar-token", {
      ...modulo,
      body: { moduloOrigem: "modulo-teste" },
      status: 200,
    })
    await chamar("POST", "/integracao/auth/validar-token", { ...modulo, body: { moduloOrigem: "outro" }, status: 403 })
    await chamar("POST", "/integracao/auth/validar-token", { ...modulo, body: {}, status: 400 })

    const lista = await chamar("GET", "/integracao/alunos", { ...modulo, query: "status=ativo", status: 200 })
    await chamar("GET", "/integracao/alunos", { ...modulo, query: "status=talvez", status: 400 })
    const alunoId = lista.body.data[0]?.id ?? ids.crianca
    await chamar("GET", "/integracao/alunos/{id}", { ...modulo, params: { id: alunoId }, status: 200 })
    await chamar("GET", "/integracao/alunos/{id}", {
      ...modulo,
      params: { id: "00000000-0000-0000-0000-000000000000" },
      status: 404,
    })
    await chamar("GET", "/integracao/alunos/{id}/frequencia", { ...modulo, params: { id: alunoId }, status: 200 })
    await chamar("GET", "/integracao/alunos/{id}/frequencia", {
      ...modulo,
      params: { id: alunoId },
      query: "de=2026-12-10&ate=2026-01-01",
      status: 400,
    })
    await chamar("GET", "/integracao/alunos/{id}/frequencia", {
      ...modulo,
      params: { id: "00000000-0000-0000-0000-000000000000" },
      status: 404,
    })
    await chamar("GET", "/integracao/turmas", { ...modulo, status: 200 })

    const evento = {
      moduloOrigem: "modulo-teste",
      tipoEvento: "teste.contrato",
      payload: { ok: true },
      dataHora: "2026-12-17T10:30:00Z",
    }
    await chamar("POST", "/integracao/eventos/registrar", { ...modulo, body: { ...evento, alunoId }, status: 201 })
    await chamar("POST", "/integracao/eventos/registrar", { ...modulo, body: { ...evento, payload: [] }, status: 400 })
    await chamar("POST", "/integracao/eventos/registrar", {
      ...modulo,
      body: { ...evento, moduloOrigem: "x-y" },
      status: 403,
    })
    await chamar("POST", "/integracao/eventos/registrar", {
      ...modulo,
      body: { ...evento, alunoId: "00000000-0000-0000-0000-000000000000" },
      status: 404,
    })
  })

  it("parametrizações", async () => {
    await chamar("GET", "/configuracoes/parametrizacoes", { status: 200 })
    await chamar("PUT", "/configuracoes/parametrizacoes", {
      body: { limiteFaltas: 25, categoriasOficina: ["Esporte"], regrasMatricula: { maxOficinasPorCrianca: null } },
      status: 200,
    })
    await chamar("PUT", "/configuracoes/parametrizacoes", { body: { limiteFaltas: 200 }, status: 400 })
    await chamar("GET", "/configuracoes/parametrizacoes", { auth: professor, status: 403 })
    await chamar("GET", "/configuracoes/parametrizacoes", { auth: null, status: 401 })
  })

  it("página pública", async () => {
    await chamar("GET", "/publico/institucional", { auth: null, status: 200 })
  })

  it("auditoria de tudo o que foi feito acima", async () => {
    const todas = await chamar("GET", "/auditoria", { auth: admin, query: "limit=100", status: 200 })
    expect(todas.body.meta.total).toBeGreaterThan(20)
    await chamar("GET", "/auditoria", { auth: admin, query: "entidade=sessao&acao=REMARCAR", status: 200 })
    await chamar("GET", "/auditoria", { auth: admin, query: "acao=INVALIDA", status: 400 })
    await chamar("GET", "/auditoria", { status: 403 })
  })
})

afterAll(() => {
  // Garante que nenhuma rota documentada ficou sem ser exercitada com sucesso.
  const faltando = operacoesDocumentadas.filter((op) => !operacoesCobertas.has(op))
  expect(faltando, `Operações sem teste de contrato: ${faltando.join(", ")}`).toEqual([])
})
