/*
  Warnings:

  - A unique constraint covering the columns `[cpf]` on the table `criancas` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "criancas" ADD COLUMN     "anoConclusao" INTEGER,
ADD COLUMN     "asma" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "atualizadoPorId" TEXT,
ADD COLUMN     "bairro" VARCHAR(100),
ADD COLUMN     "cep" VARCHAR(8),
ADD COLUMN     "cidade" VARCHAR(100),
ADD COLUMN     "cidadeEscola" VARCHAR(100),
ADD COLUMN     "convenioMedico" VARCHAR(100),
ADD COLUMN     "corRaca" VARCHAR(20),
ADD COLUMN     "cpf" VARCHAR(11),
ADD COLUMN     "criadoPorId" TEXT,
ADD COLUMN     "dataDesligamento" DATE,
ADD COLUMN     "dataIngresso" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "descricaoDeficiencia" TEXT,
ADD COLUMN     "diabetes" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "escolaOrigem" VARCHAR(150),
ADD COLUMN     "escolaridadeMaeId" TEXT,
ADD COLUMN     "escolaridadePaiId" TEXT,
ADD COLUMN     "hipertensao" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "irmaosGemeos" TEXT,
ADD COLUMN     "municipioNascimento" VARCHAR(100),
ADD COLUMN     "nacionalidade" VARCHAR(60),
ADD COLUMN     "nomeMae" VARCHAR(150),
ADD COLUMN     "nomePai" VARCHAR(150),
ADD COLUMN     "nomeSocial" TEXT,
ADD COLUMN     "paisOrigem" VARCHAR(60),
ADD COLUMN     "parentescoResponsavel" VARCHAR(40),
ADD COLUMN     "pessoasAutorizadasBuscar" TEXT,
ADD COLUMN     "possuiDeficiencia" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "precisaTransporteEscolar" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "profissaoMae" VARCHAR(100),
ADD COLUMN     "profissaoPai" VARCHAR(100),
ADD COLUMN     "recebeBolsaFamilia" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "responsavelNome" VARCHAR(150),
ADD COLUMN     "restricaoMedicamentos" TEXT,
ADD COLUMN     "rg" VARCHAR(30),
ADD COLUMN     "rua" VARCHAR(150),
ADD COLUMN     "serie" VARCHAR(50),
ADD COLUMN     "sexo" VARCHAR(1),
ADD COLUMN     "telefoneCelular" VARCHAR(11),
ADD COLUMN     "tipoMoradiaId" TEXT,
ADD COLUMN     "totalPessoasCasa" INTEGER,
ADD COLUMN     "tratamentoMedico" TEXT,
ADD COLUMN     "uf" VARCHAR(2),
ADD COLUMN     "ufNascimento" VARCHAR(2),
ADD COLUMN     "usoMedicamentosControlados" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "usuarios" ADD COLUMN     "criadoPorId" TEXT,
ADD COLUMN     "ultimoLoginEm" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "escolaridades" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "ordem" INTEGER NOT NULL,
    "baixa" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "escolaridades_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tipos_moradia" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "precaria" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "tipos_moradia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "restricoes_alimentares" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,

    CONSTRAINT "restricoes_alimentares_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "criancas_restricoes_alimentares" (
    "criancaId" TEXT NOT NULL,
    "restricaoId" TEXT NOT NULL,

    CONSTRAINT "criancas_restricoes_alimentares_pkey" PRIMARY KEY ("criancaId","restricaoId")
);

-- CreateTable
CREATE TABLE "historico_aluno" (
    "id" TEXT NOT NULL,
    "tipo" VARCHAR(80) NOT NULL,
    "descricao" TEXT NOT NULL,
    "dataEvento" DATE NOT NULL,
    "automatico" BOOLEAN NOT NULL DEFAULT false,
    "criancaId" TEXT NOT NULL,
    "registradoPorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "historico_aluno_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "escolaridades_nome_key" ON "escolaridades"("nome");

-- CreateIndex
CREATE UNIQUE INDEX "tipos_moradia_nome_key" ON "tipos_moradia"("nome");

-- CreateIndex
CREATE UNIQUE INDEX "restricoes_alimentares_nome_key" ON "restricoes_alimentares"("nome");

-- CreateIndex
CREATE INDEX "criancas_restricoes_alimentares_restricaoId_idx" ON "criancas_restricoes_alimentares"("restricaoId");

-- CreateIndex
CREATE INDEX "historico_aluno_criancaId_dataEvento_idx" ON "historico_aluno"("criancaId", "dataEvento");

-- CreateIndex
CREATE UNIQUE INDEX "criancas_cpf_key" ON "criancas"("cpf");

-- CreateIndex
CREATE INDEX "criancas_bairro_idx" ON "criancas"("bairro");

-- CreateIndex
CREATE INDEX "criancas_serie_idx" ON "criancas"("serie");

-- CreateIndex
CREATE INDEX "criancas_dataIngresso_idx" ON "criancas"("dataIngresso");

-- AddForeignKey
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_criadoPorId_fkey" FOREIGN KEY ("criadoPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "criancas" ADD CONSTRAINT "criancas_escolaridadeMaeId_fkey" FOREIGN KEY ("escolaridadeMaeId") REFERENCES "escolaridades"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "criancas" ADD CONSTRAINT "criancas_escolaridadePaiId_fkey" FOREIGN KEY ("escolaridadePaiId") REFERENCES "escolaridades"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "criancas" ADD CONSTRAINT "criancas_tipoMoradiaId_fkey" FOREIGN KEY ("tipoMoradiaId") REFERENCES "tipos_moradia"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "criancas" ADD CONSTRAINT "criancas_criadoPorId_fkey" FOREIGN KEY ("criadoPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "criancas" ADD CONSTRAINT "criancas_atualizadoPorId_fkey" FOREIGN KEY ("atualizadoPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "criancas_restricoes_alimentares" ADD CONSTRAINT "criancas_restricoes_alimentares_criancaId_fkey" FOREIGN KEY ("criancaId") REFERENCES "criancas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "criancas_restricoes_alimentares" ADD CONSTRAINT "criancas_restricoes_alimentares_restricaoId_fkey" FOREIGN KEY ("restricaoId") REFERENCES "restricoes_alimentares"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "historico_aluno" ADD CONSTRAINT "historico_aluno_criancaId_fkey" FOREIGN KEY ("criancaId") REFERENCES "criancas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "historico_aluno" ADD CONSTRAINT "historico_aluno_registradoPorId_fkey" FOREIGN KEY ("registradoPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;
