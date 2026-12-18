# Banco de dados

PostgreSQL, modelado em [`prisma/schema.prisma`](../prisma/schema.prisma). O modelo tem 23 entidades. Os ids são UUIDs, e as datas de calendário usam `@db.Date`, sem horário.

## Diagrama ER

Relações de negócio. As relações de autoria aparecem [mais abaixo](#autoria-e-auditoria).

```mermaid
erDiagram
  Turma |o--o{ Crianca : "turma"
  Escolaridade |o--o{ Crianca : "escolaridadeMae"
  Escolaridade |o--o{ Crianca : "escolaridadePai"
  TipoMoradia |o--o{ Crianca : "tipoMoradia"
  Crianca ||--o{ CriancaRestricaoAlimentar : "crianca"
  RestricaoAlimentar ||--o{ CriancaRestricaoAlimentar : "restricao"
  Crianca ||--o{ HistoricoAluno : "crianca"
  Crianca ||--o{ TransferenciaTurma : "crianca"
  Turma |o--o{ TransferenciaTurma : "deTurma"
  Turma |o--o{ TransferenciaTurma : "paraTurma"
  Crianca ||--o{ CriancaResponsavel : "crianca"
  Responsavel ||--o{ CriancaResponsavel : "responsavel"
  Crianca ||--o{ MatriculaOficina : "crianca"
  Oficina ||--o{ MatriculaOficina : "oficina"
  Oficina ||--o{ HorarioRecorrente : "oficina"
  Turma ||--o{ HorarioRecorrente : "turma"
  HorarioRecorrente ||--o{ HorarioProfessor : "horario"
  Usuario ||--o{ HorarioProfessor : "professor"
  Turma |o--o{ DiaNaoLetivo : "turma"
  Oficina ||--o{ SessaoOficina : "oficina"
  Turma ||--o{ SessaoOficina : "turma"
  HorarioRecorrente |o--o{ SessaoOficina : "horarioRecorrente"
  SessaoOficina ||--o{ SessaoProfessor : "sessao"
  Usuario ||--o{ SessaoProfessor : "professor"
  SessaoOficina ||--o{ Presenca : "sessao"
  Crianca ||--o{ Presenca : "crianca"
  Presenca ||--o| Justificativa : "presenca"
  Crianca ||--o{ RegistroAula : "crianca"
  Oficina ||--o{ RegistroAula : "oficina"
  SessaoOficina |o--o{ RegistroAula : "sessao"
  Usuario |o--o{ RegistroAula : "professor"
  Crianca ||--o{ RelatorioComportamento : "crianca"
  SessaoOficina ||--o{ RelatorioComportamento : "sessao"
  Usuario ||--o{ RelatorioComportamento : "professor"
  Crianca ||--o{ RegistroNutricional : "crianca"
  Crianca ||--o{ AlertaNutricional : "crianca"
  Crianca ||--o{ PlanoAlimentar : "crianca"
  Crianca ||--o{ MetaNutricional : "crianca"
```

## Entidades

| Entidade                                            | Tabela                                                     | Papel                                                                                                         |
| --------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `Usuario`                                           | `usuarios`                                                 | Pessoas da equipe, com telefone opcional. `role` é `ADMIN`, `COORDENADOR` ou `PROFESSOR`.                     |
| `Turma`                                             | `turmas`                                                   | Agrupamento das crianças, hoje Manhã e Tarde. Catálogo dinâmico.                                              |
| `Crianca`                                           | `criancas`                                                 | Ficha cadastral completa. Veja [alunos](regras-de-negocio/alunos-e-historico.md).                             |
| `Escolaridade`, `TipoMoradia`, `RestricaoAlimentar` | `escolaridades`, `tipos_moradia`, `restricoes_alimentares` | Domínios configuráveis da ficha. `baixa` e `precaria` alimentam o índice de vulnerabilidade.                  |
| `ParametrosSistema`                                 | `parametros_sistema`                                       | Uma única linha com as [parametrizações](regras-de-negocio/parametrizacoes.md) do sistema.                    |
| `ChaveIntegracao`                                   | `chaves_integracao`                                        | Hash da API Key de cada módulo externo. Veja a [integração](regras-de-negocio/integracao.md).                 |
| `EventoIntegracao`                                  | `eventos_integracao`                                       | Eventos recebidos dos outros módulos, com o protocolo devolvido.                                              |
| `HistoricoAluno`                                    | `historico_aluno`                                          | Linha do tempo **imutável** da criança.                                                                       |
| `TransferenciaTurma`                                | `transferencias_turma`                                     | Trocas de turma, com o motivo.                                                                                |
| `Responsavel` e `CriancaResponsavel`                | `responsaveis`, `criancas_responsaveis`                    | Responsáveis e o vínculo com a criança: parentesco, principal, emergência e autorização para buscar.          |
| `Oficina`                                           | `oficinas`                                                 | Catálogo de oficinas, com local opcional. Não guarda dia, hora nem professor.                                 |
| `MatriculaOficina`                                  | `matriculas_oficinas`                                      | Matrícula da criança na oficina: `ATIVA`, `PAUSADA` ou `ENCERRADA`.                                           |
| `HorarioRecorrente` e `HorarioProfessor`            | `horarios_recorrentes`, `horarios_professores`             | Modelo semanal, usado para gerar as sessões.                                                                  |
| `DiaNaoLetivo`                                      | `dias_nao_letivos`                                         | Feriados e recessos, para uma turma ou para todas.                                                            |
| `SessaoOficina` e `SessaoProfessor`                 | `sessoes_oficina`, `sessoes_professores`                   | A aula real, com os professores escalados.                                                                    |
| `Presenca`                                          | `presencas`                                                | Uma linha por criança e por sessão: a lista de chamada.                                                       |
| `Justificativa`                                     | `justificativas`                                           | Justificativa de uma falta, no máximo uma por presença.                                                       |
| `RegistroAula`                                      | `registros_aula`                                           | Nota opcional de 0 a 10 e observação pedagógica.                                                              |
| `RelatorioComportamento`                            | `relatorios_comportamento`                                 | Relato **imutável** do professor (gatilho no banco) e o contato da coordenação com a família.                 |
| `RegistroNutricional` e `AlertaNutricional`         | `registros_nutricionais`, `alertas_nutricionais`           | Peso, altura e alertas nutricionais.                                                                          |
| `PlanoAlimentar` e `MetaNutricional`                | `planos_alimentares`, `metas_nutricionais`                 | Plano alimentar (um ativo por criança) e metas de peso ou IMC, com o progresso calculado pela última medição. |
| `Auditoria`                                         | `auditoria`                                                | Registro **imutável** das ações (gatilho no banco). Veja [auditoria](regras-de-negocio/auditoria.md).         |
| `SessaoUsuario`                                     | `sessoes_usuario`                                          | Hash dos refresh tokens de cada login. Veja o [ADR 0008](adr/0008-sessoes-com-refresh-token.md).              |
| `TokenRecuperacaoSenha`                             | `tokens_recuperacao_senha`                                 | Hash dos links de "esqueci minha senha", de uso único e com validade.                                         |

## Regras de exclusão

O que acontece com os registros dependentes quando um registro é apagado:

| Relação                                                                         | `onDelete` | Efeito                                                                                      |
| ------------------------------------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------- |
| `HistoricoAluno` → `Crianca`                                                    | `Restrict` | Uma criança com histórico não pode ser apagada. O fluxo normal é o desligamento.            |
| `Presenca` → `SessaoOficina`                                                    | `Restrict` | Uma sessão com lista de chamada não pode ser apagada, apenas cancelada (com justificativa). |
| `Oficina`, `Turma` → sessões, horários e matrículas                             | `Restrict` | Oficinas e turmas são desativadas.                                                          |
| `HorarioProfessor`, `SessaoProfessor` → `Usuario`                               | `Restrict` | Professores escalados não são apagados. Usuários são desativados.                           |
| Vínculos da criança (responsáveis, matrículas, presenças, registros e nutrição) | `Cascade`  | Só ocorre se a criança for apagada, o que o histórico impede na prática.                    |
| Campos de autoria (`criadoPor`, `registradoPor` e outros)                       | `SetNull`  | O registro permanece, sem o autor.                                                          |

## Autoria e auditoria

Campos que registram quem fez cada ação:

| Entidade                                 | Campos                                       |
| ---------------------------------------- | -------------------------------------------- |
| `Usuario`                                | `criadoPor`, `ultimoLoginEm`                 |
| `Crianca`                                | `criadoPor`, `atualizadoPor`                 |
| `HistoricoAluno`                         | `registradoPor`                              |
| `TransferenciaTurma`, `MatriculaOficina` | `alteradoPor`                                |
| `SessaoOficina`                          | `criadaPor`                                  |
| `Presenca`                               | `registradaPor`, `registradaEm`              |
| `Justificativa`                          | `registradaPor`, `avaliadaPor`, `avaliadaEm` |
| `RegistroNutricional`                    | `registradoPor`                              |
| `RelatorioComportamento`                 | `professor`, `lidoPor`, `contatoPor`         |
| `AlertaNutricional`                      | `resolvidoPor`, `resolvidoEm`                |
| `PlanoAlimentar`                         | `criadoPor`, `encerradoPor`, `encerradoEm`   |
| `MetaNutricional`                        | `criadoPor`, `encerradaPor`, `encerradaEm`   |

Uma auditoria completa, com o que mudou em cada ação, está planejada em [backend-csds#7](https://github.com/CasaSaoDomingos/backend-csds/issues/7).

## Migrações

| Migração                                | Conteúdo                                                                                 |
| --------------------------------------- | ---------------------------------------------------------------------------------------- |
| `20261018145833_init`                   | Estrutura inicial: usuários, turmas, crianças, oficinas, calendário, presença e nutrição |
| `20261020022223_ficha_cadastral_minuta` | Ficha cadastral da minuta, histórico do aluno e tabelas de domínio                       |

As regras para criar migrações estão no [CONTRIBUTING.md](../CONTRIBUTING.md#migrações-do-banco).
