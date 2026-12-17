# Regras de negócio

Cada documento descreve as regras e as rotas de um módulo. As permissões por perfil estão consolidadas em [autenticação e permissões](../autenticacao-e-permissoes.md).

| Módulo                           | Documento                                                      | Rotas                                                                             |
| -------------------------------- | -------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Usuários                         | [usuarios.md](usuarios.md)                                     | `/auth`, `/usuarios`                                                              |
| Alunos, responsáveis e histórico | [alunos-e-historico.md](alunos-e-historico.md)                 | `/criancas`, `/responsaveis`, `/dominios`                                         |
| Turmas, oficinas e matrículas    | [turmas-oficinas-matriculas.md](turmas-oficinas-matriculas.md) | `/turmas`, `/oficinas`, `/matriculas`                                             |
| Calendário                       | [calendario.md](calendario.md)                                 | `/horarios`, `/dias-nao-letivos`, `/sessoes`                                      |
| Chamada e justificativas         | [chamada-e-justificativas.md](chamada-e-justificativas.md)     | `/sessoes/:id/chamada`, `/sessoes/:id/presencas`, `/presencas`, `/justificativas` |
| Registro de aula                 | [registro-de-aula.md](registro-de-aula.md)                     | `/registros-aula`                                                                 |
| Relatos de comportamento         | [relatos-de-comportamento.md](relatos-de-comportamento.md)     | `/relatorios-comportamento`                                                       |
| Nutrição                         | [nutricao.md](nutricao.md)                                     | `/nutricao`                                                                       |
| Relatórios e análise social      | [analise-social.md](analise-social.md)                         | `/relatorios`                                                                     |
| Auditoria                        | [auditoria.md](auditoria.md)                                   | `/auditoria`                                                                      |
| Ranking de comportamento         | [ranking-comportamento.md](ranking-comportamento.md)           | `/rankings`                                                                       |
| Página pública                   | [pagina-publica.md](pagina-publica.md)                         | `/publico`                                                                        |

## Planejado

| Módulo                                        | Issue                                                                        |
| --------------------------------------------- | ---------------------------------------------------------------------------- |
| Fechamentos e reabertura do ranking (fatia B) | [backend-csds#12](https://github.com/CasaSaoDomingos/backend-csds/issues/12) |

## Fluxo da rotina

1. A coordenação cadastra turmas, oficinas e alunos, e matricula as crianças nas oficinas.
2. Cadastra os **horários recorrentes** e os **dias não letivos**, e **gera as sessões** do período.
3. No dia da aula, o professor **abre a chamada**, marca presenças e faltas e justifica as faltas.
4. A coordenação **avalia as justificativas** e acompanha tudo pelos **relatórios**.
