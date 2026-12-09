# De-para: contrato das equipes × API do backend

Comparação entre os endpoints que a turma desenhou na planilha **"Endpoints Módulo
Principal"** e os que o backend **já tem**, mas publicados com **outro nome ou formato**.

Serve de pauta para a validação do contrato: para cada linha, a decisão é **a turma
adota o nome REST** que já existe, ou **o backend cria um apelido/renomeia** para casar
com a planilha. Aqui só entram endpoints que **já existem** — os que faltam viram issues.

## Gestão acadêmica

| Função              | Contrato (planilha)          | Backend (hoje)              |
| ------------------- | ---------------------------- | --------------------------- |
| Listar alunos       | `GET /alunos/listar`         | `GET /criancas`             |
| Ficha do aluno      | `GET /alunos/{id}`           | `GET /criancas/{id}`        |
| Cadastrar aluno     | `POST /alunos/cadastrar`     | `POST /criancas`            |
| Atualizar aluno     | `PUT /alunos/{id}`           | `PUT /criancas/{id}`        |
| Listar oficinas     | `GET /oficinas/listar`       | `GET /oficinas`             |
| Cadastrar oficina   | `POST /oficinas/cadastrar`   | `POST /oficinas`            |
| Listar turmas       | `GET /turmas/listar`         | `GET /turmas`               |
| Cadastrar turma     | `POST /turmas/cadastrar`     | `POST /turmas`              |
| Listar matrículas   | `GET /matriculas/listar`     | `GET /matriculas`           |
| Realizar matrícula  | `POST /matriculas/cadastrar` | `POST /matriculas`          |
| Listar usuários     | `GET /usuarios/listar`       | `GET /usuarios`             |
| Cadastrar usuário   | `POST /usuarios/cadastrar`   | `POST /usuarios`            |
| Calendário de aulas | `GET /calendario/aulas`      | `GET /sessoes`              |
| Agendar aula        | `POST /calendario/cadastrar` | `POST /sessoes`             |
| Logs de auditoria   | `GET /auditoria/logs`        | `GET /auditoria`            |
| Dashboard gerencial | `GET /dashboard/gerencial`   | `GET /relatorios/dashboard` |

## Comportamento

| Função                      | Contrato (planilha)                      | Backend (hoje)                   |
| --------------------------- | ---------------------------------------- | -------------------------------- |
| Carregar chamada            | `GET /comportamento/chamada`             | `GET /sessoes/{id}/presencas`    |
| Registrar chamada/estrelas  | `POST /comportamento/chamada/registrar`  | `PUT /sessoes/{id}/presencas`    |
| Atualizar chamada           | `PUT /comportamento/chamada/{id}`        | `PUT /sessoes/{id}/presencas`    |
| Listar relatos              | `GET /comportamento/relatos`             | `GET /relatorios-comportamento`  |
| Cadastrar relato            | `POST /comportamento/relatos/cadastrar`  | `POST /relatorios-comportamento` |
| Histórico da criança        | `GET /comportamento/historico/{alunoId}` | `GET /criancas/{id}/historico`   |
| Ranking de comportamento    | `GET /comportamento/ranking`             | `GET /rankings/comportamento`    |
| Dashboard de análise social | `GET /comportamento/dashboard`           | `GET /relatorios/analise-social` |

## Observações

- **Convenção.** A maioria é só convenção: a planilha usa sufixo de ação (`/listar`,
  `/cadastrar`); o backend segue REST puro (o método HTTP diz a ação). `PUT`/`DELETE` em
  `/{id}` (editar/cancelar) já batem igual nos dois lados.
- **Termo "aluno" × "criança".** O backend usa **criança**, por ser um projeto social; a
  planilha genéricou para "aluno". É decisão de nomenclatura da turma.
- **Chamada e calendário não são só renome.** A chamada do backend é **aninhada na sessão**
  (`/sessoes/{id}/presencas`), enquanto a planilha a trata como recurso plano por turma e
  data; e `/calendario` corresponde ao nosso conjunto `sessoes` + `horarios` +
  `sessoes/gerar`. Casar esses exige **endpoint-fachada**, não renomear.

> Referência completa das rotas atuais: `openapi.yaml` e `autenticacao-e-permissoes.md`.
