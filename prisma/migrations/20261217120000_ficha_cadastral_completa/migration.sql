-- Ficha cadastral completa, seguindo a ficha em papel da Casa.
-- O nome social sai da criança (os alunos têm de 7 a 15 anos) e passa a existir só para os adultos.

-- AlterTable
ALTER TABLE "criancas" DROP COLUMN "nomeSocial",
ADD COLUMN     "autorizaDeslocamento" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "autorizaUsoImagem" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "emergenciaNome" VARCHAR(150),
ADD COLUMN     "emergenciaParentesco" VARCHAR(40),
ADD COLUMN     "emergenciaTelefones" VARCHAR(150),
ADD COLUMN     "localTrabalhoMae" VARCHAR(150),
ADD COLUMN     "localTrabalhoPai" VARCHAR(150),
ADD COLUMN     "medicamentoControlado" VARCHAR(150),
ADD COLUMN     "medicamentoDosagem" VARCHAR(100),
ADD COLUMN     "medicamentoHorario" VARCHAR(100),
ADD COLUMN     "nomeSocialMae" VARCHAR(150),
ADD COLUMN     "nomeSocialPai" VARCHAR(150),
ADD COLUMN     "nomeSocialResponsavel" VARCHAR(150),
ADD COLUMN     "numero" VARCHAR(10),
ADD COLUMN     "providenciasTratamento" TEXT,
ADD COLUMN     "resideCom" VARCHAR(150),
ADD COLUMN     "telefoneFixo" VARCHAR(10),
ADD COLUMN     "zonaRural" BOOLEAN NOT NULL DEFAULT false;

