# VetASAP 🐾

A free web app for veterinarians: one feed of the newest ASAP / early-view papers from many publishers.

- **Feed ("For you")**: the newest papers from the journals you follow, with journal filter chips across the top. Favorites and swipes personalise the ranking and pull in similar papers from other journals. Journal feeds (tap a chip) are always newest first, with no algorithm.
- **Paper cards**: title, then authors, then the abstract behind a "Show abstract" tap, then keywords and a clickable DOI. Tap an author to see their affiliation with the country in parentheses, plus ORCID, e-mail and group or institution web pages when these are publicly available.
- **Swipe**: swipe right (or 👍) to follow a paper's topic and get more like it; swipe left (or 👎) to see fewer. Works in the list and in a Tinder-style card deck.
- **Journals panel**: choose which of 33 veterinary journals appear in your feed. Star journals to pin them first.
- **Search**: by anything, title, author (with autocomplete), keyword or DOI, with year range and scope. Best-match ranking also finds similar wording. Tap 🔍 on a card to find similar papers.
- **Alerts**: rules for keywords, authors, journals or topics. New matches are collected **once a week** into an inbox, and signed-in users can get them by **e-mail every Monday**, even with the app closed.
- **Accounts**: e-mail + password with e-mail verification (Supabase). Favorites, journals, interests and alerts sync across devices. Users can delete their account and all its data. Without an account, everything is saved in the browser.
- **Install as an app**: on Android (Chrome), desktop Chrome/Edge and iPhone (Safari → Add to Home Screen) VetASAP installs with its own icon and opens full screen. Phones are portrait only. Light mode only.

## Data sources

All free, open scholarly APIs:

| Source | Used for |
| --- | --- |
| [OpenAlex](https://openalex.org) | Papers, abstracts, authors, affiliations + country, ORCID, keywords, topics, search |
| [Europe PMC](https://europepmc.org) | Missing abstracts, author e-mails from PubMed affiliations |
| [ORCID public API](https://pub.orcid.org) | Researcher / lab web pages, public e-mails |

Where a paper has no publisher keywords, VetASAP derives them from its title and abstract.

### Shared paper cache

Every 30 minutes GitHub Actions runs `npm run cache`, which downloads the 400 newest papers from all 33 journals (about two weeks) into `data/latest.json` and publishes it with the site. The feed's first screens, the suggestions and most weekly alert checks read this one file, so visitors spend none of their own OpenAlex allowance. Only scrolling past the cached two weeks, searching, opening author details and author alerts call OpenAlex directly.

Without a key, OpenAlex gives each network (IP address) a small free daily budget. Users can paste their own free key under **Account → Data allowance**. Adding an `OPENALEX_API_KEY` repository secret gives the cache job its own allowance.

## Run locally

Needs Node 20+.

```bash
npm install
npm run cache    # optional: build the shared paper cache locally
npm run dev      # http://localhost:5180
npm test         # unit tests
npm run build    # production build in dist/
npm run icons    # regenerate PNG app icons from public/icon.svg
```

## Accounts (Supabase)

The app runs in guest mode until Supabase is configured.

1. Create a free project at [supabase.com](https://supabase.com) (pick an EU region).
2. **SQL Editor → New query**: paste `supabase/schema.sql` and run it. It creates `user_state` (one row per user, row level security), `digest_log` (used only by the e-mail job) and the `delete_my_account()` function. Safe to run again after updates.
3. **Authentication → Sign In / Providers → Email**: keep *Confirm email* on; minimum password length 8.
4. **Authentication → URL Configuration**: *Site URL* `https://fragolarika-lang.github.io/VetASAP/`; add it and `http://localhost:5180/**` to *Redirect URLs*.
5. **Authentication → Emails → SMTP Settings**: connect a real e-mail sender (e.g. Resend). Supabase's built-in sender is limited to a few e-mails an hour.
6. Local: copy `.env.example` to `.env.local` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (Project Settings → API). The anon/publishable key is meant to be public; row level security protects the data. **Never** put the service_role/secret key in the app.

## Weekly e-mail alerts

`.github/workflows/digests.yml` runs `scripts/send-digests.mjs` every Monday at 06:00 UTC. For each verified user who turned on the weekly e-mail in Alerts, it checks their rules and sends new matches through [Resend](https://resend.com). It skips quietly until these repository **secrets** exist:

| Secret | Value |
| --- | --- |
| `SUPABASE_URL` | `https://<project>.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service_role / secret key (server only) |
| `RESEND_API_KEY` | from resend.com |
| `DIGEST_FROM` | e.g. `VetASAP <alerts@your-domain.com>` (a domain verified in Resend) |

Optional: secret `OPENALEX_API_KEY`, variable `APP_URL`. Test with **Actions → E-mail alert digests → Run workflow**.

## Deploy to GitHub Pages

`.github/workflows/deploy.yml` builds and publishes the site on every push to `main` and every 30 minutes (to refresh the paper cache).

1. Repo **Settings → Pages → Source: GitHub Actions**.
2. Repo **Settings → Secrets and variables → Actions → Variables**: add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (without them the site runs in guest mode).
3. Push to `main`. The site appears at `https://fragolarika-lang.github.io/VetASAP/`.

## Project layout

```
src/
  data/journals.ts        journal catalog (OpenAlex source ids), groups, colours
  lib/openalex.ts         OpenAlex client, normalisation, caching, quota handling
  lib/feedCache.ts        reads the shared paper cache
  lib/enrich.ts           Europe PMC + ORCID enrichment
  lib/recommender.ts      content-based ranking for the main feed
  lib/alerts.ts           weekly alert rules → inbox
  lib/account.ts          Supabase auth, sync, account deletion
  lib/install.ts          install-as-app support
  lib/fx.ts               vet-themed animations
  hooks/useFeed.ts        paging, suggestions, ranking
  components/             UI (feed, card, author sheet, search, alerts, account…)
public/sw.js              service worker (offline shell, installability)
scripts/                  cache builder, e-mail digests, icon generator
supabase/schema.sql       database tables, row level security, delete-account function
```
