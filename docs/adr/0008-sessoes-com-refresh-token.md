# 0008. Sessões com refresh token rotativo

- Status: Aceita
- Data: 2026-12-02

## Contexto

Com o token de acesso de 1 hora e nenhuma renovação, um professor podia perder o login no meio da chamada, e não havia logout no servidor: um token copiado valia até expirar. O [ADR 0006](0006-perfil-lido-do-banco.md) já previa que isso exigiria tokens de renovação.

## Decisão

- O login devolve um **token de acesso curto** (JWT, padrão de 15 minutos) e um **refresh token** aleatório, válido por `REFRESH_TOKEN_DIAS` (padrão de 30 dias).
- O banco guarda só o **SHA-256** do refresh token, na tabela `sessoes_usuario`. Como o token tem 48 bytes aleatórios, um hash rápido basta.
- Cada login é uma **família**. `POST /auth/refresh` marca o token como usado e cria outro na mesma família (**rotação**). Reapresentar um token já usado indica roubo e **revoga a família inteira**.
- O token de acesso leva a família na claim `sid`. `authenticateUser` recusa o token se a família estiver revogada, então o **logout** e a revogação valem na hora, sem esperar o token expirar.
- Trocar a senha ou desativar o usuário revoga **todas** as famílias do usuário.

## Consequências

- O usuário continua conectado enquanto usar o sistema pelo menos uma vez a cada 30 dias.
- A consulta por requisição do ADR 0006 passa a conferir também a sessão, na mesma consulta.
- Tokens emitidos antes desta mudança, sem `sid`, deixam de valer: todos precisam entrar de novo depois da implantação.
- O frontend precisa serializar as renovações. Duas renovações em paralelo com o mesmo token são tratadas como reuso e encerram a sessão.
- A tabela `sessoes_usuario` cresce a cada renovação. Uma limpeza das linhas expiradas pode ser feita depois, sem impacto nas regras.
