# Finance release — isolated xplore training extension

Date: 2026-12-05 UTC. **Not production ready; no publication.** Customer routes, original design, direct WhatsApp and 5–28-night rules were not changed. Existing admin records and modules were extended.

> Provenance: recorded in project a089512d-1ddf-43cd-a0a2-5bea92218334. This remix's preview address is https://id-preview--7825dbaa-7cf6-4180-8b00-ff2babec6df3.lovable.app ; the route paths below are unchanged here.

## Exact route manifest

- https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/admin
- https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/admin/properties
- https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/admin/inventory
- https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/admin/enquiries
- https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/admin/quotes
- https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/admin/invoices
- https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/admin/bookings
- https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/admin/relocation
- https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/admin/owners
- https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/admin/tasks
- https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/admin/reports
- https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/admin/settings

Every content route retains app-specific metadata; admin leaves are noindex/nofollow, which is not access control.

## Data model and boundaries

- Existing `xplore-admin-training-v1` browser key and operations version-1 envelope retained; finance sub-schema version 2. Missing finance records migrate legacy date-specific INR rates to integer paise, preserving original rate IDs, enquiries, quotes and bookings. No customer storage/catalogue writes.
- Pricing: stable ID, unit/property/room association through normalized units, effective from/to (checkout exclusive), Base/Weekday/Weekend/Seasonal rule, nullable nightly price, explicit 5/7/14/21/28 packages, refundable deposit, maintenance, food, fees, maximum discount, validity, source, explicit approval, archive/history and creation time.
- Nightly precedence: Seasonal > Weekend/Weekday > Base. Weekend means Saturday/Sunday by the stay date. Explicit package basis uses the approved whole-stay base package instead of nightly overrides. Custom basis requires underlying approved nightly coverage plus explicit custom approval/reason. Unknown/unapproved/expired rate does not become zero. Same-kind overlap rejected unless replacement confirmed. Bulk update is atomic; replacement archives the entire old overlapping rule (not a split range), explicitly noted in preview.
- Finance quotation: existing enquiry-linked version plus immutable pricing/charge/property/alias snapshot, stable TR-Q number/version, basis, guests/units, line quantities and paise, optional manual line tax in basis points, inclusive/exclusive, proportionally allocated discount before tax, separate untaxed deposit, expiry date/time interpreted +05:30 IST, token requested and balance after token. Token is not a payment record. Quick quote creates a synthetic linked enquiry only on successful save. Approved/Shared/Expired/Superseded statuses; Shared requires its own manual assertion, not share navigation. Reserved versions cannot be silently superseded. Legacy quotations retain the legacy flow; finance documents require a new finance version.
- Invoice/pro forma: quote/reservation links, independent frozen quotation/issuer snapshots, document and due dates, manual draft lines, immutable unique TR-INV / TR-PF numbers assigned at issue. Invoice requires explicit confirmed reservation; pro forma can precede reservation. Draft/Issued/Part-paid/Paid/Overdue/Void derived with ledger; issued records cannot be edited/deleted through model controls.
- Collections/refunds: unique receipt number, synthetic reference, date, manual method, separate charge/deposit allocations, credit reason and audit. Overpayment checked per allocation. Charge refunds require credited collected charges; deposit return bounded by held funds and never reopens deposit collection dues. Credit notes reduce expected charges, not deposit. Void requires reason and zero retained funds. Issue/payment/credit/void clear general undo history.
- Dashboard: charge receivables, net charge collections, expected invoiced charges, due invoices, quotes expiring within 24h, refundable deposit liability, scoped by date/property/zone/search. Explicit invoice/payment counts. Collections are cash-flow records, not recognized revenue. Draft/pro forma/void excluded; deposits never counted as charge revenue.
- Local CSV uses integer paise headers and formula-cell neutralization, including leading whitespace. Filters/search stay in state, not URLs. Print/save-PDF uses browser A4 printing, not a payment or message service. Generic WhatsApp share intent includes training document text only, no recipient and never customer routing phone. No actual external send was performed.
- Optional synthetic legal entity/GSTIN/address must be explicitly supplied/verified; issuer snapshots do not follow subsequent settings changes. All papers remain TRAINING DOCUMENT, never claimed compliant GST invoices. Tax defaults to zero and only explicit charge-line tax is calculated; no default tax on deposit. Payment instructions absent unless explicitly configured/verified; live links/contact strings are rejected.

## Actual verification commands

```text
bunx vitest run --maxWorkers=2 > /tmp/finance-baseline.log 2>&1
bunx vitest run --maxWorkers=2 > /tmp/finance-regression.log 2>&1
bunx vitest run src/test/admin-finance.test.ts --maxWorkers=2 > /tmp/finance-unit.log 2>&1
python3 /tmp/browser/finance/check_core.py > /tmp/browser/finance/core.log 2>&1
python3 /tmp/browser/finance/check_print.py > /tmp/browser/finance/print.log 2>&1
python3 /tmp/browser/finance/release_checks.py > /tmp/browser/finance/release.log 2>&1
bunx vitest run --maxWorkers=2 > /tmp/finance-full-tests.log 2>&1
bunx prettier --write src/features/admin/finance-schema.ts src/features/admin/finance-model.ts src/features/admin/finance-ui.tsx src/features/admin/pricing.tsx src/features/admin/quotations.tsx src/features/admin/invoices.tsx src/features/admin/model.ts src/features/admin/state.tsx src/routes/admin.invoices.tsx src/test/admin-finance.test.ts src/test/admin-state.test.tsx
bunx vitest run --maxWorkers=2 > /tmp/finance-final-tests.log 2>&1
git diff --check
cat /tmp/observability/build-errors.log | tail -n 14
```

- Full suite: **260 passed, 0 failed, 8 files** (73 finance rules, 5 provider persistence tests, 48 existing admin rules, 59 registered route cases, all customer rule/persona/profile tests).
- Browser release: **245 checks passed, 0 failed** across 360×844, 390×844 and 1440×1000, all 12 admin routes plus 12 customer pages at each width; no horizontal page overflow, no browser page errors, no non-GET requests. Three generic share requests intercepted and aborted.
- Core UI: pricing/package/discount/deposit save → inventory quick quote → approval → explicit reservation → invoice draft → immutable issue → partial collection → invoice readback and copy quotation.
- Responsive checks: pricing calendar/history/bulk revisions; quote snapshot unchanged after rate revision; explicit manual shared; copy/share intent; overpayment rejection; final payment/Paid; receipt; credit; refund/deposit return; void retaining number; CSV; reload persistence; 4/29 rejection then valid 5; pro forma draft/manual line tax/issue; finance overview and mobile invoice navigation.
- Final receipt and pro forma PDFs: **one A4 page each**, complete header/lines/footer verified by PDF text extraction and screenshot inspection. Quotation and invoice print positioning rechecked after correction; final compact print styling applied consistently. Longer terms/line sets may paginate normally. Native OS print dialog completion was not automated.
- Latest automatic harness before final documentation: build OK 2026-12-05T10:46:07Z. Standalone manual build/typecheck deliberately not run per project instructions; no separate command success claimed.

## Failures found and resolved

1. Initial circular schema import caused two test suites to fail initialization; split browser-safe schemas from pure operations. Regression run then 186/186 passed.
2. Intermediate issuer/route typing errors while dependencies/routes were being created resolved; automatic harness build OK.
3. A4 print translated Radix dialog off-page, clipping text; print now resets individual translate/scale/animation and hides unrelated body content. Initial two-page output improved to final one-page receipt/pro forma with full footer.
4. Deposit return originally reopened deposit due; corrected to subtract original deposit collections, not current held deposit. Concrete refund ledger test now asserts balance 0/Paid.
5. Browser selectors initially required partial names for select labels, asynchronous copy waits and actionable receipt controls for nested date text; corrected. These were QA harness failures, not unverified passes.

## Known gaps / publication blockers

- **Do not publish.** No verified server staff authentication/RBAC, protected admin deployment/deny-public access, backend transactions/concurrency, immutable authenticated audit, approved retention or real operational security. Browser records are editable/resettable, not a protected tenant or financial ledger.
- Synthetic-only, no real PII, backend writes, actual payment, live payment link, WhatsApp ingestion, actual outbound message or delivery claim. Text-pattern guards are not comprehensive PII detection.
- Local approval is not real staff authorization. Tax entry is manual arithmetic, not a tax engine or compliance guarantee. No GST validation, statutory invoice certification, multi-component tax regime or e-invoicing.
- Invoice numbers are unique in this browser workspace only, not across devices/resets. No cross-tab transactional lock, accounting reconciliation, recognized-revenue schedule or bank integration.
- Quote/invoice snapshots are immutable through validated UI actions, not tamper-proof against browser editing/reset. Price edits replace whole overlapping rules; no automatic date-range splitting.
- Room/bed unit capacity is managed in existing inventory controls. Pricing source/history are visible; approval is explicit training configuration. Additional charges are editable/manual; no full recurring add-on catalogue.
- Terms are explicit free text rather than inferred clauses. Extensions retain the existing availability/duration checks; no automatic financial amendment invoicing. Credit notes are audited ledger entries; standalone branded credit-note PDF is not implemented.
- PDF is browser print/save, not a downloadable binary button. All new primary finance controls were exercised in the connected flow; exhaustive permutations of every legacy admin control were not rerun (existing tests retained). Customer listing direct WhatsApp/official photo rendering remains unchanged; exact original reference access blocker remains from the customer release.

## Browser check manifest

| Check | Result |
|---|---|
| 360 /admin HTTP 200 | PASS |
| 360 /admin no overflow | PASS |
| 360 /admin noindex | PASS |
| 360 /admin/properties HTTP 200 | PASS |
| 360 /admin/properties no overflow | PASS |
| 360 /admin/properties noindex | PASS |
| 360 /admin/inventory HTTP 200 | PASS |
| 360 /admin/inventory no overflow | PASS |
| 360 /admin/inventory noindex | PASS |
| 360 /admin/enquiries HTTP 200 | PASS |
| 360 /admin/enquiries no overflow | PASS |
| 360 /admin/enquiries noindex | PASS |
| 360 /admin/quotes HTTP 200 | PASS |
| 360 /admin/quotes no overflow | PASS |
| 360 /admin/quotes noindex | PASS |
| 360 /admin/invoices HTTP 200 | PASS |
| 360 /admin/invoices no overflow | PASS |
| 360 /admin/invoices noindex | PASS |
| 360 /admin/bookings HTTP 200 | PASS |
| 360 /admin/bookings no overflow | PASS |
| 360 /admin/bookings noindex | PASS |
| 360 /admin/relocation HTTP 200 | PASS |
| 360 /admin/relocation no overflow | PASS |
| 360 /admin/relocation noindex | PASS |
| 360 /admin/owners HTTP 200 | PASS |
| 360 /admin/owners no overflow | PASS |
| 360 /admin/owners noindex | PASS |
| 360 /admin/tasks HTTP 200 | PASS |
| 360 /admin/tasks no overflow | PASS |
| 360 /admin/tasks noindex | PASS |
| 360 /admin/reports HTTP 200 | PASS |
| 360 /admin/reports no overflow | PASS |
| 360 /admin/reports noindex | PASS |
| 360 /admin/settings HTTP 200 | PASS |
| 360 /admin/settings no overflow | PASS |
| 360 /admin/settings noindex | PASS |
| 360 / HTTP 200 | PASS |
| 360 / no overflow | PASS |
| 360 /explore HTTP 200 | PASS |
| 360 /explore no overflow | PASS |
| 360 /explore/search HTTP 200 | PASS |
| 360 /explore/search no overflow | PASS |
| 360 /explore/saved HTTP 200 | PASS |
| 360 /explore/saved no overflow | PASS |
| 360 /explore/trips HTTP 200 | PASS |
| 360 /explore/trips no overflow | PASS |
| 360 /relocate HTTP 200 | PASS |
| 360 /relocate no overflow | PASS |
| 360 /companies HTTP 200 | PASS |
| 360 /companies no overflow | PASS |
| 360 /explore/corporate HTTP 200 | PASS |
| 360 /explore/corporate no overflow | PASS |
| 360 /explore/for-owners HTTP 200 | PASS |
| 360 /explore/for-owners no overflow | PASS |
| 360 /explore/booking HTTP 200 | PASS |
| 360 /explore/booking no overflow | PASS |
| 360 /login HTTP 200 | PASS |
| 360 /login no overflow | PASS |
| 360 /account HTTP 200 | PASS |
| 360 /account no overflow | PASS |
| 360 rate history | PASS |
| 360 rate calendar | PASS |
| 360 bulk revision retained old snapshot | PASS |
| 360 shared explicit | PASS |
| 360 copy quote | PASS |
| 360 share intent has no recipient | PASS |
| 360 persistence part-paid | PASS |
| 360 overpayment guard | PASS |
| 360 paid | PASS |
| 360 receipt amount | PASS |
| 360 credit number | PASS |
| 360 refund record | PASS |
| 360 void retains number | PASS |
| 360 CSV content | PASS |
| 360 invoice persists after reload | PASS |
| 360 4 nights rejected | PASS |
| 360 29 nights rejected | PASS |
| 360 pro forma number | PASS |
| 360 finance overview | PASS |
| 360 invoice drawer link | PASS |
| 360 private data not in URL | PASS |
| 390 /admin HTTP 200 | PASS |
| 390 /admin no overflow | PASS |
| 390 /admin noindex | PASS |
| 390 /admin/properties HTTP 200 | PASS |
| 390 /admin/properties no overflow | PASS |
| 390 /admin/properties noindex | PASS |
| 390 /admin/inventory HTTP 200 | PASS |
| 390 /admin/inventory no overflow | PASS |
| 390 /admin/inventory noindex | PASS |
| 390 /admin/enquiries HTTP 200 | PASS |
| 390 /admin/enquiries no overflow | PASS |
| 390 /admin/enquiries noindex | PASS |
| 390 /admin/quotes HTTP 200 | PASS |
| 390 /admin/quotes no overflow | PASS |
| 390 /admin/quotes noindex | PASS |
| 390 /admin/invoices HTTP 200 | PASS |
| 390 /admin/invoices no overflow | PASS |
| 390 /admin/invoices noindex | PASS |
| 390 /admin/bookings HTTP 200 | PASS |
| 390 /admin/bookings no overflow | PASS |
| 390 /admin/bookings noindex | PASS |
| 390 /admin/relocation HTTP 200 | PASS |
| 390 /admin/relocation no overflow | PASS |
| 390 /admin/relocation noindex | PASS |
| 390 /admin/owners HTTP 200 | PASS |
| 390 /admin/owners no overflow | PASS |
| 390 /admin/owners noindex | PASS |
| 390 /admin/tasks HTTP 200 | PASS |
| 390 /admin/tasks no overflow | PASS |
| 390 /admin/tasks noindex | PASS |
| 390 /admin/reports HTTP 200 | PASS |
| 390 /admin/reports no overflow | PASS |
| 390 /admin/reports noindex | PASS |
| 390 /admin/settings HTTP 200 | PASS |
| 390 /admin/settings no overflow | PASS |
| 390 /admin/settings noindex | PASS |
| 390 / HTTP 200 | PASS |
| 390 / no overflow | PASS |
| 390 /explore HTTP 200 | PASS |
| 390 /explore no overflow | PASS |
| 390 /explore/search HTTP 200 | PASS |
| 390 /explore/search no overflow | PASS |
| 390 /explore/saved HTTP 200 | PASS |
| 390 /explore/saved no overflow | PASS |
| 390 /explore/trips HTTP 200 | PASS |
| 390 /explore/trips no overflow | PASS |
| 390 /relocate HTTP 200 | PASS |
| 390 /relocate no overflow | PASS |
| 390 /companies HTTP 200 | PASS |
| 390 /companies no overflow | PASS |
| 390 /explore/corporate HTTP 200 | PASS |
| 390 /explore/corporate no overflow | PASS |
| 390 /explore/for-owners HTTP 200 | PASS |
| 390 /explore/for-owners no overflow | PASS |
| 390 /explore/booking HTTP 200 | PASS |
| 390 /explore/booking no overflow | PASS |
| 390 /login HTTP 200 | PASS |
| 390 /login no overflow | PASS |
| 390 /account HTTP 200 | PASS |
| 390 /account no overflow | PASS |
| 390 rate history | PASS |
| 390 rate calendar | PASS |
| 390 bulk revision retained old snapshot | PASS |
| 390 shared explicit | PASS |
| 390 copy quote | PASS |
| 390 share intent has no recipient | PASS |
| 390 persistence part-paid | PASS |
| 390 overpayment guard | PASS |
| 390 paid | PASS |
| 390 receipt amount | PASS |
| 390 credit number | PASS |
| 390 refund record | PASS |
| 390 void retains number | PASS |
| 390 CSV content | PASS |
| 390 invoice persists after reload | PASS |
| 390 4 nights rejected | PASS |
| 390 29 nights rejected | PASS |
| 390 pro forma number | PASS |
| 390 finance overview | PASS |
| 390 invoice drawer link | PASS |
| 390 private data not in URL | PASS |
| 1440 /admin HTTP 200 | PASS |
| 1440 /admin no overflow | PASS |
| 1440 /admin noindex | PASS |
| 1440 /admin/properties HTTP 200 | PASS |
| 1440 /admin/properties no overflow | PASS |
| 1440 /admin/properties noindex | PASS |
| 1440 /admin/inventory HTTP 200 | PASS |
| 1440 /admin/inventory no overflow | PASS |
| 1440 /admin/inventory noindex | PASS |
| 1440 /admin/enquiries HTTP 200 | PASS |
| 1440 /admin/enquiries no overflow | PASS |
| 1440 /admin/enquiries noindex | PASS |
| 1440 /admin/quotes HTTP 200 | PASS |
| 1440 /admin/quotes no overflow | PASS |
| 1440 /admin/quotes noindex | PASS |
| 1440 /admin/invoices HTTP 200 | PASS |
| 1440 /admin/invoices no overflow | PASS |
| 1440 /admin/invoices noindex | PASS |
| 1440 /admin/bookings HTTP 200 | PASS |
| 1440 /admin/bookings no overflow | PASS |
| 1440 /admin/bookings noindex | PASS |
| 1440 /admin/relocation HTTP 200 | PASS |
| 1440 /admin/relocation no overflow | PASS |
| 1440 /admin/relocation noindex | PASS |
| 1440 /admin/owners HTTP 200 | PASS |
| 1440 /admin/owners no overflow | PASS |
| 1440 /admin/owners noindex | PASS |
| 1440 /admin/tasks HTTP 200 | PASS |
| 1440 /admin/tasks no overflow | PASS |
| 1440 /admin/tasks noindex | PASS |
| 1440 /admin/reports HTTP 200 | PASS |
| 1440 /admin/reports no overflow | PASS |
| 1440 /admin/reports noindex | PASS |
| 1440 /admin/settings HTTP 200 | PASS |
| 1440 /admin/settings no overflow | PASS |
| 1440 /admin/settings noindex | PASS |
| 1440 / HTTP 200 | PASS |
| 1440 / no overflow | PASS |
| 1440 /explore HTTP 200 | PASS |
| 1440 /explore no overflow | PASS |
| 1440 /explore/search HTTP 200 | PASS |
| 1440 /explore/search no overflow | PASS |
| 1440 /explore/saved HTTP 200 | PASS |
| 1440 /explore/saved no overflow | PASS |
| 1440 /explore/trips HTTP 200 | PASS |
| 1440 /explore/trips no overflow | PASS |
| 1440 /relocate HTTP 200 | PASS |
| 1440 /relocate no overflow | PASS |
| 1440 /companies HTTP 200 | PASS |
| 1440 /companies no overflow | PASS |
| 1440 /explore/corporate HTTP 200 | PASS |
| 1440 /explore/corporate no overflow | PASS |
| 1440 /explore/for-owners HTTP 200 | PASS |
| 1440 /explore/for-owners no overflow | PASS |
| 1440 /explore/booking HTTP 200 | PASS |
| 1440 /explore/booking no overflow | PASS |
| 1440 /login HTTP 200 | PASS |
| 1440 /login no overflow | PASS |
| 1440 /account HTTP 200 | PASS |
| 1440 /account no overflow | PASS |
| 1440 rate history | PASS |
| 1440 rate calendar | PASS |
| 1440 bulk revision retained old snapshot | PASS |
| 1440 shared explicit | PASS |
| 1440 copy quote | PASS |
| 1440 share intent has no recipient | PASS |
| 1440 persistence part-paid | PASS |
| 1440 overpayment guard | PASS |
| 1440 paid | PASS |
| 1440 receipt amount | PASS |
| 1440 credit number | PASS |
| 1440 refund record | PASS |
| 1440 void retains number | PASS |
| 1440 CSV content | PASS |
| 1440 invoice persists after reload | PASS |
| 1440 4 nights rejected | PASS |
| 1440 29 nights rejected | PASS |
| 1440 pro forma number | PASS |
| 1440 finance overview | PASS |
| 1440 private data not in URL | PASS |
| zero page errors | PASS |
| zero non-GET requests | PASS |
| share intent intercepted | PASS |

Evidence: `/tmp/browser/finance/` screenshots, JSON results, core-state fixture, local CSV and PDFs. Temporary browser evidence is not a public app asset or repository dependency.
