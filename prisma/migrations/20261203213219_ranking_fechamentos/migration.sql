-- CreateEnum
CREATE TYPE "TipoFechamentoRanking" AS ENUM ('MENSAL', 'ANUAL');

-- CreateTable
CREATE TABLE "fechamentos_ranking" (
    "id" TEXT NOT NULL,
    "tipo" "TipoFechamentoRanking" NOT NULL,
    "ano" INTEGER NOT NULL,
    "mes" INTEGER,
    "minimoAvaliacoes" INTEGER NOT NULL,
    "criadoPorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "motivoReabertura" TEXT,
    "reabertoPorId" TEXT,
    "reabertoEm" TIMESTAMP(3),

    CONSTRAINT "fechamentos_ranking_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fechamentos_ranking_itens" (
    "id" TEXT NOT NULL,
    "fechamentoId" TEXT NOT NULL,
    "turmaId" TEXT NOT NULL,
    "turmaNome" TEXT NOT NULL,
    "posicao" INTEGER NOT NULL,
    "criancaId" TEXT NOT NULL,
    "media" DOUBLE PRECISION NOT NULL,
    "avaliacoes" INTEGER NOT NULL,
    "taxaPresenca" DOUBLE PRECISION,

    CONSTRAINT "fechamentos_ranking_itens_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "fechamentos_ranking_ano_mes_idx" ON "fechamentos_ranking"("ano", "mes");

-- CreateIndex
CREATE INDEX "fechamentos_ranking_tipo_ano_mes_idx" ON "fechamentos_ranking"("tipo", "ano", "mes");

-- CreateIndex
CREATE INDEX "fechamentos_ranking_itens_fechamentoId_turmaId_posicao_idx" ON "fechamentos_ranking_itens"("fechamentoId", "turmaId", "posicao");

-- AddForeignKey
ALTER TABLE "fechamentos_ranking" ADD CONSTRAINT "fechamentos_ranking_criadoPorId_fkey" FOREIGN KEY ("criadoPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fechamentos_ranking" ADD CONSTRAINT "fechamentos_ranking_reabertoPorId_fkey" FOREIGN KEY ("reabertoPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fechamentos_ranking_itens" ADD CONSTRAINT "fechamentos_ranking_itens_fechamentoId_fkey" FOREIGN KEY ("fechamentoId") REFERENCES "fechamentos_ranking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fechamentos_ranking_itens" ADD CONSTRAINT "fechamentos_ranking_itens_turmaId_fkey" FOREIGN KEY ("turmaId") REFERENCES "turmas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fechamentos_ranking_itens" ADD CONSTRAINT "fechamentos_ranking_itens_criancaId_fkey" FOREIGN KEY ("criancaId") REFERENCES "criancas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Só pode haver um fechamento ATIVO (não reaberto) por período.
-- COALESCE(mes, 0): o anual (mes NULL) também fica único por ano.
CREATE UNIQUE INDEX "fechamentos_ranking_ativo_unico"
  ON "fechamentos_ranking" ("tipo", "ano", COALESCE("mes", 0))
  WHERE "reabertoEm" IS NULL;

-- Mensal tem mês (1–12); anual não tem mês.
ALTER TABLE "fechamentos_ranking"
  ADD CONSTRAINT "fechamentos_ranking_mes_por_tipo" CHECK (
    ("tipo" = 'MENSAL' AND "mes" BETWEEN 1 AND 12) OR
    ("tipo" = 'ANUAL' AND "mes" IS NULL)
  );

-- Itens coerentes: posição e avaliações positivas, média de estrelas entre 1 e 5.
ALTER TABLE "fechamentos_ranking_itens"
  ADD CONSTRAINT "fechamentos_ranking_itens_validos" CHECK (
    "posicao" >= 1 AND "avaliacoes" >= 1 AND "media" >= 1 AND "media" <= 5
  );

-- O fechamento é uma fotografia imutável: tipo, período, parâmetro, autor e data nunca
-- mudam, e a linha não pode ser apagada. Só a reabertura (uma vez) é permitida.
CREATE FUNCTION fechamento_ranking_imutavel() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Um fechamento de ranking não pode ser apagado.';
  END IF;
  IF (NEW."tipo", NEW."ano", NEW."mes", NEW."minimoAvaliacoes", NEW."criadoPorId", NEW."createdAt")
     IS DISTINCT FROM
     (OLD."tipo", OLD."ano", OLD."mes", OLD."minimoAvaliacoes", OLD."criadoPorId", OLD."createdAt")
  THEN
    RAISE EXCEPTION 'O fechamento é imutável; apenas a reabertura é permitida.';
  END IF;
  IF OLD."reabertoEm" IS NOT NULL THEN
    RAISE EXCEPTION 'Este fechamento já foi reaberto.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER fechamento_ranking_imutavel
BEFORE UPDATE OR DELETE ON "fechamentos_ranking"
FOR EACH ROW EXECUTE FUNCTION fechamento_ranking_imutavel();

-- Os itens de um fechamento nunca mudam nem são apagados.
CREATE FUNCTION fechamento_ranking_item_imutavel() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Os itens de um fechamento de ranking são imutáveis.';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER fechamento_ranking_item_imutavel
BEFORE UPDATE OR DELETE ON "fechamentos_ranking_itens"
FOR EACH ROW EXECUTE FUNCTION fechamento_ranking_item_imutavel();
