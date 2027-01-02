# Tasks

## Em andamento

## Backlog

### 1. Corrigir antes de publicar

- [ ] **Gemini (dono):** chave nova no `.env.local` (a atual foi recusada, `API_KEY_INVALID`) e teto de gasto na conta do
      Google AI, porque a cota é por pessoa e não há limite somando todas
- [ ] **Login (dono):** autorizar o endereço final do site no Firebase
- [ ] **Privacidade (dono):** nome do responsável e e-mail de contato, para escrever a política
- [ ] Conferir login, gravação e e-mail de confirmação com contas reais no `euquepago-8a9a8`
- [ ] Ligar o Facebook: app na Meta, provedor no console e `NEXT_PUBLIC_FACEBOOK_LOGIN=1`
- [ ] Meta for Developers: criar o app do Facebook Login. A Meta exige política de privacidade pública
      (falta o texto, do dono) e endereço de exclusão de dados: usar `/exclusao-de-dados`
- [ ] Antes de ligar o celular: impedir no servidor (blocking function) ligar celular a conta com e-mail não confirmado. O app já
      recusa, mas quem chama o Firebase direto passa por cima
- [ ] Antes de ligar o celular: pedir a senha ou o login de novo ao pôr e ao tirar o celular da conta (`confirmIdentity`), e tirar
      no servidor o celular ligado antes de o e-mail ser confirmado
- [ ] **Entrar com celular (dono):** plano Blaze, provedor Telefone, Brasil liberado na política de SMS e
      `NEXT_PUBLIC_PHONE_LOGIN=1` na Vercel; depois conferir com um número real
- [ ] Conferir o extrato com arquivos reais dos bancos (até aqui, exemplos montados)
- [ ] Conferir o leitor com notas reais e a chave do Gemini (até aqui a resposta foi simulada).
- [ ] `npm audit`: 6 avisos (5 altos) em Next 15 e Firebase 11; a correção pede versão maior dos dois.

### 2. Diferenças entre o produto e o código

- [ ] "Conferido" gravado pelo servidor, não pela conta de quem paga (pede Admin SDK e a credencial dele)
- [ ] Mandar o convite sozinho por e-mail (Resend) e WhatsApp, quando houver domínio próprio; hoje o app abre a conversa pronta
- [ ] Ver o comprovante: hoje a imagem não é guardada; guardar pede Storage (plano pago) e prazo para apagar
- [ ] Cota do leitor: ignorar pontos no endereço do Gmail, em `receiptKey()` e `receiptQuotaKey.ts`
- [ ] Levar os dados do aparelho para a nuvem no primeiro login
- [ ] Dividir gasto do grupo por porcentagem
- [ ] Notificação com o app fechado (pede servidor, credencial do Firebase e cron); hoje quem avisa é a agenda do celular
- [ ] Testar o Pix copia e cola em bancos reais (dono)

### 3. Base

- [ ] Apagar sozinho os contadores antigos de `receiptUsage` (hoje só saem quando a pessoa exclui a conta; o do dia da
      exclusão fica)
- [ ] Responder os `{campos}` do `CLAUDE.md` e do `docs/PRD.md` (dono)
- [ ] Criar o projeto Firebase, o repositório e o projeto na Vercel (dono)
- [ ] Nome do modelo do Gemini em variável de ambiente

## Concluído

- [x] Saldo do mês anterior, positivo ou negativo, entra na nota do mês em Eu que pago e no Início (`computeMonthMetrics`) (2027-01-01)
- [x] Câmera do leitor lembra a permissão: liberada, abre sozinha; esquecida pelo navegador, usa a do aparelho (2026-12-31)
- [x] Login travado depois de sair da conta com outra aba aberta: a limpeza dos dados do aparelho não terminava e o app ficava em
      branco, sem reconhecer quem entrava. Agora espera 3 segundos e segue sem cache (`clearPendingCache`) (2027-01-02)
- [x] Aba Grupo (antes Pessoas) com perfil editável: segundo contato e Pix; cobrança no WhatsApp com link que copia o Pix (`/pix`) e
      direto na conversa de quem tem celular (2026-12-31). As rules novas vão ao ar antes do push
- [x] Quem paga a conta do grupo tem o valor inteiro nas saídas, mesmo lançada por outra pessoa; o acerto vira entrada com o racha
      fechado e o pagamento confirmado (`groupLedger.ts`). Pessoa do grupo com nome, WhatsApp ou e-mail e Pix, editável (2026-12-31)
- [x] Telas conferidas em 320, 360 e 390 px, nos motores do Android e do iPhone: datas dos relatórios, valores compridos,
      nomes em É pra Rachar e botões que quebravam (2026-12-31)
- [x] Valor de cada um também em Ler nota, e à vista no topo da janela de lançar; celular só entra em conta com e-mail
      confirmado, e dá pra tirar no Perfil (2026-12-31)
- [x] Lançar em uma janela só: Ler nota no topo, entrada ou saída, data, fixo, cartão e racha com outra pessoa pagando ou
      valor de cada um; editar usa a mesma janela (`src/components/entry`) (2026-12-31)
- [x] Convite para o grupo dentro do app, por celular ou e-mail, e por link; entrar com celular (desligado até o dono ativar o
      SMS); sino de avisos e vencimentos na agenda do celular; importar extrato OFX e CSV (2026-12-30). As rules novas vão ao ar antes do push
- [x] Telas em forma de nota e ações de um toque: "+" em toda tela, Paguei, Cobrar, Pagar, limite editável; grupos dentro de
      É pra Rachar, Relatórios em uma página, página inicial menor (2026-12-30)
- [x] Cartão de crédito: parcelas, fechamento e fatura (2026-12-30); as rules novas vão ao ar antes do push
- [x] Pix copia e cola com o valor, na cobrança do WhatsApp e na hora de pagar (2026-12-30)
- [x] Seletores no padrão do app: caixa, seta e lista aberta (`select.field` em `globals.css`); o Tailwind passa a ler toda a pasta `src`
- [x] Racha compartilhado: quem é posto pelo e-mail vê o grupo em tempo real; fechar o racha; comprovante lido pelo Gemini,
      pago ou pendente, com confirmação de quem recebe (2026-12-29); rules publicadas
- [x] Início simples: a nota do mês (entradas, saídas, sobra) e dois botões em forma de nota, Eu que pago e É pra rachar, cada um com lançamento
      rápido; o formulário completo recebe o que já foi digitado (2026-12-29)
- [x] Limite de leituras por e-mail confirmado ou Facebook: excluir a conta e criar outra não zera o dia;
      rules publicadas (2026-12-29)
- [x] É pra Rachar no jeito do Splitwise (saldo primeiro, gastos por mês com o efeito para você, novo gasto em janela) e
      Eu que pago no jeito do Mint (mês contra o anterior, fluxo, limites com o ponto do mês, últimos lançamentos) (2026-12-29)
- [x] Nota lida vai para as contas da pessoa ou para o racha de um grupo, sem contar a parte dela duas vezes (2026-12-29)
- [x] Menu por seções (Eu que pago, É pra Rachar, Relatórios), cada uma com painel de gráficos; Perfil separado de
      Ajustes; exemplo com seis meses de histórico (2026-12-29)
- [x] Tela de login em página inteira, sem menu, com o cupom da página inicial (2026-12-29)
- [x] Visual da página inicial levado ao app; entrada a receber na lista e fora do saldo; leitor mostra na foto de
      onde tirou valor e data, com modelo novo do Gemini (2026-12-29)
- [x] Página inicial em `/` (painel foi para `/inicio`, login em `/entrar`); exemplo em `src/lib/landingExample.ts` (2026-12-29)
- [x] Firebase `euquepago-8a9a8`: banco em São Paulo (Standard), rules publicadas, Google e e-mail/senha ativos
      (2026-12-29)
- [x] Login com e-mail e senha (confirmação, nova senha, exclusão com senha); leitor exige e-mail confirmado;
      rules conferem formato e tamanho de tudo que é gravado (2026-12-29)
- [x] Grupo no WhatsApp para quem não tem o app: resumo e cobrança por pessoa, com nome e Pix; ícone próprio
      (2026-12-29)
- [x] Etapa 4, relatórios: comparação com o período anterior, média por mês, entradas por categoria, tabela do
      gráfico e cores conferidas para daltonismo (2026-12-29)
- [x] Nome "Eu que pago" em todo o app (2026-12-29)
- [x] Excluir conta e dados, com novo login antes; página pública `/exclusao-de-dados`; dados de exemplo
      fictícios (2026-12-28)
- [x] Etapa 3, segurança: leitor exige login e tem limite de 30 notas por dia por pessoa; dono e contas
      com acesso ao grupo não mudam pelo app, só o dono apaga, ninguém cria em nome de outro (2026-12-28)
- [x] Entrar com Google ou Facebook, ligando os dois quando o e-mail é o mesmo. Conferido no emulador,
      junto com sair, erro de carga e grupos no modo nuvem (2026-12-28)
- [x] Etapa 1, dados: salvar sem observação, erro de carga sem mostrar dados de outro lugar, sair limpa o
      aparelho, cópia restaura recorrências, dois salvamentos seguidos não se apagam (2026-12-28)
- [x] Etapa 2, produto: fixo de todos os meses ou por X meses, editar e excluir "este e os próximos",
      desfazer, leitor em um toque, Entradas e Saídas em toda a interface (2026-12-28)
- [x] Do Mint: sobra por dia, contas a vencer, limites por categoria, avisos. Do Splitwise: "te devem /
      você deve" e registro de pagamento entre pessoas (2026-12-28)
- [x] Interface refeita, celular e computador, axe sem violações (2026-12-28)
- [x] Base do `project-template`: docs, lint, typecheck, testes, CI e hook (2026-12-28)
