# PRD: Eu que pago

Descrição do dono em 2026-12-28, conferida com o código. `{Chaves}` = falta o dono responder.

## Objetivo

Gestor de finanças pessoais: registrar o que entra e o que sai, fixo ou variável, ver o balanço do
mês, do ano ou de um período, e dividir gastos em grupo.

## Para quem

Clientes que cuidam das próprias finanças. {Gratuito ou pago? O leitor de notas e os grupos são do plano pago?}

## Módulos

### 0. Página inicial
Pública, em `/`: apresenta leitura de nota, gastos pessoais, limites, grupos e relatórios seguindo uma nota de
exemplo. Leva para `/entrar` ou para o app com dados de exemplo (`/inicio`).

### 1. Lançamentos
Entradas e saídas, cada uma variável ou fixa. A fixa vale para **todos os meses, sem prazo**, ou por
**uma quantidade de meses** escolhida (1 a 60). Editar e excluir valem só para o mês ou para ele e os próximos.

### 2. Balanço e estatísticas
Por mês, por período e por ano: total de entradas e saídas, saldo, fixo x variável, pago x pendente,
entradas e saídas por categoria, evolução mensal, média por mês e comparação com o período anterior
(período em andamento compara os dois lados até o mesmo dia). No início: quanto sobra por dia, contas atrasadas e a vencer,
limites por categoria e avisos.
O saldo de um mês, positivo ou negativo, passa para o seguinte em Eu que pago e no Início.

### 3. Leitor de nota fiscal (extra)
A pessoa fotografa a nota; o app lê valor e data. Ela só escolhe **Entrada** ou **Saída** e o lançamento
é feito. Exige login (Google, ou e-mail e senha com e-mail confirmado) e tem limite de 30 notas por dia por pessoa. Se o valor ou a data não estiverem legíveis, o app pede para conferir antes.

### 4. Despesas em grupo (estilo Splitwise)
Cria o grupo, adiciona participantes com nome, e-mail e Pix, registra o que cada um pagou, e o app
divide e mostra quem paga quanto para quem. Pagamentos feitos são registrados e abatem o saldo.
Participante não precisa ter o app: o resumo e a cobrança de cada um vão prontos pelo WhatsApp, com valor e Pix.

## Palavras da interface

**Entradas** e **Saídas**, em todas as telas. Não usar "receita" e "despesa" para lançamento.

## Em aberto

- {Para que serve o e-mail do participante: só contato, receber o resumo, ou convite para ver o grupo?}

## Dados sensíveis

Dados financeiros pessoais, chaves Pix de terceiros e imagens de recibo (enviadas ao Gemini, não armazenadas).

## Critérios de aceite

- [ ] O fluxo principal funciona em celular (390px) e desktop, nos modos local e nuvem, com conta nova
- [ ] Um usuário não lê nem altera dados de outro (teste em `tests/rules`)
- [ ] lint, typecheck, test, test:rules e build passam
