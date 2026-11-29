import { useEffect, useState } from 'react';
import type { Author, Paper } from '../types';
import { Sheet } from './Sheet';
import { IconBell, IconGlobe, IconMail, IconPin, IconSearch, OrcidLogo } from './Icons';
import { applyEnrichment, enrichFromEuropePmc, fetchOrcidProfile, type OrcidProfile } from '../lib/enrich';
import { fetchInstitution, type InstitutionInfo } from '../lib/openalex';
import { countryName } from '../lib/text';
import { useStore } from '../store';
import { centerOf, emitFx } from '../lib/fx';

/**
 * Affiliation (Country), ORCID, e-mail and group web page for one author.
 * OpenAlex gives the basics; Europe PMC and ORCID fill in e-mails and lab pages.
 */
export function AuthorSheet({ paper, index, onClose }: { paper: Paper; index: number; onClose: () => void }) {
  const [author, setAuthor] = useState<Author>(paper.authors[index]);
  const [orcid, setOrcid] = useState<OrcidProfile | null>(null);
  const [institutions, setInstitutions] = useState<InstitutionInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const addRule = useStore((s) => s.addRule);
  const rules = useStore((s) => s.data.rules);
  const searchFor = useStore((s) => s.searchFor);
  const showToast = useStore((s) => s.showToast);

  useEffect(() => {
    let alive = true;
    (async () => {
      const base = paper.authors[index];
      const needsMore = !base.email || !base.orcid || base.affiliations.length === 0;
      const enriched = needsMore ? applyEnrichment(paper, await enrichFromEuropePmc(paper)).authors[index] : base;
      if (!alive) return;
      setAuthor(enriched);
      const [o, insts] = await Promise.all([
        enriched.orcid ? fetchOrcidProfile(enriched.orcid) : Promise.resolve(null),
        Promise.all(
          [...new Set(enriched.affiliations.map((a) => a.institutionId).filter((x): x is string => !!x))].slice(0, 3).map(fetchInstitution),
        ),
      ]);
      if (!alive) return;
      setOrcid(o);
      setInstitutions(insts.filter((i): i is InstitutionInfo => !!i));
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [paper, index]);

  const emails = [...new Set([author.email, ...(orcid?.emails ?? [])].filter((e): e is string => !!e))];
  const following = author.id ? rules.some((r) => r.kind === 'author' && r.value === author.id) : false;

  return (
    <Sheet title={author.name} onClose={onClose}>
      <div className="author-sheet">
        {author.corresponding && <span className="badge">Corresponding author</span>}

        <section>
          <h3>Affiliation</h3>
          {author.affiliations.length === 0 && <p className="muted">{loading ? 'Looking up affiliation…' : 'No affiliation listed for this paper yet.'}</p>}
          <ul className="affil-list">
            {author.affiliations.map((a, i) => {
              const country = countryName(a.country);
              return (
                <li key={i}>
                  <IconPin size={16} />
                  <span>
                    {a.name}
                    {country && <strong className="country"> ({country})</strong>}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>

        <section>
          <h3>Contact & links</h3>
          <ul className="link-list">
            {author.orcid && (
              <li>
                <OrcidLogo />
                <a href={`https://orcid.org/${author.orcid}`} target="_blank" rel="noreferrer">
                  orcid.org/{author.orcid}
                </a>
              </li>
            )}
            {emails.map((e) => (
              <li key={e}>
                <IconMail size={16} />
                <a href={`mailto:${e}`}>{e}</a>
              </li>
            ))}
            {orcid?.urls.map((u) => (
              <li key={u.url}>
                <IconGlobe size={16} />
                <a href={u.url} target="_blank" rel="noreferrer">
                  {u.name}
                </a>
                <span className="muted small"> · group / personal page</span>
              </li>
            ))}
            {institutions
              .filter((i) => i.homepage)
              .map((i) => (
                <li key={i.homepage}>
                  <IconGlobe size={16} />
                  <a href={i.homepage} target="_blank" rel="noreferrer">
                    {i.name}
                  </a>
                  <span className="muted small"> · institution website</span>
                </li>
              ))}
          </ul>
          {!loading && !author.orcid && emails.length === 0 && !orcid?.urls.length && (
            <p className="muted small">No ORCID, e-mail or web page is publicly listed for this author.</p>
          )}
          {loading && <p className="muted small">Checking ORCID and PubMed records…</p>}
        </section>

        <div className="sheet-actions">
          <button
            className="btn"
            onClick={() => {
              searchFor(`author:${author.name}`);
              onClose();
            }}
          >
            <IconSearch size={18} /> All papers by this author
          </button>
          {author.id && (
            <button
              className="btn primary"
              disabled={following}
              onClick={(e) => {
                const b = centerOf(e.currentTarget);
                emitFx({ kind: 'woof', x: b.x, y: b.y - 24, text: 'Woof! Following' });
                addRule({ kind: 'author', label: author.name, value: author.id! });
                showToast(`Alert on: new papers by ${author.name}`);
              }}
            >
              <IconBell size={18} /> {following ? 'Following author' : 'Follow author'}
            </button>
          )}
        </div>
      </div>
    </Sheet>
  );
}
