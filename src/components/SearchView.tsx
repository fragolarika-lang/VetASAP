import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Paper } from '../types';
import { ALL_JOURNAL_IDS } from '../data/journals';
import { autocomplete, fetchWork, fetchWorks, filter, orIds, PAPER_TYPES, QuotaError, type Suggestion } from '../lib/openalex';
import { bareDoi } from '../lib/text';
import { useStore } from '../store';
import { PaperCard } from './PaperCard';
import { IconSearch } from './Icons';

type Field = 'all' | 'title' | 'author' | 'keyword' | 'doi';
type Scope = 'followed' | 'catalog' | 'everywhere';
type Sort = 'relevance' | 'newest';

const FIELDS: { id: Field; label: string; placeholder: string }[] = [
  { id: 'all', label: 'Anything', placeholder: 'Topic, title words, species, drug…' },
  { id: 'title', label: 'Title', placeholder: 'Words in the title' },
  { id: 'author', label: 'Author', placeholder: 'Author name, e.g. Bonagura' },
  { id: 'keyword', label: 'Keyword', placeholder: 'e.g. cranial cruciate ligament' },
  { id: 'doi', label: 'DOI', placeholder: '10.1111/jvim.12345' },
];

const thisYear = new Date().getFullYear();

export function SearchView() {
  const seed = useStore((s) => s.searchSeed);
  const followed = useStore((s) => s.data.followedJournals);
  const [field, setField] = useState<Field>('all');
  const [q, setQ] = useState('');
  const [author, setAuthor] = useState<Suggestion | null>(null);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [yearFrom, setYearFrom] = useState('');
  const [yearTo, setYearTo] = useState('');
  const [scope, setScope] = useState<Scope>('catalog');
  const [sort, setSort] = useState<Sort>('relevance');
  const [results, setResults] = useState<Paper[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [cursor, setCursor] = useState<string | undefined>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [heading, setHeading] = useState<string | null>(null);
  const lastQuery = useRef<{ filter: string; search?: string; sort?: string } | null>(null);

  // Author autocomplete
  useEffect(() => {
    if (field !== 'author' || author?.label === q) return setSuggestions([]);
    const ctrl = new AbortController();
    const t = setTimeout(() => autocomplete('authors', q, ctrl.signal).then(setSuggestions).catch(() => undefined), 250);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q, field, author]);

  // Searches started from elsewhere (keyword chips, "find similar", author sheet)
  useEffect(() => {
    if (!seed) return;
    if (seed.q.startsWith('similar:')) {
      runSimilar(seed.q.slice(8));
    } else if (seed.q.startsWith('author:')) {
      const name = seed.q.slice(7);
      setField('author');
      setQ(name);
      setAuthor(null);
      run({ field: 'author', q: name, author: null });
    } else {
      setField('keyword');
      setQ(seed.q);
      run({ field: 'keyword', q: seed.q });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed?.nonce]);

  function scopeFilter(s: Scope) {
    if (s === 'followed') return followed.length ? `primary_location.source.id:${orIds(followed)}` : undefined;
    if (s === 'catalog') return `primary_location.source.id:${orIds(ALL_JOURNAL_IDS)}`;
    return undefined;
  }

  async function execute(query: { filter: string; search?: string; sort?: string }, append = false, from?: string) {
    setLoading(true);
    setError(null);
    try {
      const page = await fetchWorks({ ...query, perPage: 25, cursor: from });
      setResults((r) => (append ? [...r, ...page.papers.filter((p) => !r.some((x) => x.id === p.id))] : page.papers));
      setTotal(page.total);
      setCursor(page.papers.length ? page.nextCursor : undefined);
      lastQuery.current = query;
    } catch (e) {
      setError(e instanceof QuotaError ? e.message : 'Search failed. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }

  async function runSimilar(id: string) {
    setLoading(true);
    setResults([]);
    try {
      const p = await fetchWork(id);
      const terms = p.keywords.slice(0, 5);
      const search = terms.length ? terms.map((k) => `"${k}"`).join(' OR ') : p.title;
      setHeading(`Similar to “${p.title}”`);
      setField('all');
      setQ(terms.join(', '));
      await execute({ filter: filter(scopeFilter('catalog'), PAPER_TYPES, `openalex:!${p.id}`), search });
    } catch {
      setError('Could not load that paper.');
      setLoading(false);
    }
  }

  async function run(o: { field?: Field; q?: string; author?: Suggestion | null } = {}) {
    const f = o.field ?? field;
    const text = (o.q ?? q).trim();
    let chosen = o.author !== undefined ? o.author : author;
    setHeading(null);
    if (!text && !yearFrom && !yearTo) return;

    if (f === 'doi') {
      const doi = bareDoi(text);
      if (!doi) return;
      setLoading(true);
      setError(null);
      try {
        const p = await fetchWork(doi);
        setResults([p]);
        setTotal(1);
        setCursor(undefined);
      } catch {
        setResults([]);
        setTotal(0);
      } finally {
        setLoading(false);
      }
      return;
    }

    if (f === 'author' && !chosen && text) {
      const matches = await autocomplete('authors', text).catch(() => []);
      chosen = matches[0] ?? null;
      if (chosen) setAuthor(chosen);
    }

    const years = yearFrom || yearTo ? `publication_year:${yearFrom || 1900}-${yearTo || thisYear}` : undefined;
    const parts: (string | undefined)[] = [scopeFilter(f === 'author' ? 'everywhere' : scope), PAPER_TYPES, years];
    let search: string | undefined;
    if (f === 'all') search = text || undefined;
    if (f === 'title' && text) parts.push(`title.search:${text.replace(/,/g, ' ')}`);
    if (f === 'keyword' && text) parts.push(`title_and_abstract.search:${JSON.stringify(text.replace(/,/g, ' '))}`);
    if (f === 'author') {
      if (!chosen) {
        setResults([]);
        setTotal(0);
        setError(`No author found for “${text}”.`);
        return;
      }
      parts.push(`authorships.author.id:${chosen.id}`);
      setHeading(`Papers by ${chosen.label}${chosen.hint ? ` · ${chosen.hint}` : ''}`);
    }
    const useRelevance = sort === 'relevance' && (search || f === 'title' || f === 'keyword');
    await execute({ filter: filter(...parts), search, sort: useRelevance ? 'relevance_score:desc' : 'publication_date:desc' });
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setSuggestions([]);
    run();
  };

  const fieldDef = FIELDS.find((x) => x.id === field)!;

  return (
    <div className="search-view">
      <h1 className="large-title">Search</h1>
      <form className="search-form" onSubmit={onSubmit}>
        <div className="segmented wide" role="tablist" aria-label="Search in">
          {FIELDS.map((f) => (
            <button
              type="button"
              key={f.id}
              role="tab"
              aria-selected={field === f.id}
              className={field === f.id ? 'on' : ''}
              onClick={() => {
                setField(f.id);
                setAuthor(null);
              }}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="search-box">
          <IconSearch size={18} />
          <input
            type="search"
            value={q}
            placeholder={fieldDef.placeholder}
            onChange={(e) => {
              setQ(e.target.value);
              if (author) setAuthor(null);
            }}
            aria-label="Search"
            enterKeyHint="search"
          />
          {suggestions.length > 0 && (
            <ul className="suggestions" role="listbox">
              {suggestions.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthor(s);
                      setQ(s.label);
                      setSuggestions([]);
                      run({ q: s.label, author: s });
                    }}
                  >
                    <strong>{s.label}</strong>
                    {s.hint && <span className="muted small"> · {s.hint}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="search-options">
          <label>
            Years
            <span className="year-range">
              <input type="number" inputMode="numeric" min={1900} max={thisYear} placeholder="from" value={yearFrom} onChange={(e) => setYearFrom(e.target.value)} />
              –
              <input type="number" inputMode="numeric" min={1900} max={thisYear} placeholder="to" value={yearTo} onChange={(e) => setYearTo(e.target.value)} />
            </span>
          </label>
          {field !== 'author' && field !== 'doi' && (
            <label>
              In
              <select value={scope} onChange={(e) => setScope(e.target.value as Scope)}>
                <option value="followed">My journals</option>
                <option value="catalog">All VetASAP journals</option>
                <option value="everywhere">All literature</option>
              </select>
            </label>
          )}
          {field !== 'doi' && (
            <label>
              Sort
              <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                <option value="relevance">Best match</option>
                <option value="newest">Newest</option>
              </select>
            </label>
          )}
          <button className="btn primary" type="submit">
            Search
          </button>
        </div>
      </form>

      {heading && <h2 className="results-heading">{heading}</h2>}
      {total !== null && !loading && (
        <p className="muted small">
          {total.toLocaleString()} result{total === 1 ? '' : 's'}
          {sort === 'relevance' && field !== 'author' && field !== 'doi' ? ', closest matches first (includes similar wording)' : ''}
        </p>
      )}
      {error && <p className="error">{error}</p>}

      {results.map((p) => (
        <PaperCard key={p.id} paper={p} />
      ))}

      {loading && <p className="muted center">Searching…</p>}
      {!loading && cursor && results.length > 0 && lastQuery.current && (
        <button className="btn block" onClick={() => execute(lastQuery.current!, true, cursor)}>
          Load more
        </button>
      )}
      {!loading && total === 0 && !error && <p className="muted center">No papers found. Try fewer words or another field.</p>}
      {total === null && !loading && (
        <div className="search-tips muted small">
          <p>Tips:</p>
          <ul>
            <li>“Anything” searches titles and abstracts and ranks close matches, so similar wording is found too.</li>
            <li>Use quotes for exact phrases and OR for alternatives: "mitral valve" OR "MMVD".</li>
            <li>Tap a keyword on any paper to search it, or the magnifier to find similar papers.</li>
          </ul>
        </div>
      )}
    </div>
  );
}
