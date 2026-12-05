# Final release pass
- [x] Update superseded eight-night tests/rules to 5–28 integer nights; relocation defaults to 14
- [x] Preserve original homepage composition and brand styles; replace illustrative image with a matched official photograph
- [x] Preserve existing listing title/gallery/columns/panel/mobile action/related/dialog composition
- [ ] Verify exact reference project visual match — blocked: project not accessible in this workspace and reference preview requires login
- [x] Implement source-backed property details and direct WhatsApp handoffs, without booking/payment/authentication steps
- [x] Verify every registered route, all real IDs/locality IDs, twelve personas, request controls, saved plans and optional local profiles
- [x] Capture 360/390/1440 screenshots, verify zero overflow and live photo loading, and intercept all external handoffs
- [x] Run full suite: 122 tests pass; automatic build reports build OK
- [x] Record RELEASE_QA.md and commit; do not publish

The previous eight-night/relocation-minimum notes are superseded by the final user brief. No manual build/typecheck command was run because the project harness performs those checks automatically; standalone command verification remains unclaimed.

# Local-only Admin / Operations Console
- [x] Build isolated admin state and /admin shell without customer regression
- [x] Complete properties → inventory → enquiries → quotes → bookings → check-in operations
- [x] Add overview, relocation, owners, tasks, reports and settings
- [x] Verify rules, persistence, CSV, all admin routes/controls and 360/390/1440 layouts; run customer regressions
- [x] Document ADMIN_RELEASE.md and production security blockers; commit without publishing

# Local-only finance extension
- [x] Extend inventory pricing with approved effective-date rules, packages, bulk preview and immutable history
- [x] Connect versioned quotations, explicit reservations, invoices, collections and deposit ledger
- [x] Add finance overview, safe CSV, A4 documents and v1 migration
- [x] Verify finance rules, connected controls, persistence, customer regressions and 360/390/1440 layouts
- [x] Document ADMIN_RELEASE.md / FINANCE_RELEASE.md, commit; no publication

# Ads acquisition landing
- [x] /stay-request landing with qualification form and direct WhatsApp handoff
- [x] Shared structured daily budget across customer flows and admin capture
- [x] Tests, 360/390/1440 checks, ADS_RELEASE.md; no publish

# Remix follow-up
- [x] Verify the remixed copy: 344 tests pass, photos load, no overflow or page errors on home, a real stay page, /stay-request, /stay-here/guild and /admin
- [x] Repoint canonical listing links to this copy's preview origin and add a drift test; note the previous project's addresses in the release docs
- [ ] Decide the remix's purpose — real persistence and staff auth, campaign testing on its own address, a new feature, or a cleanup pass
