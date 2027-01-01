# Eu que pago (pasta `euquepago`)

As regras gerais (fluxo, revisão, anti-slop, UI, segurança Firebase) vêm do
`~/.claude/CLAUDE.md`. Este arquivo guarda **só o que é deste projeto** e vence o global.
Trecho entre `{chaves}` ainda não foi preenchido: pergunte ao dono, não suponha.

## Contexto

- Produto: `docs/PRD.md` · Stack real e segurança: `docs/ARCHITECTURE.md` · Tarefas: `docs/TASKS.md`
- Antes de mexer em auth, pagamento, webhook, cron, upload, convite ou IA: `docs/APRENDIZADOS.md`
- Feature grande começa por uma spec em `docs/specs/` (modelo: `_modelo.md`)

## Deploy

- Produção: https://euquepago.vercel.app, na Vercel, a partir da `main`: todo push na `main` publica. Outra branch só gera
  preview. O `vercel.json` fixa Next.js porque o projeto foi criado lá como "Other", o que dava 404 em tudo.
- Commit e push na `main`: perguntar antes.
- Firebase: projeto `euquepago-8a9a8`, na conta Gmail do dono. A conta padrão do CLI neste Mac é outra e não tem
  acesso: passe sempre `--account`.
- Rules vão ao ar à parte: `firebase deploy --only firestore:rules,firestore:indexes --project euquepago-8a9a8 --account {Gmail do dono}`

## Comandos

`npm run lint` · `npm run typecheck` · `npm test` · `npm run test:rules` (emulador, Java 21) · `npm run build`

## Regras de domínio

- Na interface, sempre **Entradas** e **Saídas**; nunca "receita" e "despesa" (decisão do dono, 2026-12-28).
- O módulo de grupos se chama **É pra Rachar** (menu, título, slogan); em botão e frase, "É pra rachar". Nos textos do app,
  "pra", "pro", "pras", "pros"; "para" só em texto institucional ou jurídico: `/exclusao-de-dados`, exclusão de conta,
  Termos, Privacidade e avisos de LGPD (decisão do dono, 2026-12-30).
- Nome e slogan saem de `src/lib/brand.ts`; tom de propaganda brasileira só na divulgação (login, WhatsApp,
  título), nunca em erro, valor ou dívida. As chaves `fluxofin_*` do navegador ficam: trocar apaga dados locais.
- Dinheiro é sempre inteiro em centavos (`amountCents`); divisão por `splitEquallyCents`, que não perde centavo.
- Entrada pendente aparece nas listas como "A receber", mas só soma em entradas e saldo depois de marcada como
  recebida; saída conta desde que é lançada (decisão do dono, 2026-12-29).
- O saldo acumulado dos meses anteriores, positivo ou negativo, entra na nota do mês (Eu que pago e Início). É calculado por
  `computeMonthMetrics`, nunca gravado como lançamento (decisão do dono, 2027-01-01). Relatórios mostram só o período.
- Data é texto `YYYY-MM-DD`; `competenceMonth` (`YYYY-MM`) sempre sai de `dateISO`.
- Gasto de grupo entra inteiro nas saídas de quem pagou, não importa quem lançou. Acerto vira entrada de quem recebe e saída de
  quem paga só com o racha fechado e o pagamento confirmado (decisão do dono, 2026-12-31). Quem calcula é `groupLedger.ts`, e quem
  grava é o app da própria pessoa ao ver o grupo mudar: ninguém alcança as finanças de outro. O id sai do gasto ou do
  pagamento (`tx_gexp_`, `tx_plan_`, `tx_pay_`); valor e data desses lançamentos só mudam pelo grupo.
- O Pix que a própria pessoa informa vence sempre. O que o dono anota por quem já entrou vale até ela informar o dela, e aparece
  marcado (`isPixNoted`) para quem vai pagar: podia ser a chave do dono (decisão do dono, 2026-12-31).
- O contato com que a pessoa entra no app não se edita; `extraContact` é só anotação e nunca dá acesso ao grupo.
- WhatsApp não aceita botão na mensagem: o Pix vai como link para `/pix#...`, que copia o código. Os dados ficam depois do #.
- Limite do leitor (30 por dia) fica em `firestore.rules`, na coleção `receiptUsage`, por código do e-mail confirmado (ou do
  Facebook, ou do celular), nunca por `uid`. O código é calculado em `receiptKey()` e em `receiptQuotaKey.ts`: mude os dois juntos.
  `delete` só vale para dia encerrado.
- Grupo é um documento só, em tempo real: grave gasto e pagamento um por vez, por `groupStore.ts`, nunca o grupo inteiro
  (apagaria o que outra pessoa lançou). Acesso é pelo e-mail ou celular confirmado, e só depois de a pessoa aceitar
  (`pendingByKey`); cada contato é de um participante só. Specs: `docs/specs/racha-compartilhado.md` e `convites-e-avisos.md`.
- Comprovante: o Gemini só lê; quem decide é `paymentReceiptProblems`. Se bate, fica "Conferido, falta confirmar":
  só quem recebe marca "Pago" (decisão do dono, 2026-12-29). A imagem não é guardada.
- Campo novo em lançamento, fixo, categoria ou grupo entra também nas `firestore.rules`: campo desconhecido é recusado.
- Coleção nova com dado da pessoa entra também em `deleteAccountDataFirestore`; mudou, atualize `/exclusao-de-dados`.
- Fixo sem prazo fica lançado até dezembro do ano seguinte e avança ao abrir o app (`extendContinuous`);
  com prazo, no máximo 60 parcelas. Mês excluído não volta: quem manda é `generatedThrough` da regra.
- Compra no cartão vira uma saída pendente por parcela, com `dateISO` no vencimento da fatura e a data da compra em
  `purchaseDateISO`; a fatura não é gravada, é a soma do dia (`monthBills`). Mudar o cartão não mexe em compra já lançada.
- Pix copia e cola: chave ambígua ou CPF com dígito errado não gera código (`normalizePixKey` devolve `null`); nunca adivinhar.
- Leitura de nota nunca inventa valor ou data: ilegível vem vazio e bloqueia o salvar em um toque.
- Extrato: linha sem data ou valor legível fica de fora e é contada na tela; o id sai do conteúdo da linha, para o mesmo
  extrato não lançar duas vezes. O arquivo não sai do aparelho.
- `isAllowedChange` nas rules confere só o que mudou: conferir o grupo inteiro passa do limite de 1000 expressões.
- Lançar e editar é uma janela só, `EntryDialog`, aberta por `useQuickEntry`: campo novo entra nela, nunca em uma segunda
  tela (decisão do dono, 2026-12-31).
- O app funciona sem Firebase e sem login (modo local): toda mudança de dados precisa valer nos dois modos.
