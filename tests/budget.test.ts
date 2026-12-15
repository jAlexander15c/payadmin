import { test } from "node:test";
import assert from "node:assert/strict";
import { budgetFor } from "../src/lib/budget";
import { DEFAULT, emptyLedger, forecast } from "../src/lib/finance";
function data() {
  return {
    versions: [DEFAULT],
    real: emptyLedger(),
    current: forecast(emptyLedger()),
    contributions: [],
    cash: [],
    rawMovements: [],
    participants: [],
  };
}
test("Presupuesto quincenal: importes definitivos y escenario 100% explícito", () => {
  const b = budgetFor(data(), "2026-10", "1");
  assert.equal(b.gross, 65546);
  assert.equal(b.regular, 15880);
  assert.equal(b.net, 49666);
  assert.equal(b.chunky, 8562);
  assert.equal(b.availableAfterExpected, 58228);
  assert.equal(b.load, 7318);
  assert.equal(b.room, 5791);
  assert.equal(b.scenarioCredi, 3128);
  assert.equal(b.scenarioLiquid, 2663);
  assert.equal(b.myCredi, null);
  assert.equal(b.actualCash, 0);
  assert.deepEqual(
    b.distribution.map((x) => x.amount),
    [32773, 19664, 13109],
  );
});
test("Referencia mensual 50/30/20 y salario ya neto sin doble descuento", () => {
  const d = data(),
    monthly = budgetFor(d, "2026-10", "all");
  assert.deepEqual(
    monthly.distribution.map((x) => x.amount),
    [65546, 39328, 26218],
  );
  d.versions = [{ ...DEFAULT, salaryIncludesLoan: true }];
  const b = budgetFor(d, "2026-10", "1");
  assert.equal(b.net, 65546);
});
test("Caja real incorpora solo efectivo recibido y resta extras una vez", () => {
  const d: any = data();
  d.cash = [
    {
      date: "2026-10-15",
      period: "2026-10",
      status: "active",
      kind: "PAYROLL",
      amount: "496.66",
    },
  ];
  d.contributions = [
    {
      date: "2026-10-01",
      period: "2026-10",
      status: "active",
      source_id: "chunky",
      amount: "85.62",
    },
  ];
  d.rawMovements = [
    {
      date: "2026-10-15",
      period: "2026-10",
      status: "active",
      type: "REGULAR",
      amount: "158.80",
    },
    {
      date: "2026-10-15",
      period: "2026-10",
      status: "active",
      type: "CREDI",
      amount: "31.28",
    },
  ];
  const b = budgetFor(d, "2026-10", "1");
  assert.equal(b.actualCash, 55100);
  assert.equal(b.contributions[0].pending, 0);
  assert.equal(b.contributions[1].pending, 3128);
});
test("Mes anterior al inicio no descuenta el nuevo BG ni espera aportes", () => {
  const b = budgetFor(data(), "2026-09", "all");
  assert.equal(b.regular, 0);
  assert.equal(b.chunky, 0);
  assert.equal(b.net, 131092);
});
test("Las dos quincenas conservan centavos cuando cambia a un salario impar", () => {
  const d = data();
  d.versions = [{ ...DEFAULT, salary: 131091 }];
  const a = budgetFor(d, "2026-10", "1"),
    b = budgetFor(d, "2026-10", "2"),
    month = budgetFor(d, "2026-10", "all");
  assert.equal(a.gross + b.gross, month.gross);
  assert.equal(
    month.distribution.reduce((s, x) => s + x.amount, 0),
    month.gross,
  );
});
test("Caja usa fecha efectiva; aportes esperados usan el período de responsabilidad", () => {
  const d: any = data();
  d.contributions = [
    {
      date: "2026-09-30",
      period: "2026-10",
      status: "active",
      source_id: "chunky",
      amount: "171.24",
    },
  ];
  assert.equal(budgetFor(d, "2026-09", "all").actualCash, 17124);
  const oct = budgetFor(d, "2026-10", "all");
  assert.equal(oct.actualCash, 0);
  assert.equal(oct.contributions[0].received, 17124);
});
test("Fijos reservan presupuesto sin crear pagos; parciales liberan reserva sin duplicarla", () => {
  const d: any = data();
  d.fixedExpenses = [
    {
      fixed_id: "rent",
      effective_period: "2026-10",
      name: "Alquiler",
      amount: "300.00",
      due_day: 5,
      active: true,
    },
  ];
  const before = budgetFor(d, "2026-10", "1");
  assert.equal(before.actualCash, 0);
  assert.equal(before.categories[0].remaining, 2773);
  d.cash = [
    {
      date: "2026-10-03",
      period: "2026-10",
      kind: "EXPENSE",
      category: "NEEDS",
      funding: "CASH",
      fixed_expense_id: "rent",
      amount: "100.00",
      status: "active",
    },
  ];
  const after = budgetFor(d, "2026-10", "1");
  assert.equal(after.fixed[0].paid, 10000);
  assert.equal(after.fixed[0].pending, 20000);
  assert.equal(after.categories[0].remaining, before.categories[0].remaining);
  assert.equal(after.actualCash, -10000);
  d.cash[0].status = "void";
  assert.equal(budgetFor(d, "2026-10", "1").fixed[0].paid, 0);
});
test("Gasto desde ahorro acumulado no sale de caja ni consume dos veces la asignación mensual", () => {
  const d: any = data();
  d.cash = [
    {
      date: "2026-09-01",
      kind: "SAVINGS_OPENING",
      amount: "200.00",
      status: "active",
    },
    { date: "2026-09-15", kind: "SAVING", amount: "50.00", status: "active" },
    {
      date: "2026-10-01",
      kind: "EXPENSE",
      category: "WANTS",
      funding: "SAVINGS",
      amount: "70.00",
      status: "active",
    },
    {
      date: "2026-10-01",
      kind: "EXPENSE",
      category: "WANTS",
      funding: "CASH",
      amount: "25.00",
      status: "active",
    },
    {
      date: "2026-10-20",
      kind: "SAVING",
      category: "SAVINGS",
      amount: "20.00",
      status: "active",
    },
  ];
  const a = budgetFor(d, "2026-10", "1"),
    b = budgetFor(d, "2026-10", "2"),
    month = budgetFor(d, "2026-10", "all");
  assert.equal(a.savingsBefore, 25000);
  assert.equal(a.savingsSpent, 7000);
  assert.equal(a.savingsBalance, 18000);
  assert.equal(a.actualCash, -2500);
  assert.equal(a.categories[1].used, 2500);
  assert.equal(b.savingsBefore, a.savingsBalance);
  assert.equal(b.savingsBalance, 20000);
  assert.equal(month.savingsBalance, b.savingsBalance);
  assert.equal(a.actualCash + b.actualCash, month.actualCash);
});
test("Saldo previo de ahorro no inventa ingreso de caja ni consume el ahorro del mes", () => {
  const d: any = data();
  d.cash = [
    {
      date: "2026-10-01",
      kind: "SAVINGS_OPENING",
      category: "SAVINGS",
      amount: "1000.00",
      status: "active",
    },
  ];
  const b = budgetFor(d, "2026-10", "all");
  assert.equal(b.savingsBalance, 100000);
  assert.equal(b.income, 0);
  assert.equal(b.actualCash, 0);
  assert.equal(b.categories[2].used, 0);
});
test("Personal y ahorro/deuda incluyen salidas reales, muestran sobregiro y mantienen BG voluntario", () => {
  const d: any = data();
  d.cash = [
    {
      date: "2026-10-02",
      kind: "EXPENSE",
      category: "WANTS",
      amount: "500.00",
      status: "active",
    },
    {
      date: "2026-10-02",
      kind: "SAVING",
      category: "SAVINGS",
      amount: "10.00",
      status: "active",
    },
    {
      date: "2026-10-02",
      kind: "EXPENSE",
      category: "SAVINGS",
      amount: "5.00",
      status: "active",
    },
  ];
  d.rawMovements = [
    { date: "2026-10-01", status: "active", type: "REGULAR", amount: "158.80" },
    { date: "2026-10-01", status: "active", type: "CREDI", amount: "31.28" },
  ];
  const b = budgetFor(d, "2026-10", "1");
  assert.equal(b.categories[1].remaining, 19664 - 50000);
  assert.equal(b.categories[2].used, 1000 + 500 + 3128);
  assert.equal(b.categories[2].remaining, 5791 - 4628);
});
test("Vigencia mensual, baja y vencimientos en febrero conservan los compromisos históricos", () => {
  const d: any = data();
  d.fixedExpenses = [
    {
      fixed_id: "internet",
      effective_period: "2026-10",
      name: "Internet",
      amount: "30.00",
      due_day: 31,
      active: true,
    },
    {
      fixed_id: "internet",
      effective_period: "2027-01",
      name: "Internet",
      amount: "40.00",
      due_day: 31,
      active: true,
    },
    {
      fixed_id: "internet",
      effective_period: "2027-03",
      name: "Internet",
      amount: "40.00",
      due_day: 31,
      active: false,
    },
  ];
  assert.equal(budgetFor(d, "2026-09", "all").fixed.length, 0);
  assert.equal(budgetFor(d, "2026-10", "all").fixedPending, 3000);
  assert.equal(budgetFor(d, "2027-02", "1").fixed.length, 0);
  const b = budgetFor(d, "2027-02", "2");
  assert.equal(b.fixed[0].dueDate, "2027-02-28");
  assert.equal(b.fixedPending, 4000);
  assert.equal(budgetFor(d, "2027-03", "all").fixed.length, 0);
});
test("Pago anticipado de fijo reserva por vencimiento y registra caja por fecha efectiva", () => {
  const d: any = data();
  d.fixedExpenses = [
    {
      fixed_id: "bill",
      effective_period: "2026-10",
      name: "Factura",
      amount: "30.00",
      due_day: 20,
      active: true,
    },
  ];
  d.cash = [
    {
      date: "2026-10-10",
      period: "2026-10",
      fixed_expense_id: "bill",
      kind: "EXPENSE",
      category: "NEEDS",
      amount: "30.00",
      status: "active",
    },
  ];
  assert.equal(budgetFor(d, "2026-10", "1").spent, 3000);
  assert.equal(budgetFor(d, "2026-10", "2").fixedPending, 0);
  assert.equal(budgetFor(d, "2026-10", "all").categories[0].used, 3000);
});
test("Totales editables: agregar/editar no duplica ingresos; retiros consumen su categoría una sola vez", () => {
  const d: any = data();
  d.cash = [
    {
      date: "2026-10-02",
      status: "active",
      kind: "SAVING",
      category: "SAVINGS",
      amount: "50.00",
    },
  ];
  d.fundAdjustments = [
    {
      date: "2026-09-01",
      bucket: "SAVINGS",
      operation: "ADD",
      amount: "40.00",
      delta: "40.00",
    },
    {
      date: "2026-10-01",
      bucket: "NEEDS",
      operation: "SET",
      amount: "100.00",
      delta: "100.00",
    },
    {
      date: "2026-10-01",
      bucket: "WANTS",
      operation: "ADD",
      amount: "80.00",
      delta: "80.00",
    },
    {
      date: "2026-10-02",
      bucket: "NEEDS",
      operation: "REMOVE",
      amount: "20.00",
      delta: "-20.00",
    },
    {
      date: "2026-10-03",
      bucket: "SAVINGS",
      operation: "SET",
      amount: "200.00",
      delta: "110.00",
    },
    {
      date: "2026-10-20",
      bucket: "SAVINGS",
      operation: "REMOVE",
      amount: "30.00",
      delta: "-30.00",
    },
  ];
  const b = budgetFor(d, "2026-10", "all"),
    a = budgetFor(d, "2026-10", "1"),
    c = budgetFor(d, "2026-10", "2");
  assert.equal(b.income, 0);
  assert.equal(b.spent, 2000);
  assert.equal(b.actualCash, -7000);
  assert.equal(b.categories[0].used, 2000);
  assert.equal(b.categories[1].used, 0);
  assert.equal(b.categories[2].used, 5000);
  assert.equal(b.savingsBefore, 4000);
  assert.equal(b.savingsAdjustment, 11000);
  assert.equal(b.savingsSpent, 3000);
  assert.equal(b.savingsBalance, 17000);
  assert.equal(a.savingsBalance, c.savingsBefore);
  assert.equal(b.savingsBalance, c.savingsBalance);
  assert.equal(a.actualCash + c.actualCash, b.actualCash);
});
test("Comenzar a mitad de quincena: saldo actual y ajustes no inventan gastos; ingresos extra van al apartado elegido", () => {
  const d: any = data();
  const row = (
    bucket: string,
    operation: string,
    amount: string,
    effect: string,
    delta = amount,
  ) => ({ date: "2026-10-20", bucket, operation, amount, effect, delta });
  d.fundAdjustments = [
    row("NEEDS", "SET", "100.00", "ADJUSTMENT"),
    row("NEEDS", "ADD", "20.00", "ALLOCATION"),
    row("WANTS", "SET", "80.00", "ADJUSTMENT"),
    row("WANTS", "ADD", "40.00", "INCOME"),
    row("WANTS", "REMOVE", "10.00", "ADJUSTMENT", "-10.00"),
    row("WANTS", "REMOVE", "5.00", "EXPENSE", "-5.00"),
    row("SAVINGS", "SET", "50.00", "ADJUSTMENT"),
    row("SAVINGS", "ADD", "30.00", "INCOME"),
    row("SAVINGS", "REMOVE", "10.00", "ADJUSTMENT", "-10.00"),
    row("SAVINGS", "REMOVE", "5.00", "EXPENSE", "-5.00"),
  ];
  const b = budgetFor(d, "2026-10", "all"),
    half = budgetFor(d, "2026-10", "2");
  assert.equal(b.extraIncome, 7000);
  assert.equal(b.income, 7000);
  assert.equal(b.extraIncomeSaved, 3000);
  assert.equal(b.saving, 3000);
  assert.equal(b.spent, 500);
  assert.equal(b.actualCash, 3500);
  assert.equal(b.categories[0].extraIncome, 0);
  assert.equal(b.categories[0].used, 0);
  assert.equal(b.categories[1].extraIncome, 4000);
  assert.equal(b.categories[1].used, 500);
  assert.equal(b.categories[1].remaining, b.categories[1].baseLimit + 3500);
  assert.equal(b.categories[2].extraIncome, 3000);
  assert.equal(b.categories[2].used, 3000);
  assert.equal(b.savingsBalance, 6500);
  assert.equal(b.savingsSpent, 500);
  assert.equal(b.savingsAdjustment, 4000);
  assert.equal(half.actualCash, b.actualCash);
  assert.equal(half.savingsBalance, b.savingsBalance);
  assert.equal(b.gross, 131092);
});
test("Estadísticas salariales permanecen iguales con ingresos extra, aportes y ajustes de saldo", () => {
  for (const salaryIncludesLoan of [false, true]) {
    const d: any = data();
    d.versions = [{ ...DEFAULT, salary: 131091, salaryIncludesLoan }];
    const before = (["1", "2", "all"] as const).map((half) =>
      budgetFor(d, "2026-10", half),
    );
    d.cash = [
      {
        date: "2026-10-05",
        status: "active",
        kind: "PAYROLL",
        amount: "496.66",
      },
      { date: "2026-10-20", status: "active", kind: "INCOME", amount: "80.00" },
    ];
    d.contributions = [
      {
        date: "2026-10-20",
        status: "active",
        period: "2026-10",
        source_id: "chunky",
        amount: "85.62",
      },
    ];
    d.fundAdjustments = [
      {
        date: "2026-10-05",
        bucket: "NEEDS",
        operation: "SET",
        effect: "ADJUSTMENT",
        amount: "100.00",
        delta: "100.00",
      },
      {
        date: "2026-10-05",
        bucket: "WANTS",
        operation: "ADD",
        effect: "INCOME",
        amount: "500.00",
        delta: "500.00",
      },
      {
        date: "2026-10-20",
        bucket: "SAVINGS",
        operation: "ADD",
        effect: "INCOME",
        amount: "200.00",
        delta: "200.00",
      },
      {
        date: "2026-10-20",
        bucket: "NEEDS",
        operation: "REMOVE",
        effect: "ADJUSTMENT",
        amount: "25.00",
        delta: "-25.00",
      },
    ];
    for (const [index, half] of (["1", "2", "all"] as const).entries()) {
      const b = budgetFor(d, "2026-10", half),
        prior = before[index];
      for (const key of [
        "gross",
        "net",
        "baselineSalary",
        "regular",
        "load",
        "room",
        "availableAfterExpected",
      ] as const)
        assert.equal(b[key], prior[key]);
      assert.deepEqual(b.distribution, prior.distribution);
      assert.deepEqual(
        b.categories.map((c) => c.baseLimit),
        prior.categories.map((c) => c.baseLimit),
      );
      assert.equal(b.payrollIncome, half === "2" ? 0 : 49666);
      assert.equal(
        b.otherIncome,
        half === "1" ? 50000 : half === "2" ? 28000 : 78000,
      );
      assert.equal(b.income, b.payrollIncome + b.otherIncome);
    }
  }
});
test("Diciembre anual conserva intereses, abono voluntario y una sola deducción", () => {
  const d = data();
  for (const year of [2026, 2027, 2030]) {
    const period = year + "-12";
    const first = budgetFor(d, period, "1"),
      second = budgetFor(d, period, "2"),
      month = budgetFor(d, period, "all");
    assert.deepEqual(
      [first.net, first.regular, first.chunky, first.contributions[0].pending],
      [65546, 0, 0, 0],
    );
    assert.deepEqual(
      [second.net, second.regular, second.chunky],
      [49666, 15880, 8562],
    );
    assert.deepEqual(
      [month.net, month.regular, month.chunky],
      [first.net + second.net, 15880, 8562],
    );
    const row = d.current.schedule.find((r) => r.period === period)!;
    assert.equal(row.regular, 15880);
    assert.ok(row.interest > 0 && row.feci > 0);
    if (year < 2028) assert.equal(row.credi, 6256);
    assert.equal(
      d.current.schedule.find((r) => r.period === year + 1 + "-01")!.regular,
      31760,
    );
  }
});
