# Stay Here campaign variants — QA (2026-12-05)

Editor preview only. Nothing was published, the live site is unchanged, and no WhatsApp message was sent: every wa.me request was intercepted in tests.

> Provenance: recorded in project a089512d-1ddf-43cd-a0a2-5bea92218334. This remix's preview address is https://id-preview--7825dbaa-7cf6-4180-8b00-ff2babec6df3.lovable.app .

## Routes (preview origin https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app)
| Path | Composition |
| --- | --- |
| /stay-here | Comparison hub (noindex). Links to the original and the four variants; no admin links |
| /stay-here/quick | Compact form above the fold (area, check-in/flexible, guests, nights, daily budget) with a sticky WhatsApp button |
| /stay-here/concierge | 8 step cards (area, dates, guests, purpose, stay, budget, extras, review) with Back/Skip/Next |
| /stay-here/lifestyle | Editorial hero, prominent form, low-deposit copy, amenity benefits, persona chips, chat |
| /stay-here/guild | 8 purpose cards + 10 stay/deposit buttons. Each one has "Write my message" (an editable template, or a "Fill details here" form tab) and "Chat now" |
| /stay-request | Original page, unchanged |

Every variant has a sticky header button, "Skip & chat on WhatsApp", which sends a short greeting with the variant label and allowed UTM values only. No fields are required.

## Shared logic (no duplication)
- `requirement.ts`: `buildRequirementUrl(r, purpose, utm, variant)` adds a channel line, `xplore stay-here · <variant>`. The original keeps `xplore stay-request page`. `optionalRequirementErrors` reuses `requirementErrors`, but blank optional answers are allowed. Filled values are still validated: 5–28 whole nights, no past dates, custom budget and deposit limits.
- `variants.ts`: variant metadata, intents (mapped to existing purpose slugs or stay presets), the chat greeting and the editable template.
- Templates mark unknown answers as `[bracketed placeholders]` and say so ("Fill in the [brackets] or delete any line"). They are never presented as validated answers. The edited text is URL-encoded once (`encodeURIComponent`, capped at 3,000 characters).
- Budget bands and their basis, amenities and deposit preferences come from the existing `budget.ts`, `amenities.ts` and `BudgetFields`.

## Guild reference
https://guild.gharpayy.com/ was accessible (fetched 2026-12-05). Pattern taken: large tappable cards that each open WhatsApp with a contextual message, and a "real human on WhatsApp" tone. Not copied: its claims (100+ locations, hours, referral payouts, tours), its phone number 916362007224, and its content. This is not an exact visual match. All links go to 918307396042.

## Results
- `npx vitest run --maxWorkers=2`: 11 files, **336 passed, 0 failed**. New `src/test/stay-here-variants.test.ts` (11 tests): 4 distinct variants and titles; skip chat for each variant has no fields and keeps the UTM allow-list; every intent maps to a known purpose or preset; templates have placeholders; presets fill only their own line; encoded once; 4, 29 and 7.5 nights rejected, 5 and 28 accepted; past date and empty custom budget rejected; blank lines omitted; 28 nights = "1 month"; group budget basis; original channel unchanged.
- Platform build log: `build OK` (one typecheck error was fixed along the way).
- Playwright (Nix Chromium) at 360×780, 390×844 and 1440×900, for all 6 paths: horizontal overflow 0, page errors 0. In each viewport, 44 intercepted wa.me requests, all to `https://wa.me/918307396042`:
  - Skip & chat on each of the 4 variants; `gclid` was dropped, `utm_source` kept.
  - Quick: 4 and 29 nights blocked with an alert; "1 month" sends 28 nights; blank area omitted.
  - Concierge: Back works; skipping 7 steps still sends with the chosen area.
  - Lifestyle: a persona chip sets the purpose.
  - Guild: all 18 "Write my message" composers open (an edited placeholder came through as "Area / landmark: Whitefield"), all 18 "Chat now" links work, and the structured tab carries the purpose.
- Fix found in the browser: the variants first rendered inside the Explore navigation. They are now excluded like /stay-request.

## Remaining issues
- The local funnel marker records only `whatsapp_click` on variants; this is not analytics, and there is no attribution or CRM.
- Concierge disables Skip/Next while a step holds an invalid value; the user has to correct or clear it.
- Lifestyle has no photography (by design: no property-implying images).
- WhatsApp delivery cannot be verified.
