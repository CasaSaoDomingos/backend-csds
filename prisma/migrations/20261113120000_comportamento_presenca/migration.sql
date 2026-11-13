-- Estrelas de comportamento (1 a 5) por criança presente em cada aula.
-- Coluna opcional: chamadas antigas continuam válidas e com o mesmo status.
ALTER TABLE "presencas" ADD COLUMN "comportamento" INTEGER;

-- O banco também garante as regras, além da API.
ALTER TABLE "presencas"
  ADD CONSTRAINT "presencas_comportamento_faixa" CHECK ("comportamento" BETWEEN 1 AND 5),
  ADD CONSTRAINT "presencas_comportamento_so_presente" CHECK ("comportamento" IS NULL OR "status" = 'PRESENTE');
