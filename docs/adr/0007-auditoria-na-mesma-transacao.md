# 0007. Auditoria na mesma transação da operação

- Status: Aceita
- Data: 2026-11-09

## Contexto

O sistema guarda dados de crianças, inclusive dados sensíveis. É preciso saber quem alterou o quê e quando. As alternativas mais comuns têm problemas:

- **Gatilhos no banco** registram tudo, mas não sabem quem é o usuário da aplicação nem distinguem dados sensíveis.
- **Registrar depois da operação**, fora da transação, deixa buracos: a operação pode dar certo e a auditoria falhar, ou o contrário.
- **Passar o usuário como parâmetro** para todas as funções obriga a mudar a assinatura de dezenas de métodos.

## Decisão

- Cada ação grava uma linha na tabela `auditoria` **dentro da mesma transação** da operação, com `comAuditoria` ou `registrarAuditoria` (`src/lib/auditoria.ts`).
- O autor vem de um contexto por requisição (`AsyncLocalStorage`, em `src/lib/contexto.ts`), preenchido por `authenticateUser`.
- `alteracoes` guarda `{ de, para }` dos campos alterados. Campos sensíveis viram `{ sensivel: true }`, e campos com senha, hash ou token são descartados.
- Um gatilho no PostgreSQL recusa `UPDATE` e `DELETE` na tabela. A única exceção é o `SET NULL` da chave do usuário.
- A consulta é exclusiva do ADMIN e não há rotas de escrita.

## Consequências

- Operação e auditoria são atômicas: uma não existe sem a outra.
- Toda nova escrita em um service precisa registrar a auditoria. A revisão de PR confere isso.
- A tabela cresce sem limite. Uma política de retenção, se for necessária, terá de passar pelo gatilho por meio de uma migração explícita.
- Tentativas de login com falha também geram linhas. O limite de 10 tentativas a cada 15 minutos por IP mantém esse volume baixo.
