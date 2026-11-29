import { memo, useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { Paper } from '../types';
import { journalById, journalStyle } from '../data/journals';
import { applyEnrichment, enrichFromEuropePmc } from '../lib/enrich';
import { relativeDate } from '../lib/text';
import { useSwipe } from '../hooks/useSwipe';
import { centerOf, emitFx } from '../lib/fx';
import { useStore } from '../store';
import { AuthorSheet } from './AuthorSheet';
import { IconExternal, IconSearch, IconShare, IconSparkle, IconStar, IconThumbDown, IconThumbUp } from './Icons';

interface Props {
  paper: Paper;
  /** Fill the card (swipe deck) instead of clamping the abstract. */
  expanded?: boolean;
  swipeable?: boolean;
  onSwiped?: (dir: 1 | -1) => void;
}

const MAX_AUTHORS = 8;

/** Stable pastel colour index (0-5) for a keyword. */
function hue(k: string) {
  let h = 0;
  for (const c of k) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % 6;
}

function PaperCardInner({ paper: initial, expanded, swipeable = true, onSwiped }: Props) {
  const [paper, setPaper] = useState(initial);
  const [open, setOpen] = useState(false);
  const [showAllAuthors, setShowAllAuthors] = useState(false);
  const [authorIdx, setAuthorIdx] = useState<number | null>(null);
  const ref = useRef<HTMLElement>(null);
  const starRef = useRef<HTMLButtonElement>(null);
  const [thump, setThump] = useState(false);

  const fav = useStore((s) => Boolean(s.data.favorites[initial.id]));
  const swipeState = useStore((s) => s.data.swiped[initial.id]);
  const toggleFavorite = useStore((s) => s.toggleFavorite);
  const swipe = useStore((s) => s.swipe);
  const searchFor = useStore((s) => s.searchFor);
  const setJournalFilter = useStore((s) => s.setJournalFilter);
  const showToast = useStore((s) => s.showToast);

  useEffect(() => {
    setPaper(initial);
  }, [initial]);

  // Brand-new papers often lack an abstract in OpenAlex: fetch it from Europe PMC once visible.
  useEffect(() => {
    if (initial.abstract || !initial.doi || !ref.current) return;
    const el = ref.current;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          enrichFromEuropePmc(initial).then((e) => e && setPaper((p) => applyEnrichment(p, e)));
        }
      },
      { rootMargin: '400px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [initial]);

  const celebrateFavorite = () => {
    const star = centerOf(starRef.current);
    const card = centerOf(ref.current);
    emitFx({ kind: 'treats', x: star.x, y: star.y });
    emitFx({ kind: 'heartbeat', x: card.x, y: card.y, w: card.w });
    setThump(true);
    setTimeout(() => setThump(false), 650);
  };

  const doSwipe = (dir: 1 | -1) => {
    const c = centerOf(ref.current);
    const y = Math.min(Math.max(c.y, 120), window.innerHeight - 120);
    emitFx({ kind: 'pawTrail', x: window.innerWidth / 2 - dir * 120, y, dir });
    if (dir === -1) emitFx({ kind: 'cone', x: window.innerWidth / 2, y: y - 60 });
    swipe(paper, dir);
    const topic = paper.topics[0]?.name ?? paper.keywords[0];
    showToast(dir === 1 ? `🐾 Following${topic ? ` “${topic}”` : ''}! More like this coming up.` : '🙈 Noted. Fewer papers like this.');
    onSwiped?.(dir);
  };
  const { bind, style, intent, progress, fling } = useSwipe(doSwipe, swipeable, (dir) => !!expanded || dir === -1);

  const share = async () => {
    const url = paper.doi ? `https://doi.org/${paper.doi}` : paper.url;
    try {
      if (navigator.share) await navigator.share({ title: paper.title, text: `${paper.title} (${paper.journalName})`, url });
      else {
        await navigator.clipboard.writeText(`${paper.title}\n${url ?? ''}`);
        showToast('🔗 Link copied');
      }
    } catch {
      /* user cancelled */
    }
  };

  const journal = journalById(paper.journalId);
  const js = journalStyle(paper.journalId);
  const cardStyle = { '--j': js.color, '--j-soft': js.soft, ...(swipeable ? style : {}) } as CSSProperties;
  const authors = showAllAuthors ? paper.authors : paper.authors.slice(0, MAX_AUTHORS);

  return (
    <article ref={ref} className={`card ${expanded ? 'card-expanded' : ''} ${thump ? 'thump' : ''}`} {...(swipeable ? bind : {})} style={cardStyle}>
      {swipeable && intent !== 0 && (
        <div className={`swipe-stamp ${intent === 1 ? 'like' : 'nope'}`} style={{ opacity: Math.max(progress, 0.6) }}>
          {intent === 1 ? '🐾 More!' : '🙈 Less'}
        </div>
      )}

      <div className="card-meta">
        <button className="journal-pill" onClick={() => paper.journalId && journal && setJournalFilter(paper.journalId)} disabled={!journal} title={paper.journalName}>
          <span aria-hidden>{js.emoji}</span> {journal?.short ?? paper.journalName}
        </button>
        <time dateTime={paper.date}>{relativeDate(paper.date)}</time>
        {paper.suggested && (
          <span className="badge accent">
            <IconSparkle size={12} /> Suggested
          </span>
        )}
        {swipeState === 1 && <span className="badge good">🐾 Following</span>}
        {paper.openAccess && <span className="badge oa">🔓 Open access</span>}
      </div>

      <h2 className="card-title">{paper.title}</h2>

      {paper.authors.length > 0 && (
        <p className="authors">
          {authors.map((a, i) => (
            <span key={i}>
              <span className="author-item">
                <button className="author" onClick={() => setAuthorIdx(i)}>
                  {a.name}
                  {a.corresponding ? '*' : ''}
                </button>
                {i < authors.length - 1 ? ',' : ''}
              </span>{' '}
            </span>
          ))}
          {paper.authors.length > MAX_AUTHORS && !showAllAuthors && (
            <button className="link-btn" onClick={() => setShowAllAuthors(true)}>
              {' '}+{paper.authors.length - MAX_AUTHORS} more
            </button>
          )}
        </p>
      )}

      {paper.abstract ? (
        <div className="abstract">
          <button className={`abstract-toggle ${open ? 'open' : ''}`} onClick={() => setOpen((o) => !o)} aria-expanded={open}>
            <span aria-hidden>{open ? '📖' : '📘'}</span> {open ? 'Hide abstract' : 'Show abstract'}
            <span className="abstract-len">{Math.max(1, Math.round(paper.abstract.split(/s+/).length / 200))} min read</span>
          </button>
          {open && <p className="abstract-text">{paper.abstract}</p>}
        </div>
      ) : (
        <p className="abstract muted small">🕵️ No abstract yet. Open the paper on the publisher's site.</p>
      )}

      {(paper.keywords.length > 0 || paper.topics.length > 0) && (
        <div className="keywords">
          {paper.topics[0] && (
            <button className="kw topic" onClick={() => searchFor(paper.topics[0].name)} title="Research topic">
              ◆ {paper.topics[0].name}
            </button>
          )}
          {paper.keywords.map((k) => (
            <button key={k} className={`kw kw-${hue(k)}`} onClick={() => searchFor(k)}>
              #{k}
            </button>
          ))}
        </div>
      )}

      {paper.doi && (
        <a className="doi" href={`https://doi.org/${paper.doi}`} target="_blank" rel="noreferrer">
          DOI: {paper.doi} <IconExternal size={14} />
        </a>
      )}

      <div className="card-actions">
        <button className="action nope" onClick={() => (swipeable ? fling(-1) : doSwipe(-1))} aria-label="Show fewer like this" title="Show fewer like this (swipe left)">
          <IconThumbDown size={20} />
        </button>
        <button ref={starRef} className={`action ${fav ? 'fav on' : 'fav'}`} onClick={() => { if (!fav) celebrateFavorite(); toggleFavorite(paper); showToast(fav ? 'Removed from favorites' : '⭐ Saved! Sniffing out similar papers…'); }} aria-label={fav ? 'Remove from favorites' : 'Add to favorites'} title="Favorite">
          <IconStar size={20} filled={fav} />
        </button>
        <button className="action" onClick={() => searchFor(`similar:${paper.id}`)} aria-label="Find similar papers" title="Find similar papers">
          <IconSearch size={20} />
        </button>
        <button className="action" onClick={share} aria-label="Share" title="Share">
          <IconShare size={20} />
        </button>
        <button className="action like" onClick={() => (swipeable ? fling(1) : doSwipe(1))} aria-label="Follow this topic" title="Follow this topic (swipe right)">
          <IconThumbUp size={20} />
        </button>
      </div>

      {authorIdx !== null && <AuthorSheet paper={paper} index={authorIdx} onClose={() => setAuthorIdx(null)} />}
    </article>
  );
}

export const PaperCard = memo(PaperCardInner);
