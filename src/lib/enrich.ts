// Fills gaps OpenAlex leaves for brand-new papers:
//  - Europe PMC (PubMed-indexed papers): abstract, affiliations, author e-mails, keywords
//  - ORCID public API: researcher web pages (lab / group sites) and public e-mails
import type { Author, Paper } from '../types';
import { bareOrcid, cleanAbstract, extractEmail } from './text';

interface EpmcAuthor {
  fullName?: string;
  lastName?: string;
  authorId?: { type: string; value: string };
  authorAffiliationDetailsList?: { authorAffiliation?: { affiliation?: string }[] };
  affiliation?: string;
}
interface EpmcResult {
  abstractText?: string;
  authorList?: { author?: EpmcAuthor[] };
  keywordList?: { keyword?: string[] };
}

export interface Enrichment {
  abstract?: string;
  keywords?: string[];
  /** Same order as paper.authors; only fields we could fill. */
  authors?: Partial<Author>[];
}

const epmcCache = new Map<string, Promise<Enrichment | null>>();

function lastNameOf(name: string) {
  return name.trim().split(/\s+/).pop()?.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '') ?? '';
}

export function enrichFromEuropePmc(paper: Paper): Promise<Enrichment | null> {
  if (!paper.doi) return Promise.resolve(null);
  const key = paper.doi.toLowerCase();
  if (!epmcCache.has(key)) {
    const url = `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=DOI:%22${encodeURIComponent(paper.doi)}%22&resultType=core&format=json&pageSize=1`;
    epmcCache.set(
      key,
      fetch(url)
        .then((r) => (r.ok ? r.json() : null))
        .then((data): Enrichment | null => {
          const x: EpmcResult | undefined = data?.resultList?.result?.[0];
          if (!x) return null;
          const epmcAuthors = x.authorList?.author ?? [];
          const byLast = new Map<string, EpmcAuthor>();
          for (const a of epmcAuthors) if (a.lastName) byLast.set(lastNameOf(a.lastName), a);

          const authors = paper.authors.map((pa, i): Partial<Author> => {
            const match =
              epmcAuthors.length === paper.authors.length ? epmcAuthors[i] : byLast.get(lastNameOf(pa.name));
            if (!match) return {};
            const affs = [
              ...(match.authorAffiliationDetailsList?.authorAffiliation?.map((a) => a.affiliation ?? '') ?? []),
              match.affiliation ?? '',
            ].filter(Boolean);
            const email = affs.map(extractEmail).find(Boolean);
            const orcid = match.authorId?.type === 'ORCID' ? bareOrcid(match.authorId.value) : undefined;
            return {
              email,
              orcid,
              affiliations: affs.length
                ? [...new Set(affs)].map((name) => ({ name: name.replace(/\s*[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\.?/gi, '').replace(/[.;,\s]+$/, '') }))
                : undefined,
            };
          });

          return {
            abstract: cleanAbstract(x.abstractText),
            keywords: x.keywordList?.keyword,
            authors,
          };
        })
        .catch(() => null),
    );
  }
  return epmcCache.get(key)!;
}

/** Merge enrichment into a paper without overwriting what OpenAlex already had. */
export function applyEnrichment(paper: Paper, e: Enrichment | null): Paper {
  if (!e) return paper;
  return {
    ...paper,
    abstract: paper.abstract ?? e.abstract,
    keywords: paper.keywords.length ? paper.keywords : (e.keywords ?? []).slice(0, 8),
    authors: paper.authors.map((a, i) => {
      const x = e.authors?.[i];
      if (!x) return a;
      const keepCountries = a.affiliations.length > 0;
      return {
        ...a,
        orcid: a.orcid ?? x.orcid,
        email: a.email ?? x.email,
        affiliations: keepCountries ? a.affiliations : (x.affiliations ?? []),
      };
    }),
  };
}

export interface OrcidProfile {
  urls: { name: string; url: string }[];
  emails: string[];
  country?: string;
}

const orcidCache = new Map<string, Promise<OrcidProfile | null>>();

export function fetchOrcidProfile(orcid: string): Promise<OrcidProfile | null> {
  if (!orcidCache.has(orcid)) {
    orcidCache.set(
      orcid,
      fetch(`https://pub.orcid.org/v3.0/${orcid}/person`, { headers: { Accept: 'application/json' } })
        .then((r) => (r.ok ? r.json() : null))
        .then((p): OrcidProfile | null => {
          if (!p) return null;
          return {
            urls: (p['researcher-urls']?.['researcher-url'] ?? [])
              .map((u: { 'url-name'?: string; url?: { value?: string } }) => ({ name: u['url-name'] || 'Web page', url: u.url?.value ?? '' }))
              .filter((u: { url: string }) => /^https?:\/\//.test(u.url)),
            emails: (p.emails?.email ?? []).map((e: { email: string }) => e.email).filter(Boolean),
            country: p.addresses?.address?.[0]?.country?.value,
          };
        })
        .catch(() => null),
    );
  }
  return orcidCache.get(orcid)!;
}
