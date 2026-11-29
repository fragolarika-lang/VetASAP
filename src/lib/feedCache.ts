// Reads the shared paper cache (data/latest.json) that GitHub Actions rebuilds
// every 30 minutes. Costs nobody any OpenAlex allowance. If the file is missing
// (local development) or stale, callers fall back to live OpenAlex requests.
import type { Paper } from '../types';
import { normalizeWork } from './openalex';

/** Older than this, the cache is ignored and the app asks OpenAlex directly. */
const MAX_AGE_MS = 6 * 60 * 60 * 1000;
/** How long one download is reused while the app stays open. */
const REFRESH_MS = 10 * 60 * 1000;

export interface FeedCache {
  generatedAt: string;
  papers: Paper[];
  /** Oldest publication date in the cache (YYYY-MM-DD). */
  oldest: string;
}

let pending: Promise<FeedCache | null> | null = null;
let loadedAt = 0;

export function loadFeedCache(): Promise<FeedCache | null> {
  if (pending && Date.now() - loadedAt < REFRESH_MS) return pending;
  loadedAt = Date.now();
  pending = fetch(import.meta.env.BASE_URL + 'data/latest.json', { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : null))
    .then((data): FeedCache | null => {
      if (!data?.works?.length) return null;
      if (Date.now() - new Date(data.generatedAt).getTime() > MAX_AGE_MS) return null;
      const papers: Paper[] = data.works.map(normalizeWork);
      const oldest = papers.reduce((m, p) => (p.date < m ? p.date : m), papers[0].date);
      return { generatedAt: data.generatedAt, papers, oldest };
    })
    .catch(() => null);
  return pending;
}
