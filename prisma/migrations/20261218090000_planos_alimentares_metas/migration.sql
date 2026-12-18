-- Planos alimentares e metas nutricionais (#45).
-- CreateEnum
CREATE TYPE "TipoMetaNutricional" AS ENUM ('PESO', 'IMC');

-- CreateEnum
CREATE TYPE "SituacaoMetaNutricional" AS ENUM ('EM_ANDAMENTO', 'ATINGIDA', 'NAO_ATINGIDA', 'CANCELADA');

-- CreateTable
CREATE TABLE "planos_alimentares" (
    "id" TEXT NOT NULL,
    "criancaId" TEXT NOT NULL,
    "orientacoes" TEXT NOT NULL,
    "restricoes" TEXT,
    "vigenteDe" DATE NOT NULL,
    "vigenteAte" DATE,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criadoPorId" TEXT,
    "encerradoEm" TIMESTAMP(3),
    "encerradoPorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "planos_alimentares_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "metas_nutricionais" (
    "id" TEXT NOT NULL,
    "criancaId" TEXT NOT NULL,
    "tipo" "TipoMetaNutricional" NOT NULL,
    "valorInicial" DECIMAL(5,2),
    "valorAlvo" DECIMAL(5,2) NOT NULL,
    "prazo" DATE NOT NULL,
    "situacao" "SituacaoMetaNutricional" NOT NULL DEFAULT 'EM_ANDAMENTO',
    "observacao" TEXT,
    "criadoPorId" TEXT,
    "encerradaEm" TIMESTAMP(3),
    "encerradaPorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "metas_nutricionais_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "planos_alimentares_criancaId_ativo_idx" ON "planos_alimentares"("criancaId", "ativo");

-- CreateIndex
CREATE INDEX "metas_nutricionais_criancaId_situacao_idx" ON "metas_nutricionais"("criancaId", "situacao");

-- AddForeignKey
ALTER TABLE "planos_alimentares" ADD CONSTRAINT "planos_alimentares_criancaId_fkey" FOREIGN KEY ("criancaId") REFERENCES "criancas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "planos_alimentares" ADD CONSTRAINT "planos_alimentares_criadoPorId_fkey" FOREIGN KEY ("criadoPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "planos_alimentares" ADD CONSTRAINT "planos_alimentares_encerradoPorId_fkey" FOREIGN KEY ("encerradoPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "metas_nutricionais" ADD CONSTRAINT "metas_nutricionais_criancaId_fkey" FOREIGN KEY ("criancaId") REFERENCES "criancas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "metas_nutricionais" ADD CONSTRAINT "metas_nutricionais_criadoPorId_fkey" FOREIGN KEY ("criadoPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "metas_nutricionais" ADD CONSTRAINT "metas_nutricionais_encerradaPorId_fkey" FOREIGN KEY ("encerradaPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Um plano ativo por criança, e valores válidos.
CREATE UNIQUE INDEX "planos_alimentares_um_ativo_por_crianca" ON "planos_alimentares"("criancaId") WHERE "ativo";
ALTER TABLE "planos_alimentares" ADD CONSTRAINT "planos_alimentares_vigencia" CHECK ("vigenteAte" IS NULL OR "vigenteAte" >= "vigenteDe");
ALTER TABLE "metas_nutricionais" ADD CONSTRAINT "metas_nutricionais_valor_alvo" CHECK ("valorAlvo" > 0);
