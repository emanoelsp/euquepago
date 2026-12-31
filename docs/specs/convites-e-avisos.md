# Convites, celular, avisos e extrato (pedido de 2026-12-30)

Quem é posto num grupo pelo celular ou e-mail recebe um convite dentro do app e escolhe entrar. O dono também manda um
link pelo WhatsApp. Dá para entrar na conta com o celular. O app avisa o que vence e lança o extrato do banco.

## Modelo de dados

- `groups/{id}.memberEmails` e `memberIdByKey` guardam o contato confirmado: e-mail ou celular (`+5511...`). O nome
  do campo ficou para não migrar grupos no ar.
- `groups/{id}.pendingByKey`: contato → participante que ainda não aceitou. Só o convidado tira o próprio.
  Enquanto está ali, a pessoa só aceita ou recusa, e não conta como quem confirma pagamento.
- `groups/{id}.invite {id, expiresAt}`: o link que vale agora, por 7 dias. Tirar o acesso de alguém apaga o link.
- `groupInvites/{id}`: nome do grupo, quem chamou e quem ainda está sem conta. Lê quem entrou e tem o link.
- `groupInvites/{id}/joins/{uid}`: prova de que a pessoa conhece o link; criada junto com a entrada e apagada em seguida.

## Casos de borda

- Link vencido, trocado ou de grupo excluído: a tela diz para pedir outro.
- Nome já assumido por outra conta: não pode ser assumido de novo.
- Quem já está no grupo e abre o link vai direto para ele. Convidado que abre o link aceita o convite.
- Conta sem contato confirmado (e-mail novo) confirma antes de entrar.
- O link fica depois do `#`, não vai para o servidor, e sai do endereço ao abrir.
- Extrato: o mesmo arquivo duas vezes não duplica (id sai do conteúdo da linha); valor igual a uma conta pendente dá
  baixa nela; linha sem data ou valor fica de fora e é contada na tela.

## Limites conhecidos

- O app não diz se um contato já tem conta: isso permitiria descobrir quem usa o app.
- Quem tem o link pode assumir o nome de outra pessoa que ainda não entrou. O dono vê na lista e tira o acesso.
- Número de celular pode mudar de dono na operadora.
- Aviso com o app fechado: só pela agenda do celular. Push pede servidor com credencial do Firebase.

## Depende de fora

- SMS: plano Blaze, provedor Telefone ativado, Brasil liberado na política de regiões e `NEXT_PUBLIC_PHONE_LOGIN=1`.
- Envio automático de e-mail (Resend) e de WhatsApp: domínio próprio. Até lá, o convite abre a conversa pronta.
