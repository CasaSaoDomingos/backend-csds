# Relatórios e análise social

Todos os números são **calculados a cada requisição**, direto do banco, sem cache. Cadastrar ou editar um aluno aparece no próximo carregamento.

## Rotas

| Método | Rota                         | Quem   | O que faz                             |
| ------ | ---------------------------- | ------ | ------------------------------------- |
| GET    | `/relatorios/dashboard`      | todos  | Painel inicial de acordo com o perfil |
| GET    | `/relatorios/analise-social` | Coord. | Dashboard de análise social           |
| GET    | `/relatorios/frequencia`     | Coord. | Frequência agrupada                   |
| GET    | `/relatorios/criancas/:id`   | Coord. | Acompanhamento individual da criança  |

## Painel inicial

`GET /relatorios/dashboard` muda de acordo com o perfil:

| Perfil        | Conteúdo                                                                                                                                                                     |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Professor     | Sessões de hoje, próximos 7 dias e chamadas pendentes dos últimos 30 dias, sempre das próprias sessões                                                                       |
| Coordenação   | Totais, aulas de hoje, chamadas pendentes, sessões sem professor, justificativas pendentes, alertas nutricionais abertos, relatos de comportamento novos e frequência do mês |
| Administrador | O mesmo da coordenação, mais usuários ativos e inativos por perfil                                                                                                           |

## Dashboard de análise social

`GET /relatorios/analise-social?ano=&serie=&bairro=`, exclusivo da coordenação, com `Cache-Control: no-store`.

### Filtros

| Filtro             | Regra                                                                                                |
| ------------------ | ---------------------------------------------------------------------------------------------------- |
| `ano`              | Alunos **atendidos no ano**: ingressaram até 31/12 e não saíram antes de 01/01. Padrão: o ano atual. |
| `serie` e `bairro` | Comparação sem diferenciar maiúsculas                                                                |

`opcoes` devolve os anos disponíveis (de 2024, ou do primeiro ingresso, até o ano atual), as séries e os bairros.

### Blocos da resposta

| Bloco             | Conteúdo                                                                                                                                                                                                                     |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cards`           | Total de alunos; Bolsa Família (quantidade e %); deficiência; média de pessoas por casa, calculada só sobre quem informou, com o total de `informados`; transporte; frequência (média e alunos abaixo do limite, padrão 75%) |
| `perfilAlunos`    | Idade por faixa (menos de 5, 5 a 7, 8 a 10, 11 a 13, 14 ou mais); gênero (masculino, feminino e não informado); raça/cor                                                                                                     |
| `perfilFamilias`  | Escolaridade dos pais (mãe e pai somados); 10 profissões mais comuns; tamanho das famílias (1 a 3, 4 a 5, 6 ou mais e não informado)                                                                                         |
| `origem`          | Alunos por bairro; 30 escolas de origem mais frequentes                                                                                                                                                                      |
| `saude`           | Asma, diabetes e hipertensão; alunos com alguma dessas condições; restrições alimentares                                                                                                                                     |
| `vulnerabilidade` | Distribuição baixa, média e alta (quantidade e %), a média de pontos e o índice médio da Casa em %                                                                                                                           |

### Regras de cálculo

- **Idade:** calculada em 31/12 do ano consultado, ou na data de hoje, se for o ano atual.
- **Percentuais:** uma casa decimal, sobre o total de alunos do filtro. Sem alunos, o resultado é 0, sem erro.
- **Textos livres:** profissões, bairros e escolas são agrupados sem diferenciar maiúsculas e espaços, e o rótulo exibido é a primeira grafia encontrada.
- **Vulnerabilidade:** usa o [índice de vulnerabilidade social](alunos-e-historico.md#índice-de-vulnerabilidade-social). `indiceMedioPercentual` é a soma dos pontos dividida pelo máximo possível (5 critérios por aluno), em %.
- **Frequência (`cards.frequencia`):**
  - considera as aulas **não canceladas do ano filtrado**, com os mesmos filtros de série e bairro;
  - presença `PENDENTE` não entra na taxa;
  - `taxaMedia` é a **média das taxas individuais**: cada aluno pesa igual, faça muitas ou poucas aulas;
  - `abaixoDoLimite` conta os alunos com taxa **menor** que o limite (padrão 75%; exatamente o limite não entra);
  - alunos sem nenhuma chamada no ano não entram no cálculo, e `alunosComChamada` mostra a base;
  - sem chamadas, `taxaMedia` é `null`.
  - O limite vem das [parametrizações](parametrizacoes.md) (`100 − limiteFaltas`, padrão 75%) e volta no campo `limite`.
- **Tabela de alunos:** a tabela do dashboard usa `GET /criancas` com os mesmos filtros.

## Frequência

`GET /relatorios/frequencia?de=&ate=&agrupar=&turmaId=&oficinaId=&criancaId=`, exclusivo da coordenação.

- **Agrupamento:** `agrupar` pode ser `crianca` (padrão), `oficina`, `turma` ou `mes`.
- **Período:** padrão do mês atual, com no máximo 366 dias.
- **Taxa de presença:** `presentes ÷ (presentes + faltas)`, com uma casa decimal.
  - `null` quando não há marcações.
  - Presenças **pendentes não entram** no cálculo.
  - **Aulas canceladas são ignoradas.**
- **Faltas justificadas:** `faltasJustificadas` conta as faltas com justificativa aprovada, que continuam contando como falta na taxa.

## Acompanhamento individual

`GET /relatorios/criancas/:id?de=&ate=`, exclusivo da coordenação. Por padrão, considera os últimos 12 meses e devolve:

- matrículas;
- **frequência por oficina** e **frequência total** no período, cada uma com `frequenciaBaixa` (taxa abaixo do limite das [parametrizações](parametrizacoes.md), padrão 75%). Sem chamada, não há alerta;
- **últimas 10 chamadas** já feitas (sem pendentes e sem aulas canceladas): data, oficina, status, estrelas e se a falta foi justificada;
- **comportamento:** média das estrelas no mês atual e no ano atual, com o número de avaliações. Presenças sem estrelas não entram. Traz também as **colocações** da criança nos [rankings fechados](ranking-comportamento.md), com a turma de cada lista. Fechamentos reabertos não contam;
- os 10 **relatos de comportamento** mais recentes, com o andamento e a observação da coordenação;
- **índice de vulnerabilidade**, com os pontos, o nível e cada critério;
- os 20 registros de aula mais recentes;
- as últimas 5 medições;
- os alertas nutricionais abertos.

Tudo sai de um número fixo de consultas, sem uma consulta por oficina.

Ainda faltam as colocações nos rankings fechados ([backend-csds#12](https://github.com/CasaSaoDomingos/backend-csds/issues/12)).
