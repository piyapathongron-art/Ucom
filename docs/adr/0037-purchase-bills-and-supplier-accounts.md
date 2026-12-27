# ADR 0037: Stock is bought on purchase bills, and each supplier has its own account

Status: Accepted 2026-12-26 by the owner. Purchase bills and supplier accounts are built (phases 1 and 2); see [the plan](../pos/plan-purchasing-and-running-costs.md).

Leaves [ADR 0034](0034-sf-dealer-account.md) (SF dealer account) unchanged.

## Context

The owner buys phones and accessories from several shops, bill by bill, sometimes on credit. Today a phone is added one at a time with a cost, and a product has one cost that is typed over. The system cannot say which shop a phone came from, on which bill, or how much is still owed. Only SF bills have that, and SF has its own rules: the dealer lowers the debt itself when a phone is financed.

## Decision

1. **A Purchase Bill** records one delivery from one Supplier. It can hold phones and accessories. Saving it puts the stock in, with cost, in one transaction.
2. **The Supplier Account is an append-only ledger**, the same shape as `sf_dealer_entries`: bills and the opening balance raise the debt; payments and returns lower it. A mistake is voided with a reason, never deleted. The balance is computed, not stored (ADR 0004).
3. **Cost of a phone** is its own line cost. **Cost of an accessory** is the moving weighted average: 8 left at 100 plus 10 bought at 120 gives 111.11. When nothing is left, or the old cost is 0 (unknown), the new cost is used as it is. Past sales keep the cost they were sold at, because `sale_items.unit_cost` is a snapshot.
4. **Bill discount and delivery fee** are spread over the lines by value, so they end up in the cost. The debt always uses the bill total, not the sum of rounded unit costs.
5. **Money can come from** the drawer (cash), the shop's bank account (transfer) or the owner's own money (owner). Only drawer cash touches the cash book. Owner money is a label, not a loan the shop must repay.
6. **Paying a supplier is not an Expense.** The cost is already deducted when the item is sold.
7. **Returns are per item.** Stock and debt both go down. If the bill was already paid, the value stays as credit with that supplier, or is recorded as a refund.
8. **Staff can receive a bill** and see its costs (ADR 0021). Only the owner sees balances and payments, records payments and returns, and edits or cancels bills.
9. **A bill can be edited until its goods move.** A phone locks once it leaves stock. An accessory line locks once the quantity or cost of that product has changed in any way since the bill (sold, bought again, used in a repair, or corrected by hand).
10. **Used phones from walk-in sellers** use the same bill with a seller of type "person" (name and phone number, no ID card image) and must be paid in full at once. Because of rule 8, only the owner can record these.

## Details settled while building phase 2

- Cash can come from the drawer or from the cash waiting to be deposited, because cash sales go to the second one. Both are in the cash book.
- A payment tied to a bill settles that bill. Other money settles the debt due earliest among those open when it was recorded, and a settled bill stays settled when a new bill arrives. A payment cannot be larger than what is owed, and a refund cannot be larger than the credit.
- Cancelling a shop's bill leaves money already paid as credit with that shop. Cancelling a bill from a person also voids its payment, because a person has no account.
- A bill with a payment or a return cannot move to another supplier. A bill with a return cannot be cancelled until the return is voided.
- Returning accessories takes them out at the cost of that bill line, so the average of what stays is right. The last goods returned from a bill take whatever is left of its total.
- A supplier payment is voided in the supplier's account, not with the cash book's correction tool.
- Buying back a phone the shop sold before (decided, not built yet): it comes in as a new device, and an IMEI must be unique only among phones still with the shop. Reusing the old device row was rejected, because it would overwrite the cost and status of the earlier sale.

## Options not chosen

- **One ledger for SF and all suppliers.** One place for all debt, but it means rebuilding a working SF flow whose debt is lowered by the dealer, not by us. The owner page can still show both totals side by side.
- **Only a shop name and bill number on the phone.** Fastest, but it cannot answer "how much do we owe".
- **Latest price as accessory cost.** Simpler, but old stock would show too little profit after a price rise.
- **Cost per lot (FIFO).** Most exact, but the counter would have to track which lot each case came from.

## Consequences

- The cash book gains a new source, so its guards, corrections and history labels must know about supplier payments.
- The backup export must include the new tables.
- Phones already in stock are not linked to old bills. Existing debts are entered once per supplier as an opening balance.
- Setting a product's cost by hand still works and replaces the average.
