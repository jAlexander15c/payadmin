import { test } from "node:test";
import assert from "node:assert/strict";
import { chunkyLoan } from "../src/lib/chunky-loan";
import { DEFAULT, INITIAL } from "../src/lib/finance";

test("la vista separa abonos al capital, cobros y reembolsos por quincena", () => {
  const date = "2026-10-15",
    period = "2026-10";
  const receipt = {
    source_id: "chunky",
    date,
    period,
    amount: "20.00",
    status: "active",
    notes: "privado",
  };
  const view = chunkyLoan(
    {
      history: [
        { period: "2026-08", payment: "171.24" },
        { period: "2026-09", payment: "171.24" },
      ],
      versions: [DEFAULT],
      statements: [],
      movements: [
        { id: "extra", date, period, type: "EXTRA_CHUNKY", amount: 3000 },
      ],
      contributions: [
        receipt,
        { ...receipt, source_id: "cards" },
        { ...receipt, status: "void" },
        { ...receipt, date: "2026-12-31" },
      ],
      payrollCycles: [
        {
          id: "cycle",
          date,
          period,
          half: 1,
          status: "active",
          chunky_expected: "85.62",
        },
      ],
      payrollReceipts: [
        { payroll_id: "cycle", date, status: "active", amount: "20.00" },
        { payroll_id: "cycle", date, status: "void", amount: "10.00" },
      ],
    },
    date,
  );
  assert.equal(view.lifetime.totalPaid, 34248 + 3000);
  assert.equal(view.lifetime.paidBeforeConsolidation, 34248);
  assert.equal(view.lifetime.paidSinceConsolidation, 3000);
  assert.deepEqual(view.receipts, [{ date, period, amount: 2000 }]);
  assert.deepEqual(view.lastReceipt, view.receipts[0]);
  assert.equal(view.bankPayments.length, 1);
  assert.equal(view.lastBankPayment?.principal, 3000);
  assert.equal(view.balance.principal, INITIAL.chunky - 3000);
  assert.equal(view.reimbursementsPending, 6562);
  assert.equal(view.installments[0].received, 2000);
});

test("sin movimientos registrados conserva capital y fechas desconocidas", () => {
  const view = chunkyLoan(
    {
      history: [],
      versions: [DEFAULT],
      statements: [],
      movements: [],
      contributions: [],
      payrollCycles: [],
      payrollReceipts: [],
    },
    "2026-10-01",
  );
  assert.equal(view.balance.total, INITIAL.chunky);
  assert.equal(view.lastReceipt, null);
  assert.equal(view.lastBankPayment, null);
});
