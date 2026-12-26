# ADR 0038: Rent, utilities and pay are deducted per month, and staff pay is owner-only

Status: Accepted 2026-12-26 by the owner. Not implemented yet; see [the plan](../pos/plan-purchasing-and-running-costs.md).

Extends [ADR 0013](0013-report-entries-is-the-only-money-definition.md): `v_report_entries` stays the only money definition.

## Context

The owner pays water, electricity, rent and salaries. These can be typed as Expenses today, but that has two problems:

- An Expense is deducted on the day it is paid, so the day the rent is paid looks like a loss.
- Every Expense of a day is added to the close-day summary, which staff use. A salary typed there is not private.

## Decision

1. **A Monthly Cost** (water, electricity, rent, internet and others the owner adds) is set up once with its due day. Each month the owner enters the real amount when paying. Nothing is posted automatically, because the amount changes.
2. **It belongs to a cost month**, not to the payment day. December's electricity paid in January is a December cost. Drawer cash still leaves the drawer on the day it is paid.
3. **Staff Pay is a separate, owner-only ledger**, one per person: salary, advance and bonus. It is not an Expense and never appears in close-day, LINE or the cash book.
4. **Staff Pay is paid by transfer or from the owner's own money, never from the drawer**, because staff can see drawer movements.
5. **An advance is not a cost by itself.** It is deducted from the next salary. The month's cost is the full salary plus bonuses.
6. **Reports:** a day shows profit from sales, repairs and commission, less ordinary Expenses, as today. A whole month also deducts Monthly Costs and Staff Pay, and that figure is the net profit. A range that is not made of whole months shows no net profit.
7. **Reminders** for Monthly Costs and supplier bills appear in the app, on the owner's pages only, from 3 days before the due date.

## Options not chosen

- **Keep deducting on the payment day.** No work, but single days and months cannot be compared.
- **Spread rent over the days of the month.** Every day would carry a share, but the figure changes whenever a bill arrives late.
- **Hide salary rows inside the Expenses table.** One missed filter in close-day, search or totals would leak them.
- **Remind through the LINE group.** Staff may be in it.
- **Tax and social security.** Left out of the first version.

## Consequences

- `v_report_entries` gets rows that belong to a month, not a day. `v_daily_report` must leave them out, and a monthly view adds them.
- "กำไรสุทธิ" on the report page changes meaning. The daily figure needs another label, such as "กำไรก่อนค่าใช้จ่ายประจำเดือน".
- Months before this ships have no Monthly Costs or Staff Pay unless the owner enters them, so their net profit looks higher.
- A bonus is typed by hand. Sales commission for staff is not calculated.
