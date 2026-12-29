# Aprendizados dos projetos anteriores

Erros que já aconteceram em outros projetos e o que fazer desde o começo. Leia a seção do
assunto antes de mexer nele. O que vale para todo código está no `~/.claude/CLAUDE.md`.
Modelos citados ficam em `~/Projetos/`: `craque` = `app-craque-da-patota`, `magistra` = `magistra`.

## Autorização e dados

- **Perfil nasce no servidor, no plano mais baixo.** Já houve cadastro que criava conta paga de graça
  para quem abandonava o fluxo no meio.
- **Limite precisa de teste que prove o bloqueio.** Um teto de uso nunca bloqueou ninguém porque a
  sessão montava o perfil campo a campo e não copiava o contador: o valor lido era sempre zero.
- **E-mail só identifica se estiver confirmado.** Vínculo ou convite por e-mail exige `email_verified`
  do mesmo e-mail do perfil. Modelo: `craque/lib/firebase-auth.ts`.
- **Token de convite:** no banco só o hash, com validade; tire da URL (cookie httpOnly) antes de
  renderizar, para não ficar no histórico nem no analytics. Modelo: `magistra/middleware.ts`.
- **Revogar é parte da feature.** Desativar alguém ou trocar o e-mail revoga convites e acessos.
- **Sair da conta limpa o cache local do Firestore**, senão o próximo usuário do aparelho vê os dados.
- **Texto de usuário em HTML** (e-mail, `innerHTML`, diálogo) passa por escape ou allowlist.
  Modelo: `craque/lib/escape-html.ts`.

## Firebase

- **Um projeto Firebase por app.** Cada projeto tem um só conjunto de rules: com dois apps no mesmo
  projeto, publicar as de um quase apagou as do outro. Se for inevitável, compare com as de produção antes.
- **Anote a conta dona.** Publicar com a conta errada dá 403; rules nunca publicadas dão
  `permission-denied` em tudo e parecem defeito no login.
- **Ordem:** primeiro o código em produção, depois as rules que dependem dele.
- **Storage precisa ser ativado pelo dono** (plano Blaze). Sem bucket, todo upload dá erro 500.
- **Upload:** tipo e tamanho validados no servidor, extensão tirada do tipo e nunca do nome, sem SVG
  (pode carregar script). Modelo: `craque/lib/upload-imagem.ts`.

## Pagamento, webhook e cron

- **Idempotência pelo efeito.** Use o id do pagamento, em transação. O id da notificação vem de fora:
  repetir a chamada com outro id multiplicava créditos.
- **Webhook não confia no corpo:** confere a assinatura e busca o pagamento na API do provedor.
- **Segredo ausente nega o acesso.** `if (secret && ...)` deixa tudo passar quando falta a variável.
  Modelo: `isCronRequest` em `craque/lib/request-auth.ts`.
- **Cron não depende da frequência.** Cada evento tem uma janela e uma marca de "já enviado"; atraso ou
  execução dupla não repete envio. Modelo: `craque/lib/services/cron-agenda.ts`.
- **Datas de negócio em horário de Brasília**, em um arquivo só; o servidor roda em UTC.
- **Grave o código e o motivo da falha** de cada envio externo. Sem isso, meses de WhatsApp não
  entregue (faltava pagamento na conta da Meta) passaram despercebidos.

## Regras de negócio

- **Uma regra, um lugar.** Fórmula, preço, limite e validade ficam em função pura com teste. Quando
  estavam copiados em telas e rotas, divergiram e contaram em dobro.
- **Lógica de tela difícil de testar vira função pura**, testada sem DOM.
- **Script que altera dados simula por padrão** e só grava com `--aplicar`; rodar de novo dá zero mudanças.

## IA

- **Limite, timeout e provedor reserva desde a primeira chamada.** Modelo aposentado derruba a feature;
  deixe o nome do modelo em configuração.
- **IA não inventa referência.** Código, número de processo ou norma é conferido contra uma lista
  fechada; o que não é exato aparece como "adaptado", com o motivo.
- **Mudou prompt, modelo ou base de busca? Rode um eval** e invalide o cache.

## Telas

- **Faça pelo usuário.** Antes de criar um campo ou botão, veja se o valor já é conhecido. Tela
  preenchida para revisar funciona melhor que tela vazia.
- **Defina a ordem fixa dos blocos cedo** e anote no `CLAUDE.md`; refazer aba por aba custou caro.
- **Função bloqueada pelo plano avisa e mostra o que fazer**, nunca redireciona em silêncio.
- **Mudou uma tela? Confira o tour de boas-vindas**, que aponta para elementos dela.
- **Ver tela logada sem login:** página temporária em `app/previa-local/<tela>` com dados de exemplo;
  apague antes do commit.

## App de celular (Capacitor)

- **Decida no começo.** Se o app for às lojas, rotas dinâmicas e chamadas `/api` relativas impedem
  empacotar o site depois. A Apple recusa site apenas embrulhado (regra 4.2): preveja push e telas próprias.
- **Push no iPhone exige conta paga** de desenvolvedor Apple.

## Ferramentas

- **Um gerenciador de pacotes.** Dois lockfiles, ou um desatualizado, quebram o deploy da Vercel.
- **Testes de tela contra emuladores e com chaves reais vazias**, em pasta de build própria.
  Modelo: `craque/playwright.config.ts` e `craque/e2e/`.
- **Nunca rode npm ou build com `sudo`:** deixa arquivos do root em `.next` e `~/.npm`.
- **Emulador do Firebase exige Java 21** (`brew install openjdk@21`); `scripts/test-rules.sh` já o encontra.

<!-- Aprendeu algo que serve para o próximo projeto? Acrescente também em ~/Projetos/project-template. -->
