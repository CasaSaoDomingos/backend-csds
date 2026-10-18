-- CreateEnum
CREATE TYPE "Parentesco" AS ENUM ('MAE', 'PAI', 'AVO', 'AVOZINHA', 'TIO', 'TIA', 'RESPONSAVEL_LEGAL', 'OUTRO');

-- CreateEnum
CREATE TYPE "StatusParticipacao" AS ENUM ('ATIVA', 'PAUSADA', 'ENCERRADA');

-- CreateEnum
CREATE TYPE "StatusJustificativa" AS ENUM ('PENDENTE', 'APROVADA', 'REJEITADA');

-- CreateEnum
CREATE TYPE "StatusSessao" AS ENUM ('AGENDADA', 'REALIZADA', 'CANCELADA');

-- CreateEnum
CREATE TYPE "StatusPresenca" AS ENUM ('PENDENTE', 'PRESENTE', 'FALTOU');

-- CreateTable
CREATE TABLE "usuarios" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "senhaHash" TEXT NOT NULL,
    "role" VARCHAR(20) NOT NULL DEFAULT 'PROFESSOR',
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "usuarios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "turmas" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "ativa" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "turmas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "criancas" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "dataNascimento" DATE NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "consentimentoLgpd" BOOLEAN NOT NULL DEFAULT false,
    "consentimentoLgpdData" TIMESTAMP(3),
    "turmaId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "criancas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transferencias_turma" (
    "id" TEXT NOT NULL,
    "motivo" TEXT,
    "criancaId" TEXT NOT NULL,
    "deTurmaId" TEXT,
    "paraTurmaId" TEXT,
    "alteradoPorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "transferencias_turma_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "responsaveis" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "celular" TEXT NOT NULL,
    "email" TEXT,
    "endereco" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "responsaveis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "criancas_responsaveis" (
    "id" TEXT NOT NULL,
    "parentesco" "Parentesco" NOT NULL,
    "principal" BOOLEAN NOT NULL DEFAULT false,
    "contatoEmergencia" BOOLEAN NOT NULL DEFAULT false,
    "autorizadoBuscar" BOOLEAN NOT NULL DEFAULT true,
    "criancaId" TEXT NOT NULL,
    "responsavelId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "criancas_responsaveis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "oficinas" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "descricao" TEXT,
    "ativa" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "oficinas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "matriculas_oficinas" (
    "id" TEXT NOT NULL,
    "status" "StatusParticipacao" NOT NULL DEFAULT 'ATIVA',
    "inicioEm" DATE NOT NULL DEFAULT CURRENT_DATE,
    "encerradaEm" DATE,
    "criancaId" TEXT NOT NULL,
    "oficinaId" TEXT NOT NULL,
    "alteradoPorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "matriculas_oficinas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "horarios_recorrentes" (
    "id" TEXT NOT NULL,
    "diaSemana" INTEGER NOT NULL,
    "horaInicio" VARCHAR(5) NOT NULL,
    "horaFim" VARCHAR(5) NOT NULL,
    "vigenteDe" DATE NOT NULL,
    "vigenteAte" DATE,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "oficinaId" TEXT NOT NULL,
    "turmaId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "horarios_recorrentes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "horarios_professores" (
    "id" TEXT NOT NULL,
    "horarioId" TEXT NOT NULL,
    "professorId" TEXT NOT NULL,

    CONSTRAINT "horarios_professores_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dias_nao_letivos" (
    "id" TEXT NOT NULL,
    "data" DATE NOT NULL,
    "descricao" TEXT NOT NULL,
    "turmaId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dias_nao_letivos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessoes_oficina" (
    "id" TEXT NOT NULL,
    "data" DATE NOT NULL,
    "horaInicio" VARCHAR(5) NOT NULL,
    "horaFim" VARCHAR(5) NOT NULL,
    "status" "StatusSessao" NOT NULL DEFAULT 'AGENDADA',
    "observacao" TEXT,
    "oficinaId" TEXT NOT NULL,
    "turmaId" TEXT NOT NULL,
    "horarioRecorrenteId" TEXT,
    "criadaPorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sessoes_oficina_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessoes_professores" (
    "id" TEXT NOT NULL,
    "sessaoId" TEXT NOT NULL,
    "professorId" TEXT NOT NULL,

    CONSTRAINT "sessoes_professores_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "presencas" (
    "id" TEXT NOT NULL,
    "status" "StatusPresenca" NOT NULL DEFAULT 'PENDENTE',
    "sessaoId" TEXT NOT NULL,
    "criancaId" TEXT NOT NULL,
    "registradaPorId" TEXT,
    "registradaEm" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "presencas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "justificativas" (
    "id" TEXT NOT NULL,
    "motivo" TEXT NOT NULL,
    "status" "StatusJustificativa" NOT NULL DEFAULT 'PENDENTE',
    "presencaId" TEXT NOT NULL,
    "registradaPorId" TEXT,
    "avaliadaPorId" TEXT,
    "avaliadaEm" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "justificativas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "registros_aula" (
    "id" TEXT NOT NULL,
    "data" DATE NOT NULL,
    "nota" DECIMAL(3,1),
    "observacao" TEXT,
    "criancaId" TEXT NOT NULL,
    "oficinaId" TEXT NOT NULL,
    "sessaoId" TEXT,
    "professorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "registros_aula_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "registros_nutricionais" (
    "id" TEXT NOT NULL,
    "data" DATE NOT NULL,
    "pesoKg" DECIMAL(5,2) NOT NULL,
    "alturaM" DECIMAL(3,2) NOT NULL,
    "criancaId" TEXT NOT NULL,
    "registradoPorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "registros_nutricionais_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alertas_nutricionais" (
    "id" TEXT NOT NULL,
    "descricao" TEXT NOT NULL,
    "resolvido" BOOLEAN NOT NULL DEFAULT false,
    "resolvidoEm" TIMESTAMP(3),
    "resolvidoPorId" TEXT,
    "criancaId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "alertas_nutricionais_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_email_key" ON "usuarios"("email");

-- CreateIndex
CREATE INDEX "usuarios_role_idx" ON "usuarios"("role");

-- CreateIndex
CREATE UNIQUE INDEX "turmas_nome_key" ON "turmas"("nome");

-- CreateIndex
CREATE INDEX "criancas_turmaId_idx" ON "criancas"("turmaId");

-- CreateIndex
CREATE INDEX "criancas_nome_idx" ON "criancas"("nome");

-- CreateIndex
CREATE INDEX "transferencias_turma_criancaId_createdAt_idx" ON "transferencias_turma"("criancaId", "createdAt");

-- CreateIndex
CREATE INDEX "responsaveis_nome_idx" ON "responsaveis"("nome");

-- CreateIndex
CREATE INDEX "criancas_responsaveis_responsavelId_idx" ON "criancas_responsaveis"("responsavelId");

-- CreateIndex
CREATE UNIQUE INDEX "criancas_responsaveis_criancaId_responsavelId_key" ON "criancas_responsaveis"("criancaId", "responsavelId");

-- CreateIndex
CREATE UNIQUE INDEX "oficinas_nome_key" ON "oficinas"("nome");

-- CreateIndex
CREATE UNIQUE INDEX "oficinas_slug_key" ON "oficinas"("slug");

-- CreateIndex
CREATE INDEX "matriculas_oficinas_oficinaId_status_idx" ON "matriculas_oficinas"("oficinaId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "matriculas_oficinas_criancaId_oficinaId_key" ON "matriculas_oficinas"("criancaId", "oficinaId");

-- CreateIndex
CREATE INDEX "horarios_recorrentes_oficinaId_idx" ON "horarios_recorrentes"("oficinaId");

-- CreateIndex
CREATE INDEX "horarios_recorrentes_turmaId_diaSemana_idx" ON "horarios_recorrentes"("turmaId", "diaSemana");

-- CreateIndex
CREATE INDEX "horarios_professores_professorId_idx" ON "horarios_professores"("professorId");

-- CreateIndex
CREATE UNIQUE INDEX "horarios_professores_horarioId_professorId_key" ON "horarios_professores"("horarioId", "professorId");

-- CreateIndex
CREATE INDEX "dias_nao_letivos_data_idx" ON "dias_nao_letivos"("data");

-- CreateIndex
CREATE INDEX "sessoes_oficina_data_turmaId_idx" ON "sessoes_oficina"("data", "turmaId");

-- CreateIndex
CREATE INDEX "sessoes_oficina_oficinaId_data_idx" ON "sessoes_oficina"("oficinaId", "data");

-- CreateIndex
CREATE UNIQUE INDEX "sessoes_oficina_horarioRecorrenteId_data_key" ON "sessoes_oficina"("horarioRecorrenteId", "data");

-- CreateIndex
CREATE INDEX "sessoes_professores_professorId_idx" ON "sessoes_professores"("professorId");

-- CreateIndex
CREATE UNIQUE INDEX "sessoes_professores_sessaoId_professorId_key" ON "sessoes_professores"("sessaoId", "professorId");

-- CreateIndex
CREATE INDEX "presencas_sessaoId_status_idx" ON "presencas"("sessaoId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "presencas_criancaId_sessaoId_key" ON "presencas"("criancaId", "sessaoId");

-- CreateIndex
CREATE UNIQUE INDEX "justificativas_presencaId_key" ON "justificativas"("presencaId");

-- CreateIndex
CREATE INDEX "justificativas_status_idx" ON "justificativas"("status");

-- CreateIndex
CREATE INDEX "registros_aula_criancaId_data_idx" ON "registros_aula"("criancaId", "data");

-- CreateIndex
CREATE INDEX "registros_aula_oficinaId_data_idx" ON "registros_aula"("oficinaId", "data");

-- CreateIndex
CREATE INDEX "registros_aula_professorId_idx" ON "registros_aula"("professorId");

-- CreateIndex
CREATE INDEX "registros_aula_sessaoId_idx" ON "registros_aula"("sessaoId");

-- CreateIndex
CREATE INDEX "registros_nutricionais_criancaId_data_idx" ON "registros_nutricionais"("criancaId", "data");

-- CreateIndex
CREATE INDEX "alertas_nutricionais_criancaId_resolvido_idx" ON "alertas_nutricionais"("criancaId", "resolvido");

-- AddForeignKey
ALTER TABLE "criancas" ADD CONSTRAINT "criancas_turmaId_fkey" FOREIGN KEY ("turmaId") REFERENCES "turmas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transferencias_turma" ADD CONSTRAINT "transferencias_turma_criancaId_fkey" FOREIGN KEY ("criancaId") REFERENCES "criancas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transferencias_turma" ADD CONSTRAINT "transferencias_turma_deTurmaId_fkey" FOREIGN KEY ("deTurmaId") REFERENCES "turmas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transferencias_turma" ADD CONSTRAINT "transferencias_turma_paraTurmaId_fkey" FOREIGN KEY ("paraTurmaId") REFERENCES "turmas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transferencias_turma" ADD CONSTRAINT "transferencias_turma_alteradoPorId_fkey" FOREIGN KEY ("alteradoPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "criancas_responsaveis" ADD CONSTRAINT "criancas_responsaveis_criancaId_fkey" FOREIGN KEY ("criancaId") REFERENCES "criancas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "criancas_responsaveis" ADD CONSTRAINT "criancas_responsaveis_responsavelId_fkey" FOREIGN KEY ("responsavelId") REFERENCES "responsaveis"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matriculas_oficinas" ADD CONSTRAINT "matriculas_oficinas_criancaId_fkey" FOREIGN KEY ("criancaId") REFERENCES "criancas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matriculas_oficinas" ADD CONSTRAINT "matriculas_oficinas_oficinaId_fkey" FOREIGN KEY ("oficinaId") REFERENCES "oficinas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matriculas_oficinas" ADD CONSTRAINT "matriculas_oficinas_alteradoPorId_fkey" FOREIGN KEY ("alteradoPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "horarios_recorrentes" ADD CONSTRAINT "horarios_recorrentes_oficinaId_fkey" FOREIGN KEY ("oficinaId") REFERENCES "oficinas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "horarios_recorrentes" ADD CONSTRAINT "horarios_recorrentes_turmaId_fkey" FOREIGN KEY ("turmaId") REFERENCES "turmas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "horarios_professores" ADD CONSTRAINT "horarios_professores_horarioId_fkey" FOREIGN KEY ("horarioId") REFERENCES "horarios_recorrentes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "horarios_professores" ADD CONSTRAINT "horarios_professores_professorId_fkey" FOREIGN KEY ("professorId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dias_nao_letivos" ADD CONSTRAINT "dias_nao_letivos_turmaId_fkey" FOREIGN KEY ("turmaId") REFERENCES "turmas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessoes_oficina" ADD CONSTRAINT "sessoes_oficina_oficinaId_fkey" FOREIGN KEY ("oficinaId") REFERENCES "oficinas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessoes_oficina" ADD CONSTRAINT "sessoes_oficina_turmaId_fkey" FOREIGN KEY ("turmaId") REFERENCES "turmas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessoes_oficina" ADD CONSTRAINT "sessoes_oficina_horarioRecorrenteId_fkey" FOREIGN KEY ("horarioRecorrenteId") REFERENCES "horarios_recorrentes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessoes_oficina" ADD CONSTRAINT "sessoes_oficina_criadaPorId_fkey" FOREIGN KEY ("criadaPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessoes_professores" ADD CONSTRAINT "sessoes_professores_sessaoId_fkey" FOREIGN KEY ("sessaoId") REFERENCES "sessoes_oficina"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessoes_professores" ADD CONSTRAINT "sessoes_professores_professorId_fkey" FOREIGN KEY ("professorId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "presencas" ADD CONSTRAINT "presencas_sessaoId_fkey" FOREIGN KEY ("sessaoId") REFERENCES "sessoes_oficina"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "presencas" ADD CONSTRAINT "presencas_criancaId_fkey" FOREIGN KEY ("criancaId") REFERENCES "criancas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "presencas" ADD CONSTRAINT "presencas_registradaPorId_fkey" FOREIGN KEY ("registradaPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "justificativas" ADD CONSTRAINT "justificativas_presencaId_fkey" FOREIGN KEY ("presencaId") REFERENCES "presencas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "justificativas" ADD CONSTRAINT "justificativas_registradaPorId_fkey" FOREIGN KEY ("registradaPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "justificativas" ADD CONSTRAINT "justificativas_avaliadaPorId_fkey" FOREIGN KEY ("avaliadaPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registros_aula" ADD CONSTRAINT "registros_aula_criancaId_fkey" FOREIGN KEY ("criancaId") REFERENCES "criancas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registros_aula" ADD CONSTRAINT "registros_aula_oficinaId_fkey" FOREIGN KEY ("oficinaId") REFERENCES "oficinas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registros_aula" ADD CONSTRAINT "registros_aula_sessaoId_fkey" FOREIGN KEY ("sessaoId") REFERENCES "sessoes_oficina"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registros_aula" ADD CONSTRAINT "registros_aula_professorId_fkey" FOREIGN KEY ("professorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registros_nutricionais" ADD CONSTRAINT "registros_nutricionais_criancaId_fkey" FOREIGN KEY ("criancaId") REFERENCES "criancas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registros_nutricionais" ADD CONSTRAINT "registros_nutricionais_registradoPorId_fkey" FOREIGN KEY ("registradoPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alertas_nutricionais" ADD CONSTRAINT "alertas_nutricionais_resolvidoPorId_fkey" FOREIGN KEY ("resolvidoPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alertas_nutricionais" ADD CONSTRAINT "alertas_nutricionais_criancaId_fkey" FOREIGN KEY ("criancaId") REFERENCES "criancas"("id") ON DELETE CASCADE ON UPDATE CASCADE;
