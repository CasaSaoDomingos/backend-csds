-- Campos opcionais: registros existentes continuam válidos.
ALTER TABLE "usuarios" ADD COLUMN "telefone" VARCHAR(11);

ALTER TABLE "oficinas" ADD COLUMN "local" VARCHAR(150);
