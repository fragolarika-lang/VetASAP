// Text helpers shared by the API normalizers and the recommender.

/** OpenAlex ships abstracts as an inverted index: word -> positions. */
export function abstractFromInvertedIndex(index?: Record<string, number[]> | null): string | undefined {
  if (!index) return undefined;
  const words: string[] = [];
  for (const [word, positions] of Object.entries(index)) {
    for (const p of positions) words[p] = word;
  }
  const text = words.filter((w) => w !== undefined).join(' ');
  return cleanAbstract(text);
}

/** Strip JATS/HTML tags, collapse whitespace and drop a leading "Abstract" label. */
export function cleanAbstract(text?: string | null): string | undefined {
  if (!text) return undefined;
  const t = text
    .replace(/<\/?(jats:)?(p|sec|title|h\d|div|br)[^>]*>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/^\s*(abstract|summary|background)\s*[:.]?\s*/i, '')
    .trim();
  return t.length >= 40 ? t : undefined;
}

export function stripTags(text?: string | null): string {
  return (text ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

const STOP = new Set(
  (
    'a about above after again against all also am an and any are as at be because been before being below between both but by can could did do does doing down during each few for from further had has have having he her here hers him his how i if in into is it its itself just me more most my no nor not now of off on once only or other our ours out over own same she should so some such than that the their them then there these they this those through to too under until up very was we were what when where which while who whom why will with would you your ' +
    // words that appear in nearly every veterinary abstract and carry no topic signal
    'study studies result results method methods conclusion conclusions background objective objectives aim aims animal animals patient patients case cases clinical veterinary vet group groups data using used use based associated association compared comparison significant significantly however may within among total mean median range ci p versus vs new one two three four five first second including include included report reported reports evaluate evaluated evaluation assess assessed analysis analysed analyzed performed showed show shown found observed n year years month months day days time times high higher low lower increase increased decrease decreased effect effects risk factor factors also well whereas although therefore thus et al pilot undergoing underwent describe described novel aim aimed investigate investigated objective purpose provide provided potential'
  ).split(/\s+/),
);

/** Very light stemmer: enough to merge plurals ("dogs" -> "dog"). */
export function stem(word: string): string {
  if (word.length > 5 && word.endsWith('ies')) return word.slice(0, -3) + 'y';
  if (word.length > 4 && word.endsWith('es') && /(ses|xes|ches|shes)$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('s') && !/(ss|us|is)$/.test(word)) return word.slice(0, -1);
  return word;
}

export function tokenize(text?: string): string[] {
  if (!text) return [];
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .split(/[^a-z0-9-]+/)
    .map((w) => w.replace(/^-+|-+$/g, ''))
    .filter((w) => w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w))
    .map(stem);
}

/**
 * Fallback keywords for papers the publisher did not tag: the most telling
 * one- and two-word phrases, favouring words that appear in the title.
 */
export function extractKeyphrases(title: string, abstract: string | undefined, n = 5): string[] {
  const clean = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, ' ')
      .split(/\s+/)
      .filter(Boolean);
  const titleWords = clean(title);
  const absWords = clean(abstract ?? '');
  const ok = (w: string) => w.length > 3 && !STOP.has(w) && !STOP.has(stem(w)) && !/^\d/.test(w);
  const score = new Map<string, number>();
  const bump = (k: string, v: number) => score.set(k, (score.get(k) ?? 0) + v);
  const scan = (words: string[], weight: number) => {
    for (let i = 0; i < words.length; i++) {
      const a = words[i];
      if (!ok(a)) continue;
      bump(a, weight);
      const b = words[i + 1];
      if (b && ok(b)) bump(`${a} ${b}`, weight * 1.8);
    }
  };
  scan(titleWords, 3);
  scan(absWords, 1);
  const ranked = [...score.entries()].filter(([k, v]) => v >= 3 || k.includes(' ')).sort((x, y) => y[1] - x[1]);
  const out: string[] = [];
  for (const [k] of ranked) {
    // skip single words already covered by a chosen phrase (and vice versa)
    if (out.some((o) => o.includes(k) || k.includes(o))) continue;
    out.push(k);
    if (out.length >= n) break;
  }
  return out;
}

const regionNames = typeof Intl !== 'undefined' && 'DisplayNames' in Intl ? new Intl.DisplayNames(['en'], { type: 'region' }) : null;

export function countryName(code?: string): string | undefined {
  if (!code) return undefined;
  try {
    return regionNames?.of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}

export function extractEmail(text?: string): string | undefined {
  const m = text?.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  return m ? m[0].replace(/\.$/, '') : undefined;
}

export function bareDoi(doi?: string | null): string | undefined {
  if (!doi) return undefined;
  return doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').trim() || undefined;
}

export function bareOrcid(orcid?: string | null): string | undefined {
  if (!orcid) return undefined;
  const m = orcid.match(/\d{4}-\d{4}-\d{4}-\d{3}[\dX]/i);
  return m ? m[0].toUpperCase() : undefined;
}

export function shortId(openAlexId?: string | null): string {
  return (openAlexId ?? '').split('/').pop() ?? '';
}

export function relativeDate(iso: string, now = new Date()): string {
  const d = new Date(iso + (iso.length === 10 ? 'T12:00:00' : ''));
  const days = Math.round((now.getTime() - d.getTime()) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function daysAgoIso(n: number): string {
  return new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
}
