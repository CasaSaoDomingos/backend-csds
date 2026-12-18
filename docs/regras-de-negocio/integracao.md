# Integração com outros módulos

Rotas para os **outros módulos** da Casa consumirem o Sistema Principal, sempre com a API Key do módulo no cabeçalho `X-API-Key`. A decisão está no [ADR 0009](../adr/0009-integracao-por-api-key.md).

## API Key

- Cada módulo tem uma chave, criada na pasta do backend com:

  ```bash
  npm run integracao:chave -- nutricao-externa
  ```

  O nome do módulo usa letras minúsculas, números e hífen. A chave aparece **uma única vez** no terminal. Rodar de novo para o mesmo módulo **troca** a chave, e a antiga deixa de valer na hora.

- Para desativar: `npm run integracao:chave -- nutricao-externa --desativar`.
- Sem chave, com chave desconhecida ou desativada, a resposta é 401. O token de um usuário não substitui a chave.
- Cada chamada registra o último uso da chave (`ultimoUsoEm`).
- Limite de **120 requisições por minuto** por IP. Acima disso, 429.
- Onde o corpo tem `moduloOrigem`, ele precisa ser o módulo da chave. Caso contrário, 403.

## Dados expostos

- **Aluno:** `id`, `nome`, `dataNascimento`, `dataIngresso`, `ativo` e `turma`. No detalhe, também as **oficinas** com matrícula ativa. Nada de CPF, RG, família, endereço, saúde ou índice de vulnerabilidade.
- **Turmas:** só as ativas, com as oficinas e os professores dos horários recorrentes ativos e vigentes.
- **Frequência:** presenças, faltas, faltas justificadas, taxa e `frequenciaBaixa` (com o limite das [parametrizações](parametrizacoes.md)), no total e por oficina. Período padrão: últimos 12 meses.

## Validação de token

`POST /integracao/auth/validar-token` confere o token de um usuário do Sistema Principal, enviado em `Authorization: Bearer`. A resposta é sempre 200: `valido: false` para token inválido, expirado, de sessão encerrada ou de conta desativada. Quando válido, traz o `perfil` e as `permissoes` (as áreas do sistema que o perfil acessa, como `chamada` e `relatos`).

## Eventos

`POST /integracao/eventos/registrar` guarda o evento em `eventos_integracao` e devolve o `protocolo` (o id do evento), `recebidoEm` e `status: "RECEBIDO"`.

- `tipoEvento`: de 2 a 60 caracteres, com letras, números, ponto, hífen ou sublinhado (ex.: `avaliacao.registrada`).
- `alunoId` (opcional) precisa existir (404).
- `payload`: objeto JSON de até 10.000 caracteres.
- `dataHora`: quando o evento aconteceu, em ISO 8601 com fuso.
- Por enquanto, os eventos só ficam registrados para rastreabilidade: não disparam ações no sistema.

## Rotas

| Método | Rota                                | Quem   | O que faz                                                                                                |
| ------ | ----------------------------------- | ------ | -------------------------------------------------------------------------------------------------------- |
| GET    | `/integracao/health`                | módulo | `{ status, versao, timestamp }`                                                                          |
| POST   | `/integracao/auth/validar-token`    | módulo | `{ moduloOrigem }` + `Authorization`. Devolve `{ valido, usuarioId, perfil, permissoes }`                |
| GET    | `/integracao/alunos`                | módulo | Lista paginada, com filtros `turmaId` e `status` (`ativo`/`inativo`)                                     |
| GET    | `/integracao/alunos/:id`            | módulo | Cadastro básico e oficinas ativas                                                                        |
| GET    | `/integracao/alunos/:id/frequencia` | módulo | Frequência consolidada (`de`, `ate`)                                                                     |
| GET    | `/integracao/turmas`                | módulo | Turmas ativas com oficinas e professores                                                                 |
| POST   | `/integracao/eventos/registrar`     | módulo | `{ moduloOrigem, tipoEvento, alunoId?, payload, dataHora }`. Devolve `{ protocolo, recebidoEm, status }` |
