# 0003. Primeiro administrador criado por script

- Status: Aceita
- Data: 2026-10-19

## Contexto

No protótipo, o primeiro acesso ao app criava o administrador. Era seguro ali porque o app rodava em um único aparelho. Em uma API publicada na internet, uma rota pública de "primeiro acesso" permitiria que qualquer pessoa assumisse o sistema antes da instituição, ou depois de uma limpeza no banco.

## Decisão

- **Não existe cadastro público** nem rota de primeiro acesso.
- O primeiro administrador é criado por script, com `npm run db:seed` ou `npm run create-admin`, a partir de `ADMIN_EMAIL` e `ADMIN_SENHA`.
- Os demais usuários são criados por um administrador, por `POST /usuarios`.

## Consequências

- Colocar o sistema no ar exige acesso ao servidor ou ao banco, o que já é necessário para aplicar as migrações.
- O frontend não terá tela de primeiro acesso.
- Depois da primeira implantação, `ADMIN_SENHA` deve ser removida do ambiente.
