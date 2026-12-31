# Arquitetura

Descreve o que **existe** no código. Mudou a stack ou a segurança? Atualize aqui no mesmo commit.

## Stack

| Camada | Tecnologia |
|---|---|
| Framework | Next.js 15 (App Router), React 19, TypeScript estrito |
| Estilo | Tailwind CSS 3 · ícones lucide-react |
| Auth e banco | Firebase Auth (Google, e-mail e senha; Facebook e celular prontos, desligados) + Firestore com cache local; opcional |
| Sem login | `localStorage` (`fluxofin_state_v1`), com dados de exemplo na primeira vez |
| Leitura de recibo | `@google/genai`, modelo `gemini-3.5-flash-lite` |
| Gráficos | Recharts |
| Testes | Vitest · `@firebase/rules-unit-testing` no emulador |
| Deploy | Vercel (a confirmar) |

## Estrutura

```txt
src/app/page.tsx        página inicial pública, sem Firebase; o exemplo sai de src/lib/landingExample.ts
src/app/(app)           app: inicio; eu-que-pago; lancamentos; scanner; e-pra-rachar (?grupo=id abre o grupo); relatorios;
                        (lançar, de qualquer tela: context/QuickEntryContext); perfil configuracoes entrar exclusao-de-dados
src/app/api/ocr/receipt única rota de API
src/components          AppShell, blocos do início, lançamento, leitor de notas; `ui/` tem Dialog, Segmented, MonthSwitcher
src/context             FinanceContext: estado do app e gravação nos dois modos
src/lib/finance         regras puras: recorrência, divisão e acerto, métricas, avisos, leitura de nota
src/lib/storage         repository.ts (localStorage e Firestore) e seed.ts
src/lib/firebase        client.ts
src/types/finance.ts    tipos do domínio
tests/unit · tests/rules
```

## Modelo de segurança

**Diferente do padrão dos outros projetos:** o navegador lê e grava direto no Firestore
(`src/lib/storage/repository.ts`); não há Admin SDK. As `firestore.rules` são a única barreira.

| Coleção | Quem lê e grava |
|---|---|
| `users/{uid}/transactions`, `/recurrences`, `/categories` | só o próprio usuário, no formato que o app usa; `users/{uid}` em si é fechado |
| `receiptUsage/{código}/days/{dia}` | só quem tem o e-mail confirmado (ou o Facebook) que gera o código; o contador só sobe, um por vez até 30, e só dia encerrado pode ser apagado |
| `groupInvites/{id}` | convite por link: abre quem entrou na conta e tem o código, até vencer; ninguém lista; só o dono do grupo cria e apaga |
| `groups/{id}` | lê: dono e quem tem o e-mail ou celular confirmado em `memberEmails`. Quem está em `pendingByKey` só aceita ou recusa. Cada participante lança gasto, cuida do próprio pagamento e do próprio Pix; acesso, fechamento e exclusão, só o dono |

`/api/ocr/receipt` exige o token do Firebase. `src/lib/server/receiptQuota.ts` soma a leitura em `receiptUsage` com
esse token: o Firestore confere a assinatura e a regra aplica o limite, sem conta de serviço no servidor.

Enquanto for assim, `users/{uid}` não pode guardar nada que autorize (plano, papel, créditos): o
usuário consegue gravar ali. O Storage não é usado e está fechado em `storage.rules`.

## Decisões

| Data | Decisão | Por quê |
|---|---|---|
| 2026-12-28 | Gravação na nuvem não trava a tela; recusa avisa e recarrega do servidor | Sem internet, esperar o Firestore prendia o formulário |
| 2026-12-28 | Cores e formas em `tailwind.config.ts` e `globals.css` (`.card`, `.btn`, `.field`) | Uma fonte só para a aparência |
| 2026-12-30 | Convite aceito pela própria pessoa; link com código depois do `#`, 7 dias | O dono não põe ninguém no grupo sem a pessoa querer |
| 2026-12-29 | Grupo compartilhado por e-mail na lista do grupo, sem convite | O servidor não tem Admin SDK para achar a conta de alguém |
| 2026-12-29 | Gastos e pagamentos em mapas, um por gravação | Regravar o grupo inteiro perdia o que outra pessoa lançou |
| 2026-12-29 | Cota do leitor por código (SHA-256) do e-mail confirmado, não por `uid` | Excluir a conta e criar outra zerava o dia |
| 2026-12-29 | Leitor exige e-mail confirmado em conta de senha | Contas inventadas multiplicariam a cota do Gemini |
| 2026-12-28 | Login com Google e Facebook, sem Instagram | A Meta encerrou a API de contas pessoais do Instagram e indica o Facebook Login |
| 2026-12-28 | Base do `project-template` aplicada: testes, lint, CI e docs | O projeto não tinha nenhum |
