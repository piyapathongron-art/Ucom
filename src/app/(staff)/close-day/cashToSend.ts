export function cashToSend({ cashBills, cashIncome, cashExpenses, cashConsignmentPayouts, cashParts, cashSupplierPayments }: {
  cashBills: number;
  cashIncome: number;
  cashExpenses: number;
  cashConsignmentPayouts: number;
  cashParts: number;
  cashSupplierPayments: number;
}) {
  return cashBills + cashIncome - cashExpenses - cashConsignmentPayouts - cashParts - cashSupplierPayments;
}
