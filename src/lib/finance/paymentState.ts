import type { GroupPayment } from "@/types/finance";

/** `checked`: o comprovante bateu, e falta quem recebe confirmar. `review`: algo não bateu ou foi contestado. */
export type PaymentState = "unpaid" | "review" | "checked" | "paid";

export function paymentState(payment?: GroupPayment): PaymentState {
  if (!payment) return "unpaid";
  if (payment.status !== "pending") return "paid";
  return payment.via === "receipt" && !payment.contested && !payment.reasons?.length ? "checked" : "review";
}
