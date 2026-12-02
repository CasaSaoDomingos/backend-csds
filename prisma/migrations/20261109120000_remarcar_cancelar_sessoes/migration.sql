-- AlterTable
ALTER TABLE "sessoes_oficina" ADD COLUMN     "alteradaEm" TIMESTAMP(3),
ADD COLUMN     "alteradaPorId" TEXT,
ADD COLUMN     "dataOriginal" DATE,
ADD COLUMN     "horaFimOriginal" VARCHAR(5),
ADD COLUMN     "horaInicioOriginal" VARCHAR(5),
ADD COLUMN     "justificativaAlteracao" TEXT;

-- CreateIndex
CREATE INDEX "sessoes_oficina_horarioRecorrenteId_dataOriginal_idx" ON "sessoes_oficina"("horarioRecorrenteId", "dataOriginal");

-- AddForeignKey
ALTER TABLE "sessoes_oficina" ADD CONSTRAINT "sessoes_oficina_alteradaPorId_fkey" FOREIGN KEY ("alteradaPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

