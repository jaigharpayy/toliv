# Final Release QA

Date: 2026-12-05 UTC. Project: a089512d-1ddf-43cd-a0a2-5bea92218334. Not published.

> Provenance: the addresses below were recorded in project a089512d-1ddf-43cd-a0a2-5bea92218334. This remix is a separate copy whose preview address is https://id-preview--7825dbaa-7cf6-4180-8b00-ff2babec6df3.lovable.app ; shared listing links now use it.

## Verified result

- Full unit suite: **122/122 pass**, five test files.
- Browser: **153 route/viewport checks**, **1128 control/handoff checks**, **zero final failures**, **zero page errors**, **zero horizontal overflow**.
- 360×844, 390×844, 1440×1000 viewports; 51 URL cases per viewport.
- All 12 genuine properties, 11 locality records, all twelve persona slugs and all registered static routes exercised.
- 36 matched property photographs load with nonempty alt text. No photos borrowed for locality records.
- Every visible WhatsApp anchor on each route clicked under a document interceptor; external wa.me requests additionally blocked at the browser network layer. **No WhatsApp navigation or message delivery occurred.**
- Current automatic build signal: build OK (2026-12-05T09:47:34Z; rechecked before final commit).

## Limitations / not claimed

- Exact visual reference fd636a11-c9c8-40e7-8d3b-26d74851bcc4 could not be inspected: cross-project checkout returned no accessible match; its exact preview URL returned the Lovable login page. Existing original composition and brand styles were retained instead. This remains the release blocker for exact reference parity.
- Manual standalone typecheck and production build commands were not run: project instructions prohibit manual Lovable builds/typechecks. Automatic build OK is the verified signal, not evidence of a separately run `bun run build` or `oj typecheck`.
- Original homepage layout, typography, colors, sections and controls preserved; its explicitly illustrative photograph was replaced with the existing official Bellavent Coed photo to satisfy source-only imagery.
- No exact xplore quote, date availability, offered-room guarantee, property address, amenity specification, deposit amount or cancellation policy is asserted.
- Actual external WhatsApp delivery cannot be verified and was never tested.
- Canonical property links use the current HTTPS project preview origin until a published primary domain exists; no query, fragment, credentials or local-profile data is included.
- Screenshots were inspected for home, decision page, mobile fields, company page and gallery composition; all route screenshots were captured and DOM overflow checked. Pixel-perfect comparison against inaccessible reference was not possible.
- No publishing, authentication service, passwords, OTP, payments or fake approvals added.

## Commands actually executed

```text
bunx vitest run --maxWorkers=2 > /tmp/baseline-tests.log 2>&1
python3 /tmp/release-core.py
bunx vitest run --maxWorkers=2 > /tmp/release-tests-1.log 2>&1
python3 /tmp/browser/release/baseline.py
python3 /tmp/browser/release/check_decision.py
bunx vitest run --maxWorkers=2 > /tmp/release-full-tests.log 2>&1
bun -e "import {inventory} from ./src/features/explore/inventory.ts; import {personas} from ./src/features/explore/personas.ts; console.log(JSON.stringify({stays:inventory,personas}));"  # actual imports were quoted
python3 /tmp/browser/release/release_qa.py > /tmp/browser/release/qa-output.log 2>&1  # run twice
git diff --check
tail -25 /tmp/observability/build-errors.log
```

Source reads used the documented website-fetch gateway through authenticated curl, formats markdown/rawHtml, maxAge 0; saved under /tmp/sources/{bellandur,whitefield,koramangala}.json. Reference fetch used markdown/screenshot on the exact requested stay URL. No credentials were recorded.

## Failures and corrections

- Baseline: 23/23 existing tests pass; they encoded superseded eight-night and relocation minimums, not the final user requirements. Updated them before adding 99 further tests.
- First comprehensive browser run: three gallery-close checks falsely failed because DOM unmount was checked before the close animation ended. Re-ran with `dialog.wait_for(state="hidden")`; all three pass. Stable gallery screenshots now wait for animation completion.
- No final application runtime errors or rule-test failures.

## Data provenance

Official source pages freshly read 2026-12-05:
- https://www.gharpayy.com/bellandur.html
- https://www.gharpayy.com/whitefield.html
- https://gharpayy.com/koramangala.html

For each retained property, the exact official card publishes **BASIC PLUS (₹12K–17K)**, **Private/Shared Stay**, and **Peak Spot | Meals Too | Always Clean**. The ₹12,000–₹17,000 tier is labelled monthly PG guidance, never converted to nightly or exact xplore pricing. Food/cleanliness advertising is distinguished from unverified meal inclusion, menu or housekeeping schedule. Address, distances, equipment, deposit and cancellation specifics remain “Confirm with Gharpayy”.

Existing official photograph pointers belong to this project and retain matched headings, original source URLs and retrieval dates. Photos originally retrieved 2026-12-04; source cards freshly rechecked 2026-12-05. No reference-project data or assets copied.

| Property ID | Official page | Monthly PG tier | Photo original sources |
|---|---|---|---|
| bellavent-coed | https://www.gharpayy.com/bellandur.html | BASIC PLUS ₹12,000–₹17,000 | https://www.gharpayy.com/xAssets/cards/bellandur/bellaventcoed/1.jpg<br>https://www.gharpayy.com/xAssets/cards/bellandur/bellaventcoed/2.jpg<br>https://www.gharpayy.com/xAssets/cards/bellandur/bellaventcoed/3.jpg |
| bell-coed | https://www.gharpayy.com/bellandur.html | BASIC PLUS ₹12,000–₹17,000 | https://www.gharpayy.com/xAssets/cards/bellandur/bellgirlb/1.jpg<br>https://www.gharpayy.com/xAssets/cards/bellandur/bellgirlb/2.jpg<br>https://www.gharpayy.com/xAssets/cards/bellandur/bellgirlb/3.jpg |
| sjr-affo-coed | https://www.gharpayy.com/bellandur.html | BASIC PLUS ₹12,000–₹17,000 | https://www.gharpayy.com/xAssets/cards/bellandur/sjraffocoedb/1.jpeg<br>https://www.gharpayy.com/xAssets/cards/bellandur/sjraffocoedb/2.jpeg<br>https://www.gharpayy.com/xAssets/cards/bellandur/sjraffocoedb/3.jpeg |
| zillion-coed | https://www.gharpayy.com/bellandur.html | BASIC PLUS ₹12,000–₹17,000 | https://www.gharpayy.com/xAssets/cards/bellandur/zillioncoedb/1.jpg<br>https://www.gharpayy.com/xAssets/cards/bellandur/zillioncoedb/2.jpg<br>https://www.gharpayy.com/xAssets/cards/bellandur/zillioncoedb/3.jpg |
| treo-coed | https://www.gharpayy.com/bellandur.html | BASIC PLUS ₹12,000–₹17,000 | https://www.gharpayy.com/xAssets/cards/bellandur/treocoedb/1.jpg<br>https://www.gharpayy.com/xAssets/cards/bellandur/treocoedb/2.jpg<br>https://www.gharpayy.com/xAssets/cards/bellandur/treocoedb/3.jpg |
| stanny-coed | https://www.gharpayy.com/bellandur.html | BASIC PLUS ₹12,000–₹17,000 | https://www.gharpayy.com/xAssets/cards/bellandur/stannyb/1.jpg<br>https://www.gharpayy.com/xAssets/cards/bellandur/stannyb/2.jpg<br>https://www.gharpayy.com/xAssets/cards/bellandur/stannyb/3.jpg |
| snow-luxe | https://www.gharpayy.com/whitefield.html | BASIC PLUS ₹12,000–₹17,000 | https://www.gharpayy.com/xAssets/cards/whitefield/snowyluxew/1.jpg<br>https://www.gharpayy.com/xAssets/cards/whitefield/snowyluxew/2.jpg<br>https://www.gharpayy.com/xAssets/cards/whitefield/snowyluxew/3.jpg |
| whit-coed | https://www.gharpayy.com/whitefield.html | BASIC PLUS ₹12,000–₹17,000 | https://www.gharpayy.com/xAssets/cards/whitefield/whitcoedw/1.jpg<br>https://www.gharpayy.com/xAssets/cards/whitefield/whitcoedw/2.jpg<br>https://www.gharpayy.com/xAssets/cards/whitefield/whitcoedw/3.jpg |
| korve-coed | https://gharpayy.com/koramangala.html | BASIC PLUS ₹12,000–₹17,000 | https://gharpayy.com/xAssets/cards/koramangala/korvek/1.jpg<br>https://gharpayy.com/xAssets/cards/koramangala/korvek/2.jpg<br>https://gharpayy.com/xAssets/cards/koramangala/korvek/3.jpg |
| cool-coed-balcony | https://gharpayy.com/koramangala.html | BASIC PLUS ₹12,000–₹17,000 | https://gharpayy.com/xAssets/cards/koramangala/coolcoedbalcony/1.png<br>https://gharpayy.com/xAssets/cards/koramangala/coolcoedbalcony/2.png<br>https://gharpayy.com/xAssets/cards/koramangala/coolcoedbalcony/3.png |
| jack-coed | https://gharpayy.com/koramangala.html | BASIC PLUS ₹12,000–₹17,000 | https://gharpayy.com/xAssets/cards/koramangala/jackcoed/1.png<br>https://gharpayy.com/xAssets/cards/koramangala/jackcoed/2.png<br>https://gharpayy.com/xAssets/cards/koramangala/jackcoed/3.png |
| zexx-coed | https://gharpayy.com/koramangala.html | BASIC PLUS ₹12,000–₹17,000 | https://gharpayy.com/xAssets/cards/koramangala/zexxk/1.jpeg<br>https://gharpayy.com/xAssets/cards/koramangala/zexxk/2.jpeg<br>https://gharpayy.com/xAssets/cards/koramangala/zexxk/3.jpeg |

## Route URLs and results

Each row was checked at all three widths; exact development and canonical preview URLs listed below. Invalid generic route intentionally returns 404; invalid property/persona renders a graceful missing-data state.

| Development URL | Preview URL | 360 / 390 / 1440 | Overflow | Gallery |
|---|---|---|---|---|
| http://localhost:8080/ | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/ | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/explore | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/explore | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/explore/search | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/explore/search | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/explore/saved | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/explore/saved | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/explore/trips | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/explore/trips | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/explore/corporate | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/explore/corporate | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/explore/for-owners | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/explore/for-owners | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/explore/booking | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/explore/booking | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/relocate | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/relocate | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/companies | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/companies | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/login | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/login | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/account | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/account | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/explore/stay/bellavent-coed | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/explore/stay/bellavent-coed | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/explore/stay/bell-coed | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/explore/stay/bell-coed | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/explore/stay/sjr-affo-coed | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/explore/stay/sjr-affo-coed | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/explore/stay/zillion-coed | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/explore/stay/zillion-coed | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/explore/stay/treo-coed | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/explore/stay/treo-coed | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/explore/stay/stanny-coed | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/explore/stay/stanny-coed | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/explore/stay/snow-luxe | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/explore/stay/snow-luxe | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/explore/stay/whit-coed | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/explore/stay/whit-coed | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/explore/stay/korve-coed | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/explore/stay/korve-coed | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/explore/stay/cool-coed-balcony | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/explore/stay/cool-coed-balcony | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/explore/stay/jack-coed | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/explore/stay/jack-coed | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/explore/stay/zexx-coed | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/explore/stay/zexx-coed | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/explore/stay/locality-koramangala | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/explore/stay/locality-koramangala | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/explore/stay/locality-bellandur | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/explore/stay/locality-bellandur | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/explore/stay/locality-mahadevapura | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/explore/stay/locality-mahadevapura | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/explore/stay/locality-manyata | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/explore/stay/locality-manyata | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/explore/stay/locality-whitefield | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/explore/stay/locality-whitefield | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/explore/stay/locality-vasanth-nagar | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/explore/stay/locality-vasanth-nagar | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/explore/stay/locality-nagawara | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/explore/stay/locality-nagawara | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/explore/stay/locality-marathahalli | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/explore/stay/locality-marathahalli | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/explore/stay/locality-brookfield | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/explore/stay/locality-brookfield | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/explore/stay/locality-ypr | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/explore/stay/locality-ypr | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/explore/stay/locality-electronic-city | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/explore/stay/locality-electronic-city | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/journeys/relocating-employee | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/journeys/relocating-employee | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/journeys/internship | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/journeys/internship | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/journeys/short-course | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/journeys/short-course | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/journeys/project-assignment | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/journeys/project-assignment | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/journeys/remote-worker | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/journeys/remote-worker | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/journeys/business-visitor | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/journeys/business-visitor | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/journeys/house-hunting | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/journeys/house-hunting | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/journeys/between-homes | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/journeys/between-homes | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/journeys/family-visit | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/journeys/family-visit | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/journeys/caregiver-visitor | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/journeys/caregiver-visitor | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/journeys/returning-expat | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/journeys/returning-expat | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/journeys/extended-leisure | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/journeys/extended-leisure | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/explore/stay/not-a-property | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/explore/stay/not-a-property | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/journeys/not-a-persona | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/journeys/not-a-persona | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/not-a-route | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/not-a-route | 404 / 404 / 404 | None | Loaded with alt, or no-photo state |
| http://localhost:8080/explore/booking?id=bellavent-coed&from=2027-01-05&to=2027-01-10 | https://id-preview--a089512d-1ddf-43cd-a0a2-5bea92218334.lovable.app/explore/booking?id=bellavent-coed&from=2027-01-05&to=2027-01-10 | 200 / 200 / 200 | None | Loaded with alt, or no-photo state |

## All control and handoff results

| Exact check | Result | Evidence / actual observed value |
|---|---|---|
| 360 / handoff 1 contract | PASS |  |
| 360 / handoff 2 contract | PASS |  |
| 360 / handoff 3 contract | PASS |  |
| 360 / handoff 4 contract | PASS |  |
| 360 / handoff 5 contract | PASS |  |
| 360 / handoff 6 contract | PASS |  |
| 360 / explicit handoffs intercepted | PASS | 6 |
| 360 /explore handoff 1 contract | PASS |  |
| 360 /explore handoff 2 contract | PASS |  |
| 360 /explore handoff 3 contract | PASS |  |
| 360 /explore handoff 4 contract | PASS |  |
| 360 /explore handoff 5 contract | PASS |  |
| 360 /explore handoff 6 contract | PASS |  |
| 360 /explore explicit handoffs intercepted | PASS | 6 |
| 360 /explore/search handoff 1 contract | PASS |  |
| 360 /explore/search handoff 2 contract | PASS |  |
| 360 /explore/search handoff 3 contract | PASS |  |
| 360 /explore/search handoff 4 contract | PASS |  |
| 360 /explore/search handoff 5 contract | PASS |  |
| 360 /explore/search handoff 6 contract | PASS |  |
| 360 /explore/search handoff 7 contract | PASS |  |
| 360 /explore/search handoff 8 contract | PASS |  |
| 360 /explore/search handoff 9 contract | PASS |  |
| 360 /explore/search handoff 10 contract | PASS |  |
| 360 /explore/search handoff 11 contract | PASS |  |
| 360 /explore/search handoff 12 contract | PASS |  |
| 360 /explore/search handoff 13 contract | PASS |  |
| 360 /explore/search handoff 14 contract | PASS |  |
| 360 /explore/search explicit handoffs intercepted | PASS | 14 |
| 360 /explore/saved handoff 1 contract | PASS |  |
| 360 /explore/saved handoff 2 contract | PASS |  |
| 360 /explore/saved explicit handoffs intercepted | PASS | 2 |
| 360 /explore/trips handoff 1 contract | PASS |  |
| 360 /explore/trips handoff 2 contract | PASS |  |
| 360 /explore/trips handoff 3 contract | PASS |  |
| 360 /explore/trips explicit handoffs intercepted | PASS | 3 |
| 360 /explore/corporate handoff 1 contract | PASS |  |
| 360 /explore/corporate handoff 2 contract | PASS |  |
| 360 /explore/corporate handoff 3 contract | PASS |  |
| 360 /explore/corporate explicit handoffs intercepted | PASS | 3 |
| 360 /explore/for-owners handoff 1 contract | PASS |  |
| 360 /explore/for-owners handoff 2 contract | PASS |  |
| 360 /explore/for-owners handoff 3 contract | PASS |  |
| 360 /explore/for-owners explicit handoffs intercepted | PASS | 3 |
| 360 /explore/booking handoff 1 contract | PASS |  |
| 360 /explore/booking handoff 2 contract | PASS |  |
| 360 /explore/booking handoff 3 contract | PASS |  |
| 360 /explore/booking explicit handoffs intercepted | PASS | 3 |
| 360 /relocate handoff 1 contract | PASS |  |
| 360 /relocate handoff 2 contract | PASS |  |
| 360 /relocate handoff 3 contract | PASS |  |
| 360 /relocate handoff 4 contract | PASS |  |
| 360 /relocate handoff 5 contract | PASS |  |
| 360 /relocate handoff 6 contract | PASS |  |
| 360 /relocate handoff 7 contract | PASS |  |
| 360 /relocate handoff 8 contract | PASS |  |
| 360 /relocate explicit handoffs intercepted | PASS | 8 |
| 360 /companies handoff 1 contract | PASS |  |
| 360 /companies handoff 2 contract | PASS |  |
| 360 /companies handoff 3 contract | PASS |  |
| 360 /companies explicit handoffs intercepted | PASS | 3 |
| 360 /login handoff 1 contract | PASS |  |
| 360 /login handoff 2 contract | PASS |  |
| 360 /login explicit handoffs intercepted | PASS | 2 |
| 360 /account handoff 1 contract | PASS |  |
| 360 /account handoff 2 contract | PASS |  |
| 360 /account explicit handoffs intercepted | PASS | 2 |
| 360 /explore/stay/bellavent-coed handoff 1 contract | PASS |  |
| 360 /explore/stay/bellavent-coed handoff 2 contract | PASS |  |
| 360 /explore/stay/bellavent-coed handoff 3 contract | PASS |  |
| 360 /explore/stay/bellavent-coed handoff 4 contract | PASS |  |
| 360 /explore/stay/bellavent-coed handoff 5 contract | PASS |  |
| 360 /explore/stay/bellavent-coed handoff 6 contract | PASS |  |
| 360 /explore/stay/bellavent-coed handoff 7 contract | PASS |  |
| 360 /explore/stay/bellavent-coed handoff 8 contract | PASS |  |
| 360 /explore/stay/bellavent-coed explicit handoffs intercepted | PASS | 8 |
| 360 /explore/stay/bell-coed handoff 1 contract | PASS |  |
| 360 /explore/stay/bell-coed handoff 2 contract | PASS |  |
| 360 /explore/stay/bell-coed handoff 3 contract | PASS |  |
| 360 /explore/stay/bell-coed handoff 4 contract | PASS |  |
| 360 /explore/stay/bell-coed handoff 5 contract | PASS |  |
| 360 /explore/stay/bell-coed handoff 6 contract | PASS |  |
| 360 /explore/stay/bell-coed handoff 7 contract | PASS |  |
| 360 /explore/stay/bell-coed handoff 8 contract | PASS |  |
| 360 /explore/stay/bell-coed explicit handoffs intercepted | PASS | 8 |
| 360 /explore/stay/sjr-affo-coed handoff 1 contract | PASS |  |
| 360 /explore/stay/sjr-affo-coed handoff 2 contract | PASS |  |
| 360 /explore/stay/sjr-affo-coed handoff 3 contract | PASS |  |
| 360 /explore/stay/sjr-affo-coed handoff 4 contract | PASS |  |
| 360 /explore/stay/sjr-affo-coed handoff 5 contract | PASS |  |
| 360 /explore/stay/sjr-affo-coed handoff 6 contract | PASS |  |
| 360 /explore/stay/sjr-affo-coed handoff 7 contract | PASS |  |
| 360 /explore/stay/sjr-affo-coed handoff 8 contract | PASS |  |
| 360 /explore/stay/sjr-affo-coed explicit handoffs intercepted | PASS | 8 |
| 360 /explore/stay/zillion-coed handoff 1 contract | PASS |  |
| 360 /explore/stay/zillion-coed handoff 2 contract | PASS |  |
| 360 /explore/stay/zillion-coed handoff 3 contract | PASS |  |
| 360 /explore/stay/zillion-coed handoff 4 contract | PASS |  |
| 360 /explore/stay/zillion-coed handoff 5 contract | PASS |  |
| 360 /explore/stay/zillion-coed handoff 6 contract | PASS |  |
| 360 /explore/stay/zillion-coed handoff 7 contract | PASS |  |
| 360 /explore/stay/zillion-coed handoff 8 contract | PASS |  |
| 360 /explore/stay/zillion-coed explicit handoffs intercepted | PASS | 8 |
| 360 /explore/stay/treo-coed handoff 1 contract | PASS |  |
| 360 /explore/stay/treo-coed handoff 2 contract | PASS |  |
| 360 /explore/stay/treo-coed handoff 3 contract | PASS |  |
| 360 /explore/stay/treo-coed handoff 4 contract | PASS |  |
| 360 /explore/stay/treo-coed handoff 5 contract | PASS |  |
| 360 /explore/stay/treo-coed handoff 6 contract | PASS |  |
| 360 /explore/stay/treo-coed handoff 7 contract | PASS |  |
| 360 /explore/stay/treo-coed handoff 8 contract | PASS |  |
| 360 /explore/stay/treo-coed explicit handoffs intercepted | PASS | 8 |
| 360 /explore/stay/stanny-coed handoff 1 contract | PASS |  |
| 360 /explore/stay/stanny-coed handoff 2 contract | PASS |  |
| 360 /explore/stay/stanny-coed handoff 3 contract | PASS |  |
| 360 /explore/stay/stanny-coed handoff 4 contract | PASS |  |
| 360 /explore/stay/stanny-coed handoff 5 contract | PASS |  |
| 360 /explore/stay/stanny-coed handoff 6 contract | PASS |  |
| 360 /explore/stay/stanny-coed handoff 7 contract | PASS |  |
| 360 /explore/stay/stanny-coed handoff 8 contract | PASS |  |
| 360 /explore/stay/stanny-coed explicit handoffs intercepted | PASS | 8 |
| 360 /explore/stay/snow-luxe handoff 1 contract | PASS |  |
| 360 /explore/stay/snow-luxe handoff 2 contract | PASS |  |
| 360 /explore/stay/snow-luxe handoff 3 contract | PASS |  |
| 360 /explore/stay/snow-luxe handoff 4 contract | PASS |  |
| 360 /explore/stay/snow-luxe handoff 5 contract | PASS |  |
| 360 /explore/stay/snow-luxe handoff 6 contract | PASS |  |
| 360 /explore/stay/snow-luxe handoff 7 contract | PASS |  |
| 360 /explore/stay/snow-luxe handoff 8 contract | PASS |  |
| 360 /explore/stay/snow-luxe explicit handoffs intercepted | PASS | 8 |
| 360 /explore/stay/whit-coed handoff 1 contract | PASS |  |
| 360 /explore/stay/whit-coed handoff 2 contract | PASS |  |
| 360 /explore/stay/whit-coed handoff 3 contract | PASS |  |
| 360 /explore/stay/whit-coed handoff 4 contract | PASS |  |
| 360 /explore/stay/whit-coed handoff 5 contract | PASS |  |
| 360 /explore/stay/whit-coed handoff 6 contract | PASS |  |
| 360 /explore/stay/whit-coed handoff 7 contract | PASS |  |
| 360 /explore/stay/whit-coed handoff 8 contract | PASS |  |
| 360 /explore/stay/whit-coed explicit handoffs intercepted | PASS | 8 |
| 360 /explore/stay/korve-coed handoff 1 contract | PASS |  |
| 360 /explore/stay/korve-coed handoff 2 contract | PASS |  |
| 360 /explore/stay/korve-coed handoff 3 contract | PASS |  |
| 360 /explore/stay/korve-coed handoff 4 contract | PASS |  |
| 360 /explore/stay/korve-coed handoff 5 contract | PASS |  |
| 360 /explore/stay/korve-coed handoff 6 contract | PASS |  |
| 360 /explore/stay/korve-coed handoff 7 contract | PASS |  |
| 360 /explore/stay/korve-coed handoff 8 contract | PASS |  |
| 360 /explore/stay/korve-coed explicit handoffs intercepted | PASS | 8 |
| 360 /explore/stay/cool-coed-balcony handoff 1 contract | PASS |  |
| 360 /explore/stay/cool-coed-balcony handoff 2 contract | PASS |  |
| 360 /explore/stay/cool-coed-balcony handoff 3 contract | PASS |  |
| 360 /explore/stay/cool-coed-balcony handoff 4 contract | PASS |  |
| 360 /explore/stay/cool-coed-balcony handoff 5 contract | PASS |  |
| 360 /explore/stay/cool-coed-balcony handoff 6 contract | PASS |  |
| 360 /explore/stay/cool-coed-balcony handoff 7 contract | PASS |  |
| 360 /explore/stay/cool-coed-balcony handoff 8 contract | PASS |  |
| 360 /explore/stay/cool-coed-balcony explicit handoffs intercepted | PASS | 8 |
| 360 /explore/stay/jack-coed handoff 1 contract | PASS |  |
| 360 /explore/stay/jack-coed handoff 2 contract | PASS |  |
| 360 /explore/stay/jack-coed handoff 3 contract | PASS |  |
| 360 /explore/stay/jack-coed handoff 4 contract | PASS |  |
| 360 /explore/stay/jack-coed handoff 5 contract | PASS |  |
| 360 /explore/stay/jack-coed handoff 6 contract | PASS |  |
| 360 /explore/stay/jack-coed handoff 7 contract | PASS |  |
| 360 /explore/stay/jack-coed handoff 8 contract | PASS |  |
| 360 /explore/stay/jack-coed explicit handoffs intercepted | PASS | 8 |
| 360 /explore/stay/zexx-coed handoff 1 contract | PASS |  |
| 360 /explore/stay/zexx-coed handoff 2 contract | PASS |  |
| 360 /explore/stay/zexx-coed handoff 3 contract | PASS |  |
| 360 /explore/stay/zexx-coed handoff 4 contract | PASS |  |
| 360 /explore/stay/zexx-coed handoff 5 contract | PASS |  |
| 360 /explore/stay/zexx-coed handoff 6 contract | PASS |  |
| 360 /explore/stay/zexx-coed handoff 7 contract | PASS |  |
| 360 /explore/stay/zexx-coed handoff 8 contract | PASS |  |
| 360 /explore/stay/zexx-coed explicit handoffs intercepted | PASS | 8 |
| 360 /explore/stay/locality-koramangala handoff 1 contract | PASS |  |
| 360 /explore/stay/locality-koramangala handoff 2 contract | PASS |  |
| 360 /explore/stay/locality-koramangala handoff 3 contract | PASS |  |
| 360 /explore/stay/locality-koramangala handoff 4 contract | PASS |  |
| 360 /explore/stay/locality-koramangala handoff 5 contract | PASS |  |
| 360 /explore/stay/locality-koramangala handoff 6 contract | PASS |  |
| 360 /explore/stay/locality-koramangala handoff 7 contract | PASS |  |
| 360 /explore/stay/locality-koramangala handoff 8 contract | PASS |  |
| 360 /explore/stay/locality-koramangala explicit handoffs intercepted | PASS | 8 |
| 360 /explore/stay/locality-bellandur handoff 1 contract | PASS |  |
| 360 /explore/stay/locality-bellandur handoff 2 contract | PASS |  |
| 360 /explore/stay/locality-bellandur handoff 3 contract | PASS |  |
| 360 /explore/stay/locality-bellandur handoff 4 contract | PASS |  |
| 360 /explore/stay/locality-bellandur handoff 5 contract | PASS |  |
| 360 /explore/stay/locality-bellandur handoff 6 contract | PASS |  |
| 360 /explore/stay/locality-bellandur handoff 7 contract | PASS |  |
| 360 /explore/stay/locality-bellandur handoff 8 contract | PASS |  |
| 360 /explore/stay/locality-bellandur explicit handoffs intercepted | PASS | 8 |
| 360 /explore/stay/locality-mahadevapura handoff 1 contract | PASS |  |
| 360 /explore/stay/locality-mahadevapura handoff 2 contract | PASS |  |
| 360 /explore/stay/locality-mahadevapura handoff 3 contract | PASS |  |
| 360 /explore/stay/locality-mahadevapura handoff 4 contract | PASS |  |
| 360 /explore/stay/locality-mahadevapura handoff 5 contract | PASS |  |
| 360 /explore/stay/locality-mahadevapura handoff 6 contract | PASS |  |
| 360 /explore/stay/locality-mahadevapura handoff 7 contract | PASS |  |
| 360 /explore/stay/locality-mahadevapura handoff 8 contract | PASS |  |
| 360 /explore/stay/locality-mahadevapura explicit handoffs intercepted | PASS | 8 |
| 360 /explore/stay/locality-manyata handoff 1 contract | PASS |  |
| 360 /explore/stay/locality-manyata handoff 2 contract | PASS |  |
| 360 /explore/stay/locality-manyata handoff 3 contract | PASS |  |
| 360 /explore/stay/locality-manyata handoff 4 contract | PASS |  |
| 360 /explore/stay/locality-manyata handoff 5 contract | PASS |  |
| 360 /explore/stay/locality-manyata handoff 6 contract | PASS |  |
| 360 /explore/stay/locality-manyata handoff 7 contract | PASS |  |
| 360 /explore/stay/locality-manyata handoff 8 contract | PASS |  |
| 360 /explore/stay/locality-manyata explicit handoffs intercepted | PASS | 8 |
| 360 /explore/stay/locality-whitefield handoff 1 contract | PASS |  |
| 360 /explore/stay/locality-whitefield handoff 2 contract | PASS |  |
| 360 /explore/stay/locality-whitefield handoff 3 contract | PASS |  |
| 360 /explore/stay/locality-whitefield handoff 4 contract | PASS |  |
| 360 /explore/stay/locality-whitefield handoff 5 contract | PASS |  |
| 360 /explore/stay/locality-whitefield handoff 6 contract | PASS |  |
| 360 /explore/stay/locality-whitefield handoff 7 contract | PASS |  |
| 360 /explore/stay/locality-whitefield handoff 8 contract | PASS |  |
| 360 /explore/stay/locality-whitefield explicit handoffs intercepted | PASS | 8 |
| 360 /explore/stay/locality-vasanth-nagar handoff 1 contract | PASS |  |
| 360 /explore/stay/locality-vasanth-nagar handoff 2 contract | PASS |  |
| 360 /explore/stay/locality-vasanth-nagar handoff 3 contract | PASS |  |
| 360 /explore/stay/locality-vasanth-nagar handoff 4 contract | PASS |  |
| 360 /explore/stay/locality-vasanth-nagar handoff 5 contract | PASS |  |
| 360 /explore/stay/locality-vasanth-nagar handoff 6 contract | PASS |  |
| 360 /explore/stay/locality-vasanth-nagar handoff 7 contract | PASS |  |
| 360 /explore/stay/locality-vasanth-nagar handoff 8 contract | PASS |  |
| 360 /explore/stay/locality-vasanth-nagar explicit handoffs intercepted | PASS | 8 |
| 360 /explore/stay/locality-nagawara handoff 1 contract | PASS |  |
| 360 /explore/stay/locality-nagawara handoff 2 contract | PASS |  |
| 360 /explore/stay/locality-nagawara handoff 3 contract | PASS |  |
| 360 /explore/stay/locality-nagawara handoff 4 contract | PASS |  |
| 360 /explore/stay/locality-nagawara handoff 5 contract | PASS |  |
| 360 /explore/stay/locality-nagawara handoff 6 contract | PASS |  |
| 360 /explore/stay/locality-nagawara handoff 7 contract | PASS |  |
| 360 /explore/stay/locality-nagawara handoff 8 contract | PASS |  |
| 360 /explore/stay/locality-nagawara explicit handoffs intercepted | PASS | 8 |
| 360 /explore/stay/locality-marathahalli handoff 1 contract | PASS |  |
| 360 /explore/stay/locality-marathahalli handoff 2 contract | PASS |  |
| 360 /explore/stay/locality-marathahalli handoff 3 contract | PASS |  |
| 360 /explore/stay/locality-marathahalli handoff 4 contract | PASS |  |
| 360 /explore/stay/locality-marathahalli handoff 5 contract | PASS |  |
| 360 /explore/stay/locality-marathahalli handoff 6 contract | PASS |  |
| 360 /explore/stay/locality-marathahalli handoff 7 contract | PASS |  |
| 360 /explore/stay/locality-marathahalli handoff 8 contract | PASS |  |
| 360 /explore/stay/locality-marathahalli explicit handoffs intercepted | PASS | 8 |
| 360 /explore/stay/locality-brookfield handoff 1 contract | PASS |  |
| 360 /explore/stay/locality-brookfield handoff 2 contract | PASS |  |
| 360 /explore/stay/locality-brookfield handoff 3 contract | PASS |  |
| 360 /explore/stay/locality-brookfield handoff 4 contract | PASS |  |
| 360 /explore/stay/locality-brookfield handoff 5 contract | PASS |  |
| 360 /explore/stay/locality-brookfield handoff 6 contract | PASS |  |
| 360 /explore/stay/locality-brookfield handoff 7 contract | PASS |  |
| 360 /explore/stay/locality-brookfield handoff 8 contract | PASS |  |
| 360 /explore/stay/locality-brookfield explicit handoffs intercepted | PASS | 8 |
| 360 /explore/stay/locality-ypr handoff 1 contract | PASS |  |
| 360 /explore/stay/locality-ypr handoff 2 contract | PASS |  |
| 360 /explore/stay/locality-ypr handoff 3 contract | PASS |  |
| 360 /explore/stay/locality-ypr handoff 4 contract | PASS |  |
| 360 /explore/stay/locality-ypr handoff 5 contract | PASS |  |
| 360 /explore/stay/locality-ypr handoff 6 contract | PASS |  |
| 360 /explore/stay/locality-ypr handoff 7 contract | PASS |  |
| 360 /explore/stay/locality-ypr handoff 8 contract | PASS |  |
| 360 /explore/stay/locality-ypr explicit handoffs intercepted | PASS | 8 |
| 360 /explore/stay/locality-electronic-city handoff 1 contract | PASS |  |
| 360 /explore/stay/locality-electronic-city handoff 2 contract | PASS |  |
| 360 /explore/stay/locality-electronic-city handoff 3 contract | PASS |  |
| 360 /explore/stay/locality-electronic-city handoff 4 contract | PASS |  |
| 360 /explore/stay/locality-electronic-city handoff 5 contract | PASS |  |
| 360 /explore/stay/locality-electronic-city handoff 6 contract | PASS |  |
| 360 /explore/stay/locality-electronic-city handoff 7 contract | PASS |  |
| 360 /explore/stay/locality-electronic-city handoff 8 contract | PASS |  |
| 360 /explore/stay/locality-electronic-city explicit handoffs intercepted | PASS | 8 |
| 360 /journeys/relocating-employee handoff 1 contract | PASS |  |
| 360 /journeys/relocating-employee handoff 2 contract | PASS |  |
| 360 /journeys/relocating-employee handoff 3 contract | PASS |  |
| 360 /journeys/relocating-employee handoff 4 contract | PASS |  |
| 360 /journeys/relocating-employee handoff 5 contract | PASS |  |
| 360 /journeys/relocating-employee explicit handoffs intercepted | PASS | 5 |
| 360 /journeys/internship handoff 1 contract | PASS |  |
| 360 /journeys/internship handoff 2 contract | PASS |  |
| 360 /journeys/internship handoff 3 contract | PASS |  |
| 360 /journeys/internship handoff 4 contract | PASS |  |
| 360 /journeys/internship handoff 5 contract | PASS |  |
| 360 /journeys/internship explicit handoffs intercepted | PASS | 5 |
| 360 /journeys/short-course handoff 1 contract | PASS |  |
| 360 /journeys/short-course handoff 2 contract | PASS |  |
| 360 /journeys/short-course handoff 3 contract | PASS |  |
| 360 /journeys/short-course handoff 4 contract | PASS |  |
| 360 /journeys/short-course handoff 5 contract | PASS |  |
| 360 /journeys/short-course explicit handoffs intercepted | PASS | 5 |
| 360 /journeys/project-assignment handoff 1 contract | PASS |  |
| 360 /journeys/project-assignment handoff 2 contract | PASS |  |
| 360 /journeys/project-assignment handoff 3 contract | PASS |  |
| 360 /journeys/project-assignment handoff 4 contract | PASS |  |
| 360 /journeys/project-assignment handoff 5 contract | PASS |  |
| 360 /journeys/project-assignment explicit handoffs intercepted | PASS | 5 |
| 360 /journeys/remote-worker handoff 1 contract | PASS |  |
| 360 /journeys/remote-worker handoff 2 contract | PASS |  |
| 360 /journeys/remote-worker handoff 3 contract | PASS |  |
| 360 /journeys/remote-worker handoff 4 contract | PASS |  |
| 360 /journeys/remote-worker handoff 5 contract | PASS |  |
| 360 /journeys/remote-worker explicit handoffs intercepted | PASS | 5 |
| 360 /journeys/business-visitor handoff 1 contract | PASS |  |
| 360 /journeys/business-visitor handoff 2 contract | PASS |  |
| 360 /journeys/business-visitor handoff 3 contract | PASS |  |
| 360 /journeys/business-visitor explicit handoffs intercepted | PASS | 3 |
| 360 /journeys/house-hunting handoff 1 contract | PASS |  |
| 360 /journeys/house-hunting handoff 2 contract | PASS |  |
| 360 /journeys/house-hunting handoff 3 contract | PASS |  |
| 360 /journeys/house-hunting handoff 4 contract | PASS |  |
| 360 /journeys/house-hunting handoff 5 contract | PASS |  |
| 360 /journeys/house-hunting explicit handoffs intercepted | PASS | 5 |
| 360 /journeys/between-homes handoff 1 contract | PASS |  |
| 360 /journeys/between-homes handoff 2 contract | PASS |  |
| 360 /journeys/between-homes handoff 3 contract | PASS |  |
| 360 /journeys/between-homes explicit handoffs intercepted | PASS | 3 |
| 360 /journeys/family-visit handoff 1 contract | PASS |  |
| 360 /journeys/family-visit handoff 2 contract | PASS |  |
| 360 /journeys/family-visit handoff 3 contract | PASS |  |
| 360 /journeys/family-visit explicit handoffs intercepted | PASS | 3 |
| 360 /journeys/caregiver-visitor handoff 1 contract | PASS |  |
| 360 /journeys/caregiver-visitor handoff 2 contract | PASS |  |
| 360 /journeys/caregiver-visitor handoff 3 contract | PASS |  |
| 360 /journeys/caregiver-visitor explicit handoffs intercepted | PASS | 3 |
| 360 /journeys/returning-expat handoff 1 contract | PASS |  |
| 360 /journeys/returning-expat handoff 2 contract | PASS |  |
| 360 /journeys/returning-expat handoff 3 contract | PASS |  |
| 360 /journeys/returning-expat handoff 4 contract | PASS |  |
| 360 /journeys/returning-expat handoff 5 contract | PASS |  |
| 360 /journeys/returning-expat explicit handoffs intercepted | PASS | 5 |
| 360 /journeys/extended-leisure handoff 1 contract | PASS |  |
| 360 /journeys/extended-leisure handoff 2 contract | PASS |  |
| 360 /journeys/extended-leisure handoff 3 contract | PASS |  |
| 360 /journeys/extended-leisure handoff 4 contract | PASS |  |
| 360 /journeys/extended-leisure handoff 5 contract | PASS |  |
| 360 /journeys/extended-leisure explicit handoffs intercepted | PASS | 5 |
| 360 /explore/stay/not-a-property handoff 1 contract | PASS |  |
| 360 /explore/stay/not-a-property handoff 2 contract | PASS |  |
| 360 /explore/stay/not-a-property handoff 3 contract | PASS |  |
| 360 /explore/stay/not-a-property explicit handoffs intercepted | PASS | 3 |
| 360 /journeys/not-a-persona handoff 1 contract | PASS |  |
| 360 /journeys/not-a-persona handoff 2 contract | PASS |  |
| 360 /journeys/not-a-persona explicit handoffs intercepted | PASS | 2 |
| 360 /not-a-route handoff 1 contract | PASS |  |
| 360 /not-a-route handoff 2 contract | PASS |  |
| 360 /not-a-route explicit handoffs intercepted | PASS | 2 |
| 360 /explore/booking?id=bellavent-coed&from=2027-01-05&to=2027-01-10 handoff 1 contract | PASS |  |
| 360 /explore/booking?id=bellavent-coed&from=2027-01-05&to=2027-01-10 handoff 2 contract | PASS |  |
| 360 /explore/booking?id=bellavent-coed&from=2027-01-05&to=2027-01-10 handoff 3 contract | PASS |  |
| 360 /explore/booking?id=bellavent-coed&from=2027-01-05&to=2027-01-10 handoff 4 contract | PASS |  |
| 360 /explore/booking?id=bellavent-coed&from=2027-01-05&to=2027-01-10 handoff 5 contract | PASS |  |
| 360 /explore/booking?id=bellavent-coed&from=2027-01-05&to=2027-01-10 handoff 6 contract | PASS |  |
| 360 /explore/booking?id=bellavent-coed&from=2027-01-05&to=2027-01-10 handoff 7 contract | PASS |  |
| 360 /explore/booking?id=bellavent-coed&from=2027-01-05&to=2027-01-10 handoff 8 contract | PASS |  |
| 360 /explore/booking?id=bellavent-coed&from=2027-01-05&to=2027-01-10 explicit handoffs intercepted | PASS | 8 |
| 360 missing dates blocked | PASS |  |
| 360 4 nights blocked | PASS | checkout 2027-01-09 |
| 360 5 nights accepted | PASS | checkout 2027-01-10 |
| 360 28 nights accepted | PASS | checkout 2027-02-02 |
| 360 29 nights blocked | PASS | checkout 2027-02-03 |
| 360 preset 5 | PASS |  |
| 360 preset 7 | PASS |  |
| 360 preset 14 | PASS |  |
| 360 preset 21 | PASS |  |
| 360 preset 28 | PASS |  |
| 360 one month checkout | PASS |  |
| 360 custom six nights accepted | PASS |  |
| 360 fractional nights blocked | PASS |  |
| 360 past arrival blocked | PASS |  |
| 360 complete stay fields | PASS |  |
| 360 sticky tappable | PASS |  |
| 360 sticky equals desktop | PASS |  |
| 360 saved plan reads back | PASS |  |
| 360 populated trips handoff 1 contract | PASS |  |
| 360 populated trips handoff 2 contract | PASS |  |
| 360 populated trips handoff 3 contract | PASS |  |
| 360 populated trips handoff 4 contract | PASS |  |
| 360 populated trips explicit handoffs intercepted | PASS | 4 |
| 360 extension persisted | PASS |  |
| 360 plan reset | PASS |  |
| 360 gallery next | PASS |  |
| 360 gallery previous | PASS |  |
| 360 gallery close | PASS |  |
| 360 canonical share | PASS |  |
| 360 saved stay persists | PASS |  |
| 360 compare shows source | PASS |  |
| 360 requested WiFi retained | PASS |  |
| 360 filter clear | PASS |  |
| 360 name sort | PASS |  |
| 360 no password or OTP | PASS |  |
| 360 profile persists | PASS |  |
| 360 profile clears | PASS |  |
| 360 company missing date blocked | PASS |  |
| 360 company direct handoff | PASS |  |
| 360 owner direct handoff | PASS |  |
| 360 corporate direct handoff | PASS |  |
| 360 relocation defaults 14 | PASS |  |
| 360 relocation direct handoff | PASS |  |
| 360 relocation unsent saved | PASS |  |
| 360 arrival checklist toggles | PASS |  |
| 390 / handoff 1 contract | PASS |  |
| 390 / handoff 2 contract | PASS |  |
| 390 / handoff 3 contract | PASS |  |
| 390 / handoff 4 contract | PASS |  |
| 390 / handoff 5 contract | PASS |  |
| 390 / handoff 6 contract | PASS |  |
| 390 / explicit handoffs intercepted | PASS | 6 |
| 390 /explore handoff 1 contract | PASS |  |
| 390 /explore handoff 2 contract | PASS |  |
| 390 /explore handoff 3 contract | PASS |  |
| 390 /explore handoff 4 contract | PASS |  |
| 390 /explore handoff 5 contract | PASS |  |
| 390 /explore handoff 6 contract | PASS |  |
| 390 /explore explicit handoffs intercepted | PASS | 6 |
| 390 /explore/search handoff 1 contract | PASS |  |
| 390 /explore/search handoff 2 contract | PASS |  |
| 390 /explore/search handoff 3 contract | PASS |  |
| 390 /explore/search handoff 4 contract | PASS |  |
| 390 /explore/search handoff 5 contract | PASS |  |
| 390 /explore/search handoff 6 contract | PASS |  |
| 390 /explore/search handoff 7 contract | PASS |  |
| 390 /explore/search handoff 8 contract | PASS |  |
| 390 /explore/search handoff 9 contract | PASS |  |
| 390 /explore/search handoff 10 contract | PASS |  |
| 390 /explore/search handoff 11 contract | PASS |  |
| 390 /explore/search handoff 12 contract | PASS |  |
| 390 /explore/search handoff 13 contract | PASS |  |
| 390 /explore/search handoff 14 contract | PASS |  |
| 390 /explore/search explicit handoffs intercepted | PASS | 14 |
| 390 /explore/saved handoff 1 contract | PASS |  |
| 390 /explore/saved handoff 2 contract | PASS |  |
| 390 /explore/saved explicit handoffs intercepted | PASS | 2 |
| 390 /explore/trips handoff 1 contract | PASS |  |
| 390 /explore/trips handoff 2 contract | PASS |  |
| 390 /explore/trips handoff 3 contract | PASS |  |
| 390 /explore/trips explicit handoffs intercepted | PASS | 3 |
| 390 /explore/corporate handoff 1 contract | PASS |  |
| 390 /explore/corporate handoff 2 contract | PASS |  |
| 390 /explore/corporate handoff 3 contract | PASS |  |
| 390 /explore/corporate explicit handoffs intercepted | PASS | 3 |
| 390 /explore/for-owners handoff 1 contract | PASS |  |
| 390 /explore/for-owners handoff 2 contract | PASS |  |
| 390 /explore/for-owners handoff 3 contract | PASS |  |
| 390 /explore/for-owners explicit handoffs intercepted | PASS | 3 |
| 390 /explore/booking handoff 1 contract | PASS |  |
| 390 /explore/booking handoff 2 contract | PASS |  |
| 390 /explore/booking handoff 3 contract | PASS |  |
| 390 /explore/booking explicit handoffs intercepted | PASS | 3 |
| 390 /relocate handoff 1 contract | PASS |  |
| 390 /relocate handoff 2 contract | PASS |  |
| 390 /relocate handoff 3 contract | PASS |  |
| 390 /relocate handoff 4 contract | PASS |  |
| 390 /relocate handoff 5 contract | PASS |  |
| 390 /relocate handoff 6 contract | PASS |  |
| 390 /relocate handoff 7 contract | PASS |  |
| 390 /relocate handoff 8 contract | PASS |  |
| 390 /relocate explicit handoffs intercepted | PASS | 8 |
| 390 /companies handoff 1 contract | PASS |  |
| 390 /companies handoff 2 contract | PASS |  |
| 390 /companies handoff 3 contract | PASS |  |
| 390 /companies explicit handoffs intercepted | PASS | 3 |
| 390 /login handoff 1 contract | PASS |  |
| 390 /login handoff 2 contract | PASS |  |
| 390 /login explicit handoffs intercepted | PASS | 2 |
| 390 /account handoff 1 contract | PASS |  |
| 390 /account handoff 2 contract | PASS |  |
| 390 /account explicit handoffs intercepted | PASS | 2 |
| 390 /explore/stay/bellavent-coed handoff 1 contract | PASS |  |
| 390 /explore/stay/bellavent-coed handoff 2 contract | PASS |  |
| 390 /explore/stay/bellavent-coed handoff 3 contract | PASS |  |
| 390 /explore/stay/bellavent-coed handoff 4 contract | PASS |  |
| 390 /explore/stay/bellavent-coed handoff 5 contract | PASS |  |
| 390 /explore/stay/bellavent-coed handoff 6 contract | PASS |  |
| 390 /explore/stay/bellavent-coed handoff 7 contract | PASS |  |
| 390 /explore/stay/bellavent-coed handoff 8 contract | PASS |  |
| 390 /explore/stay/bellavent-coed explicit handoffs intercepted | PASS | 8 |
| 390 /explore/stay/bell-coed handoff 1 contract | PASS |  |
| 390 /explore/stay/bell-coed handoff 2 contract | PASS |  |
| 390 /explore/stay/bell-coed handoff 3 contract | PASS |  |
| 390 /explore/stay/bell-coed handoff 4 contract | PASS |  |
| 390 /explore/stay/bell-coed handoff 5 contract | PASS |  |
| 390 /explore/stay/bell-coed handoff 6 contract | PASS |  |
| 390 /explore/stay/bell-coed handoff 7 contract | PASS |  |
| 390 /explore/stay/bell-coed handoff 8 contract | PASS |  |
| 390 /explore/stay/bell-coed explicit handoffs intercepted | PASS | 8 |
| 390 /explore/stay/sjr-affo-coed handoff 1 contract | PASS |  |
| 390 /explore/stay/sjr-affo-coed handoff 2 contract | PASS |  |
| 390 /explore/stay/sjr-affo-coed handoff 3 contract | PASS |  |
| 390 /explore/stay/sjr-affo-coed handoff 4 contract | PASS |  |
| 390 /explore/stay/sjr-affo-coed handoff 5 contract | PASS |  |
| 390 /explore/stay/sjr-affo-coed handoff 6 contract | PASS |  |
| 390 /explore/stay/sjr-affo-coed handoff 7 contract | PASS |  |
| 390 /explore/stay/sjr-affo-coed handoff 8 contract | PASS |  |
| 390 /explore/stay/sjr-affo-coed explicit handoffs intercepted | PASS | 8 |
| 390 /explore/stay/zillion-coed handoff 1 contract | PASS |  |
| 390 /explore/stay/zillion-coed handoff 2 contract | PASS |  |
| 390 /explore/stay/zillion-coed handoff 3 contract | PASS |  |
| 390 /explore/stay/zillion-coed handoff 4 contract | PASS |  |
| 390 /explore/stay/zillion-coed handoff 5 contract | PASS |  |
| 390 /explore/stay/zillion-coed handoff 6 contract | PASS |  |
| 390 /explore/stay/zillion-coed handoff 7 contract | PASS |  |
| 390 /explore/stay/zillion-coed handoff 8 contract | PASS |  |
| 390 /explore/stay/zillion-coed explicit handoffs intercepted | PASS | 8 |
| 390 /explore/stay/treo-coed handoff 1 contract | PASS |  |
| 390 /explore/stay/treo-coed handoff 2 contract | PASS |  |
| 390 /explore/stay/treo-coed handoff 3 contract | PASS |  |
| 390 /explore/stay/treo-coed handoff 4 contract | PASS |  |
| 390 /explore/stay/treo-coed handoff 5 contract | PASS |  |
| 390 /explore/stay/treo-coed handoff 6 contract | PASS |  |
| 390 /explore/stay/treo-coed handoff 7 contract | PASS |  |
| 390 /explore/stay/treo-coed handoff 8 contract | PASS |  |
| 390 /explore/stay/treo-coed explicit handoffs intercepted | PASS | 8 |
| 390 /explore/stay/stanny-coed handoff 1 contract | PASS |  |
| 390 /explore/stay/stanny-coed handoff 2 contract | PASS |  |
| 390 /explore/stay/stanny-coed handoff 3 contract | PASS |  |
| 390 /explore/stay/stanny-coed handoff 4 contract | PASS |  |
| 390 /explore/stay/stanny-coed handoff 5 contract | PASS |  |
| 390 /explore/stay/stanny-coed handoff 6 contract | PASS |  |
| 390 /explore/stay/stanny-coed handoff 7 contract | PASS |  |
| 390 /explore/stay/stanny-coed handoff 8 contract | PASS |  |
| 390 /explore/stay/stanny-coed explicit handoffs intercepted | PASS | 8 |
| 390 /explore/stay/snow-luxe handoff 1 contract | PASS |  |
| 390 /explore/stay/snow-luxe handoff 2 contract | PASS |  |
| 390 /explore/stay/snow-luxe handoff 3 contract | PASS |  |
| 390 /explore/stay/snow-luxe handoff 4 contract | PASS |  |
| 390 /explore/stay/snow-luxe handoff 5 contract | PASS |  |
| 390 /explore/stay/snow-luxe handoff 6 contract | PASS |  |
| 390 /explore/stay/snow-luxe handoff 7 contract | PASS |  |
| 390 /explore/stay/snow-luxe handoff 8 contract | PASS |  |
| 390 /explore/stay/snow-luxe explicit handoffs intercepted | PASS | 8 |
| 390 /explore/stay/whit-coed handoff 1 contract | PASS |  |
| 390 /explore/stay/whit-coed handoff 2 contract | PASS |  |
| 390 /explore/stay/whit-coed handoff 3 contract | PASS |  |
| 390 /explore/stay/whit-coed handoff 4 contract | PASS |  |
| 390 /explore/stay/whit-coed handoff 5 contract | PASS |  |
| 390 /explore/stay/whit-coed handoff 6 contract | PASS |  |
| 390 /explore/stay/whit-coed handoff 7 contract | PASS |  |
| 390 /explore/stay/whit-coed handoff 8 contract | PASS |  |
| 390 /explore/stay/whit-coed explicit handoffs intercepted | PASS | 8 |
| 390 /explore/stay/korve-coed handoff 1 contract | PASS |  |
| 390 /explore/stay/korve-coed handoff 2 contract | PASS |  |
| 390 /explore/stay/korve-coed handoff 3 contract | PASS |  |
| 390 /explore/stay/korve-coed handoff 4 contract | PASS |  |
| 390 /explore/stay/korve-coed handoff 5 contract | PASS |  |
| 390 /explore/stay/korve-coed handoff 6 contract | PASS |  |
| 390 /explore/stay/korve-coed handoff 7 contract | PASS |  |
| 390 /explore/stay/korve-coed handoff 8 contract | PASS |  |
| 390 /explore/stay/korve-coed explicit handoffs intercepted | PASS | 8 |
| 390 /explore/stay/cool-coed-balcony handoff 1 contract | PASS |  |
| 390 /explore/stay/cool-coed-balcony handoff 2 contract | PASS |  |
| 390 /explore/stay/cool-coed-balcony handoff 3 contract | PASS |  |
| 390 /explore/stay/cool-coed-balcony handoff 4 contract | PASS |  |
| 390 /explore/stay/cool-coed-balcony handoff 5 contract | PASS |  |
| 390 /explore/stay/cool-coed-balcony handoff 6 contract | PASS |  |
| 390 /explore/stay/cool-coed-balcony handoff 7 contract | PASS |  |
| 390 /explore/stay/cool-coed-balcony handoff 8 contract | PASS |  |
| 390 /explore/stay/cool-coed-balcony explicit handoffs intercepted | PASS | 8 |
| 390 /explore/stay/jack-coed handoff 1 contract | PASS |  |
| 390 /explore/stay/jack-coed handoff 2 contract | PASS |  |
| 390 /explore/stay/jack-coed handoff 3 contract | PASS |  |
| 390 /explore/stay/jack-coed handoff 4 contract | PASS |  |
| 390 /explore/stay/jack-coed handoff 5 contract | PASS |  |
| 390 /explore/stay/jack-coed handoff 6 contract | PASS |  |
| 390 /explore/stay/jack-coed handoff 7 contract | PASS |  |
| 390 /explore/stay/jack-coed handoff 8 contract | PASS |  |
| 390 /explore/stay/jack-coed explicit handoffs intercepted | PASS | 8 |
| 390 /explore/stay/zexx-coed handoff 1 contract | PASS |  |
| 390 /explore/stay/zexx-coed handoff 2 contract | PASS |  |
| 390 /explore/stay/zexx-coed handoff 3 contract | PASS |  |
| 390 /explore/stay/zexx-coed handoff 4 contract | PASS |  |
| 390 /explore/stay/zexx-coed handoff 5 contract | PASS |  |
| 390 /explore/stay/zexx-coed handoff 6 contract | PASS |  |
| 390 /explore/stay/zexx-coed handoff 7 contract | PASS |  |
| 390 /explore/stay/zexx-coed handoff 8 contract | PASS |  |
| 390 /explore/stay/zexx-coed explicit handoffs intercepted | PASS | 8 |
| 390 /explore/stay/locality-koramangala handoff 1 contract | PASS |  |
| 390 /explore/stay/locality-koramangala handoff 2 contract | PASS |  |
| 390 /explore/stay/locality-koramangala handoff 3 contract | PASS |  |
| 390 /explore/stay/locality-koramangala handoff 4 contract | PASS |  |
| 390 /explore/stay/locality-koramangala handoff 5 contract | PASS |  |
| 390 /explore/stay/locality-koramangala handoff 6 contract | PASS |  |
| 390 /explore/stay/locality-koramangala handoff 7 contract | PASS |  |
| 390 /explore/stay/locality-koramangala handoff 8 contract | PASS |  |
| 390 /explore/stay/locality-koramangala explicit handoffs intercepted | PASS | 8 |
| 390 /explore/stay/locality-bellandur handoff 1 contract | PASS |  |
| 390 /explore/stay/locality-bellandur handoff 2 contract | PASS |  |
| 390 /explore/stay/locality-bellandur handoff 3 contract | PASS |  |
| 390 /explore/stay/locality-bellandur handoff 4 contract | PASS |  |
| 390 /explore/stay/locality-bellandur handoff 5 contract | PASS |  |
| 390 /explore/stay/locality-bellandur handoff 6 contract | PASS |  |
| 390 /explore/stay/locality-bellandur handoff 7 contract | PASS |  |
| 390 /explore/stay/locality-bellandur handoff 8 contract | PASS |  |
| 390 /explore/stay/locality-bellandur explicit handoffs intercepted | PASS | 8 |
| 390 /explore/stay/locality-mahadevapura handoff 1 contract | PASS |  |
| 390 /explore/stay/locality-mahadevapura handoff 2 contract | PASS |  |
| 390 /explore/stay/locality-mahadevapura handoff 3 contract | PASS |  |
| 390 /explore/stay/locality-mahadevapura handoff 4 contract | PASS |  |
| 390 /explore/stay/locality-mahadevapura handoff 5 contract | PASS |  |
| 390 /explore/stay/locality-mahadevapura handoff 6 contract | PASS |  |
| 390 /explore/stay/locality-mahadevapura handoff 7 contract | PASS |  |
| 390 /explore/stay/locality-mahadevapura handoff 8 contract | PASS |  |
| 390 /explore/stay/locality-mahadevapura explicit handoffs intercepted | PASS | 8 |
| 390 /explore/stay/locality-manyata handoff 1 contract | PASS |  |
| 390 /explore/stay/locality-manyata handoff 2 contract | PASS |  |
| 390 /explore/stay/locality-manyata handoff 3 contract | PASS |  |
| 390 /explore/stay/locality-manyata handoff 4 contract | PASS |  |
| 390 /explore/stay/locality-manyata handoff 5 contract | PASS |  |
| 390 /explore/stay/locality-manyata handoff 6 contract | PASS |  |
| 390 /explore/stay/locality-manyata handoff 7 contract | PASS |  |
| 390 /explore/stay/locality-manyata handoff 8 contract | PASS |  |
| 390 /explore/stay/locality-manyata explicit handoffs intercepted | PASS | 8 |
| 390 /explore/stay/locality-whitefield handoff 1 contract | PASS |  |
| 390 /explore/stay/locality-whitefield handoff 2 contract | PASS |  |
| 390 /explore/stay/locality-whitefield handoff 3 contract | PASS |  |
| 390 /explore/stay/locality-whitefield handoff 4 contract | PASS |  |
| 390 /explore/stay/locality-whitefield handoff 5 contract | PASS |  |
| 390 /explore/stay/locality-whitefield handoff 6 contract | PASS |  |
| 390 /explore/stay/locality-whitefield handoff 7 contract | PASS |  |
| 390 /explore/stay/locality-whitefield handoff 8 contract | PASS |  |
| 390 /explore/stay/locality-whitefield explicit handoffs intercepted | PASS | 8 |
| 390 /explore/stay/locality-vasanth-nagar handoff 1 contract | PASS |  |
| 390 /explore/stay/locality-vasanth-nagar handoff 2 contract | PASS |  |
| 390 /explore/stay/locality-vasanth-nagar handoff 3 contract | PASS |  |
| 390 /explore/stay/locality-vasanth-nagar handoff 4 contract | PASS |  |
| 390 /explore/stay/locality-vasanth-nagar handoff 5 contract | PASS |  |
| 390 /explore/stay/locality-vasanth-nagar handoff 6 contract | PASS |  |
| 390 /explore/stay/locality-vasanth-nagar handoff 7 contract | PASS |  |
| 390 /explore/stay/locality-vasanth-nagar handoff 8 contract | PASS |  |
| 390 /explore/stay/locality-vasanth-nagar explicit handoffs intercepted | PASS | 8 |
| 390 /explore/stay/locality-nagawara handoff 1 contract | PASS |  |
| 390 /explore/stay/locality-nagawara handoff 2 contract | PASS |  |
| 390 /explore/stay/locality-nagawara handoff 3 contract | PASS |  |
| 390 /explore/stay/locality-nagawara handoff 4 contract | PASS |  |
| 390 /explore/stay/locality-nagawara handoff 5 contract | PASS |  |
| 390 /explore/stay/locality-nagawara handoff 6 contract | PASS |  |
| 390 /explore/stay/locality-nagawara handoff 7 contract | PASS |  |
| 390 /explore/stay/locality-nagawara handoff 8 contract | PASS |  |
| 390 /explore/stay/locality-nagawara explicit handoffs intercepted | PASS | 8 |
| 390 /explore/stay/locality-marathahalli handoff 1 contract | PASS |  |
| 390 /explore/stay/locality-marathahalli handoff 2 contract | PASS |  |
| 390 /explore/stay/locality-marathahalli handoff 3 contract | PASS |  |
| 390 /explore/stay/locality-marathahalli handoff 4 contract | PASS |  |
| 390 /explore/stay/locality-marathahalli handoff 5 contract | PASS |  |
| 390 /explore/stay/locality-marathahalli handoff 6 contract | PASS |  |
| 390 /explore/stay/locality-marathahalli handoff 7 contract | PASS |  |
| 390 /explore/stay/locality-marathahalli handoff 8 contract | PASS |  |
| 390 /explore/stay/locality-marathahalli explicit handoffs intercepted | PASS | 8 |
| 390 /explore/stay/locality-brookfield handoff 1 contract | PASS |  |
| 390 /explore/stay/locality-brookfield handoff 2 contract | PASS |  |
| 390 /explore/stay/locality-brookfield handoff 3 contract | PASS |  |
| 390 /explore/stay/locality-brookfield handoff 4 contract | PASS |  |
| 390 /explore/stay/locality-brookfield handoff 5 contract | PASS |  |
| 390 /explore/stay/locality-brookfield handoff 6 contract | PASS |  |
| 390 /explore/stay/locality-brookfield handoff 7 contract | PASS |  |
| 390 /explore/stay/locality-brookfield handoff 8 contract | PASS |  |
| 390 /explore/stay/locality-brookfield explicit handoffs intercepted | PASS | 8 |
| 390 /explore/stay/locality-ypr handoff 1 contract | PASS |  |
| 390 /explore/stay/locality-ypr handoff 2 contract | PASS |  |
| 390 /explore/stay/locality-ypr handoff 3 contract | PASS |  |
| 390 /explore/stay/locality-ypr handoff 4 contract | PASS |  |
| 390 /explore/stay/locality-ypr handoff 5 contract | PASS |  |
| 390 /explore/stay/locality-ypr handoff 6 contract | PASS |  |
| 390 /explore/stay/locality-ypr handoff 7 contract | PASS |  |
| 390 /explore/stay/locality-ypr handoff 8 contract | PASS |  |
| 390 /explore/stay/locality-ypr explicit handoffs intercepted | PASS | 8 |
| 390 /explore/stay/locality-electronic-city handoff 1 contract | PASS |  |
| 390 /explore/stay/locality-electronic-city handoff 2 contract | PASS |  |
| 390 /explore/stay/locality-electronic-city handoff 3 contract | PASS |  |
| 390 /explore/stay/locality-electronic-city handoff 4 contract | PASS |  |
| 390 /explore/stay/locality-electronic-city handoff 5 contract | PASS |  |
| 390 /explore/stay/locality-electronic-city handoff 6 contract | PASS |  |
| 390 /explore/stay/locality-electronic-city handoff 7 contract | PASS |  |
| 390 /explore/stay/locality-electronic-city handoff 8 contract | PASS |  |
| 390 /explore/stay/locality-electronic-city explicit handoffs intercepted | PASS | 8 |
| 390 /journeys/relocating-employee handoff 1 contract | PASS |  |
| 390 /journeys/relocating-employee handoff 2 contract | PASS |  |
| 390 /journeys/relocating-employee handoff 3 contract | PASS |  |
| 390 /journeys/relocating-employee handoff 4 contract | PASS |  |
| 390 /journeys/relocating-employee handoff 5 contract | PASS |  |
| 390 /journeys/relocating-employee explicit handoffs intercepted | PASS | 5 |
| 390 /journeys/internship handoff 1 contract | PASS |  |
| 390 /journeys/internship handoff 2 contract | PASS |  |
| 390 /journeys/internship handoff 3 contract | PASS |  |
| 390 /journeys/internship handoff 4 contract | PASS |  |
| 390 /journeys/internship handoff 5 contract | PASS |  |
| 390 /journeys/internship explicit handoffs intercepted | PASS | 5 |
| 390 /journeys/short-course handoff 1 contract | PASS |  |
| 390 /journeys/short-course handoff 2 contract | PASS |  |
| 390 /journeys/short-course handoff 3 contract | PASS |  |
| 390 /journeys/short-course handoff 4 contract | PASS |  |
| 390 /journeys/short-course handoff 5 contract | PASS |  |
| 390 /journeys/short-course explicit handoffs intercepted | PASS | 5 |
| 390 /journeys/project-assignment handoff 1 contract | PASS |  |
| 390 /journeys/project-assignment handoff 2 contract | PASS |  |
| 390 /journeys/project-assignment handoff 3 contract | PASS |  |
| 390 /journeys/project-assignment handoff 4 contract | PASS |  |
| 390 /journeys/project-assignment handoff 5 contract | PASS |  |
| 390 /journeys/project-assignment explicit handoffs intercepted | PASS | 5 |
| 390 /journeys/remote-worker handoff 1 contract | PASS |  |
| 390 /journeys/remote-worker handoff 2 contract | PASS |  |
| 390 /journeys/remote-worker handoff 3 contract | PASS |  |
| 390 /journeys/remote-worker handoff 4 contract | PASS |  |
| 390 /journeys/remote-worker handoff 5 contract | PASS |  |
| 390 /journeys/remote-worker explicit handoffs intercepted | PASS | 5 |
| 390 /journeys/business-visitor handoff 1 contract | PASS |  |
| 390 /journeys/business-visitor handoff 2 contract | PASS |  |
| 390 /journeys/business-visitor handoff 3 contract | PASS |  |
| 390 /journeys/business-visitor explicit handoffs intercepted | PASS | 3 |
| 390 /journeys/house-hunting handoff 1 contract | PASS |  |
| 390 /journeys/house-hunting handoff 2 contract | PASS |  |
| 390 /journeys/house-hunting handoff 3 contract | PASS |  |
| 390 /journeys/house-hunting handoff 4 contract | PASS |  |
| 390 /journeys/house-hunting handoff 5 contract | PASS |  |
| 390 /journeys/house-hunting explicit handoffs intercepted | PASS | 5 |
| 390 /journeys/between-homes handoff 1 contract | PASS |  |
| 390 /journeys/between-homes handoff 2 contract | PASS |  |
| 390 /journeys/between-homes handoff 3 contract | PASS |  |
| 390 /journeys/between-homes explicit handoffs intercepted | PASS | 3 |
| 390 /journeys/family-visit handoff 1 contract | PASS |  |
| 390 /journeys/family-visit handoff 2 contract | PASS |  |
| 390 /journeys/family-visit handoff 3 contract | PASS |  |
| 390 /journeys/family-visit explicit handoffs intercepted | PASS | 3 |
| 390 /journeys/caregiver-visitor handoff 1 contract | PASS |  |
| 390 /journeys/caregiver-visitor handoff 2 contract | PASS |  |
| 390 /journeys/caregiver-visitor handoff 3 contract | PASS |  |
| 390 /journeys/caregiver-visitor explicit handoffs intercepted | PASS | 3 |
| 390 /journeys/returning-expat handoff 1 contract | PASS |  |
| 390 /journeys/returning-expat handoff 2 contract | PASS |  |
| 390 /journeys/returning-expat handoff 3 contract | PASS |  |
| 390 /journeys/returning-expat handoff 4 contract | PASS |  |
| 390 /journeys/returning-expat handoff 5 contract | PASS |  |
| 390 /journeys/returning-expat explicit handoffs intercepted | PASS | 5 |
| 390 /journeys/extended-leisure handoff 1 contract | PASS |  |
| 390 /journeys/extended-leisure handoff 2 contract | PASS |  |
| 390 /journeys/extended-leisure handoff 3 contract | PASS |  |
| 390 /journeys/extended-leisure handoff 4 contract | PASS |  |
| 390 /journeys/extended-leisure handoff 5 contract | PASS |  |
| 390 /journeys/extended-leisure explicit handoffs intercepted | PASS | 5 |
| 390 /explore/stay/not-a-property handoff 1 contract | PASS |  |
| 390 /explore/stay/not-a-property handoff 2 contract | PASS |  |
| 390 /explore/stay/not-a-property handoff 3 contract | PASS |  |
| 390 /explore/stay/not-a-property explicit handoffs intercepted | PASS | 3 |
| 390 /journeys/not-a-persona handoff 1 contract | PASS |  |
| 390 /journeys/not-a-persona handoff 2 contract | PASS |  |
| 390 /journeys/not-a-persona explicit handoffs intercepted | PASS | 2 |
| 390 /not-a-route handoff 1 contract | PASS |  |
| 390 /not-a-route handoff 2 contract | PASS |  |
| 390 /not-a-route explicit handoffs intercepted | PASS | 2 |
| 390 /explore/booking?id=bellavent-coed&from=2027-01-05&to=2027-01-10 handoff 1 contract | PASS |  |
| 390 /explore/booking?id=bellavent-coed&from=2027-01-05&to=2027-01-10 handoff 2 contract | PASS |  |
| 390 /explore/booking?id=bellavent-coed&from=2027-01-05&to=2027-01-10 handoff 3 contract | PASS |  |
| 390 /explore/booking?id=bellavent-coed&from=2027-01-05&to=2027-01-10 handoff 4 contract | PASS |  |
| 390 /explore/booking?id=bellavent-coed&from=2027-01-05&to=2027-01-10 handoff 5 contract | PASS |  |
| 390 /explore/booking?id=bellavent-coed&from=2027-01-05&to=2027-01-10 handoff 6 contract | PASS |  |
| 390 /explore/booking?id=bellavent-coed&from=2027-01-05&to=2027-01-10 handoff 7 contract | PASS |  |
| 390 /explore/booking?id=bellavent-coed&from=2027-01-05&to=2027-01-10 handoff 8 contract | PASS |  |
| 390 /explore/booking?id=bellavent-coed&from=2027-01-05&to=2027-01-10 explicit handoffs intercepted | PASS | 8 |
| 390 missing dates blocked | PASS |  |
| 390 4 nights blocked | PASS | checkout 2027-01-09 |
| 390 5 nights accepted | PASS | checkout 2027-01-10 |
| 390 28 nights accepted | PASS | checkout 2027-02-02 |
| 390 29 nights blocked | PASS | checkout 2027-02-03 |
| 390 preset 5 | PASS |  |
| 390 preset 7 | PASS |  |
| 390 preset 14 | PASS |  |
| 390 preset 21 | PASS |  |
| 390 preset 28 | PASS |  |
| 390 one month checkout | PASS |  |
| 390 custom six nights accepted | PASS |  |
| 390 fractional nights blocked | PASS |  |
| 390 past arrival blocked | PASS |  |
| 390 complete stay fields | PASS |  |
| 390 sticky tappable | PASS |  |
| 390 sticky equals desktop | PASS |  |
| 390 saved plan reads back | PASS |  |
| 390 populated trips handoff 1 contract | PASS |  |
| 390 populated trips handoff 2 contract | PASS |  |
| 390 populated trips handoff 3 contract | PASS |  |
| 390 populated trips handoff 4 contract | PASS |  |
| 390 populated trips explicit handoffs intercepted | PASS | 4 |
| 390 extension persisted | PASS |  |
| 390 plan reset | PASS |  |
| 390 gallery next | PASS |  |
| 390 gallery previous | PASS |  |
| 390 gallery close | PASS |  |
| 390 canonical share | PASS |  |
| 390 saved stay persists | PASS |  |
| 390 compare shows source | PASS |  |
| 390 requested WiFi retained | PASS |  |
| 390 filter clear | PASS |  |
| 390 name sort | PASS |  |
| 390 no password or OTP | PASS |  |
| 390 profile persists | PASS |  |
| 390 profile clears | PASS |  |
| 390 company missing date blocked | PASS |  |
| 390 company direct handoff | PASS |  |
| 390 owner direct handoff | PASS |  |
| 390 corporate direct handoff | PASS |  |
| 390 relocation defaults 14 | PASS |  |
| 390 relocation direct handoff | PASS |  |
| 390 relocation unsent saved | PASS |  |
| 390 arrival checklist toggles | PASS |  |
| 1440 / handoff 1 contract | PASS |  |
| 1440 / handoff 2 contract | PASS |  |
| 1440 / handoff 3 contract | PASS |  |
| 1440 / handoff 4 contract | PASS |  |
| 1440 / handoff 5 contract | PASS |  |
| 1440 / explicit handoffs intercepted | PASS | 5 |
| 1440 /explore handoff 1 contract | PASS |  |
| 1440 /explore handoff 2 contract | PASS |  |
| 1440 /explore handoff 3 contract | PASS |  |
| 1440 /explore handoff 4 contract | PASS |  |
| 1440 /explore handoff 5 contract | PASS |  |
| 1440 /explore explicit handoffs intercepted | PASS | 5 |
| 1440 /explore/search handoff 1 contract | PASS |  |
| 1440 /explore/search handoff 2 contract | PASS |  |
| 1440 /explore/search handoff 3 contract | PASS |  |
| 1440 /explore/search handoff 4 contract | PASS |  |
| 1440 /explore/search handoff 5 contract | PASS |  |
| 1440 /explore/search handoff 6 contract | PASS |  |
| 1440 /explore/search handoff 7 contract | PASS |  |
| 1440 /explore/search handoff 8 contract | PASS |  |
| 1440 /explore/search handoff 9 contract | PASS |  |
| 1440 /explore/search handoff 10 contract | PASS |  |
| 1440 /explore/search handoff 11 contract | PASS |  |
| 1440 /explore/search handoff 12 contract | PASS |  |
| 1440 /explore/search handoff 13 contract | PASS |  |
| 1440 /explore/search explicit handoffs intercepted | PASS | 13 |
| 1440 /explore/saved handoff 1 contract | PASS |  |
| 1440 /explore/saved explicit handoffs intercepted | PASS | 1 |
| 1440 /explore/trips handoff 1 contract | PASS |  |
| 1440 /explore/trips handoff 2 contract | PASS |  |
| 1440 /explore/trips explicit handoffs intercepted | PASS | 2 |
| 1440 /explore/corporate handoff 1 contract | PASS |  |
| 1440 /explore/corporate handoff 2 contract | PASS |  |
| 1440 /explore/corporate explicit handoffs intercepted | PASS | 2 |
| 1440 /explore/for-owners handoff 1 contract | PASS |  |
| 1440 /explore/for-owners handoff 2 contract | PASS |  |
| 1440 /explore/for-owners explicit handoffs intercepted | PASS | 2 |
| 1440 /explore/booking handoff 1 contract | PASS |  |
| 1440 /explore/booking handoff 2 contract | PASS |  |
| 1440 /explore/booking explicit handoffs intercepted | PASS | 2 |
| 1440 /relocate handoff 1 contract | PASS |  |
| 1440 /relocate handoff 2 contract | PASS |  |
| 1440 /relocate handoff 3 contract | PASS |  |
| 1440 /relocate handoff 4 contract | PASS |  |
| 1440 /relocate handoff 5 contract | PASS |  |
| 1440 /relocate handoff 6 contract | PASS |  |
| 1440 /relocate handoff 7 contract | PASS |  |
| 1440 /relocate explicit handoffs intercepted | PASS | 7 |
| 1440 /companies handoff 1 contract | PASS |  |
| 1440 /companies handoff 2 contract | PASS |  |
| 1440 /companies explicit handoffs intercepted | PASS | 2 |
| 1440 /login handoff 1 contract | PASS |  |
| 1440 /login explicit handoffs intercepted | PASS | 1 |
| 1440 /account handoff 1 contract | PASS |  |
| 1440 /account explicit handoffs intercepted | PASS | 1 |
| 1440 /explore/stay/bellavent-coed handoff 1 contract | PASS |  |
| 1440 /explore/stay/bellavent-coed handoff 3 contract | PASS |  |
| 1440 /explore/stay/bellavent-coed handoff 4 contract | PASS |  |
| 1440 /explore/stay/bellavent-coed handoff 5 contract | PASS |  |
| 1440 /explore/stay/bellavent-coed handoff 6 contract | PASS |  |
| 1440 /explore/stay/bellavent-coed handoff 7 contract | PASS |  |
| 1440 /explore/stay/bellavent-coed explicit handoffs intercepted | PASS | 6 |
| 1440 /explore/stay/bell-coed handoff 1 contract | PASS |  |
| 1440 /explore/stay/bell-coed handoff 3 contract | PASS |  |
| 1440 /explore/stay/bell-coed handoff 4 contract | PASS |  |
| 1440 /explore/stay/bell-coed handoff 5 contract | PASS |  |
| 1440 /explore/stay/bell-coed handoff 6 contract | PASS |  |
| 1440 /explore/stay/bell-coed handoff 7 contract | PASS |  |
| 1440 /explore/stay/bell-coed explicit handoffs intercepted | PASS | 6 |
| 1440 /explore/stay/sjr-affo-coed handoff 1 contract | PASS |  |
| 1440 /explore/stay/sjr-affo-coed handoff 3 contract | PASS |  |
| 1440 /explore/stay/sjr-affo-coed handoff 4 contract | PASS |  |
| 1440 /explore/stay/sjr-affo-coed handoff 5 contract | PASS |  |
| 1440 /explore/stay/sjr-affo-coed handoff 6 contract | PASS |  |
| 1440 /explore/stay/sjr-affo-coed handoff 7 contract | PASS |  |
| 1440 /explore/stay/sjr-affo-coed explicit handoffs intercepted | PASS | 6 |
| 1440 /explore/stay/zillion-coed handoff 1 contract | PASS |  |
| 1440 /explore/stay/zillion-coed handoff 3 contract | PASS |  |
| 1440 /explore/stay/zillion-coed handoff 4 contract | PASS |  |
| 1440 /explore/stay/zillion-coed handoff 5 contract | PASS |  |
| 1440 /explore/stay/zillion-coed handoff 6 contract | PASS |  |
| 1440 /explore/stay/zillion-coed handoff 7 contract | PASS |  |
| 1440 /explore/stay/zillion-coed explicit handoffs intercepted | PASS | 6 |
| 1440 /explore/stay/treo-coed handoff 1 contract | PASS |  |
| 1440 /explore/stay/treo-coed handoff 3 contract | PASS |  |
| 1440 /explore/stay/treo-coed handoff 4 contract | PASS |  |
| 1440 /explore/stay/treo-coed handoff 5 contract | PASS |  |
| 1440 /explore/stay/treo-coed handoff 6 contract | PASS |  |
| 1440 /explore/stay/treo-coed handoff 7 contract | PASS |  |
| 1440 /explore/stay/treo-coed explicit handoffs intercepted | PASS | 6 |
| 1440 /explore/stay/stanny-coed handoff 1 contract | PASS |  |
| 1440 /explore/stay/stanny-coed handoff 3 contract | PASS |  |
| 1440 /explore/stay/stanny-coed handoff 4 contract | PASS |  |
| 1440 /explore/stay/stanny-coed handoff 5 contract | PASS |  |
| 1440 /explore/stay/stanny-coed handoff 6 contract | PASS |  |
| 1440 /explore/stay/stanny-coed handoff 7 contract | PASS |  |
| 1440 /explore/stay/stanny-coed explicit handoffs intercepted | PASS | 6 |
| 1440 /explore/stay/snow-luxe handoff 1 contract | PASS |  |
| 1440 /explore/stay/snow-luxe handoff 3 contract | PASS |  |
| 1440 /explore/stay/snow-luxe handoff 4 contract | PASS |  |
| 1440 /explore/stay/snow-luxe handoff 5 contract | PASS |  |
| 1440 /explore/stay/snow-luxe handoff 6 contract | PASS |  |
| 1440 /explore/stay/snow-luxe handoff 7 contract | PASS |  |
| 1440 /explore/stay/snow-luxe explicit handoffs intercepted | PASS | 6 |
| 1440 /explore/stay/whit-coed handoff 1 contract | PASS |  |
| 1440 /explore/stay/whit-coed handoff 3 contract | PASS |  |
| 1440 /explore/stay/whit-coed handoff 4 contract | PASS |  |
| 1440 /explore/stay/whit-coed handoff 5 contract | PASS |  |
| 1440 /explore/stay/whit-coed handoff 6 contract | PASS |  |
| 1440 /explore/stay/whit-coed handoff 7 contract | PASS |  |
| 1440 /explore/stay/whit-coed explicit handoffs intercepted | PASS | 6 |
| 1440 /explore/stay/korve-coed handoff 1 contract | PASS |  |
| 1440 /explore/stay/korve-coed handoff 3 contract | PASS |  |
| 1440 /explore/stay/korve-coed handoff 4 contract | PASS |  |
| 1440 /explore/stay/korve-coed handoff 5 contract | PASS |  |
| 1440 /explore/stay/korve-coed handoff 6 contract | PASS |  |
| 1440 /explore/stay/korve-coed handoff 7 contract | PASS |  |
| 1440 /explore/stay/korve-coed explicit handoffs intercepted | PASS | 6 |
| 1440 /explore/stay/cool-coed-balcony handoff 1 contract | PASS |  |
| 1440 /explore/stay/cool-coed-balcony handoff 3 contract | PASS |  |
| 1440 /explore/stay/cool-coed-balcony handoff 4 contract | PASS |  |
| 1440 /explore/stay/cool-coed-balcony handoff 5 contract | PASS |  |
| 1440 /explore/stay/cool-coed-balcony handoff 6 contract | PASS |  |
| 1440 /explore/stay/cool-coed-balcony handoff 7 contract | PASS |  |
| 1440 /explore/stay/cool-coed-balcony explicit handoffs intercepted | PASS | 6 |
| 1440 /explore/stay/jack-coed handoff 1 contract | PASS |  |
| 1440 /explore/stay/jack-coed handoff 3 contract | PASS |  |
| 1440 /explore/stay/jack-coed handoff 4 contract | PASS |  |
| 1440 /explore/stay/jack-coed handoff 5 contract | PASS |  |
| 1440 /explore/stay/jack-coed handoff 6 contract | PASS |  |
| 1440 /explore/stay/jack-coed handoff 7 contract | PASS |  |
| 1440 /explore/stay/jack-coed explicit handoffs intercepted | PASS | 6 |
| 1440 /explore/stay/zexx-coed handoff 1 contract | PASS |  |
| 1440 /explore/stay/zexx-coed handoff 3 contract | PASS |  |
| 1440 /explore/stay/zexx-coed handoff 4 contract | PASS |  |
| 1440 /explore/stay/zexx-coed handoff 5 contract | PASS |  |
| 1440 /explore/stay/zexx-coed handoff 6 contract | PASS |  |
| 1440 /explore/stay/zexx-coed handoff 7 contract | PASS |  |
| 1440 /explore/stay/zexx-coed explicit handoffs intercepted | PASS | 6 |
| 1440 /explore/stay/locality-koramangala handoff 1 contract | PASS |  |
| 1440 /explore/stay/locality-koramangala handoff 3 contract | PASS |  |
| 1440 /explore/stay/locality-koramangala handoff 4 contract | PASS |  |
| 1440 /explore/stay/locality-koramangala handoff 5 contract | PASS |  |
| 1440 /explore/stay/locality-koramangala handoff 6 contract | PASS |  |
| 1440 /explore/stay/locality-koramangala handoff 7 contract | PASS |  |
| 1440 /explore/stay/locality-koramangala explicit handoffs intercepted | PASS | 6 |
| 1440 /explore/stay/locality-bellandur handoff 1 contract | PASS |  |
| 1440 /explore/stay/locality-bellandur handoff 3 contract | PASS |  |
| 1440 /explore/stay/locality-bellandur handoff 4 contract | PASS |  |
| 1440 /explore/stay/locality-bellandur handoff 5 contract | PASS |  |
| 1440 /explore/stay/locality-bellandur handoff 6 contract | PASS |  |
| 1440 /explore/stay/locality-bellandur handoff 7 contract | PASS |  |
| 1440 /explore/stay/locality-bellandur explicit handoffs intercepted | PASS | 6 |
| 1440 /explore/stay/locality-mahadevapura handoff 1 contract | PASS |  |
| 1440 /explore/stay/locality-mahadevapura handoff 3 contract | PASS |  |
| 1440 /explore/stay/locality-mahadevapura handoff 4 contract | PASS |  |
| 1440 /explore/stay/locality-mahadevapura handoff 5 contract | PASS |  |
| 1440 /explore/stay/locality-mahadevapura handoff 6 contract | PASS |  |
| 1440 /explore/stay/locality-mahadevapura handoff 7 contract | PASS |  |
| 1440 /explore/stay/locality-mahadevapura explicit handoffs intercepted | PASS | 6 |
| 1440 /explore/stay/locality-manyata handoff 1 contract | PASS |  |
| 1440 /explore/stay/locality-manyata handoff 3 contract | PASS |  |
| 1440 /explore/stay/locality-manyata handoff 4 contract | PASS |  |
| 1440 /explore/stay/locality-manyata handoff 5 contract | PASS |  |
| 1440 /explore/stay/locality-manyata handoff 6 contract | PASS |  |
| 1440 /explore/stay/locality-manyata handoff 7 contract | PASS |  |
| 1440 /explore/stay/locality-manyata explicit handoffs intercepted | PASS | 6 |
| 1440 /explore/stay/locality-whitefield handoff 1 contract | PASS |  |
| 1440 /explore/stay/locality-whitefield handoff 3 contract | PASS |  |
| 1440 /explore/stay/locality-whitefield handoff 4 contract | PASS |  |
| 1440 /explore/stay/locality-whitefield handoff 5 contract | PASS |  |
| 1440 /explore/stay/locality-whitefield handoff 6 contract | PASS |  |
| 1440 /explore/stay/locality-whitefield handoff 7 contract | PASS |  |
| 1440 /explore/stay/locality-whitefield explicit handoffs intercepted | PASS | 6 |
| 1440 /explore/stay/locality-vasanth-nagar handoff 1 contract | PASS |  |
| 1440 /explore/stay/locality-vasanth-nagar handoff 3 contract | PASS |  |
| 1440 /explore/stay/locality-vasanth-nagar handoff 4 contract | PASS |  |
| 1440 /explore/stay/locality-vasanth-nagar handoff 5 contract | PASS |  |
| 1440 /explore/stay/locality-vasanth-nagar handoff 6 contract | PASS |  |
| 1440 /explore/stay/locality-vasanth-nagar handoff 7 contract | PASS |  |
| 1440 /explore/stay/locality-vasanth-nagar explicit handoffs intercepted | PASS | 6 |
| 1440 /explore/stay/locality-nagawara handoff 1 contract | PASS |  |
| 1440 /explore/stay/locality-nagawara handoff 3 contract | PASS |  |
| 1440 /explore/stay/locality-nagawara handoff 4 contract | PASS |  |
| 1440 /explore/stay/locality-nagawara handoff 5 contract | PASS |  |
| 1440 /explore/stay/locality-nagawara handoff 6 contract | PASS |  |
| 1440 /explore/stay/locality-nagawara handoff 7 contract | PASS |  |
| 1440 /explore/stay/locality-nagawara explicit handoffs intercepted | PASS | 6 |
| 1440 /explore/stay/locality-marathahalli handoff 1 contract | PASS |  |
| 1440 /explore/stay/locality-marathahalli handoff 3 contract | PASS |  |
| 1440 /explore/stay/locality-marathahalli handoff 4 contract | PASS |  |
| 1440 /explore/stay/locality-marathahalli handoff 5 contract | PASS |  |
| 1440 /explore/stay/locality-marathahalli handoff 6 contract | PASS |  |
| 1440 /explore/stay/locality-marathahalli handoff 7 contract | PASS |  |
| 1440 /explore/stay/locality-marathahalli explicit handoffs intercepted | PASS | 6 |
| 1440 /explore/stay/locality-brookfield handoff 1 contract | PASS |  |
| 1440 /explore/stay/locality-brookfield handoff 3 contract | PASS |  |
| 1440 /explore/stay/locality-brookfield handoff 4 contract | PASS |  |
| 1440 /explore/stay/locality-brookfield handoff 5 contract | PASS |  |
| 1440 /explore/stay/locality-brookfield handoff 6 contract | PASS |  |
| 1440 /explore/stay/locality-brookfield handoff 7 contract | PASS |  |
| 1440 /explore/stay/locality-brookfield explicit handoffs intercepted | PASS | 6 |
| 1440 /explore/stay/locality-ypr handoff 1 contract | PASS |  |
| 1440 /explore/stay/locality-ypr handoff 3 contract | PASS |  |
| 1440 /explore/stay/locality-ypr handoff 4 contract | PASS |  |
| 1440 /explore/stay/locality-ypr handoff 5 contract | PASS |  |
| 1440 /explore/stay/locality-ypr handoff 6 contract | PASS |  |
| 1440 /explore/stay/locality-ypr handoff 7 contract | PASS |  |
| 1440 /explore/stay/locality-ypr explicit handoffs intercepted | PASS | 6 |
| 1440 /explore/stay/locality-electronic-city handoff 1 contract | PASS |  |
| 1440 /explore/stay/locality-electronic-city handoff 3 contract | PASS |  |
| 1440 /explore/stay/locality-electronic-city handoff 4 contract | PASS |  |
| 1440 /explore/stay/locality-electronic-city handoff 5 contract | PASS |  |
| 1440 /explore/stay/locality-electronic-city handoff 6 contract | PASS |  |
| 1440 /explore/stay/locality-electronic-city handoff 7 contract | PASS |  |
| 1440 /explore/stay/locality-electronic-city explicit handoffs intercepted | PASS | 6 |
| 1440 /journeys/relocating-employee handoff 1 contract | PASS |  |
| 1440 /journeys/relocating-employee handoff 2 contract | PASS |  |
| 1440 /journeys/relocating-employee handoff 3 contract | PASS |  |
| 1440 /journeys/relocating-employee handoff 4 contract | PASS |  |
| 1440 /journeys/relocating-employee explicit handoffs intercepted | PASS | 4 |
| 1440 /journeys/internship handoff 1 contract | PASS |  |
| 1440 /journeys/internship handoff 2 contract | PASS |  |
| 1440 /journeys/internship handoff 3 contract | PASS |  |
| 1440 /journeys/internship handoff 4 contract | PASS |  |
| 1440 /journeys/internship explicit handoffs intercepted | PASS | 4 |
| 1440 /journeys/short-course handoff 1 contract | PASS |  |
| 1440 /journeys/short-course handoff 2 contract | PASS |  |
| 1440 /journeys/short-course handoff 3 contract | PASS |  |
| 1440 /journeys/short-course handoff 4 contract | PASS |  |
| 1440 /journeys/short-course explicit handoffs intercepted | PASS | 4 |
| 1440 /journeys/project-assignment handoff 1 contract | PASS |  |
| 1440 /journeys/project-assignment handoff 2 contract | PASS |  |
| 1440 /journeys/project-assignment handoff 3 contract | PASS |  |
| 1440 /journeys/project-assignment handoff 4 contract | PASS |  |
| 1440 /journeys/project-assignment explicit handoffs intercepted | PASS | 4 |
| 1440 /journeys/remote-worker handoff 1 contract | PASS |  |
| 1440 /journeys/remote-worker handoff 2 contract | PASS |  |
| 1440 /journeys/remote-worker handoff 3 contract | PASS |  |
| 1440 /journeys/remote-worker handoff 4 contract | PASS |  |
| 1440 /journeys/remote-worker explicit handoffs intercepted | PASS | 4 |
| 1440 /journeys/business-visitor handoff 1 contract | PASS |  |
| 1440 /journeys/business-visitor handoff 2 contract | PASS |  |
| 1440 /journeys/business-visitor explicit handoffs intercepted | PASS | 2 |
| 1440 /journeys/house-hunting handoff 1 contract | PASS |  |
| 1440 /journeys/house-hunting handoff 2 contract | PASS |  |
| 1440 /journeys/house-hunting handoff 3 contract | PASS |  |
| 1440 /journeys/house-hunting handoff 4 contract | PASS |  |
| 1440 /journeys/house-hunting explicit handoffs intercepted | PASS | 4 |
| 1440 /journeys/between-homes handoff 1 contract | PASS |  |
| 1440 /journeys/between-homes handoff 2 contract | PASS |  |
| 1440 /journeys/between-homes explicit handoffs intercepted | PASS | 2 |
| 1440 /journeys/family-visit handoff 1 contract | PASS |  |
| 1440 /journeys/family-visit handoff 2 contract | PASS |  |
| 1440 /journeys/family-visit explicit handoffs intercepted | PASS | 2 |
| 1440 /journeys/caregiver-visitor handoff 1 contract | PASS |  |
| 1440 /journeys/caregiver-visitor handoff 2 contract | PASS |  |
| 1440 /journeys/caregiver-visitor explicit handoffs intercepted | PASS | 2 |
| 1440 /journeys/returning-expat handoff 1 contract | PASS |  |
| 1440 /journeys/returning-expat handoff 2 contract | PASS |  |
| 1440 /journeys/returning-expat handoff 3 contract | PASS |  |
| 1440 /journeys/returning-expat handoff 4 contract | PASS |  |
| 1440 /journeys/returning-expat explicit handoffs intercepted | PASS | 4 |
| 1440 /journeys/extended-leisure handoff 1 contract | PASS |  |
| 1440 /journeys/extended-leisure handoff 2 contract | PASS |  |
| 1440 /journeys/extended-leisure handoff 3 contract | PASS |  |
| 1440 /journeys/extended-leisure handoff 4 contract | PASS |  |
| 1440 /journeys/extended-leisure explicit handoffs intercepted | PASS | 4 |
| 1440 /explore/stay/not-a-property handoff 1 contract | PASS |  |
| 1440 /explore/stay/not-a-property handoff 2 contract | PASS |  |
| 1440 /explore/stay/not-a-property explicit handoffs intercepted | PASS | 2 |
| 1440 /journeys/not-a-persona handoff 1 contract | PASS |  |
| 1440 /journeys/not-a-persona explicit handoffs intercepted | PASS | 1 |
| 1440 /not-a-route handoff 1 contract | PASS |  |
| 1440 /not-a-route explicit handoffs intercepted | PASS | 1 |
| 1440 /explore/booking?id=bellavent-coed&from=2027-01-05&to=2027-01-10 handoff 1 contract | PASS |  |
| 1440 /explore/booking?id=bellavent-coed&from=2027-01-05&to=2027-01-10 handoff 3 contract | PASS |  |
| 1440 /explore/booking?id=bellavent-coed&from=2027-01-05&to=2027-01-10 handoff 4 contract | PASS |  |
| 1440 /explore/booking?id=bellavent-coed&from=2027-01-05&to=2027-01-10 handoff 5 contract | PASS |  |
| 1440 /explore/booking?id=bellavent-coed&from=2027-01-05&to=2027-01-10 handoff 6 contract | PASS |  |
| 1440 /explore/booking?id=bellavent-coed&from=2027-01-05&to=2027-01-10 handoff 7 contract | PASS |  |
| 1440 /explore/booking?id=bellavent-coed&from=2027-01-05&to=2027-01-10 explicit handoffs intercepted | PASS | 6 |
| 1440 missing dates blocked | PASS |  |
| 1440 4 nights blocked | PASS | checkout 2027-01-09 |
| 1440 5 nights accepted | PASS | checkout 2027-01-10 |
| 1440 28 nights accepted | PASS | checkout 2027-02-02 |
| 1440 29 nights blocked | PASS | checkout 2027-02-03 |
| 1440 preset 5 | PASS |  |
| 1440 preset 7 | PASS |  |
| 1440 preset 14 | PASS |  |
| 1440 preset 21 | PASS |  |
| 1440 preset 28 | PASS |  |
| 1440 one month checkout | PASS |  |
| 1440 custom six nights accepted | PASS |  |
| 1440 fractional nights blocked | PASS |  |
| 1440 past arrival blocked | PASS |  |
| 1440 complete stay fields | PASS |  |
| 1440 saved plan reads back | PASS |  |
| 1440 populated trips handoff 1 contract | PASS |  |
| 1440 populated trips handoff 2 contract | PASS |  |
| 1440 populated trips handoff 3 contract | PASS |  |
| 1440 populated trips explicit handoffs intercepted | PASS | 3 |
| 1440 extension persisted | PASS |  |
| 1440 plan reset | PASS |  |
| 1440 gallery next | PASS |  |
| 1440 gallery previous | PASS |  |
| 1440 gallery close | PASS |  |
| 1440 canonical share | PASS |  |
| 1440 saved stay persists | PASS |  |
| 1440 compare shows source | PASS |  |
| 1440 requested WiFi retained | PASS |  |
| 1440 filter clear | PASS |  |
| 1440 name sort | PASS |  |
| 1440 no password or OTP | PASS |  |
| 1440 profile persists | PASS |  |
| 1440 profile clears | PASS |  |
| 1440 company missing date blocked | PASS |  |
| 1440 company direct handoff | PASS |  |
| 1440 owner direct handoff | PASS |  |
| 1440 corporate direct handoff | PASS |  |
| 1440 relocation defaults 14 | PASS |  |
| 1440 relocation direct handoff | PASS |  |
| 1440 relocation unsent saved | PASS |  |
| 1440 arrival checklist toggles | PASS |  |

## Screenshot evidence

Temporary verification screenshots were captured under `/tmp/browser/release/` (sandbox-only, not persistent repository assets). SHA-256 fingerprints below record the inspected stable evidence; temporary paths are not user attachments.

| Screenshot | SHA-256 |
|---|---|
| 360-gallery-dialog.png | a0806d9a94dde765c14f894275e11fdd1f678396d6aaf2542591db4212584e7c |
| 1440-gallery-dialog.png | 8ff3d1117faab5e6d62a9287004ac4debdb511de9d052108f1b8ed70334c6070 |
| 1440-00-home.png | 077b25eccee74c28a93e0ae623546912d3ace1b7c87f9a341cf2d208f6a6d177 |
| 390-09-companies.png | 2b7f7a99aadf7a9b01460086afb3eb375bb4b36b08492a6fe7096110b8b4c541 |
| decision-1440.png | 46b70a15181d7de75939f43aba1b94ae3b7385dd8c688fd13549c90f040452c2 |
| decision-390.png | 96f2c5b607e0a9f83554844cf927ddf02bd0004bdcbf89889992911577c2c681 |
| fields-360.png | ca7621f933bc0350ed6fb29d3bd6563e96060beac71e1bdc88fd2a215c750a37 |

## Commit

The release implementation, tests and this report are included in the commit titled **Finish truthful stay requests and verify the remix release**. No publish action was invoked.
