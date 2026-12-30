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

export interface GroupMember {
  id: string;
  name: string;
  email?: string;
  pixKey?: string;
  isCurrentUser?: boolean;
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
}

/** Pagamento feito fora do app para acertar as contas do grupo. */
export interface GroupPayment {
  id: string;
  fromMemberId: string;
  toMemberId: string;
  amountCents: number;
  dateISO: string;
}

export interface SplitGroup {
  id: string;
  name: string;
  description?: string;
  ownerUid?: string;
  memberUids?: string[];
  createdAtISO: string;
  status: "open" | "settled";
  members: GroupMember[];
  expenses: GroupExpense[];
  payments?: GroupPayment[];
  /** Só em grupos antigos; hoje o que já foi lançado sai de `groupExpenseRef`. */
  importedToPersonal?: boolean;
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
export interface EntryDraft {
  title: string;
  amountText: string;
}
