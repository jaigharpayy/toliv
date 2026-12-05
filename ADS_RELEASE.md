# Ads landing release — /stay-request (editor preview only, NOT published)

> Provenance: recorded in project a089512d-1ddf-43cd-a0a2-5bea92218334. This remix's preview address is https://id-preview--7825dbaa-7cf6-4180-8b00-ff2babec6df3.lovable.app ; replace the host below when re-testing here.

Preview: https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/stay-request
Example ad link: …/stay-request?utm_source=meta&utm_medium=paid_social&utm_campaign=launch
No-fit CTA: …/explore/search?q=Bellandur&from=2027-01-05&to=2027-01-04 → "Tell us your requirements" → /stay-request?area=Bellandur

The published site (https://bengaluru-stay-scout.lovable.app) was not updated. No publish action was taken.

## What shipped
- `/stay-request`: minimal header (logo, How it works, Privacy), outside the Explore shell. No property names, cards, photos, prices, availability, testimonials or inventory grid.
- Compact form at top: area/landmark incl. "Other / not sure", arrival or "My dates are flexible", 5–28 nights (presets 5/7/14/21/28, 1 month = 28, checkout derived), guests, purpose (12 personas + 10 extra purposes + Something else), stay category (women-only / men-only / co-living / open) separate from accommodation type (Private room … Serviced apartment), daily budget band or flexible/custom with basis selector. Optional details collapsed (segment, rooms/beds, total budget, essentials, arrival time, landmark, notes with sensitive-data warning).
- "Send on WhatsApp" opens `https://wa.me/918307396042?text=` + encodeURIComponent(message) only on click, only when valid; otherwise focuses the first error. "Copy my request instead" alternative. No thank-you or "lead captured" claim.
- Local-only funnel markers in sessionStorage (`form_start`, `form_valid`, `whatsapp_click`). Nothing is sent to any server/CRM.
- UTM whitelist: utm_source/medium/campaign only, safe characters, max 60. Page URL never receives form data.
- Shared budget model `src/features/explore/budget.ts`: bands lower-inclusive/upper-exclusive, final band "Above ₹1,200" open-ended; custom ₹100–₹50,000 whole; basis per room/bed vs whole group; estimate = daily × nights (per-unit × explicit units only, otherwise labelled per room/bed). Preference only, never a quote or filter.
- Integration: search URL fields `band/basis/daily/accommodation/segment` (legacy `budget` total unchanged), filter drawer, stay detail request panel, saved trips, local profile (optional daily band), shared WhatsApp builder lines (Daily budget, Segment, Stay category, Room preference — omitted when blank), admin enquiry capture/parser (defaults keep v2 records valid), quick-quote shows preference as "not a rate".

## Commands and results (2026-12-05)
- `npx vitest run --maxWorkers=2` → 9 files, **315 passed, 0 failed** (new `src/test/stay-request.test.ts`).
- `npx tsc --noEmit -p .` → no errors. Platform build log → `build OK`.
- Playwright (system Chromium) at 360/390/1440 on `/stay-request`: no horizontal or in-form overflow; no property names in page text; form top at 343px/317px/119px (above fold); empty send blocked with 5 alerts and focus on Area; valid send opened intercepted wa.me (1 request, fulfilled 204 — no message sent); payload contained UTM source/medium, dropped `gclid`; sticky "Find my stay" ≥48px and scrolls to form; 0 page errors; all 3 markers recorded locally.
- Route smoke (curl): 18 customer/admin routes 200 (search/stay/booking 307 = existing search normalisation).

## Known gaps
- Funnel markers are not analytics; real ad attribution needs a consented analytics setup.
- WhatsApp delivery cannot be verified; the user must press send.
- Admin remains local training only; production blockers in ADMIN_RELEASE.md unchanged.

## Follow-up: amenities and low-deposit positioning (2026-12-05)
- Route: https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/stay-request (editor preview only; published site untouched, nothing deployed).
- Above-fold trust strip: Low-deposit options · Furnished stays · 5–28 nights · Personalised assistance.
- “Move in with less. Live with more.” section: low deposit is available at selected properties only, depends on property and dates, any amount is stated in the written quote, refundable terms confirmed separately; no amount, no universal low/zero-deposit guarantee.
- Amenities grid (shared `src/features/explore/amenities.ts`), 4 groups / 19 items with icons and benefit copy. Provenance: only “Meal options” and “Housekeeping” trace to official Gharpayy card phrases (“Meals Too”, “Always Clean”) and are labelled “Listed on some Gharpayy property cards — confirm per property”; every other item is “Available at selected properties — tell us what you need”. Preferences only; no verified property fact is changed.
- Selection: tap cycles none → Must have → Nice to have → none (aria-pressed + spoken priority). Form adds “I’d prefer low-deposit options” and an amenity summary; optional details add max refundable deposit (whole ₹, ≤ ₹5,00,000), meals, kitchen, laundry.
- WhatsApp lines (omitted when blank): Must-have amenities, Nice-to-have amenities, Deposit preference, Meals, Kitchen, Laundry.
- Reuse: admin enquiry capture/parser stores these as preference text fields (`amenityMust`, `amenityNice`, `depositPreference`, `homePreferences`, defaults keep existing records valid). Listing detail, search and relocation forms were not changed in this pass — their verified property facts remain untouched; adding amenity preferences there is open.

### Results
- `npx vitest run --maxWorkers=2` → 10 files, **325 passed, 0 failed** (new `src/test/stay-request-amenities.test.ts`, 10 tests: groups, provenance, cycling, deposit validation/text, encoded payload, blank omission, admin parsing).
- Playwright (Nix Chromium) at 360/390/1440: trust strip bottom at 455/429/431px (above fold); Wi-Fi → Must have, Lift → Nice to have; “Ask for low-deposit options” ticks the form box and scrolls; valid send opened one intercepted wa.me request (fulfilled 204, no message sent) containing the amenity, deposit and meal lines; horizontal overflow 0; page errors 0.
