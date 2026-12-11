import type { readData } from "./store";
import { cents, INITIAL, paramsAt, replay, sourceDebt, sum } from "./finance";

type LoanData = Pick<
  Awaited<ReturnType<typeof readData>>,
  | "movements"
  | "statements"
  | "versions"
  | "contributions"
  | "payrollCycles"
  | "payrollReceipts"
>;

export function chunkyLoan(data: LoanData, asOf: string) {
  const ledger = replay(
    data.movements.filter((m) => m.date <= asOf),
    data.statements.filter((s) => s.period <= asOf.slice(0, 7)),
    data.versions,
    asOf,
  );
  const bag = ledger.bags.chunky;
  const receipts = data.contributions
    .filter(
      (r) =>
        r.source_id === "chunky" && r.status === "active" && r.date <= asOf,
    )
    .map((r) => ({
      date: String(r.date),
      period: String(r.period),
      amount: cents(r.amount),
    }));
  const bankPayments = ledger.applications
    .flatMap((a) => {
      const part = a.allocations.find((x) => x.source === "chunky");
      if (!part) return [];
      const { principal, interest, feci, other } = part;
      const amount = principal + interest + feci + other;
      return amount
        ? [
            {
              date: a.date,
              period: a.period,
              amount,
              principal,
              interest,
              feci,
              other,
            },
          ]
        : [];
    })
    .reverse()
    .sort((a, b) => b.date.localeCompare(a.date));
  const receivedByCycle = new Map<string, number>();
  for (const r of data.payrollReceipts) {
    if (r.status === "active" && r.date <= asOf)
      receivedByCycle.set(
        r.payroll_id,
        (receivedByCycle.get(r.payroll_id) ?? 0) + cents(r.amount),
      );
  }
  const installments = data.payrollCycles
    .filter((c) => c.status === "active" && c.date <= asOf)
    .map((c) => {
      const expected = cents(c.chunky_expected);
      const received = receivedByCycle.get(c.id) ?? 0;
      return {
        period: String(c.period),
        half: Number(c.half),
        expected,
        received,
        pending: expected - received,
      };
    });
  const current = paramsAt(data.versions, asOf.slice(0, 7));
  return {
    asOf,
    currency: "USD",
    unit: "cents",
    terms: {
      initialPrincipal: INITIAL.chunky,
      monthlyPayment: current.chunky,
      annualInterest: current.interest,
      annualFeci: current.feci,
      deadline: "2031-06-02",
    },
    balance: {
      principal: bag.capital,
      principalPaid: bag.amortized,
      pendingInterest: bag.interest,
      pendingFeci: bag.feci,
      pendingOther: bag.other,
      total: sourceDebt(ledger, "chunky"),
    },
    reimbursementsPending: sum(installments.map((c) => c.pending)),
    lastReceipt: receipts[0] ?? null,
    lastBankPayment: bankPayments[0] ?? null,
    receipts,
    bankPayments,
    installments,
  };
}
