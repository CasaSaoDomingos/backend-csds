# Protótipo PDM-CSDS × sistema real

O [PDM-CSDS](https://github.com/devlucas-tec/PDM-CSDS) é um app mobile (Expo e SQLite local) que serviu de protótipo das funcionalidades. Este documento registra o que o sistema real faz diferente e por quê.

## Diferenças intencionais

| Tema                | Protótipo                         | Sistema real                                                                                                                   | Motivo                                                                                  |
| ------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| Plataforma e dados  | App mobile com SQLite no aparelho | API central com PostgreSQL e frontend web em Next.js                                                                           | Dados compartilhados entre a equipe ([ADR 0001](adr/0001-express-prisma-postgresql.md)) |
| Primeiro acesso     | O app cria o administrador        | Script `create-admin` ou seed                                                                                                  | Segurança em uma API pública ([ADR 0003](adr/0003-primeiro-admin-por-script.md))        |
| Senhas              | SHA-256 com salt                  | bcrypt de custo 12                                                                                                             | Algoritmo próprio para senhas                                                           |
| Baixa escolaridade  | Basta um dos pais                 | Todos os pais informados                                                                                                       | Regra da minuta ([ADR 0004](adr/0004-criterio-baixa-escolaridade.md))                   |
| Filtro de ano       | Pela data de cadastro             | Pelo período de atendimento (ingresso e desligamento)                                                                          | Representa melhor quem foi atendido no ano                                              |
| Excluir aluno       | Exclusão definitiva               | Desligamento                                                                                                                   | Preservar o histórico ([ADR 0002](adr/0002-desativar-em-vez-de-apagar.md))              |
| Professor e oficina | Professores vinculados à oficina  | Professores escalados em horários e sessões, com substitutos. O detalhe da oficina lista os professores dos horários vigentes. | Mais de um professor e trocas pontuais                                                  |
| Turmas              | Não existiam                      | Turmas (Manhã e Tarde) com transferências                                                                                      | Organização real da Casa                                                                |
| Faixas etárias      | 5–7, 8–10, 11–13, 14+             | As mesmas, mais "menos de 5"                                                                                                   | Nenhum aluno some do total                                                              |
| Notas das aulas     | Não existiam                      | Registro de aula com nota opcional                                                                                             | Acompanhamento pedagógico                                                               |

## Funcionalidades a mais no sistema real

Já existentes no backend e fora do protótipo:

- responsáveis com vínculos;
- dias não letivos;
- justificativas de falta;
- nutrição;
- relatórios de frequência.

## Ainda por implementar

Itens do protótipo, ou definidos depois dele, que ainda não estão no backend:

| Funcionalidade                                              | Issue                                                                                                                                                                                                            |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Remarcar e cancelar aulas com justificativa e data original | [backend-csds#6](https://github.com/CasaSaoDomingos/backend-csds/issues/6)                                                                                                                                       |
| Auditoria completa                                          | [backend-csds#7](https://github.com/CasaSaoDomingos/backend-csds/issues/7)                                                                                                                                       |
| Sessão persistente                                          | [backend-csds#8](https://github.com/CasaSaoDomingos/backend-csds/issues/8)                                                                                                                                       |
| Frequência média e índice médio na análise social           | [backend-csds#9](https://github.com/CasaSaoDomingos/backend-csds/issues/9)                                                                                                                                       |
| Estrelas de comportamento, relatos e ranking por turma      | [backend-csds#10](https://github.com/CasaSaoDomingos/backend-csds/issues/10), [#11](https://github.com/CasaSaoDomingos/backend-csds/issues/11), [#12](https://github.com/CasaSaoDomingos/backend-csds/issues/12) |
| Dados de demonstração                                       | [backend-csds#14](https://github.com/CasaSaoDomingos/backend-csds/issues/14)                                                                                                                                     |

O acompanhamento completo está no épico [backend-csds#15](https://github.com/CasaSaoDomingos/backend-csds/issues/15).
