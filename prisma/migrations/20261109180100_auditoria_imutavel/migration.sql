-- Imutabilidade garantida no banco: a auditoria não pode ser alterada nem apagada.
-- Única exceção: o ON DELETE SET NULL do usuário (que, na prática, nunca é apagado).
CREATE FUNCTION auditoria_imutavel() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND NEW."usuarioId" IS NULL
     AND (NEW."id", NEW."acao", NEW."entidade", NEW."entidadeId", NEW."descricao", NEW."alteracoes"::text, NEW."createdAt")
         IS NOT DISTINCT FROM
         (OLD."id", OLD."acao", OLD."entidade", OLD."entidadeId", OLD."descricao", OLD."alteracoes"::text, OLD."createdAt")
  THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'A auditoria não pode ser alterada nem apagada.';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER auditoria_imutavel
BEFORE UPDATE OR DELETE ON "auditoria"
FOR EACH ROW EXECUTE FUNCTION auditoria_imutavel();
