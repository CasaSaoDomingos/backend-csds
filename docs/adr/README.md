# Decisões de arquitetura (ADRs)

Cada ADR registra uma decisão importante: o contexto, a decisão tomada e as consequências. Os ADRs não são reescritos. Quando uma decisão muda, cria-se um novo ADR que **substitui** o anterior.

| Nº                                           | Decisão                                   | Status |
| -------------------------------------------- | ----------------------------------------- | ------ |
| [0001](0001-express-prisma-postgresql.md)    | Backend com Express, Prisma e PostgreSQL  | Aceita |
| [0002](0002-desativar-em-vez-de-apagar.md)   | Desativar em vez de apagar                | Aceita |
| [0003](0003-primeiro-admin-por-script.md)    | Primeiro administrador criado por script  | Aceita |
| [0004](0004-criterio-baixa-escolaridade.md)  | Critério de baixa escolaridade da minuta  | Aceita |
| [0005](0005-fuso-america-fortaleza.md)       | "Hoje" no fuso America/Fortaleza          | Aceita |
| [0006](0006-perfil-lido-do-banco.md)         | Perfil lido do banco a cada requisição    | Aceita |
| [0007](0007-auditoria-na-mesma-transacao.md) | Auditoria na mesma transação da operação  | Aceita |
| [0008](0008-sessoes-com-refresh-token.md)    | Sessões com refresh token rotativo        | Aceita |
| [0009](0009-integracao-por-api-key.md)       | Integração com outros módulos por API Key | Aceita |

## Modelo

Copie para `NNNN-titulo-curto.md`:

```markdown
# NNNN. Título

- Status: Proposta | Aceita | Substituída por NNNN
- Data: AAAA-MM-DD

## Contexto

## Decisão

## Consequências
```
