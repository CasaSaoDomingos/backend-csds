# Privacidade e LGPD

O sistema guarda dados pessoais de **crianças e adolescentes** e de suas famílias. Pela LGPD (art. 14), esses dados exigem o melhor interesse da criança e o consentimento de pelo menos um dos responsáveis legais. Vários campos são **dados sensíveis**, como saúde, raça/cor e deficiência.

## Consentimento

- `POST /criancas` só cadastra quando `consentimentoLgpd` é `true`. A API grava a data do consentimento em `consentimentoLgpdData`.
- O termo assinado pelos responsáveis fica sob guarda da instituição. O sistema registra apenas que o consentimento foi dado e quando.

## Dados por categoria

| Categoria          | Campos                                                                                                            | Sensível |
| ------------------ | ----------------------------------------------------------------------------------------------------------------- | -------- |
| Identificação      | nome, nascimento, CPF, RG, naturalidade                                                                           | —        |
| Contato e endereço | rua, número, bairro, cidade, CEP, zona rural, telefones, responsáveis, contato de emergência                      | —        |
| Família            | nome e nome social dos pais e do responsável, com quem reside                                                     | —        |
| Socioeconômicos    | Bolsa Família, escolaridade, profissão e local de trabalho dos pais, pessoas na casa, tipo de moradia, transporte | —        |
| Imagem             | autorização de uso de imagem e de deslocamento fora do projeto                                                    | —        |
| Raça/cor           | `corRaca`                                                                                                         | **Sim**  |
| Saúde              | deficiência, condições médicas, medicamentos, restrições alimentares, convênio, peso e altura                     | **Sim**  |
| Acompanhamento     | histórico, presenças, registros de aula, justificativas                                                           | —        |

## Quem vê o quê

| Dado                                  | ADMIN e COORDENADOR                               | PROFESSOR                                                   |
| ------------------------------------- | ------------------------------------------------- | ----------------------------------------------------------- |
| Lista de alunos                       | Completa, com bairro, Bolsa Família e deficiência | Básica: nome, idade, série e turma                          |
| Ficha                                 | Completa, com índice de vulnerabilidade           | Reduzida: **sem** CPF, RG, endereço e dados socioeconômicos |
| Saúde e restrições                    | Sim                                               | **Sim**, por segurança durante as atividades                |
| Responsáveis e quem pode buscar       | Sim                                               | Sim                                                         |
| Contato de emergência                 | Sim                                               | Sim                                                         |
| Autorização de imagem e deslocamento  | Sim                                               | Sim, para saber se pode fotografar ou levar a passeios      |
| Relatos de comportamento              | Todos, com a observação do contato com a família  | Só os próprios, sem a observação da coordenação             |
| Análise social, frequência e nutrição | Sim                                               | Não                                                         |

Os **outros módulos** da Casa, com a API Key, veem só o cadastro básico (nome, nascimento, ingresso, turma e situação), as oficinas ativas e a frequência. Nunca documentos, família, endereço, saúde ou dados socioeconômicos. Veja a [integração](regras-de-negocio/integracao.md).

## Dados da equipe

Usuários têm nome, e-mail e telefone opcional. A lista completa de usuários é exclusiva de ADMIN. A coordenação vê o contato apenas dos professores ativos (`GET /usuarios/professores`), e o detalhe da oficina mostra só o nome dos professores.

## Auditoria

Toda alteração de dados e todo login ficam registrados, com o autor e a data, em uma tabela que o banco não deixa alterar nem apagar. Para não criar uma segunda cópia de dados sensíveis, a auditoria guarda **apenas o nome** dos campos de CPF, RG, raça/cor, deficiência, saúde, peso e altura, e nunca guarda senhas. Só o ADMIN consulta. Detalhes em [auditoria](regras-de-negocio/auditoria.md).

## Práticas obrigatórias

- **Minimização:** cada rota devolve só o necessário para o perfil. Para isso existem os `select` separados por perfil em `crianca.service.ts`. Um campo novo precisa ser classificado nesta tabela antes de ser exposto ao professor.
- **Dados reais:** nunca use dados reais em código, testes, seeds, issues, PRs, logs ou capturas de tela.
- **Logs:** não registre corpos de requisição com dados pessoais. O `errorHandler` registra apenas o erro.
- **Exportações:** relatórios exportados, como o PDF da análise social, não incluem CPF, RG nem endereço.
- **Exclusão:** crianças são desligadas, e não apagadas, para preservar o histórico ([ADR 0002](adr/0002-desativar-em-vez-de-apagar.md)). Um pedido de eliminação de dados feito pelo titular deve ser tratado pela coordenação, caso a caso, com apoio técnico.
- **Ranking de comportamento:** a divulgação das listas, planejada em [backend-csds#12](https://github.com/CasaSaoDomingos/backend-csds/issues/12), precisa estar coberta pelo consentimento. As listas nunca mostram os piores colocados.
