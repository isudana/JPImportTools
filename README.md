# JP Import Tools

A utility toolkit for Japanese used car importers — accessible from anywhere, deployed on Vercel, backed by Supabase. Starts with a **Grade Search** utility: quick links to each manufacturer's official chassis-number-to-grade lookup portal.

## 1. Create a Supabase project

1. Go to [supabase.com](https://supabase.com), sign up, and create a new project (free tier is fine).
2. Open **SQL Editor**, paste in the full contents of [`supabase/schema.sql`](supabase/schema.sql), and run it. This creates the `chassis_year_ranges` reference table (used by YOM Lookup), the `vehicle_reference_prices` table (used by the Tax Calculator and Quotation Generator), the `app_settings` singleton row (default exchange rates), and the `profiles`/role infrastructure (see **Users & roles** below), seeded with data. Safe to re-run any time — `profiles` is guarded and never dropped (so re-running never wipes accounts or roles), everything else is dropped and recreated.
3. Go to **Authentication → Providers** and make sure Email is enabled. Add the first user manually from the dashboard (**Authentication → Users → Add user**) — that first account automatically becomes an enabled Admin. (Supabase's own "allow public sign-ups" toggle doesn't apply here — this app's `/register` page creates accounts server-side via the service-role key, not Supabase's public sign-up flow, specifically so new accounts land disabled until an admin approves them.)
4. Go to **Project Settings → API** and copy the **Project URL**, **anon public** key, and **service_role** key (Settings → API → Project API keys).

## 2. Configure environment variables

```bash
cp .env.example .env.local
```

Fill in `.env.local` with the three Supabase values from step 1. `SUPABASE_SERVICE_ROLE_KEY` is server-only (no `NEXT_PUBLIC_` prefix, so it's never sent to the browser) — it's what lets Admins create/delete users from Settings. The file is git-ignored, so none of this gets committed.

For the **Auction Sheet Analyzer**, get a free `GEMINI_API_KEY` from [Google AI Studio](https://aistudio.google.com/apikey) and add it too — it's also server-only.

For **self-registration notifications** (see **Users & roles** below), get a free `RESEND_API_KEY` from [resend.com](https://resend.com) and add it — this is what emails admins when someone requests access. `RESEND_FROM_EMAIL` is optional and defaults to Resend's shared sandbox sender (`onboarding@resend.dev`), which works without any setup but is only reliable for testing; verify your own domain in Resend for real production use. If `RESEND_API_KEY` is left blank, registration still works — the app just skips sending the notification (logged server-side), so admins would need to check Settings → Users manually.

## 3. Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and sign in with a user you created in Supabase.

## 4. Dashboard

Signing in (or opening the app at all — the root URL, and the "JP ImportTools" brand in the nav bar, both go here) lands on the **Dashboard**, an at-a-glance overview with three widgets. It's not a separate menu item — it's just what "/" shows.

1. **Utilities & Resources by import stage** — Estimation, Selecting the Vehicle, Shipping, Clearance, and RMV Registration, each showing the relevant utilities and resource links. Pulls directly from the same `UTILITIES` and `RESOURCES` arrays used by the Utilities page and Resources page (exported from those files), grouped by stage — so there's one source of truth for each entry's title/icon/link.
2. **Current rates** — the live Customs Exchange Rate (JPY) (see below), the live LC rate (BOC's JPY Telegraphic Transfer selling rate, from [boc.lk/rates-tariff](https://www.boc.lk/rates-tariff)), and the TT rate (BOC rate + 0.05). Below them, a **JPY to LKR Rate Trend** chart (1M / 6M / 1Y) plots CBSL's daily indicative rate alongside the BOC LC rate. CBSL's last year comes from the data feed behind [CBSL's JPY/LKR chart](https://www.cbsl.gov.lk/en/rates-and-indicators/exchange-rates/jpy-lkr-indicative-rate-chart); BOC publishes no history, so its line builds up one day at a time from when tracking started. Both are stored in the `exchange_rate_history` table and kept up to date by a daily Supabase cron job (see **Daily rate refresh** below).
3. **Quick Vehicle Check** — enter a chassis code + serial number to get the YOM and a direct link to the matched manufacturer's grade search site (same logic as YOM Lookup); optionally upload an auction sheet photo to analyze it (same as Auction Sheet Analyzer, and its extracted chassis/serial/YOM overrides the manual entry if provided); then pick the matching Vehicle Model to see a tentative customs tax, computed from that model's Yellow Book CIF and today's live customs rate. This tentative figure ignores buying price, shipping, and the vehicle's own registration-age discount — it's a quick estimate, not a substitute for the full Tax Calculator or Quotation Generator.

## 5. Utilities

The full utility list also lives on its own page (`/utilities`, linked from the nav bar), separate from the Dashboard's grouped view:

- **Grade Search** (`/grade-search`) — links to the official manufacturer grade-lookup portals for Toyota, Honda, Mazda, Suzuki, Mitsubishi, and Nissan.
- **YOM Lookup** (`/yom-lookup`) — enter a chassis code + serial number to get the vehicle's manufacture year and import eligibility (2024+), backed by the `chassis_year_ranges` table from `supabase/schema.sql`. Once matched, it also shows a "Check Grade" section linking straight to the matched manufacturer's grade search portal (skipping the need to pick from all of them on the Grade Search page) — actually fetching the grade itself still has to be done manually on the manufacturer's own site, since those portals aren't built for programmatic/API access.
- **Vehicle Tax Calculator** (`/tax-calculator`) — estimates Sri Lanka Customs duty (CID, XID, VAT, VEL, LXT, SSCL) from buying price, shipping/handling/insurance, engine capacity/fuel, and exchange rate. Customs CIF is always the higher of the invoiced cost or the Yellow Book reference price for the matched model (from the `vehicle_reference_prices` table), shown explicitly so it's clear which basis was used.
- **Tax Comparison** (`/tax-comparison`) — takes the same inputs as the tax calculator and shows the taxes before 2027 Jan 01 (with SUR, without the value-based part of XID) beside those from that date, with the difference for each. This page is public: it needs no sign-in, and reads the vehicle list and cached Customs rate through `/api/public/tax-comparison`.
- **Quotation Generator** (`/quotation`) — builds a cost quotation for a vehicle purchase: vehicle info (name/grade, capacity, fuel, YOM, colour, auction grade), Japan-side costs (buying price, exporter/importer shipping & handling), and LKR-side costs (LC and TT values converted at their own rates, Bank LC Charges, Clearing Charges, Importer Fee, Tax Amount) summed into a Total Quotation Amount. Selecting a vehicle auto-fills capacity/fuel, LC Value (its Depreciated FOB), Tax Amount (from its Yellow Book CIF), and Exporter Shipping & Handling (its Exporter Base Price + 10% of Buying Price); TT Value auto-fills as Total Cost in Japan minus LC Value. All auto-filled fields stay editable, and recompute live as Buying Price/LC Value change. LC/TT/Customs rates default from Settings and are all shown on the generated quotation. A "Download PDF" button on the generated quotation opens the browser's print dialog (choose "Save as PDF") with a print-only layout — the form and nav bar are hidden, only the quotation prints.
- **Settings** (`/settings`) — Admins can add, edit, and delete the vehicle reference prices used by the Tax Calculator's Yellow Book lookup and the Quotation Generator's auto-fill (CIF derived automatically: `CIF = (Website Value × 100/110) × 0.85 + Shipping & Insurance`; Exporter Base Price is optional — leave blank if unknown), set the default LC/TT/Customs exchange rates, and add/remove users. Everyone else sees the same data read-only.
- **Resources** (`/resources`) — links for sourcing, shipping, exchange rates, and vehicle history (auction sites, shipping schedules, Bank of Ceylon / Sri Lanka Customs rate pages, Japan vehicle history check).
- **Auction Sheet Analyzer** (`/auction-sheet-analyzer`) — **admin-only for the moment** (it calls a paid third-party API; enforced in `/api/auction-sheet` itself, not just hidden in the UI). Upload a photo of a Japanese auction sheet and get back structured, English information rather than one long block of prose:
  - **Vehicle Info** — Model, Grade, Chassis, Model Code, YOM, Displacement, Mileage, and Drivetrain, with **4WD highlighted in a red warning badge** (2WD is shown plainly).
  - **Grades & Marks** — Overall Grade, Interior Grade, and a walkthrough of the damage/condition diagram marks, as its own section.
  - **Available Options** — only the equipment codes (AC, PS, PW, AW, SR, TV, NAV, etc.) actually circled/marked as fitted on this specific vehicle; codes that are printed but not marked are omitted entirely rather than listed as "not available."
  - **Inspector's Report / Notes / Sales Points** — each shown in its own colored callout box when present on the sheet (and simply omitted when a sheet doesn't have that section, rather than fabricating one).
  - **Summary & Red Flags** — a short overall condition summary and cautions, kept brief since the details above now live in their own sections.
  - A **"Translated Sections"** view shows the uploaded photo with small numbered markers roughly pointing at every piece of Japanese text or diagram mark on the sheet — not a curated subset — with a matching numbered list of full, untruncated translations below (nothing shortened, abbreviated, or skipped as "minor"). Markers point at the general area rather than trying to precisely outline each item, since Gemini's exact-boundary bounding boxes turned out unreliable (an earlier version overlaid boxes directly on the text and they were frequently misaligned; loose point markers tolerate that same imprecision far better since they only need to land "close enough").

  The photo is resized in the browser, sent to [`/api/auction-sheet`](src/app/api/auction-sheet/route.ts), analyzed by Google's Gemini API (free tier) via a structured-output schema, and not stored anywhere. Gemini also extracts the chassis code and serial number off the sheet, which the server then cross-checks against the same `chassis_year_ranges` reference data as YOM Lookup — so the manufacture year/import-eligibility verdict comes from that trusted table, not from the model's own guess. Both fields are editable, so a misread or unrecognized chassis can be corrected and re-checked.
- **Clearance Checklist** (`/clearance-checklist`) — a checklist of the documents needed for Temporary VAT and Customs Clearance, with notes (e.g. which items the exporter provides) and links to the relevant forms/templates. Ticks are saved in the browser's local storage only — a personal on-device aid, not shared data — so it's the same for every import rather than tracking a specific vehicle's paperwork. A "Download PDF" button prints the checklist (browser print dialog → Save as PDF).
- **RMV Registration Checklist** (`/rmv-registration-checklist`) — the same kind of checklist, for the documents needed for RMV Registration (MTA-2, Affidavit, import docs, etc.). Also downloadable as a PDF. Both checklist pages share the same rendering/local-storage logic via `src/components/ChecklistView.tsx`.
- **Letter Generator** (`/letter-generator`) — fills in your details once (name, address, email, date, TIN, mobile carrier + number) and generates both Clearance letters at the same time, as a single multi-page PDF: the mobile network stay confirmation request (Mobitel or Dialog, whichever carrier you pick) and the IRD letter of personal use. Linked directly from the Clearance Checklist's "Mobile confirmation letter" and "Letter of personal use" items as a "Generate ✏️" option alongside the original template links — either one opens the same combined generator. Deliberately limited to letters we fully control the content of — the actual government forms (GS-I, MTA-2) and the Affidavit stay as download-and-fill-by-hand, since they're flat PDFs with no fillable fields (auto-filling them would mean guessing fixed X/Y text positions per field, which breaks silently if the agency ever revises the form) and, for the Affidavit specifically, it also needs in-person notarization regardless of how it's filled in.
- **Tax Payment Instructions** (`/tax-payment-instructions`) — step-by-step guide to paying a Sri Lanka Customs assessment through the BOC Flex App (Easy Actions → Bill Payments → New Bill → Sri Lanka Customs), with the exact form fields to fill in from the Assessment notice and an annotated sample notice showing where each value comes from. Also downloadable as a PDF.
- **RO-RO Shipping Schedule** (`/roro-schedule`) — upcoming RO-RO sailings from Japan to Hambantota: company, ship, voyage, Japan port departure date(s) (with cargo cutoff where shown), and Hambantota arrival date, soonest first. Fetched live from [AutoCJ's public shipping schedule](https://autocj.co.jp/japan_shipping?dest=8) (`src/lib/roroSchedule.ts`, `/api/roro-schedule`) and filtered to Hambantota-bound sailings that haven't already departed. This is third-party data we don't operate — if AutoCJ changes their page layout, parsing may break. Each ship has a "Track ↗" link to find it live on MarineTraffic — via a Google site-search rather than a direct MarineTraffic deep link, since MarineTraffic's own vessel search isn't a plain URL-parameter search (their site gates it behind a cookie-consent flow, and a guessed `?keyword=` URL 404s).
- **Customs Exchange Rate (JPY)** (`/customs-exchange-rate`) — this week's official JPY rate, straight from Sri Lanka Customs. Finds the latest "Rates of Exchange" PDF linked from [customs.gov.lk/exchange-rates](https://www.customs.gov.lk/exchange-rates/) (by parsing the "Effective from DD.MM.YYYY" date shown next to each link, not filename order — the site's own filenames aren't consistently dated), downloads it, and extracts the JPY row. These PDFs are scanned gazette notifications with no text layer, so extraction goes through Gemini (which understands PDFs directly, same integration as the Auction Sheet Analyzer) rather than a separate OCR pipeline (`src/lib/customsExchangeRate.ts`, `/api/customs-exchange-rate`). Results are cached in the `customs_exchange_rate_cache` table and only re-fetched once per day (Asia/Colombo time) — a "Refresh" click forces an immediate live re-check regardless of the cache.

More utilities will be added under `src/app/(app)/`.

## 6. Users & roles

Every account has a role, `ADMIN` or `USER` (read-only), and an `enabled` flag, both stored in a `profiles` table auto-created for each `auth.users` row.

- The very first account ever created (typically added via the Supabase dashboard per step 3 above) automatically becomes an enabled `ADMIN` — there's always at least one admin on a fresh project, and nobody is needed to approve them since no other admin exists yet.
- From then on, **Settings → Users** is where Admins add or remove accounts, change roles, and enable/disable accounts. Adding a user there sets a temporary password and role directly (via `/api/users`, which uses the service-role key server-side — regular users can't call it) and enables the account immediately, since an admin creating it there already **is** the approval.
- **Self-registration**: anyone can request access at `/register` (linked from the login page) without an invite. This creates the account via `/api/register` (public, no auth required) with role `USER` and **`enabled = false`** — they can't sign in yet. All current admins get an email (see `RESEND_API_KEY` above) linking to Settings → Users, where the new row is highlighted and shows a "Pending — click to enable" button. Until an admin clicks it, signing in redirects the user to a "pending approval" page instead of the app (enforced both there and server-side in every API route, so it holds even if someone bypasses the UI). Clicking that button (`PATCH /api/users`, admin-only) enables the account and emails the user directly, letting them know their account is active with a link to sign in.
- `USER` accounts can use every utility except the Auction Sheet Analyzer (**admin-only for the moment**, since it calls a paid third-party API — enforced in `/api/auction-sheet` itself, not just hidden in the UI), but can't add/edit/delete vehicle reference prices, change the default exchange rates, or manage other users — Settings renders those sections read-only for them. This is enforced both in the UI and at the database level (Postgres RLS policies check `current_user_role() = 'ADMIN'`), so it holds even if someone bypasses the UI.

## 7. Daily rate refresh (Supabase cron)

Rates are also refreshed whenever someone opens the Dashboard, but a daily [Supabase cron job](https://supabase.com/docs/guides/cron) makes sure there's a BOC rate for every day even when nobody does. It calls `/api/cron/refresh-rates`, which fetches BOC's live rate and CBSL's last year of rates and saves them to `exchange_rate_history`. That endpoint has no user session, so it's protected by a shared secret instead.

1. Generate a long random secret (e.g. `openssl rand -hex 32`) and add it as `CRON_SECRET` in `.env.local` and in Vercel's environment variables, then redeploy.
2. In Supabase, go to **Database → Extensions** and enable `pg_cron` and `pg_net`.
3. In the **SQL Editor**, store your deployed app URL and the same secret in Vault, then schedule the job. It runs at 06:30 UTC (12:00 noon Sri Lanka time), after BOC and CBSL have published the day's rates:

   ```sql
   select vault.create_secret('https://your-app.vercel.app', 'app_url');
   select vault.create_secret('<your CRON_SECRET>', 'cron_secret');

   select cron.schedule(
     'refresh-exchange-rates',
     '30 6 * * *',
     $$
     select net.http_get(
       url := (select decrypted_secret from vault.decrypted_secrets where name = 'app_url') || '/api/cron/refresh-rates',
       headers := jsonb_build_object(
         'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
       ),
       timeout_milliseconds := 60000
     );
     $$
   );
   ```

4. Check it's working under **Integrations → Cron** (job run history), or with `select * from net._http_response order by created desc limit 5;` — a successful run returns status `200` with the BOC rate and the number of CBSL rows saved.

## 8. Deploy so it's reachable from anywhere

1. Push this project to a GitHub repository.
2. Go to [vercel.com](https://vercel.com), sign up, and "Import Project" from that repo.
3. Add the same three environment variables under **Settings → Environment Variables**.
4. Deploy. Vercel gives you a public HTTPS URL you can open from any device, anywhere.
