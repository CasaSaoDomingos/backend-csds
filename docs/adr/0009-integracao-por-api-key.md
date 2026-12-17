# 0009. Integração com outros módulos por API Key

- Status: Aceita
- Data: 2026-12-17

## Contexto

Outros módulos da Casa (desenvolvidos por outras equipes) precisam consultar alunos, turmas e frequência, validar o login dos usuários e avisar o Sistema Principal de eventos. São chamadas entre servidores, sem um usuário humano por trás de cada uma, e o contrato das equipes pede o cabeçalho `X-API-Key`.

## Decisão

- Cada módulo tem **uma API Key**, criada, trocada ou desativada pelo script `npm run integracao:chave`. Não existe rota para criar chaves.
- A chave tem o prefixo `csds_` e 32 bytes aleatórios. O banco guarda só o **SHA-256** e os 12 primeiros caracteres, para identificar a chave sem expô-la. A chave aparece uma única vez, no terminal.
- Todas as rotas `/integracao/*` exigem a chave. O token JWT de um usuário **não** dá acesso a elas, e a chave **não** dá acesso às outras rotas.
- As consultas devolvem só o cadastro básico (nome, nascimento, turma, situação, oficinas e frequência). Documentos, família, endereço e saúde ficam de fora.
- `moduloOrigem` no corpo precisa ser o mesmo da chave, para um módulo não falar em nome de outro.

## Consequências

- Trocar a chave de um módulo derruba na hora as chamadas com a chave antiga: a troca precisa ser combinada com a equipe do módulo.
- Uma chave vazada dá acesso de leitura ao cadastro básico dos alunos até ser trocada ou desativada.
- Os eventos recebidos ficam guardados em `eventos_integracao`, mas ainda não disparam nenhuma ação no Sistema Principal.
