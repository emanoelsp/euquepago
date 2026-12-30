# Eu que pago

Gestor de finanças pessoais, leitor de notas fiscais e divisão de gastos em grupo.

Aplicação completa em **Next.js 15 (App Router) + TypeScript + Tailwind CSS + Firebase (Auth & Firestore) + Gemini (Google AI Studio)**.

## Funcionalidades incluídas
- **Dashboard Mensal:** Saldo livre, total disponível, total a pagar, margem de sobra, alertas de teto por categoria, avisos e bloco rápido **Gastos do dia a dia** para adicionar descrição e valor em segundos.
- **Lançamentos Fixos e Variáveis (Entradas e Saídas):** Escolha por quantos meses um lançamento fixo se repete (1 a 60 meses ou contínuo), com materialização automática das parcelas futuras e opção de excluir apenas o mês atual ou os próximos.
- **Relatórios e Balanços:** Visões **Mensal**, **Anual** (com gráfico mês a mês e projeção de fixos) e **Período**, com comparação ao período anterior, média por mês e entradas e saídas por categoria, além de exportação para **CSV**.
- **Leitor OCR de Recibos (`/scanner`):** Abre a câmera do celular ou notebook (`getUserMedia`) com moldura de enquadramento (e opção de upload da galeria), envia a imagem para `/api/ocr/receipt` usando **Gemini (`responseSchema`)**, extrai valor, data, estabelecimento e categoria e solicita confirmação se é **Entrada ou Saída** antes de registrar.
- **Gastos em Grupo estilo Splitwise (`/e-pra-rachar`):** Crie viagens/eventos, adicione participantes (com chave Pix), lance despesas com divisão igualitária ou por valores exatos, veja o acerto otimizado (**algoritmo Min-Cash-Flow** — quem deve para quem), copie o resumo formatado para WhatsApp e importe sua cota direto para o financeiro pessoal.
- **Dual Storage (Local + Firebase Firestore):** Roda imediatamente no navegador (`localStorage`) sem precisar configurar nada; ao adicionar suas chaves no `.env.local` e entrar com Google ou Facebook, sincroniza tudo no **Cloud Firestore** com persistência offline.

---

## Como rodar na sua máquina

```bash
# 1. Instale as dependências
npm install

# 2. Crie o arquivo de variáveis de ambiente
cp .env.example .env.local

# 3. Rode em modo desenvolvimento
npm run dev
```

Acesse **[http://localhost:3000](http://localhost:3000)**.

---

## Configurando Google AI Studio (OCR) e Firebase

### 1. Chave do Google AI Studio (para o Scanner OCR)
1. Acesse [aistudio.google.com/apikey](https://aistudio.google.com/apikey) e crie uma chave.
2. Cole no `.env.local` em `GEMINI_API_KEY=...`.

### 2. Firebase (Auth + Firestore)
1. Crie um projeto no [Firebase Console](https://console.firebase.google.com/).
2. Ative **Authentication → Google e Facebook** e **Cloud Firestore**.
3. Copie as credenciais do Web App para as variáveis `NEXT_PUBLIC_FIREBASE_*` no `.env.local`.
4. Publique as regras incluídas em `firestore.rules` e os índices de `firestore.indexes.json`:
   ```bash
   firebase deploy --only firestore:rules,firestore:indexes
   ```

---

## Subindo para o Git / GitHub e Vercel

```bash
git init
git add .
git commit -m "feat: estrutura inicial do Eu que pago (Next.js + Firebase + Gemini OCR)"
git branch -M main
git remote add origin https://github.com/SEU_USUARIO/euquepago.git
git push -u origin main
```

No deploy (Vercel), lembre-se de cadastrar `GEMINI_API_KEY` e as variáveis `NEXT_PUBLIC_FIREBASE_*` nas Environment Variables do projeto.
