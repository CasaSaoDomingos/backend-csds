# Protótipo PDM-CSDS × sistema real

O [PDM-CSDS](https://github.com/devlucas-tec/PDM-CSDS) é um app mobile (Expo e SQLite local) que serviu de protótipo das funcionalidades. Este documento registra o que o sistema real faz diferente e por quê.

## Diferenças intencionais

| Tema                | Protótipo                         | Sistema real                                                                                                                                                                                   | Motivo                                                                                  |
| ------------------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Plataforma e dados  | App mobile com SQLite no aparelho | API central com PostgreSQL e frontend web em Next.js                                                                                                                                           | Dados compartilhados entre a equipe ([ADR 0001](adr/0001-express-prisma-postgresql.md)) |
| Primeiro acesso     | O app cria o administrador        | Script `create-admin` ou seed                                                                                                                                                                  | Segurança em uma API pública ([ADR 0003](adr/0003-primeiro-admin-por-script.md))        |
| Senhas              | SHA-256 com salt                  | bcrypt de custo 12                                                                                                                                                                             | Algoritmo próprio para senhas                                                           |
| Baixa escolaridade  | Basta um dos pais                 | Todos os pais informados                                                                                                                                                                       | Regra da minuta ([ADR 0004](adr/0004-criterio-baixa-escolaridade.md))                   |
| Filtro de ano       | Pela data de cadastro             | Pelo período de atendimento (ingresso e desligamento)                                                                                                                                          | Representa melhor quem foi atendido no ano                                              |
| Excluir aluno       | Exclusão definitiva               | Desligamento                                                                                                                                                                                   | Preservar o histórico ([ADR 0002](adr/0002-desativar-em-vez-de-apagar.md))              |
| Professor e oficina | Professores vinculados à oficina  | Professores escalados em horários e sessões, com substitutos. O detalhe da oficina lista os professores dos horários vigentes, e o professor vê no painel só as oficinas em que está escalado. | Mais de um professor e trocas pontuais                                                  |
| Turmas              | Não existiam                      | Turmas (Manhã e Tarde) com transferências                                                                                                                                                      | Organização real da Casa                                                                |
| Faixas etárias      | 5–7, 8–10, 11–13, 14+             | As mesmas, mais "menos de 5"                                                                                                                                                                   | Nenhum aluno some do total                                                              |
| Notas das aulas     | Não existiam                      | Registro de aula com nota opcional                                                                                                                                                             | Acompanhamento pedagógico                                                               |

## Funcionalidades a mais no sistema real

Já existentes no backend e fora do protótipo:

- responsáveis com vínculos;
- dias não letivos;
- justificativas de falta;
- nutrição, com alerta automático quando o IMC da criança cai;
- relatórios de frequência;
- estrelas de comportamento na chamada;
- relatos de comportamento com o contato registrado no histórico;
- auditoria das ações.

## Itens que estavam pendentes

Os dois itens que faltavam foram resolvidos, e o épico [backend-csds#15](https://github.com/CasaSaoDomingos/backend-csds/issues/15) está fechado:

| Funcionalidade                     | Como ficou                                                                                                                                                                                              |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ranking de comportamento por turma | Entregue no backend, com fechamentos mensal e anual ([backend-csds#12](https://github.com/CasaSaoDomingos/backend-csds/issues/12), [regras](regras-de-negocio/ranking-comportamento.md))                |
| Dados de demonstração              | Ficaram no `database-csds`, não no backend: `sql/dml/dados-teste.sql` e a demonstração completa (`npm run db:seed:demo`) ([backend-csds#14](https://github.com/CasaSaoDomingos/backend-csds/issues/14)) |
