// OpenAlex (https://openalex.org) is free, needs no key, allows browser requests
// and indexes every major publisher, so it is the backbone of the feed.
import type { Affiliation, Author, Paper } from '../types';
import { journalById } from '../data/journals';
import { abstractFromInvertedIndex, bareDoi, bareOrcid, cleanAbstract, extractKeyphrases, shortId, todayIso } from './text';

const BASE = 'https://api.openalex.org';
const SELECT = [
  'id',
  'doi',
  'display_name',
  'publication_date',
  'type',
  'abstract_inverted_index',
  'authorships',
  'keywords',
  'primary_location',
  'topics',
  'open_access',
].join(',');

/* ---------- raw response shapes (only the fields we read) ---------- */

interface RawInstitution {
  id: string;
  display_name: string;
  country_code?: string | null;
}
interface RawAuthorship {
  author: { id?: string | null; display_name: string; orcid?: string | null };
  institutions?: RawInstitution[];
  countries?: string[];
  is_corresponding?: boolean;
  raw_affiliation_strings?: string[];
  affiliations?: { raw_affiliation_string: string; institution_ids?: string[] }[];
}
export interface RawWork {
  id: string;
  doi?: string | null;
  display_name?: string | null;
  publication_date: string;
  type?: string;
  abstract_inverted_index?: Record<string, number[]> | null;
  /** Plain-text abstract, used by the shared cache file instead of the index. */
  abstract?: string;
  authorships?: RawAuthorship[];
  keywords?: { display_name: string; score: number }[];
  primary_location?: {
    landing_page_url?: string | null;
    source?: { id: string; display_name: string } | null;
  } | null;
  topics?: { id: string; display_name: string; score: number }[];
  open_access?: { is_oa?: boolean };
}
interface ListResponse<T> {
  meta: { count: number; next_cursor?: string | null };
  results: T[];
}

/* ---------- normalization ---------- */

function normalizeAuthor(a: RawAuthorship): Author {
  const instById = new Map((a.institutions ?? []).map((i) => [i.id, i]));
  const affiliations: Affiliation[] = [];

  if (a.affiliations?.length) {
    for (const af of a.affiliations) {
      const inst = af.institution_ids?.map((id) => instById.get(id)).find(Boolean);
      affiliations.push({
        name: af.raw_affiliation_string,
        country: inst?.country_code ?? (a.countries?.length === 1 ? a.countries[0] : undefined),
        institutionId: inst ? shortId(inst.id) : undefined,
      });
    }
  } else if (a.raw_affiliation_strings?.length) {
    const only = a.institutions?.length === 1 ? a.institutions[0] : undefined;
    for (const raw of a.raw_affiliation_strings) {
      affiliations.push({
        name: raw,
        country: only?.country_code ?? (a.countries?.length === 1 ? a.countries[0] : undefined),
        institutionId: only ? shortId(only.id) : undefined,
      });
    }
  } else {
    for (const inst of a.institutions ?? []) {
      affiliations.push({ name: inst.display_name, country: inst.country_code ?? undefined, institutionId: shortId(inst.id) });
    }
  }

  return {
    id: a.author.id ? shortId(a.author.id) : undefined,
    name: a.author.display_name,
    orcid: bareOrcid(a.author.orcid),
    affiliations,
    corresponding: a.is_corresponding,
  };
}

export function normalizeWork(w: RawWork): Paper {
  const sourceId = w.primary_location?.source ? shortId(w.primary_location.source.id) : undefined;
  const journal = journalById(sourceId);
  const doi = bareDoi(w.doi);
  const title = (w.display_name ?? 'Untitled').replace(/<[^>]+>/g, '');
  const abstract = abstractFromInvertedIndex(w.abstract_inverted_index) ?? cleanAbstract(w.abstract);
  const tagged = (w.keywords ?? [])
    .filter((k) => k.score >= 0.3)
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
    .map((k) => k.display_name);
  // Every card gets keywords: top up untagged papers from the title and abstract.
  const keywords = tagged.length >= 3 ? tagged : [...tagged, ...extractKeyphrases(title, abstract, 6 - tagged.length).filter((k) => !tagged.some((t) => t.toLowerCase() === k))];
  return {
    id: shortId(w.id),
    doi,
    title,
    date: w.publication_date,
    journalId: sourceId,
    journalName: journal?.name ?? w.primary_location?.source?.display_name ?? 'Unknown journal',
    authors: (w.authorships ?? []).map(normalizeAuthor),
    abstract,
    keywords,
    topics: (w.topics ?? []).slice(0, 3).map((t) => ({ id: shortId(t.id), name: t.display_name })),
    url: w.primary_location?.landing_page_url ?? (doi ? `https://doi.org/${doi}` : undefined),
    openAccess: w.open_access?.is_oa,
    type: w.type,
  };
}

/* ---------- requests ---------- */

// OpenAlex meters keyless use per IP address (about 1,000 list requests or
// 100 searches a day). A user can add their own free key in Account.
const KEY_STORAGE = 'vetasap-openalex-key';

export function getOpenAlexKey(): string {
  try {
    return localStorage.getItem(KEY_STORAGE) ?? '';
  } catch {
    return '';
  }
}

export function setOpenAlexKey(key: string) {
  try {
    if (key.trim()) localStorage.setItem(KEY_STORAGE, key.trim());
    else localStorage.removeItem(KEY_STORAGE);
  } catch {
    /* storage unavailable */
  }
  cache.clear();
}

export class QuotaError extends Error {
  constructor(resetSeconds?: number) {
    const hours = resetSeconds ? Math.ceil(resetSeconds / 3600) : undefined;
    super(
      `The free daily OpenAlex allowance for your network is used up${hours ? ` (resets in about ${hours} h)` : ''}. ` +
        'Add your own free OpenAlex key in Account to keep going.',
    );
    this.name = 'QuotaError';
  }
}

/** Short-lived response cache: tab switches and re-renders cost nothing. */
const CACHE_TTL = 10 * 60 * 1000;
const cache = new Map<string, { t: number; data: unknown }>();

function cacheGet<T>(key: string): T | undefined {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < CACHE_TTL) return hit.data as T;
  try {
    const raw = sessionStorage.getItem('oa:' + key);
    if (raw) {
      const s = JSON.parse(raw) as { t: number; data: T };
      if (Date.now() - s.t < CACHE_TTL) {
        cache.set(key, s);
        return s.data;
      }
    }
  } catch {
    /* ignore */
  }
  return undefined;
}

function cacheSet(key: string, data: unknown) {
  const entry = { t: Date.now(), data };
  cache.set(key, entry);
  try {
    sessionStorage.setItem('oa:' + key, JSON.stringify(entry));
  } catch {
    // storage full: drop older entries and carry on
    try {
      for (const k of Object.keys(sessionStorage)) if (k.startsWith('oa:')) sessionStorage.removeItem(k);
    } catch {
      /* ignore */
    }
  }
}

async function get<T>(path: string, params: Record<string, string | number | undefined>, signal?: AbortSignal): Promise<T> {
  const url = new URL(BASE + path);
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') url.searchParams.set(k, String(v));
  const cacheKey = url.pathname + url.search;
  const cached = cacheGet<T>(cacheKey);
  if (cached) return cached;
  const key = getOpenAlexKey();
  if (key) url.searchParams.set('api_key', key);

  let lastErr: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, { signal });
      if (res.status === 429) {
        const remaining = Number(res.headers.get('X-RateLimit-Remaining') ?? '1');
        const reset = Number(res.headers.get('X-RateLimit-Reset') ?? res.headers.get('Retry-After') ?? '0');
        // budget exhausted: retrying will not help
        if (remaining <= 0 || reset > 120) throw new QuotaError(reset || undefined);
        throw new Error('OpenAlex 429');
      }
      if (res.status >= 500) throw new Error(`OpenAlex ${res.status}`);
      if (!res.ok) throw new Error(`OpenAlex ${res.status}: ${(await res.text()).slice(0, 200)}`);
      const data = (await res.json()) as T;
      cacheSet(cacheKey, data);
      return data;
    } catch (e) {
      if ((e as Error).name === 'AbortError' || e instanceof QuotaError) throw e;
      lastErr = e;
      await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
    }
  }
  throw lastErr;
}

/** Build an OpenAlex filter string from parts, dropping empty ones. */
export function filter(...parts: (string | false | undefined | null)[]): string {
  return parts.filter(Boolean).join(',');
}

export const orIds = (ids: string[]) => ids.slice(0, 100).join('|');

export interface Page {
  papers: Paper[];
  /** Next page number as a string, or undefined at the end. */
  nextCursor?: string;
  total: number;
}

export interface WorksQuery {
  filter: string;
  search?: string;
  sort?: string;
  perPage?: number;
  /**
   * Page number as a string ("1", "2", …). OpenAlex only allows cursor paging
   * with an API key; numbered pages reach the first 10,000 results without one.
   */
  cursor?: string;
}

export async function fetchWorks(q: WorksQuery, signal?: AbortSignal): Promise<Page> {
  const page = Math.max(1, Number(q.cursor) || 1);
  const perPage = q.perPage ?? 30;
  const data = await get<ListResponse<RawWork>>(
    '/works',
    {
      filter: q.filter,
      search: q.search,
      sort: q.sort,
      per_page: perPage,
      page,
      select: SELECT,
    },
    signal,
  );
  return {
    papers: data.results.map(normalizeWork),
    nextCursor: data.results.length === perPage && page * perPage < Math.min(data.meta.count, 10_000) ? String(page + 1) : undefined,
    total: data.meta.count,
  };
}

/** Research-paper types; leaves out editorials, errata and letters. */
export const PAPER_TYPES = 'type:article|review';

/**
 * Some journals (e.g. Veterinary Record) file news, obituaries and opinion
 * as "article" with a short standfirst as abstract. Real papers in the
 * catalog have at least two authors and an abstract of 120+ words.
 */
export function isResearchPaper(p: Paper): boolean {
  if (!p.abstract) return false;
  const words = p.abstract.split(/\s+/).length;
  return p.authors.length >= 2 && words >= 120;
}

/** The newest papers from a set of journals, newest first. */
export function fetchLatest(
  journalIds: string[],
  opts: { cursor?: string; requireAbstract?: boolean; perPage?: number; since?: string; until?: string },
  signal?: AbortSignal,
): Promise<Page> {
  return fetchWorks(
    {
      filter: filter(
        `primary_location.source.id:${orIds(journalIds)}`,
        PAPER_TYPES,
        `to_publication_date:${opts.until ?? todayIso()}`,
        opts.since && `from_publication_date:${opts.since}`,
        opts.requireAbstract && 'has_abstract:true',
      ),
      sort: 'publication_date:desc',
      perPage: opts.perPage ?? 30,
      cursor: opts.cursor,
    },
    signal,
  );
}

export async function fetchWork(id: string, signal?: AbortSignal): Promise<Paper> {
  const key = id.startsWith('10.') ? `doi:${id}` : id;
  const w = await get<RawWork>(`/works/${encodeURIComponent(key)}`, { select: SELECT }, signal);
  return normalizeWork(w);
}

/* ---------- autocomplete (search + alert rule pickers) ---------- */

export interface Suggestion {
  id: string;
  label: string;
  hint?: string;
}

interface RawAutocomplete {
  results: { id: string; display_name: string; hint?: string | null; works_count?: number }[];
}

export async function autocomplete(kind: 'authors' | 'topics' | 'keywords', q: string, signal?: AbortSignal): Promise<Suggestion[]> {
  if (q.trim().length < 2) return [];
  const data = await get<RawAutocomplete>(`/autocomplete/${kind}`, { q }, signal);
  return data.results.slice(0, 8).map((r) => ({ id: shortId(r.id), label: r.display_name, hint: r.hint ?? undefined }));
}

/* ---------- authors & institutions (author popover) ---------- */

export interface InstitutionInfo {
  name: string;
  homepage?: string;
  country?: string;
}

const instCache = new Map<string, Promise<InstitutionInfo | undefined>>();

export function fetchInstitution(id: string): Promise<InstitutionInfo | undefined> {
  if (!instCache.has(id)) {
    instCache.set(
      id,
      get<{ display_name: string; homepage_url?: string | null; country_code?: string | null }>(`/institutions/${id}`, {
        select: 'display_name,homepage_url,country_code',
      })
        .then((r) => ({ name: r.display_name, homepage: r.homepage_url ?? undefined, country: r.country_code ?? undefined }))
        .catch(() => undefined),
    );
  }
  return instCache.get(id)!;
}
