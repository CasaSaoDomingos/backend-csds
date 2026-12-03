-- CreateEnum
CREATE TYPE "StatusRelatorioComportamento" AS ENUM ('NOVO', 'LIDO', 'CONTATO_REALIZADO');

-- CreateTable
CREATE TABLE "relatorios_comportamento" (
    "id" TEXT NOT NULL,
    "texto" TEXT NOT NULL,
    "status" "StatusRelatorioComportamento" NOT NULL DEFAULT 'NOVO',
    "observacaoCoordenacao" TEXT,
    "criancaId" TEXT NOT NULL,
    "sessaoId" TEXT NOT NULL,
    "professorId" TEXT NOT NULL,
    "lidoPorId" TEXT,
    "lidoEm" TIMESTAMP(3),
    "contatoPorId" TEXT,
    "contatoEm" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "relatorios_comportamento_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "relatorios_comportamento_status_createdAt_idx" ON "relatorios_comportamento"("status", "createdAt");

-- CreateIndex
CREATE INDEX "relatorios_comportamento_criancaId_createdAt_idx" ON "relatorios_comportamento"("criancaId", "createdAt");

-- CreateIndex
CREATE INDEX "relatorios_comportamento_professorId_createdAt_idx" ON "relatorios_comportamento"("professorId", "createdAt");

-- CreateIndex
CREATE INDEX "relatorios_comportamento_sessaoId_idx" ON "relatorios_comportamento"("sessaoId");

-- AddForeignKey
ALTER TABLE "relatorios_comportamento" ADD CONSTRAINT "relatorios_comportamento_criancaId_fkey" FOREIGN KEY ("criancaId") REFERENCES "criancas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "relatorios_comportamento" ADD CONSTRAINT "relatorios_comportamento_sessaoId_fkey" FOREIGN KEY ("sessaoId") REFERENCES "sessoes_oficina"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "relatorios_comportamento" ADD CONSTRAINT "relatorios_comportamento_professorId_fkey" FOREIGN KEY ("professorId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "relatorios_comportamento" ADD CONSTRAINT "relatorios_comportamento_lidoPorId_fkey" FOREIGN KEY ("lidoPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "relatorios_comportamento" ADD CONSTRAINT "relatorios_comportamento_contatoPorId_fkey" FOREIGN KEY ("contatoPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- O relato é imutável: texto, criança, sessão, autor e data de criação nunca mudam,
-- e a linha não pode ser apagada. A coordenação só altera o andamento e a observação.
CREATE FUNCTION relatorio_comportamento_imutavel() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'O relato de comportamento não pode ser apagado.';
  END IF;
  IF (NEW."texto", NEW."criancaId", NEW."sessaoId", NEW."professorId", NEW."createdAt")
     IS DISTINCT FROM
     (OLD."texto", OLD."criancaId", OLD."sessaoId", OLD."professorId", OLD."createdAt")
  THEN
    RAISE EXCEPTION 'O texto, a criança, a sessão, o autor e a data do relato não podem ser alterados.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER relatorio_comportamento_imutavel
BEFORE UPDATE OR DELETE ON "relatorios_comportamento"
FOR EACH ROW EXECUTE FUNCTION relatorio_comportamento_imutavel();

-- O texto tem no mínimo 10 caracteres também no banco.
ALTER TABLE "relatorios_comportamento"
  ADD CONSTRAINT "relatorios_comportamento_texto_minimo" CHECK (char_length(btrim("texto")) >= 10);
