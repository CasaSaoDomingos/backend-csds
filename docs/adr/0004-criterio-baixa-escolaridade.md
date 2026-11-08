# 0004. Critério de baixa escolaridade da minuta

- Status: Aceita
- Data: 2026-11-05

## Contexto

O índice de vulnerabilidade social soma 1 ponto quando os pais têm baixa escolaridade. O protótipo e a minuta descrevem esse critério de formas diferentes:

| Fonte              | Regra                                                        | Exemplo: mãe com escolaridade baixa e pai com ensino médio |
| ------------------ | ------------------------------------------------------------ | ---------------------------------------------------------- |
| Protótipo PDM-CSDS | Basta **um** dos pais ter escolaridade baixa                 | Pontua                                                     |
| Minuta e backend   | **Todos** os pais informados precisam ter escolaridade baixa | Não pontua                                                 |

## Decisão

Vale a **regra da minuta**: o critério é atendido quando ao menos uma escolaridade está informada e todas as informadas estão marcadas como baixas. A decisão foi confirmada pelo responsável pelo projeto em 2026-11-05.

## Consequências

- Os números do sistema real podem diferir dos do protótipo para as mesmas famílias.
- A regra fica fixada por testes unitários (`tests/unit/vulnerabilidade.test.ts`) e de integração (`tests/integration/analise-social.test.ts`).
- O frontend explica a regra com esta redação, sem recalculá-la.
- Quais escolaridades contam como baixas continua configurável em `/dominios/escolaridades`.
