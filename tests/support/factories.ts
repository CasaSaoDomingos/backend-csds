import { randomUUID } from "node:crypto"
import bcrypt from "bcrypt"
import { Prisma } from "@prisma/client"
import { prisma } from "../../src/lib/prisma"
import { emitirCredenciais } from "../../src/lib/sessao"
import { Role } from "../../src/middlewares/auth.middleware"

// Custo baixo só nos testes: o login compara o hash com qualquer custo.
const BCRYPT_COST_TESTE = 4

export const SENHA_PADRAO = "senha-de-teste-123"

export const criarUsuario = async (role: Role = "COORDENADOR", dados: Partial<Prisma.UsuarioCreateInput> = {}) => {
  const usuario = await prisma.usuario.create({
    data: {
      nome: `Usuário ${role}`,
      email: `${role.toLowerCase()}-${randomUUID()}@teste.org`,
      senhaHash: await bcrypt.hash(SENHA_PADRAO, BCRYPT_COST_TESTE),
      role,
      ...dados,
    },
  })
  // Token ligado a uma sessão real, como no login.
  const { token, refreshToken } = await emitirCredenciais(prisma, usuario.id)
  return { usuario, token, refreshToken, auth: `Bearer ${token}` }
}

export const criarTurma = (nome = `Turma ${randomUUID().slice(0, 8)}`) => prisma.turma.create({ data: { nome } })

export const criarOficina = (nome = `Oficina ${randomUUID().slice(0, 8)}`) =>
  prisma.oficina.create({ data: { nome, slug: nome.toLowerCase().replace(/[^a-z0-9]+/g, "-") } })

export const criarDominios = async () => {
  const [baixa, alta] = await Promise.all([
    prisma.escolaridade.create({ data: { nome: "Fundamental incompleto", ordem: 2, baixa: true } }),
    prisma.escolaridade.create({ data: { nome: "Ensino médio", ordem: 4, baixa: false } }),
  ])
  const [precaria, propria] = await Promise.all([
    prisma.tipoMoradia.create({ data: { nome: "Improvisada ou precária", precaria: true } }),
    prisma.tipoMoradia.create({ data: { nome: "Própria", precaria: false } }),
  ])
  return { escolaridade: { baixa, alta }, moradia: { precaria, propria } }
}

export const dataUtc = (texto: string) => new Date(`${texto}T00:00:00.000Z`)

export const criarCrianca = (dados: Partial<Prisma.CriancaUncheckedCreateInput> = {}) =>
  prisma.crianca.create({
    data: {
      nome: `Criança ${randomUUID().slice(0, 8)}`,
      dataNascimento: dataUtc("2016-05-10"),
      nomeMae: "Maria da Silva",
      bairro: "Centro",
      cidade: "Campina Grande",
      dataIngresso: dataUtc("2025-02-01"),
      consentimentoLgpd: true,
      ...dados,
    },
  })

export const matricular = (criancaId: string, oficinaId: string, inicioEm = dataUtc("2025-01-01")) =>
  prisma.matriculaOficina.create({ data: { criancaId, oficinaId, inicioEm } })

export const criarSessao = (dados: {
  oficinaId: string
  turmaId: string
  data: Date
  professorIds?: string[]
  status?: "AGENDADA" | "REALIZADA" | "CANCELADA"
}) =>
  prisma.sessaoOficina.create({
    data: {
      oficinaId: dados.oficinaId,
      turmaId: dados.turmaId,
      data: dados.data,
      horaInicio: "08:00",
      horaFim: "09:00",
      status: dados.status ?? "AGENDADA",
      professores: { create: (dados.professorIds ?? []).map((professorId) => ({ professorId })) },
    },
  })
