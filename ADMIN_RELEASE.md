# Admin Operations Console Release

Date: 2026-12-05 UTC. Same unpublished project a089512d-1ddf-43cd-a0a2-5bea92218334.

> Provenance: this remix is a separate copy whose preview address is https://id-preview--7825dbaa-7cf6-4180-8b00-ff2babec6df3.lovable.app . The production security blockers below still apply here.

## Status: local training only — NOT production ready

**Publication is blocked.** /admin is an unauthenticated local training UI, not a security boundary. No real operational records, real customer PII, secrets, backend writes, external message sends, payment processing or customer confirmations were added. The role matrix is explicitly configuration preview only. No publish action was invoked.

The customer P0 implementation and WhatsApp-first flows remain intact; its previously documented exact-reference visual verification blocker remains unchanged (reference project inaccessible, preview requires login).

## Implemented routes

| Route | Purpose | Verified widths |
|---|---|---|
| /admin | Operations overview | 360 / 390 / 1440, HTTP 200, no horizontal overflow |
| /admin/properties | Property catalogue | 360 / 390 / 1440, HTTP 200, no horizontal overflow |
| /admin/inventory | Room and bed inventory | 360 / 390 / 1440, HTTP 200, no horizontal overflow |
| /admin/enquiries | Enquiry operations | 360 / 390 / 1440, HTTP 200, no horizontal overflow |
| /admin/quotes | Quote operations | 360 / 390 / 1440, HTTP 200, no horizontal overflow |
| /admin/bookings | Reservation operations | 360 / 390 / 1440, HTTP 200, no horizontal overflow |
| /admin/relocation | Relocation cohorts | 360 / 390 / 1440, HTTP 200, no horizontal overflow |
| /admin/owners | Owner onboarding | 360 / 390 / 1440, HTTP 200, no horizontal overflow |
| /admin/tasks | Operations tasks | 360 / 390 / 1440, HTTP 200, no horizontal overflow |
| /admin/reports | Training reports | 360 / 390 / 1440, HTTP 200, no horizontal overflow |
| /admin/settings | Operations configuration | 360 / 390 / 1440, HTTP 200, no horizontal overflow |

Exact preview URLs use `https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app` plus each route above. Each content route has its own title/description/social metadata and noindex/nofollow. These tags are not access controls.

## Data model and boundaries

- Isolated browser key: `xplore-admin-training-v1`, schema version 1, validated on load with Zod. No customer provider mounted on /admin; customer keys and catalogue are never mutated by admin actions.
- Normalized properties (field-level provenance, own local images, room types, policy, PG tier), units (room/bed, capacity), daily inventory cells, enquiries, approved date rates, immutable quote versions, reservations, tasks, owner checklists, employer cohorts, configuration and audit events.
- UUID stable IDs and linked foreign identifiers. Checkout exclusive. Every room-day without an explicit confirmed quantity is unknown; blackouts and holds are checked date-by-date.
- All actions go through the pure validated local model, with change audit, ten-step undo and workspace reset. Audit is browser-editable/resettable; no tamper-proof or authenticated actor claim.
- Training fixture loading is an explicit click into an empty workspace. It creates synthetic Training House A / guest A / room 01, 60 days of synthetic coverage and an INR 1,000 training rate. These are never real property facts or actual pricing.
- Property photo uploads remain local data URLs, PNG/JPEG/WebP only, maximum 2 MB per file; alt text and source required on save. Duplication removes photos and customer catalogue ID to avoid image borrowing.
- Context and filter values stay in React state, not URLs. Canonical links strip queries/fragments/URL credentials. Enquiry/owner/cohort/task text guards reject obvious email and phone strings, but are not comprehensive PII detection.

## Functional modules

- Overview: date/zone/property/search filters, current-stage pipeline and explicit denominators, inventory coverage, arrivals/departures, overdue tasks, missing-data exceptions and source conversion from local records. Empty conversion is Unknown, counts zero.
- Properties: create/edit/duplicate/archive with confirmation and undo; source/date/note per field; own-photo gallery; data completeness and review queue; local draft/review/publish state and isolated customer-style preview.
- Inventory: room/bed CRUD and 14-day scrollable calendar, individual cell or range updates, quantities, confirmed/unknown/blocked states, blackout reasons and protected reservations.
- Enquiries: synthetic manual capture or structured text parsing, editable nonempty fields, deduplication, consent and assignment, table/kanban views, status gates. No automatic WhatsApp ingestion.
- Quotes: approved date-specific rate ledger, rent × nights × quantity, deposit, maintenance, fees, discounts, expiry and required written cancellation/extension terms; explicit approval, immutable versions and copy-only training reply. Optional wa.me reply intentionally omitted to honor no external sends.
- Bookings: explicit confirmation only after approved valid quote, full calendar recheck; check-in within reservation dates, checked-out predecessor gate, cancel reason and extension availability/5–28-night checks.
- Relocation: 14-night initial cohort duration, 5–28 editable nights, funding/allowance, synthetic employer/member counts and linked-quote local approval gate.
- Owners: synthetic contact aliases and agreement/identity/photos/terms readiness gate.
- Tasks: assignment, due date, priority, enquiry linkage, reasons, complete/archive.
- Reports: date/zone/property/channel filters, stage/source denominators, cohort table and actual local CSV download with formula-cell neutralization.
- Settings: synthetic team/zone/business-hours/routing configuration, non-enforced roles matrix and local audit timeline.

## Tests and actual commands

```text
bunx vitest run --maxWorkers=2 > /tmp/admin-baseline-tests.log 2>&1
python3 /tmp/browser/admin/check_core.py
bunx vitest run --maxWorkers=2 > /tmp/admin-full-tests.log 2>&1
bunx vitest run --maxWorkers=2 > /tmp/admin-full-tests-2.log 2>&1
bunx vitest run --maxWorkers=2 > /tmp/admin-full-tests-3.log 2>&1
python3 /tmp/browser/admin/overflow.py
python3 /tmp/browser/admin/release_checks.py > /tmp/browser/admin/release-checks.log 2>&1
git diff --check
tail -25 /tmp/observability/build-errors.log
```

- Latest full suite before final documentation: **185 / 185 tests pass**, seven files (48 admin model tests, four admin provider tests, 58 routing cases, plus all 111 other customer rule/profile/persona tests).
- Automatic build/typecheck harness latest observed: **build OK 2026-12-05T10:14:14Z**. Manual standalone production build/typecheck was not run because project instructions prohibit manual Lovable builds/typechecks; no separate command success is claimed.
- Browser: **33 admin route/viewport checks**, **246 checks passed**, zero page errors, zero non-GET requests. Widths 360×844, 390×844, 1440×1000.
- Verified UI workflow: property create/edit/photo upload/provenance/review/local publish/preview/duplicate/archive/undo/reload → room create/blackout/unknown → enquiry parse/dedup/consent/qualification → unknown-inventory rejection → confirmed inventory → itemized quote and new version → copy-only reply → explicit local approval → explicit reservation → check-in → 29-night extension rejection → valid extension → reserved-inventory protection/overlap rejection → check-out.
- Secondary controls: task completion, owner readiness rejection then complete checklist, 14-night cohort create, role configuration persistence, audit timeline, actual downloaded CSV contents, zone filters, reset preserving customer saved selections.
- Customer browser regressions at all three widths: homepage original composition, real listing photo load and direct WhatsApp URL, search/saved/trips/login/account overflow checks. No WhatsApp button was followed externally; wa.me requests blocked in browser.

## Failures found and corrected

- Intermediate route typing errors occurred while new feature files preceded route registration; resolved when all matching route files were created and tree regenerated automatically (no manual route-tree edit).
- Initial quote test accidentally built two independent randomized fixture IDs; corrected to reuse its qualified workspace.
- Broad initial PII guard falsely matched UUID numeric segments; narrowed to relevant user-entered text fields and reran tests successfully.
- 360px overview grid sections inherited wide table minimum width; fixed with min-width:0 on grid sections, restoring local table scroll.
- Browser harness selectors initially used exact labels whose accessible names included dropdown option/helper text; corrected test selectors. Qualification test initially omitted consent; recorded synthetic consent before qualification. Strict customer link selector distinguished source link from WhatsApp CTA. Reset assertion now waits for render completion.
- No final browser runtime errors, overflowing admin routes or model test failures.

## Known gaps and production release blockers

1. **Staff authentication and RBAC are not implemented or verified.** Before production, implement server-verified staff identity/session, authorization on every read/mutation/export, no client-only guards, deny default access and test direct HTTP calls for unauthenticated, nonstaff, revoked staff and each role.
2. **Admin deployment isolation / deny public access.** Serve real operations under a separately protected admin deployment or deny /admin publicly at the hosting/server layer. No real data may enter this preview. noindex is not protection.
3. **Real persistence/concurrency are absent.** Production booking writes require transactional room-date capacity enforcement and conflict tests under simultaneous staff actions; browser state only protects one local workspace.
4. **Audit and retention need verified implementation.** Use authenticated actor IDs, immutable durable event records for mutations/exports/role changes, explicit approved retention periods, deletion/anonymization workflows and access-restricted backups. No retention duration has been invented.
5. **Data access controls and privacy:** enforce least privilege, staff scope/access policies, synthetic-to-real data separation, redaction, export restrictions and verified audit coverage. Text-pattern guards do not guarantee PII absence; localStorage is not secure storage.
6. **Messaging and real integrations intentionally absent.** No WhatsApp ingestion or outbound sending, no real approvals, no employer integrations, no payment or customer booking confirmation. Copy-only quote text is training-labelled.
7. **Operational simplifications:** calendar presents a 14-day viewport (date ranges up to 366 for coverage); reports show current-stage shares, not a historical event funnel; cohorts link a quote but do not generate individual employee bookings; extension validates inventory and recorded terms but does not automatically generate a priced amendment; due dates have day-level granularity; gallery upload skips unsupported/oversize files; archive review is richer for properties than secondary entities.
8. **Photo provenance and publication preview** remain local-only records. No public catalogue sync, actual owner verification or guarantee of operational truth.

## Browser check manifest

| Check | Result | Evidence |
|---|---|---|
| 360 initial empty metrics | PASS |  |
| 360 isolated shell | PASS |  |
| 360 mobile drawer links | PASS |  |
| 360 /admin loads | PASS |  |
| 360 /admin no overflow | PASS |  |
| 360 /admin noindex | PASS |  |
| 360 /admin/properties loads | PASS |  |
| 360 /admin/properties no overflow | PASS |  |
| 360 /admin/properties noindex | PASS |  |
| 360 /admin/inventory loads | PASS |  |
| 360 /admin/inventory no overflow | PASS |  |
| 360 /admin/inventory noindex | PASS |  |
| 360 /admin/enquiries loads | PASS |  |
| 360 /admin/enquiries no overflow | PASS |  |
| 360 /admin/enquiries noindex | PASS |  |
| 360 /admin/quotes loads | PASS |  |
| 360 /admin/quotes no overflow | PASS |  |
| 360 /admin/quotes noindex | PASS |  |
| 360 /admin/bookings loads | PASS |  |
| 360 /admin/bookings no overflow | PASS |  |
| 360 /admin/bookings noindex | PASS |  |
| 360 /admin/relocation loads | PASS |  |
| 360 /admin/relocation no overflow | PASS |  |
| 360 /admin/relocation noindex | PASS |  |
| 360 /admin/owners loads | PASS |  |
| 360 /admin/owners no overflow | PASS |  |
| 360 /admin/owners noindex | PASS |  |
| 360 /admin/tasks loads | PASS |  |
| 360 /admin/tasks no overflow | PASS |  |
| 360 /admin/tasks noindex | PASS |  |
| 360 /admin/reports loads | PASS |  |
| 360 /admin/reports no overflow | PASS |  |
| 360 /admin/reports noindex | PASS |  |
| 360 /admin/settings loads | PASS |  |
| 360 /admin/settings no overflow | PASS |  |
| 360 /admin/settings noindex | PASS |  |
| 360 property CRUD create | PASS |  |
| 360 review queue | PASS |  |
| 360 local publication | PASS |  |
| 360 own gallery loaded | PASS |  |
| 360 duplicate property | PASS |  |
| 360 archive property | PASS |  |
| 360 undo archive | PASS |  |
| 360 property persistence | PASS |  |
| 360 unit created | PASS |  |
| 360 blackout set | PASS |  |
| 360 enquiry qualified | PASS |  |
| 360 enquiry dedup error | PASS |  |
| 360 kanban stages | PASS |  |
| 360 unknown inventory gate | PASS |  |
| 360 quote maths displayed | PASS |  |
| 360 quote versions retained | PASS |  |
| 360 reply copied not sent | PASS |  |
| 360 local quote approved | PASS |  |
| 360 explicit booking confirmed | PASS |  |
| 360 check-in changes stage | PASS |  |
| 360 29-night extension blocked | PASS |  |
| 360 extension saved | PASS |  |
| 360 reserved inventory protected | PASS |  |
| 360 overlapping quote blocked | PASS |  |
| 360 check-out stage | PASS |  |
| 360 task completion | PASS |  |
| 360 owner readiness gate | PASS |  |
| 360 owner ready | PASS |  |
| 360 relocation default 14 | PASS |  |
| 360 cohort saved | PASS |  |
| 360 role config persists | PASS |  |
| 360 local audit timeline | PASS |  |
| 360 CSV actual records | PASS |  |
| 360 report zone zero | PASS |  |
| 360 customer original homepage | PASS |  |
| 360 customer WhatsApp remains direct | PASS |  |
| 360 customer source gallery | PASS |  |
| 360 customer /explore/search no overflow | PASS |  |
| 360 customer /explore/saved no overflow | PASS |  |
| 360 customer /explore/trips no overflow | PASS |  |
| 360 customer /login no overflow | PASS |  |
| 360 customer /account no overflow | PASS |  |
| 360 reset admin records | PASS |  |
| 360 reset preserves customer saved | PASS |  |
| 360 no personal data in URL | PASS |  |
| 360 no admin external messaging links | PASS |  |
| 390 initial empty metrics | PASS |  |
| 390 isolated shell | PASS |  |
| 390 mobile drawer links | PASS |  |
| 390 /admin loads | PASS |  |
| 390 /admin no overflow | PASS |  |
| 390 /admin noindex | PASS |  |
| 390 /admin/properties loads | PASS |  |
| 390 /admin/properties no overflow | PASS |  |
| 390 /admin/properties noindex | PASS |  |
| 390 /admin/inventory loads | PASS |  |
| 390 /admin/inventory no overflow | PASS |  |
| 390 /admin/inventory noindex | PASS |  |
| 390 /admin/enquiries loads | PASS |  |
| 390 /admin/enquiries no overflow | PASS |  |
| 390 /admin/enquiries noindex | PASS |  |
| 390 /admin/quotes loads | PASS |  |
| 390 /admin/quotes no overflow | PASS |  |
| 390 /admin/quotes noindex | PASS |  |
| 390 /admin/bookings loads | PASS |  |
| 390 /admin/bookings no overflow | PASS |  |
| 390 /admin/bookings noindex | PASS |  |
| 390 /admin/relocation loads | PASS |  |
| 390 /admin/relocation no overflow | PASS |  |
| 390 /admin/relocation noindex | PASS |  |
| 390 /admin/owners loads | PASS |  |
| 390 /admin/owners no overflow | PASS |  |
| 390 /admin/owners noindex | PASS |  |
| 390 /admin/tasks loads | PASS |  |
| 390 /admin/tasks no overflow | PASS |  |
| 390 /admin/tasks noindex | PASS |  |
| 390 /admin/reports loads | PASS |  |
| 390 /admin/reports no overflow | PASS |  |
| 390 /admin/reports noindex | PASS |  |
| 390 /admin/settings loads | PASS |  |
| 390 /admin/settings no overflow | PASS |  |
| 390 /admin/settings noindex | PASS |  |
| 390 property CRUD create | PASS |  |
| 390 review queue | PASS |  |
| 390 local publication | PASS |  |
| 390 own gallery loaded | PASS |  |
| 390 duplicate property | PASS |  |
| 390 archive property | PASS |  |
| 390 undo archive | PASS |  |
| 390 property persistence | PASS |  |
| 390 unit created | PASS |  |
| 390 blackout set | PASS |  |
| 390 enquiry qualified | PASS |  |
| 390 enquiry dedup error | PASS |  |
| 390 kanban stages | PASS |  |
| 390 unknown inventory gate | PASS |  |
| 390 quote maths displayed | PASS |  |
| 390 quote versions retained | PASS |  |
| 390 reply copied not sent | PASS |  |
| 390 local quote approved | PASS |  |
| 390 explicit booking confirmed | PASS |  |
| 390 check-in changes stage | PASS |  |
| 390 29-night extension blocked | PASS |  |
| 390 extension saved | PASS |  |
| 390 reserved inventory protected | PASS |  |
| 390 overlapping quote blocked | PASS |  |
| 390 check-out stage | PASS |  |
| 390 task completion | PASS |  |
| 390 owner readiness gate | PASS |  |
| 390 owner ready | PASS |  |
| 390 relocation default 14 | PASS |  |
| 390 cohort saved | PASS |  |
| 390 role config persists | PASS |  |
| 390 local audit timeline | PASS |  |
| 390 CSV actual records | PASS |  |
| 390 report zone zero | PASS |  |
| 390 customer original homepage | PASS |  |
| 390 customer WhatsApp remains direct | PASS |  |
| 390 customer source gallery | PASS |  |
| 390 customer /explore/search no overflow | PASS |  |
| 390 customer /explore/saved no overflow | PASS |  |
| 390 customer /explore/trips no overflow | PASS |  |
| 390 customer /login no overflow | PASS |  |
| 390 customer /account no overflow | PASS |  |
| 390 reset admin records | PASS |  |
| 390 reset preserves customer saved | PASS |  |
| 390 no personal data in URL | PASS |  |
| 390 no admin external messaging links | PASS |  |
| 1440 initial empty metrics | PASS |  |
| 1440 isolated shell | PASS |  |
| 1440 mini navigation remains | PASS |  |
| 1440 /admin loads | PASS |  |
| 1440 /admin no overflow | PASS |  |
| 1440 /admin noindex | PASS |  |
| 1440 /admin/properties loads | PASS |  |
| 1440 /admin/properties no overflow | PASS |  |
| 1440 /admin/properties noindex | PASS |  |
| 1440 /admin/inventory loads | PASS |  |
| 1440 /admin/inventory no overflow | PASS |  |
| 1440 /admin/inventory noindex | PASS |  |
| 1440 /admin/enquiries loads | PASS |  |
| 1440 /admin/enquiries no overflow | PASS |  |
| 1440 /admin/enquiries noindex | PASS |  |
| 1440 /admin/quotes loads | PASS |  |
| 1440 /admin/quotes no overflow | PASS |  |
| 1440 /admin/quotes noindex | PASS |  |
| 1440 /admin/bookings loads | PASS |  |
| 1440 /admin/bookings no overflow | PASS |  |
| 1440 /admin/bookings noindex | PASS |  |
| 1440 /admin/relocation loads | PASS |  |
| 1440 /admin/relocation no overflow | PASS |  |
| 1440 /admin/relocation noindex | PASS |  |
| 1440 /admin/owners loads | PASS |  |
| 1440 /admin/owners no overflow | PASS |  |
| 1440 /admin/owners noindex | PASS |  |
| 1440 /admin/tasks loads | PASS |  |
| 1440 /admin/tasks no overflow | PASS |  |
| 1440 /admin/tasks noindex | PASS |  |
| 1440 /admin/reports loads | PASS |  |
| 1440 /admin/reports no overflow | PASS |  |
| 1440 /admin/reports noindex | PASS |  |
| 1440 /admin/settings loads | PASS |  |
| 1440 /admin/settings no overflow | PASS |  |
| 1440 /admin/settings noindex | PASS |  |
| 1440 property CRUD create | PASS |  |
| 1440 review queue | PASS |  |
| 1440 local publication | PASS |  |
| 1440 own gallery loaded | PASS |  |
| 1440 duplicate property | PASS |  |
| 1440 archive property | PASS |  |
| 1440 undo archive | PASS |  |
| 1440 property persistence | PASS |  |
| 1440 unit created | PASS |  |
| 1440 blackout set | PASS |  |
| 1440 enquiry qualified | PASS |  |
| 1440 enquiry dedup error | PASS |  |
| 1440 kanban stages | PASS |  |
| 1440 unknown inventory gate | PASS |  |
| 1440 quote maths displayed | PASS |  |
| 1440 quote versions retained | PASS |  |
| 1440 reply copied not sent | PASS |  |
| 1440 local quote approved | PASS |  |
| 1440 explicit booking confirmed | PASS |  |
| 1440 check-in changes stage | PASS |  |
| 1440 29-night extension blocked | PASS |  |
| 1440 extension saved | PASS |  |
| 1440 reserved inventory protected | PASS |  |
| 1440 overlapping quote blocked | PASS |  |
| 1440 check-out stage | PASS |  |
| 1440 task completion | PASS |  |
| 1440 owner readiness gate | PASS |  |
| 1440 owner ready | PASS |  |
| 1440 relocation default 14 | PASS |  |
| 1440 cohort saved | PASS |  |
| 1440 role config persists | PASS |  |
| 1440 local audit timeline | PASS |  |
| 1440 CSV actual records | PASS |  |
| 1440 report zone zero | PASS |  |
| 1440 customer original homepage | PASS |  |
| 1440 customer WhatsApp remains direct | PASS |  |
| 1440 customer source gallery | PASS |  |
| 1440 customer /explore/search no overflow | PASS |  |
| 1440 customer /explore/saved no overflow | PASS |  |
| 1440 customer /explore/trips no overflow | PASS |  |
| 1440 customer /login no overflow | PASS |  |
| 1440 customer /account no overflow | PASS |  |
| 1440 reset admin records | PASS |  |
| 1440 reset preserves customer saved | PASS |  |
| 1440 no personal data in URL | PASS |  |
| 1440 no admin external messaging links | PASS |  |

## Evidence locations and commit

Verification scripts, downloaded local CSVs and screenshots are under `/tmp/browser/admin/` (temporary sandbox evidence, not public app assets). Inspected overview 360/1440, quote dialog 390/1440, checked-in booking 1440 and earlier core screenshots. Captured all eleven admin routes at all requested widths, plus gallery preview, drawer, kanban and customer homepage.

This report is committed with the local-only operations console. Commit message: **Add isolated xplore operations training console and release checks**. No publication action was taken.

## Finance extension — 2026-12-05

The existing console was extended, not rebuilt. `/admin/invoices` adds local pro formas, invoice drafts from explicit reservations, immutable issue numbers, collections, partial payments, receipts, deposit returns, credit notes and void reasons. Inventory now includes effective-date pricing, packages, bulk preview/replacement confirmation and history. Quotes support inventory quick capture, integer-paise charge snapshots, manual line tax, IST expiry, token/balance, explicit shared status and A4 print/save PDF. Dashboard and settings include finance records.

The operations storage envelope remains version 1 for compatibility; its finance sub-schema is version 2. Missing finance records migrate legacy date rates without rewriting old quotations/bookings. Legacy quotes remain usable in their original booking flow; create a finance version for documents. Issue/payment/credit/void clear undo history.

Current extension verification: **260 tests passed / 0 failed**, **245 browser checks passed / 0 failed** at 360/390/1440; final full suite includes customer regression tests. The initial circular schema initialization and A4 translate clipping were corrected and rechecked. Browser share intents were intercepted (3), no external message sent, no non-GET network writes, no page errors. Full exact URLs, data model, command history, evidence and limitations are in `FINANCE_RELEASE.md`. Prior release counts above are historical, not the current suite.

Production publication remains blocked: no staff authentication/RBAC, protected deployment, durable concurrency, tamper-proof audit, retention, real payment reconciliation or legally verified tax invoice generation. Generic training WhatsApp share intents do not use the customer routing number or mark quotes shared.
