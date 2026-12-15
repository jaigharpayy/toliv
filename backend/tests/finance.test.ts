import { describe, expect, it } from "vitest";
import { LedgerType } from "@prisma/client";
import { SECURITY_REFUND_MARKER, summarizeInvoice } from "../src/services/finance.js";

const invoice = {
  pricing: { grandTotal: 1510000, depositTotal: 1500000 },
  paidPaise: 0,
  refundedPaise: 0,
};
const rentOnlyInvoice = {
  pricing: { grandTotal: 1850000, depositTotal: 1500000 },
  paidPaise: 0,
  refundedPaise: 0,
};
const payment = (amountPaise: number) => ({ type: LedgerType.PAYMENT, amountPaise, notes: null });
const refund = (amountPaise: number, security = false) => ({
  type: LedgerType.REFUND,
  amountPaise,
  notes: security ? SECURITY_REFUND_MARKER : "CHARGE_REFUND",
});

describe("invoice financial balances", () => {
  it("includes unpaid accommodation and deposit separately", () => {
    expect(summarizeInvoice(rentOnlyInvoice, [])).toMatchObject({
      accommodationOutstandingPaise: 350000,
      unpaidDepositPaise: 1500000,
      outstandingPaise: 1850000,
    });
  });
  it("handles partial and full payments", () => {
    expect(summarizeInvoice(invoice, [payment(10000)]).outstandingPaise).toBe(1500000);
    expect(summarizeInvoice(invoice, [payment(1510000)]).statusPaid).toBe(true);
  });
  it("does not reopen accommodation dues for a security-deposit refund", () => {
    expect(summarizeInvoice(invoice, [payment(1510000), refund(1400000, true)])).toMatchObject({
      netCollectedPaise: 110000,
      securityRefundedPaise: 1400000,
      depositLiabilityPaise: 100000,
      accommodationOutstandingPaise: 0,
      outstandingPaise: 0,
    });
  });
  it("tracks partial and full charge refunds", () => {
    expect(summarizeInvoice(invoice, [payment(1510000), refund(10000)]).outstandingPaise).toBe(
      10000,
    );
    expect(summarizeInvoice(invoice, [payment(1510000), refund(1510000)]).outstandingPaise).toBe(
      1510000,
    );
  });
});
