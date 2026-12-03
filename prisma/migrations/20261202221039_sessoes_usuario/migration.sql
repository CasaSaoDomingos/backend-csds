-- CreateTable
CREATE TABLE "sessoes_usuario" (
    "id" TEXT NOT NULL,
    "familiaId" VARCHAR(36) NOT NULL,
    "tokenHash" VARCHAR(64) NOT NULL,
    "expiraEm" TIMESTAMP(3) NOT NULL,
    "usadaEm" TIMESTAMP(3),
    "revogadaEm" TIMESTAMP(3),
    "usuarioId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sessoes_usuario_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "sessoes_usuario_tokenHash_key" ON "sessoes_usuario"("tokenHash");

-- CreateIndex
CREATE INDEX "sessoes_usuario_familiaId_idx" ON "sessoes_usuario"("familiaId");

-- CreateIndex
CREATE INDEX "sessoes_usuario_usuarioId_revogadaEm_idx" ON "sessoes_usuario"("usuarioId", "revogadaEm");

-- AddForeignKey
ALTER TABLE "sessoes_usuario" ADD CONSTRAINT "sessoes_usuario_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
