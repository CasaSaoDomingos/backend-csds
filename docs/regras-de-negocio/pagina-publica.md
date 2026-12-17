# Página pública

Dados da webpage institucional do frontend, abertos para qualquer pessoa, **sem login**.

## Regras

- **Sem dados pessoais (LGPD):** a resposta só tem textos fixos e totais agregados. Nenhum nome, foto ou contato de criança, família ou equipe.
- **Textos fixos:** `sobre` e `pilares` ficam em `src/lib/institucional.ts`. Mudar um texto é uma alteração de código, revisada por PR.
- **Atividades:** as oficinas **ativas**, em ordem alfabética, com nome, slug e descrição.
- **Números:**
  - `criancasAtendidas`: crianças com cadastro ativo;
  - `oficinasAtivas` e `turmasAtivas`: oficinas e turmas ativas;
  - `diasDeAtividadePorSemana`: quantos dias da semana têm horário ativo e vigente hoje, de oficina e turma ativas.
- **Contato:** vem das variáveis `CONTATO_EMAIL`, `CONTATO_TELEFONE`, `CONTATO_ENDERECO` e `CONTATO_INSTAGRAM` ([configuração](../configuracao.md)). O que não estiver configurado vai como `null`, e o frontend não mostra.
- **Limite:** 60 pedidos por minuto por IP. Acima disso, responde 429.
- **Cache:** a resposta vai com `Cache-Control: public, max-age=300`, então o navegador pode reaproveitá-la por 5 minutos.

## Rotas

| Método | Rota                     | O que faz                                                                |
| ------ | ------------------------ | ------------------------------------------------------------------------ |
| GET    | `/publico/institucional` | `{ sobre, pilares, atividades, estatisticasGerais, contato }`, sem login |
