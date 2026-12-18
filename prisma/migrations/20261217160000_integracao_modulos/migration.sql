-- Integração com outros módulos (#34): API Keys por módulo e eventos recebidos.
-- CreateTable
CREATE TABLE "chaves_integracao" (
    "id" TEXT NOT NULL,
    "moduloOrigem" VARCHAR(60) NOT NULL,
    "apiKeyHash" VARCHAR(64) NOT NULL,
    "prefixo" VARCHAR(12) NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "ultimoUsoEm" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "chaves_integracao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "eventos_integracao" (
    "id" TEXT NOT NULL,
    "moduloOrigem" VARCHAR(60) NOT NULL,
    "tipoEvento" VARCHAR(60) NOT NULL,
    "criancaId" TEXT,
    "payload" JSONB NOT NULL,
    "dataHora" TIMESTAMP(3) NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'RECEBIDO',
    "recebidoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "eventos_integracao_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "chaves_integracao_moduloOrigem_key" ON "chaves_integracao"("moduloOrigem");

-- CreateIndex
CREATE UNIQUE INDEX "chaves_integracao_apiKeyHash_key" ON "chaves_integracao"("apiKeyHash");

-- CreateIndex
CREATE INDEX "eventos_integracao_moduloOrigem_recebidoEm_idx" ON "eventos_integracao"("moduloOrigem", "recebidoEm");

-- CreateIndex
CREATE INDEX "eventos_integracao_criancaId_idx" ON "eventos_integracao"("criancaId");

-- AddForeignKey
ALTER TABLE "eventos_integracao" ADD CONSTRAINT "eventos_integracao_criancaId_fkey" FOREIGN KEY ("criancaId") REFERENCES "criancas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

