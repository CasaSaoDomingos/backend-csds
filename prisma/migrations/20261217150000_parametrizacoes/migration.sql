-- Parametrizações do sistema (#40) e categoria da oficina.
-- AlterTable
ALTER TABLE "oficinas" ADD COLUMN     "categoria" VARCHAR(60);

-- CreateTable
CREATE TABLE "parametros_sistema" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "anoLetivoInicio" DATE,
    "anoLetivoFim" DATE,
    "limiteFaltasPercentual" INTEGER NOT NULL DEFAULT 25,
    "categoriasOficina" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "idadeMinimaMatricula" INTEGER,
    "idadeMaximaMatricula" INTEGER,
    "maxOficinasPorCrianca" INTEGER,
    "atualizadoPorId" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "parametros_sistema_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "parametros_sistema" ADD CONSTRAINT "parametros_sistema_atualizadoPorId_fkey" FOREIGN KEY ("atualizadoPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Uma única linha, e valores dentro das faixas que a API aceita.
ALTER TABLE "parametros_sistema" ADD CONSTRAINT "parametros_sistema_linha_unica" CHECK ("id" = 1);
ALTER TABLE "parametros_sistema" ADD CONSTRAINT "parametros_sistema_limite_faltas" CHECK ("limiteFaltasPercentual" BETWEEN 0 AND 100);
ALTER TABLE "parametros_sistema" ADD CONSTRAINT "parametros_sistema_ano_letivo" CHECK ("anoLetivoInicio" IS NULL OR "anoLetivoFim" IS NULL OR "anoLetivoInicio" < "anoLetivoFim");
ALTER TABLE "parametros_sistema" ADD CONSTRAINT "parametros_sistema_idades" CHECK ("idadeMinimaMatricula" IS NULL OR "idadeMaximaMatricula" IS NULL OR "idadeMinimaMatricula" <= "idadeMaximaMatricula");
