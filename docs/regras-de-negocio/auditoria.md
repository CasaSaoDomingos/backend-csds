# Auditoria

Toda ação que altera dados, além dos logins, gera uma linha imutável na tabela `auditoria`: quem fez, o quê, em qual registro e quando. A decisão está no [ADR 0007](../adr/0007-auditoria-na-mesma-transacao.md).

## Regras

| Regra                                 | Implementação                                                                                                                                                            |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Gravada junto com a operação          | `comAuditoria` e `registrarAuditoria` (`src/lib/auditoria.ts`) usam a mesma transação. Se a operação falha, nada é gravado; se a auditoria falha, a operação é desfeita. |
| Autor automático                      | O usuário autenticado vem do contexto da requisição (`src/lib/contexto.ts`), preenchido por `authenticateUser`.                                                          |
| Imutável                              | Não há rota de edição ou exclusão, e um gatilho no banco recusa `UPDATE` e `DELETE` na tabela.                                                                           |
| Senhas nunca entram                   | Campos com `senha`, `hash`, `token` ou `secret` no nome são descartados. A troca de senha aparece só como "Senha alterada.".                                             |
| Dados sensíveis sem valor             | CPF, RG, raça/cor, deficiência, saúde, restrições alimentares, peso e altura aparecem como `{ "sensivel": true }`.                                                       |
| Textos livres sensíveis ficam de fora | Motivo de justificativa, texto do histórico e observação do registro de aula não são copiados: a auditoria registra só que a ação aconteceu.                             |
| Login                                 | `LOGIN` no sucesso e `LOGIN_FALHOU` na falha (senha incorreta, conta desativada ou e-mail inexistente). O e-mail digitado não é guardado quando não pertence a ninguém.  |
| Consulta                              | Só ADMIN, com filtros e paginação.                                                                                                                                       |

## O que é registrado

| Entidade                                     | Ações                                                                                                                                              |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `usuario`                                    | `CRIAR`, `EDITAR` (com os campos), `DESATIVAR`, `LOGIN`, `LOGIN_FALHOU`, `LOGOUT`, `TOKEN_REUTILIZADO`, `SOLICITAR_RECUPERACAO`, `REDEFINIR_SENHA` |
| `crianca`                                    | `CRIAR`, `EDITAR` (com os campos), `DESATIVAR`, `TRANSFERIR`                                                                                       |
| `vinculo_responsavel`                        | `VINCULAR`, `EDITAR`, `DESVINCULAR` (o `entidadeId` é o da criança)                                                                                |
| `responsavel`, `turma`, `oficina`            | `CRIAR`, `EDITAR`, `DESATIVAR` ou `EXCLUIR`                                                                                                        |
| `escolaridade`, `tipo_moradia`               | `CRIAR`, `EDITAR`                                                                                                                                  |
| `parametros`                                 | `EDITAR`, com os valores antes e depois                                                                                                            |
| `matricula`                                  | `CRIAR`, `EDITAR` (mudança de status e rematrícula)                                                                                                |
| `horario`, `dia_nao_letivo`                  | `CRIAR`, `EDITAR`, `DESATIVAR` ou `EXCLUIR`, com o número de aulas removidas                                                                       |
| `sessao`                                     | `CRIAR`, `GERAR`, `EDITAR`, `REMARCAR`, `CANCELAR`, `EXCLUIR`, `ABRIR_CHAMADA`, `REGISTRAR_PRESENCA`                                               |
| `justificativa`                              | `CRIAR`, `EDITAR`, `AVALIAR`                                                                                                                       |
| `registro_aula`, `historico`                 | `CRIAR`, `EDITAR`, `EXCLUIR`                                                                                                                       |
| `relatorio_comportamento`                    | `CRIAR`, `REGISTRAR_LEITURA`, `REGISTRAR_CONTATO`                                                                                                  |
| `registro_nutricional`, `alerta_nutricional` | `CRIAR`, `EXCLUIR`, `EDITAR` (alerta resolvido)                                                                                                    |
| `plano_alimentar`, `meta_nutricional`        | `CRIAR`, `EDITAR`, `ENCERRAR` (plano substituído ou encerrado; meta encerrada com a situação final)                                                |

Em `REGISTRAR_PRESENCA`, `alteracoes` traz cada criança marcada, com o status anterior e o novo.

## Leitura por quem não é técnico

A tela de auditoria é usada pela administração da Casa, não por programadores. Por isso:

- A `descricao` é escrita em linguagem comum, com o nome como era na hora da ação: "Falta de Ana
  Lima justificada (Futsal · Manhã A · 18/12/2026 às 08:00).", "Joana Lima vinculado(a) a Ana Lima
  como mãe, contato principal.", "Alerta automático: o IMC de Ana Lima caiu de 17,8 para 16,6.".
  Nada de códigos, datas no formato do banco (`2026-12-18`) ou valores em maiúsculas (`PENDENTE`);
  os rótulos ficam em `src/lib/auditoria.ts` e um teste confere todas as descrições.
- Cada registro da lista vem com `nomes`: o nome de cada id que ele cita (no `entidadeId`, nas
  chaves e nos valores de `alteracoes` e, nos registros antigos, dentro da `descricao`), para a
  tela mostrar "Ana Clara Monteiro" ou "Futsal · Manhã A · 18/12/2026 às 08:00" em vez de um
  código. Resolve alunos, usuários, turmas, oficinas, responsáveis, aulas, horários e presenças;
  um id que não existe mais fica de fora.
- O frontend traduz o resto: nome de cada campo ("Ativa", "Data de nascimento"), `true`/`false`
  como "Sim"/"Não", datas no formato brasileiro, status por extenso e dado sensível como
  "alterado (dado protegido)". As descrições gravadas antes desta regra (com código, data do banco
  ou `PENDENTE`) também são traduzidas na tela.

## Rotas

| Método | Rota         | Quem  | O que faz                                                                                                    |
| ------ | ------------ | ----- | ------------------------------------------------------------------------------------------------------------ |
| GET    | `/auditoria` | ADMIN | Lista paginada, mais recentes primeiro (filtros `usuarioId`, `entidade`, `entidadeId`, `acao`, `de` e `ate`) |
