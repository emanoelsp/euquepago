export type TransactionType = "income" | "expense";
export type TransactionNature = "fixed" | "variable";
export type TransactionStatus = "paid" | "pending";

export interface Category {
  id: string;
  name: string;
  type: TransactionType | "both";
  color: string;
  monthlyLimitCents?: number;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  nature: TransactionNature;
  title: string;
  amountCents: number; // Sempre em centavos inteiros para evitar erros IEEE 754
  dateISO: string; // YYYY-MM-DD
  competenceMonth: string; // YYYY-MM
  status: TransactionStatus;
  categoryId: string;
  notes?: string;
  recurrenceId?: string;
  installmentIndex?: number;
  totalInstallments?: number | null; // null = contínuo
  receiptImagePreview?: string;
  /** Compra no cartão: `dateISO` é o vencimento da fatura, e a data da compra fica à parte. */
  cardId?: string;
  purchaseDateISO?: string;
  groupExpenseRef?: {
    groupId: string;
    groupName: string;
  };
  createdAtISO: string;
}

export interface RecurrenceRule {
  id: string;
  type: TransactionType;
  title: string;
  amountCents: number;
  categoryId: string;
  startDateISO: string;
  repeatMonths: number | null; // null = todos os meses, sem prazo
  dayOfMonth: number;
  active: boolean;
  /** Última parcela já gerada de um fixo contínuo; impede recriar mês que a pessoa excluiu. */
  generatedThrough?: number;
  createdAtISO: string;
}

export interface Card {
  id: string;
  name: string;
  /** Dias do mês, de 1 a 31; mês mais curto usa o último dia. */
  closingDay: number;
  dueDay: number;
  createdAtISO: string;
}

export interface GroupMember {
  id: string;
  name: string;
  /** E-mail ou celular com que a pessoa entra no app. */
  contact?: string;
  /** Foi chamada e ainda não aceitou. */
  isPending?: boolean;
  /** O outro contato, de um tipo diferente de `contact`. Só anotação: não dá acesso ao grupo. */
  extraContact?: string;
  pixKey?: string;
  /** Quem já entrou no app não informou o Pix: este foi o dono do grupo que anotou. */
  isPixNoted?: boolean;
  /** Na própria pessoa: o Pix que o dono anotou por ela, enquanto ela não disser o dela. */
  notedPix?: string;
  isCurrentUser?: boolean;
  /** Tem conta com acesso ao grupo: vê tudo e confirma o que recebe. */
  hasAccess?: boolean;
  /** Nome usado nas mensagens; na tela, a própria pessoa aparece como "Você". */
  shareName?: string;
}

export interface GroupExpenseShare {
  memberId: string;
  amountCents: number;
}

export interface GroupExpense {
  id: string;
  title: string;
  amountCents: number;
  dateISO: string;
  paidByMemberId: string;
  splitMode: "equal" | "exact";
  shares: GroupExpenseShare[];
  notes?: string;
  /** Conta que lançou; ausente no modo local e em gastos antigos. */
  byUid?: string;
}

/** Pagamento feito fora do app para acertar as contas do grupo. */
export interface GroupPayment {
  id: string;
  fromMemberId: string;
  toMemberId: string;
  amountCents: number;
  dateISO: string;
  /** Ausente = pago. Pendente aparece no grupo, mas não abate a dívida. */
  status?: "paid" | "pending";
  via?: "manual" | "receipt";
  /** Quem recebe disse que não recebeu: só ele volta a marcar como pago. */
  contested?: boolean;
  /** Por que o comprovante não foi aceito. */
  reasons?: string[];
  /** Código da transação no comprovante; impede usar o mesmo duas vezes. */
  transactionId?: string;
  byUid?: string;
}

export interface SplitGroup {
  id: string;
  name: string;
  description?: string;
  ownerUid?: string;
  ownerMemberId?: string;
  memberUids?: string[];
  createdAtISO: string;
  status: "open" | "settled";
  members: GroupMember[];
  expenses: GroupExpense[];
  payments?: GroupPayment[];
  /** Quem paga quem, congelado ao fechar o racha. O pagamento usa o mesmo id. */
  plan?: Record<string, SettlementTransfer>;
  /** Quem está olhando foi chamado e ainda não aceitou: o grupo não entra em conta nenhuma. */
  isInvite?: boolean;
  /** Link que vale agora para entrar no grupo. */
  invite?: { id: string; expiresAtISO: string };
}

export interface SettlementTransfer {
  fromMemberId: string;
  toMemberId: string;
  amountCents: number;
}

/** Posição de um campo na foto, em porcentagem dela. */
export interface FieldBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface ReceiptOCRResult {
  merchant: string;
  amountBRL: number;
  amountCents: number;
  dateISO: string; // vazio quando a data não está legível
  suggestedCategory: string;
  suggestedType: TransactionType;
  confidence: number;
  notes?: string;
  amountBox?: FieldBox;
  dateBox?: FieldBox;
}

/** O que a pessoa já digitou no lançamento rápido, ao passar para o formulário completo. */
/** O que o Gemini leu de um comprovante de pagamento. Campo ilegível vem vazio ou zero. */
export interface PaymentReading {
  isPayment: boolean;
  isCompleted: boolean;
  amountCents: number;
  dateISO: string;
  recipientName: string;
  recipientKey: string;
  transactionId: string;
  confidence: number;
}
