# VetASAP 🐾

A free web app for veterinarians: one feed of the newest ASAP / early-view papers from many publishers.

- **Feed ("For you")**: the newest papers from the journals you follow, with journal filter chips across the top. Favorites and swipes personalise the ranking and pull in similar papers from other journals. Journal feeds (tap a chip) are always newest first, with no algorithm.
- **Paper cards**: title, then authors, then the abstract behind a "Show abstract" tap, then keywords and a clickable DOI. Tap an author to see their affiliation with the country in parentheses, plus ORCID, e-mail and group or institution web pages when these are publicly available.
- **Swipe**: swipe right (or 👍) to follow a paper's topic and get more like it; swipe left (or 👎) to see fewer. Works in the list and in a Tinder-style card deck.
- **Journals panel**: choose which of 33 veterinary journals appear in your feed. Star journals to pin them first.
- **Search**: by anything, title, author (with autocomplete), keyword or DOI, with year range and scope. Best-match ranking also finds similar wording. Tap 🔍 on a card to find similar papers.
- **Alerts**: rules for keywords, authors, journals or topics. Matching new papers collect in an inbox, with optional browser notifications.
- **Accounts**: e-mail + password with e-mail verification (Supabase). Favorites, journals, interests and alerts sync across devices. Without an account, everything is saved in the browser.
- Phones are portrait only: a "rotate your phone" screen in landscape, and an orientation lock when installed to the home screen. Desktop uses a sidebar + feed layout. Light mode only.

## Data sources

All free, open scholarly APIs, called directly from the browser:

| Source | Used for |
| --- | --- |
| [OpenAlex](https://openalex.org) | Papers, abstracts, authors, affiliations + country, ORCID, keywords, topics, search |
| [Europe PMC](https://europepmc.org) | Missing abstracts, author e-mails from PubMed affiliations |
| [ORCID public API](https://pub.orcid.org) | Researcher / lab web pages, public e-mails |

Where a paper has no publisher keywords, VetASAP derives them from its title and abstract.

**OpenAlex allowance:** without a key, OpenAlex gives each network (IP address) a free daily budget: about 1,000 list requests or 100 searches. One user stays well within that. Many users behind one shared address (a university network, say) can run out. Users can paste their own free key under **Account → Data allowance**; it stays in their browser. Responses are cached for 10 minutes. For a large public launch, see *Next steps*.

## Run locally

Needs Node 20+.

```bash
npm install
npm run dev      # http://localhost:5180
npm test         # unit tests (recommender, text helpers, sync merge)
npm run build    # production build in dist/
```

## Accounts (Supabase)

The app runs in guest mode until Supabase is configured.

1. Create a free project at [supabase.com](https://supabase.com).
2. **SQL Editor → New query**: paste `supabase/schema.sql` and run it. This creates the `user_state` table with row-level security, so each user can only read and write their own row.
3. **Authentication → Providers → Email**: keep *Confirm email* on, so new accounts must verify their address.
4. **Authentication → URL Configuration**: set *Site URL* to where the app is hosted (e.g. `https://fragolarika-lang.github.io/VetASAP/`). Add `http://localhost:5180/` to the redirect URLs for local testing.
5. Copy `.env.example` to `.env.local` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (Settings → API). The anon key is meant to be public; the row-level security policies protect the data.

## Deploy to GitHub Pages

`.github/workflows/deploy.yml` builds and publishes the site on every push to `main`.

1. Repo **Settings → Pages → Source: GitHub Actions**.
2. Repo **Settings → Secrets and variables → Actions → Variables**: add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (optional; without them the site runs in guest mode).
3. Push to `main`. The site appears at `https://<user>.github.io/VetASAP/`.

## Project layout

```
src/
  data/journals.ts        journal catalog (OpenAlex source ids), groups, colours
  lib/openalex.ts         OpenAlex client, normalisation, caching, quota handling
  lib/enrich.ts           Europe PMC + ORCID enrichment
  lib/recommender.ts      content-based ranking for the main feed
  lib/alerts.ts           alert rules → inbox
  lib/account.ts          Supabase auth + sync
  hooks/useFeed.ts        paging, suggestions, ranking
  components/             UI (feed, card, author sheet, search, alerts, account…)
supabase/schema.sql       database table + row-level security
```

## Next steps

- **Shared server cache**: a small scheduled job (e.g. a Supabase Edge Function) that fetches each journal's newest papers every 30 minutes with one OpenAlex key and serves them to everyone. This removes the per-network allowance problem and speeds up first load.
- **Alerts while the app is closed**: the same job checks each user's rules and sends Web Push or e-mail digests.
- **Native iOS app**: this web app is the reference implementation. A SwiftUI version can reuse the same data sources and Supabase backend (building it needs a Mac with Xcode).
