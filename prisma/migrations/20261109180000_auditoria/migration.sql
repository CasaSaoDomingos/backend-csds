-- CreateTable
CREATE TABLE "auditoria" (
    "id" TEXT NOT NULL,
    "acao" VARCHAR(30) NOT NULL,
    "entidade" VARCHAR(40) NOT NULL,
    "entidadeId" VARCHAR(36),
    "descricao" TEXT,
    "alteracoes" JSONB,
    "usuarioId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auditoria_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "auditoria_createdAt_idx" ON "auditoria"("createdAt");

-- CreateIndex
CREATE INDEX "auditoria_usuarioId_createdAt_idx" ON "auditoria"("usuarioId", "createdAt");

-- CreateIndex
CREATE INDEX "auditoria_entidade_entidadeId_idx" ON "auditoria"("entidade", "entidadeId");

-- AddForeignKey
ALTER TABLE "auditoria" ADD CONSTRAINT "auditoria_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

