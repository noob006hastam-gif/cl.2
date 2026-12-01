# Courier Ledger v4.1 Test

## Accounting dashboard
- Removed the courier-claim / office-balance calculation and labels.
- Added fare reconciliation: total fares minus direct cash/card collections minus office transfers.
- Store invoices, customer personal purchases, office POS and commission remain separately reported.
- Commission remains 20% of total active-order fares and is not deducted from fare settlement.
- Motorcycle expenses remain separate from fare reconciliation.

## Language
- Added a visible Persian/English language toggle in the dashboard header.
- The selected language is saved locally in the browser and restored on the next visit.
- Added English translations for the main dashboard, orders, motorcycle expenses and settlement/report controls.
