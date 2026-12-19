<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Explore architecture
- Catalogue records live in MongoDB `properties` and reach the site through `GET /api/properties` (`catalogue.ts` store + `useCatalogue`); never hardcode property records in client code. `backend/prisma/seed-data/catalogue.json` is seed/test data only. Shared request/date/search rules stay in `inventory.ts`; exact quotes and date availability remain unknown so all journeys stay truthful.
- Keep Explore routes as thin typed adapters; the `/explore` parent renders Outlet and shared presentation lives in feature modules to avoid duplicate shells.
- Persist only saved IDs, comparison IDs and non-sensitive unsent plans in a versioned browser provider; never mark contact handoffs as sent because external delivery cannot be verified.
- Property photographs are dynamic data: store them inline in MongoDB `properties.photos` as base64 data URLs (seed originals live in `backend/prisma/seed-data/images/`, never in `public/`). Only static assets belong in `public/`: brand/icons and the home page's decorative photos (`public/images/landing/`, which never fetches from the backend). Keep `sourceUrl` fields empty and never render outbound source links. Galleries must never borrow images from other properties.

## Brand
- The site name is TOLIV (favicon and header mark: `public/favicon.svg`). Never put the former brand name, its domains or its booking links in shipped code, copy, comments, tests or browser storage keys; a production build's client output must contain no reference to it.
- Browser storage keys use the `toliv-` prefix.

- Build every enquiry with the shared WhatsApp URL builder; stay-detail requests validate dates before an explicit outbound click, while context-only enquiries omit unknown fields. This keeps handoffs consistent without inventing delivery.
- Canonical listing links use the current project preview origin until a published primary domain exists; strip queries and fragments so shared links never carry profile/search data.
- Treat official card facts as property-specific and page-level statements as locality guidance only; never infer room facilities or proximity from photographs.

## Local-only Operations Console
- Keep /admin in an isolated layout and versioned browser provider; customer catalogue and selections are never written by admin actions, so local training cannot change public stay facts.
- Normalize training entities and enforce all mutations through pure validated operations in the admin model; availability is unknown without a date cell, and reservations require an approved date-specific quote and explicit action.
- Treat admin roles as configuration only, not security; no real PII, backend writes, messaging integrations or publication until verified server-side staff auth and deployment access controls exist.

## Local training finance
- Keep pricing rules, invoice ledgers and integer-paise arithmetic in the isolated finance model, extending existing quotations with immutable snapshots; this prevents rate revisions from rewriting approved offers or issued documents.
- Preserve the version-1 operations envelope and migrate its missing finance sub-schema to version 2 on browser load; this retains legacy records and customer storage isolation.
- Financial issue, credit, collection and void actions clear undo history; issued documents must not disappear through general-purpose undo.
- Use generic training share intents only, never the configured customer routing phone; this avoids transmitting real contact details during local training.

## Acquisition landing
- `/stay-request` renders outside ExploreShell and must never show property names, cards, photos, prices or availability; ad traffic is requirement-first.
- Budget preferences live in `budget.ts` (bands lower-inclusive/upper-exclusive, open final band, basis per unit vs group); they are request text only, never quotes or filters, and legacy `budget` keeps its total-INR meaning.
- Amenity/deposit options live in `amenities.ts` as customer preferences only; never render them as property inclusions or derive deposit amounts. Keeps verified facts separate from wishes.
- Requirement messages use `buildRequirementUrl`; only whitelisted UTM keys are appended and form data never enters the page URL.
