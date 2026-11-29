// Shared paper cache. Fetches the newest papers from every VetASAP journal in
// a handful of OpenAlex requests and writes public/data/latest.json, which is
// published with the site. Every visitor then loads the first screen from this
// one file instead of spending their own OpenAlex allowance.
//
// Runs in GitHub Actions every 30 minutes (see .github/workflows/deploy.yml).
// Locally: npm run cache   (optional OPENALEX_API_KEY env var)
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const PAGES = 2; // 2 x 200 = up to 400 newest papers across all journals (~2 weeks)
const SELECT = 'id,doi,display_name,publication_date,type,abstract_inverted_index,authorships,keywords,primary_location,topics,open_access';

// Journal ids come straight from the app's catalog, so the two never drift apart.
const catalog = await readFile(new URL('../src/data/journals.ts', import.meta.url), 'utf8');
const ids = [...catalog.matchAll(/id: '(S\d+)'/g)].map((m) => m[1]);
if (ids.length < 10) throw new Error(`Only found ${ids.length} journal ids in journals.ts`);

const today = new Date().toISOString().slice(0, 10);
const key = process.env.OPENALEX_API_KEY?.trim();

function abstractText(index) {
  if (!index) return undefined;
  const words = [];
  for (const [w, positions] of Object.entries(index)) for (const p of positions) words[p] = w;
  return words.filter((w) => w !== undefined).join(' ');
}

/** Keep only what the app reads (see normalizeWork in src/lib/openalex.ts). */
function slim(w) {
  return {
    id: w.id,
    doi: w.doi,
    display_name: w.display_name,
    publication_date: w.publication_date,
    type: w.type,
    // plain text is far smaller than OpenAlex's inverted index
    abstract: abstractText(w.abstract_inverted_index),
    authorships: (w.authorships ?? []).slice(0, 40).map((a) => ({
      author: { id: a.author?.id, display_name: a.author?.display_name, orcid: a.author?.orcid ?? undefined },
      institutions: (a.institutions ?? []).map((i) => ({ id: i.id, display_name: i.display_name, country_code: i.country_code })),
      countries: a.countries,
      is_corresponding: a.is_corresponding || undefined,
      affiliations: a.affiliations?.length
        ? a.affiliations.map((af) => ({ raw_affiliation_string: af.raw_affiliation_string, institution_ids: af.institution_ids }))
        : undefined,
      raw_affiliation_strings: a.affiliations?.length ? undefined : a.raw_affiliation_strings,
    })),
    keywords: (w.keywords ?? []).map((k) => ({ display_name: k.display_name, score: Math.round(k.score * 100) / 100 })),
    primary_location: {
      landing_page_url: w.primary_location?.landing_page_url,
      source: w.primary_location?.source ? { id: w.primary_location.source.id, display_name: w.primary_location.source.display_name } : null,
    },
    topics: (w.topics ?? []).slice(0, 3).map((t) => ({ id: t.id, display_name: t.display_name, score: t.score })),
    open_access: { is_oa: w.open_access?.is_oa },
  };
}

const works = [];
for (let page = 1; page <= PAGES; page++) {
  const url = new URL('https://api.openalex.org/works');
  url.searchParams.set('filter', `primary_location.source.id:${ids.join('|')},type:article|review,to_publication_date:${today}`);
  url.searchParams.set('sort', 'publication_date:desc');
  url.searchParams.set('per_page', '200');
  url.searchParams.set('page', String(page));
  url.searchParams.set('select', SELECT);
  if (key) url.searchParams.set('api_key', key);

  const res = await fetch(url);
  if (!res.ok) throw new Error(`OpenAlex ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  for (const w of data.results) works.push(slim(w));
  if (data.results.length < 200) break;
}

await mkdir(new URL('../public/data/', import.meta.url), { recursive: true });
const out = { generatedAt: new Date().toISOString(), journals: ids.length, count: works.length, works };
await writeFile(new URL('../public/data/latest.json', import.meta.url), JSON.stringify(out));
console.log(`Wrote ${works.length} papers from ${ids.length} journals to public/data/latest.json`);
