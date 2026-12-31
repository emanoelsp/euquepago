# Racha compartilhado em tempo real (pedido de 2026-12-29)

Quem é adicionado a um grupo pelo e-mail vê o grupo na própria conta, com gastos e pagamentos atualizados na hora.
O dono fecha o racha; cada devedor envia o comprovante de cada pagamento, e o app marca como conferido ou
pendente. Quem recebe confirma, e aí fica pago.

## Etapas

1. Grupo compartilhado por e-mail, em tempo real, com autoria em cada gasto
2. Fechar o racha e comprovante lido pelo Gemini

## Modelo de dados

- `groups/{id}`: um documento por grupo, com escuta em tempo real. `expenseById` e `paymentById` são mapas: cada
  gravação muda uma chave só, então duas pessoas lançando juntas não apagam uma à outra.
- `memberEmails` (busca) e `memberIdByKey` (e-mail, ou `uid` do dono → participante): quem tem acesso.
- `profiles.{participante}`: nome e Pix que a própria pessoa informou.
- `plan.{id}`: quem paga quem, congelado ao fechar. O pagamento usa o mesmo id.
- `lastChange`: diz às rules qual chave mudou, para elas conferirem só aquele item.

| Ação | Quem pode |
|---|---|
| Ver o grupo | dono e quem tem o e-mail confirmado na lista |
| Lançar gasto | qualquer participante, com o racha aberto |
| Excluir gasto | quem lançou ou o dono |
| Participantes, acesso, fechar, reabrir, excluir o grupo | dono |
| Enviar comprovante | quem deve aquele pagamento, com o racha fechado |
| Confirmar ou contestar | quem recebe; se ele não tem acesso ao app, qualquer participante confirma |
| Sair do grupo | a própria pessoa |

## Rotas

| Rota | Quem pode |
|---|---|
| `POST /api/ocr/payment` | conta com identidade confirmada; usa a mesma cota de 30 leituras por dia |

## Casos de borda

- Comprovante repetido no grupo, valor diferente, Pix agendado, data fora do período, nome que não bate: fica pendente,
  com o motivo, e quem recebe decide.
- Comprovante que bate: "Conferido, falta confirmar". Se quem recebe não tem acesso ao grupo, já fica pago.
- Quem recebe diz que não recebeu: um novo comprovante continua pendente até essa pessoa confirmar.
- Reabrir desfaz o plano; o que já foi pago continua contando no novo fechamento.
- Grupo antigo (listas no documento) é convertido quando o dono abre o app. Os e-mails anotados nele são
  descartados: ninguém ganha acesso sem o dono escolher.

## Limites conhecidos

- Comprovante pode ser falsificado, e "Conferido" é gravado pela conta de quem paga: a tela pede para quem recebe olhar
  o banco antes de confirmar. "Pago" só depois disso.
- Conta só do Facebook sem e-mail confirmado não vê grupos compartilhados.
- Quem é posto pelo e-mail ou celular recebe um convite e só entra se aceitar: `convites-e-avisos.md`.
- O dono controla o acesso: se tirar o de quem recebe, qualquer participante passa a confirmar por essa pessoa.
- Ninguém recebe aviso fora do app ao ser adicionado.

## Depende de fora

- Chave nova do Gemini para o comprovante. Sem ela, quem recebe confirma à mão.

## Decisões

- 2026-12-29: a imagem do comprovante não é guardada (tem CPF e dados de banco). Ficam o código da transação e o
  motivo da pendência. Proposta da implementação, a confirmar com o dono.
- 2026-12-29: "Pago" só com a confirmação de quem recebe; o comprovante aprovado sozinho não quita (decisão do dono).
