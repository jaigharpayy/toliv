import { LedgerType, Prisma } from "@prisma/client";

export const SECURITY_REFUND_MARKER = "SECURITY_DEPOSIT_REFUND";
export type FinanceInvoice = {
  pricing: Prisma.JsonValue;
  paidPaise: number;
  refundedPaise: number;
};

export function isSecurityDepositRefund(notes: string | null | undefined) {
  return notes?.startsWith(SECURITY_REFUND_MARKER) ?? false;
}

export function summarizeInvoice(
  invoice: FinanceInvoice,
  entries: Array<{ type: LedgerType; amountPaise: number; notes: string | null }>,
) {
  const hasLedgerHistory = entries.some(
    (e) => e.type === LedgerType.PAYMENT || e.type === LedgerType.REFUND,
  );
  const grossCollectedPaise = hasLedgerHistory
    ? entries.filter((e) => e.type === LedgerType.PAYMENT).reduce((s, e) => s + e.amountPaise, 0)
    : invoice.paidPaise;
  const refundedPaise = hasLedgerHistory
    ? entries.filter((e) => e.type === LedgerType.REFUND).reduce((s, e) => s + e.amountPaise, 0)
    : invoice.refundedPaise;
  const securityRefundedPaise = entries
    .filter((e) => e.type === LedgerType.REFUND && isSecurityDepositRefund(e.notes))
    .reduce((s, e) => s + e.amountPaise, 0);
  const chargeRefundedPaise = refundedPaise - securityRefundedPaise;
  const grandTotalPaise = Number((invoice.pricing as { grandTotal?: number }).grandTotal ?? 0);
  const depositTotalPaise = Number(
    (invoice.pricing as { depositTotal?: number }).depositTotal ?? 0,
  );
  const netCollectedPaise = grossCollectedPaise - refundedPaise;
  const accommodationDuePaise = Math.max(0, grandTotalPaise - depositTotalPaise);
  // Payments are allocated to accommodation first, then to the refundable deposit.
  // The allocation is derived from immutable totals; no financial history is rewritten.
  const accommodationCollectedPaise = Math.min(accommodationDuePaise, grossCollectedPaise);
  const collectedDepositPaise = Math.max(
    0,
    Math.min(depositTotalPaise, grossCollectedPaise - accommodationDuePaise),
  );
  const accommodationOutstandingPaise = Math.max(
    0,
    accommodationDuePaise - accommodationCollectedPaise + chargeRefundedPaise,
  );
  const unpaidDepositPaise = Math.max(0, depositTotalPaise - collectedDepositPaise);
  const depositLiabilityPaise = Math.max(0, collectedDepositPaise - securityRefundedPaise);
  const outstandingPaise = accommodationOutstandingPaise + unpaidDepositPaise;
  const statusPaid = outstandingPaise === 0;
  return {
    grossCollectedPaise,
    refundedPaise,
    securityRefundedPaise,
    chargeRefundedPaise,
    netCollectedPaise,
    accommodationDuePaise,
    accommodationCollectedPaise,
    accommodationOutstandingPaise,
    depositTotalPaise,
    collectedDepositPaise,
    unpaidDepositPaise,
    depositLiabilityPaise,
    outstandingPaise,
    statusPaid,
  };
}
