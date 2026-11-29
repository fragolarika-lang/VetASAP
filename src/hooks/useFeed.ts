import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { InterestProfile, Paper } from '../types';
import { ALL_JOURNAL_IDS } from '../data/journals';
import { fetchLatest, fetchWorks, filter, isResearchPaper, orIds, PAPER_TYPES, QuotaError } from '../lib/openalex';
import { HIDE_BELOW, rank, topInterests, type Ranked } from '../lib/recommender';
import { daysAgoIso, todayIso } from '../lib/text';
import { loadFeedCache } from '../lib/feedCache';

interface FeedOptions {
  journalIds: string[];
  /** Main feed: personalised ranking + suggestions. Journal feeds: newest first. */
  personalised: boolean;
  researchOnly: boolean;
  profile: InterestProfile;
  swiped: Record<string, 1 | -1>;
}

export interface FeedResult {
  items: Ranked[];
  hidden: Ranked[];
  loading: boolean;
  error: string | null;
  done: boolean;
  loadMore: () => void;
  refresh: () => void;
  suggestionsCount: number;
}

const MIN_BATCH = 10;
/** Papers shown per screen when they come from the shared cache. */
const PAGE_SIZE = 40;
const MAX_SUGGESTIONS = 20;

export function useFeed(o: FeedOptions): FeedResult {
  const [batches, setBatches] = useState<Paper[][]>([]);
  // 'cache' = start from the shared cache file, then OpenAlex page numbers
  const [cursor, setCursor] = useState<string | undefined>('cache');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<Paper[]>([]);
  const [nonce, setNonce] = useState(0);
  const abortRef = useRef<AbortController | null>(null);
  const seen = useRef(new Set<string>());
  /** Cached papers not shown yet. */
  const queue = useRef<Paper[]>([]);
  /** Live OpenAlex requests only fetch papers older than the cache. */
  const until = useRef<string | undefined>(undefined);

  const key = `${o.journalIds.join('|')}::${o.researchOnly}::${nonce}`;

  const loadPage = useCallback(
    async (from: string | undefined, reset: boolean) => {
      if (o.journalIds.length === 0 || (!from && queue.current.length === 0)) return;
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setLoading(true);
      setError(null);
      try {
        let next: string | undefined = from;
        const collected: Paper[] = [];
        // First screen: the shared cache (free). Older papers: live OpenAlex.
        if (next === 'cache') {
          next = '1';
          const cache = await loadFeedCache();
          if (cache) {
            until.current = cache.oldest;
            const wanted = new Set(o.journalIds);
            for (const p of cache.papers) {
              if (!wanted.has(p.journalId ?? '') || seen.current.has(p.id)) continue;
              if (o.researchOnly && !isResearchPaper(p)) continue;
              seen.current.add(p.id);
              queue.current.push(p);
            }
          }
        }
        while (collected.length < PAGE_SIZE && queue.current.length) collected.push(queue.current.shift()!);
        // Keep fetching until a filtered batch is worth showing.
        for (let i = 0; i < 4 && next && collected.length < MIN_BATCH; i++) {
          const page = await fetchLatest(o.journalIds, { cursor: next, requireAbstract: o.researchOnly, perPage: 50, until: until.current }, ctrl.signal);
          for (const p of page.papers) {
            if (seen.current.has(p.id)) continue;
            if (o.researchOnly && !isResearchPaper(p)) continue;
            seen.current.add(p.id);
            collected.push(p);
          }
          next = page.papers.length ? page.nextCursor : undefined;
        }
        setBatches((b) => (reset ? [collected] : [...b, collected]));
        setCursor(next);
      } catch (e) {
        if (e instanceof QuotaError) setError(e.message);
        else if ((e as Error).name !== 'AbortError') setError('Could not load papers. Check your connection and try again.');
      } finally {
        if (abortRef.current === ctrl) setLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );

  // (Re)load when the journal set or filters change.
  useEffect(() => {
    seen.current = new Set();
    queue.current = [];
    until.current = undefined;
    setBatches([]);
    setCursor('cache');
    loadPage('cache', true);
    return () => abortRef.current?.abort();
  }, [loadPage]);

  // Suggestions from outside the loaded pages, driven by what the user liked.
  const interests = useMemo(() => topInterests(o.profile), [o.profile]);
  // Order-insensitive, so re-weighting alone does not trigger new (costly) searches.
  const interestKey = o.personalised ? JSON.stringify([...interests.keywords].sort().concat([...interests.terms].sort(), [...interests.topics].sort())) : '';
  useEffect(() => {
    if (!o.personalised || (!interests.keywords.length && !interests.topics.length && !interests.terms.length)) {
      setSuggestions([]);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const followed = new Set(o.journalIds);
        const out = new Map<string, Paper>();
        const cache = await loadFeedCache();
        if (cache) {
          // Free: rank the shared cache (all 33 journals) against the user's interests.
          for (const p of cache.papers)
            if (!o.researchOnly || isResearchPaper(p)) out.set(p.id, { ...p, suggested: !followed.has(p.journalId ?? '') });
        } else {
        const catalog = `primary_location.source.id:${orIds(ALL_JOURNAL_IDS)}`;
        const base = filter(catalog, PAPER_TYPES, 'has_abstract:true', `to_publication_date:${todayIso()}`);
        const phrases = interests.keywords.length ? interests.keywords : interests.terms;
        const reqs: Promise<{ papers: Paper[] }>[] = [];
        if (phrases.length) {
          reqs.push(
            fetchWorks(
              {
                filter: filter(base, `from_publication_date:${daysAgoIso(60)}`),
                search: phrases.map((k) => `"${k.replace(/"/g, '')}"`).join(' OR '),
                perPage: 30,
              },
              ctrl.signal,
            ),
          );
        }
        if (interests.topics.length) {
          reqs.push(
            fetchWorks(
              {
                filter: filter(base, `topics.id:${interests.topics.join('|')}`, `from_publication_date:${daysAgoIso(45)}`),
                sort: 'publication_date:desc',
                perPage: 30,
              },
              ctrl.signal,
            ),
          );
        }
        const pages = await Promise.all(reqs.map((r) => r.catch(() => ({ papers: [] as Paper[] }))));
        for (const pg of pages)
          for (const p of pg.papers)
            if (!out.has(p.id) && (!o.researchOnly || isResearchPaper(p))) out.set(p.id, { ...p, suggested: !followed.has(p.journalId ?? '') });
        }
        // Keep only the closest matches so suggestions never crowd out followed journals.
        const best = rank([...out.values()], o.profile)
          .filter((r) => r.affinity > 0.15)
          .slice(0, MAX_SUGGESTIONS)
          .map((r) => r.paper);
        if (!ctrl.signal.aborted) setSuggestions(best);
      } catch {
        /* suggestions are best-effort */
      }
    }, 1200);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interestKey, o.personalised, o.journalIds.join('|'), o.researchOnly]);

  const { items, hidden } = useMemo(() => {
    if (!o.personalised) {
      const all = batches.flat().map((paper) => ({ paper, score: 0, affinity: 0 }));
      return { items: all, hidden: [] as Ranked[] };
    }
    const shown: Ranked[] = [];
    const tucked: Ranked[] = [];
    const used = new Set<string>();
    batches.forEach((batch, i) => {
      // suggestions are blended into the first screen; later pages rank on their own
      const pool = i === 0 ? [...batch, ...suggestions.filter((s) => !batch.some((b) => b.id === s.id))] : batch;
      for (const r of rank(pool, o.profile)) {
        if (used.has(r.paper.id)) continue;
        used.add(r.paper.id);
        if (o.swiped[r.paper.id] === -1 || r.affinity < HIDE_BELOW) tucked.push(r);
        else shown.push(r);
      }
    });
    return { items: shown, hidden: tucked };
  }, [batches, suggestions, o.personalised, o.profile, o.swiped]);

  return {
    items,
    hidden,
    loading,
    error,
    done: !cursor && !loading && queue.current.length === 0,
    loadMore: () => !loading && loadPage(cursor, false),
    refresh: () => setNonce((n) => n + 1),
    suggestionsCount: o.personalised ? suggestions.filter((s) => items.some((i) => i.paper.id === s.id)).length : 0,
  };
}
