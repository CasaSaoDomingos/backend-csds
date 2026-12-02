# 0002. Desativar em vez de apagar

- Status: Aceita
- Data: 2026-10-19

## Contexto

O histórico do aluno, as presenças e os registros de aula precisam continuar consultáveis para a prestação de contas e para o acompanhamento ao longo dos anos. Apagar uma criança, um professor ou uma oficina levaria junto, ou deixaria órfãos, registros que a instituição precisa guardar.

## Decisão

- `DELETE /criancas/:id` **desliga** a criança: `ativo = false` e `dataDesligamento` com a data de hoje. A reativação é feita pela edição.
- Usuários, turmas e oficinas também são **desativados**, com `ativo` ou `ativa = false`.
- Sessões com presenças são **canceladas**, e não apagadas.
- O banco reforça a regra com `onDelete: Restrict` no histórico e nas presenças.

## Consequências

- As listagens precisam filtrar por `ativo` ou `ativa` quando fizer sentido.
- O filtro de ano da análise social usa o período de atendimento, entre `dataIngresso` e `dataDesligamento`, o que só é possível porque o registro permanece.
- Um pedido de eliminação de dados pela LGPD precisa de um procedimento próprio. Veja [privacidade](../privacidade-lgpd.md).
