import { useMemo, useState } from 'react';
import { journalById } from '../data/journals';
import { useStore } from '../store';
import { PaperCard } from './PaperCard';
import { IconClose, IconStar } from './Icons';

type Seg = 'papers' | 'journals' | 'interests';

export function FavoritesView() {
  const favorites = useStore((s) => s.data.favorites);
  const favJournals = useStore((s) => s.data.favoriteJournals);
  const interests = useStore((s) => s.data.interests);
  const toggleFavoriteJournal = useStore((s) => s.toggleFavoriteJournal);
  const setJournalFilter = useStore((s) => s.setJournalFilter);
  const removeInterest = useStore((s) => s.removeInterest);
  const resetProfile = useStore((s) => s.resetProfile);
  const openPanel = useStore((s) => s.setJournalsPanelOpen);
  const [seg, setSeg] = useState<Seg>('papers');

  const papers = useMemo(() => Object.values(favorites).sort((a, b) => b.savedAt.localeCompare(a.savedAt)), [favorites]);
  const liked = interests.filter((i) => i.dir === 1);
  const less = interests.filter((i) => i.dir === -1);

  return (
    <div className="favorites-view">
      <h1 className="large-title">Favorites</h1>
      <div className="segmented wide">
        <button className={seg === 'papers' ? 'on' : ''} onClick={() => setSeg('papers')}>
          Papers ({papers.length})
        </button>
        <button className={seg === 'journals' ? 'on' : ''} onClick={() => setSeg('journals')}>
          Journals ({favJournals.length})
        </button>
        <button className={seg === 'interests' ? 'on' : ''} onClick={() => setSeg('interests')}>
          Interests ({interests.length})
        </button>
      </div>

      {seg === 'papers' &&
        (papers.length ? (
          papers.map(({ paper }) => <PaperCard key={paper.id} paper={paper} />)
        ) : (
          <div className="empty">
            <span className="big-emoji">⭐</span>
            <h3>No favorite papers yet</h3>
            <p className="muted">Tap the star on a paper to save it. VetASAP then looks for similar papers for your “For you” feed.</p>
          </div>
        ))}

      {seg === 'journals' && (
        <>
          {favJournals.length === 0 && (
            <div className="empty">
              <h3>No favorite journals yet</h3>
              <p className="muted">Star journals in the Journals panel to pin them first in the filter chips.</p>
              <button className="btn" onClick={() => openPanel(true)}>
                Open Journals panel
              </button>
            </div>
          )}
          <ul className="list-group">
            {favJournals.map((id) => {
              const j = journalById(id);
              if (!j) return null;
              return (
                <li key={id} className="list-row">
                  <button className="star-btn on" onClick={() => toggleFavoriteJournal(id)} aria-label={`Unstar ${j.name}`}>
                    <IconStar size={18} filled />
                  </button>
                  <button className="row-label as-button" onClick={() => setJournalFilter(id)}>
                    <span className="row-title">{j.name}</span>
                    <span className="row-sub">
                      {j.short} · {j.publisher} · open feed ›
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {seg === 'interests' && (
        <div className="interests">
          <p className="muted small">
            Built from your favorites and swipes. They shape the order of “For you” and pull in similar papers from other journals. Journal feeds are never re-ordered.
          </p>
          <h3>Following</h3>
          {liked.length ? (
            <div className="tag-cloud">
              {liked.map((i) => (
                <span key={i.key} className="tag good">
                  {i.key.startsWith('topic:') ? '◆ ' : ''}
                  {i.label}
                  <button onClick={() => removeInterest(i.key)} aria-label={`Stop following ${i.label}`}>
                    <IconClose size={12} />
                  </button>
                </span>
              ))}
            </div>
          ) : (
            <p className="muted small">Swipe a paper right to follow its topic.</p>
          )}
          <h3>Showing less</h3>
          {less.length ? (
            <div className="tag-cloud">
              {less.map((i) => (
                <span key={i.key} className="tag bad">
                  {i.key.startsWith('topic:') ? '◆ ' : ''}
                  {i.label}
                  <button onClick={() => removeInterest(i.key)} aria-label={`Stop hiding ${i.label}`}>
                    <IconClose size={12} />
                  </button>
                </span>
              ))}
            </div>
          ) : (
            <p className="muted small">Swipe a paper left to see fewer like it.</p>
          )}
          {interests.length > 0 && (
            <button
              className="btn danger"
              onClick={() => {
                if (confirm('Reset all learned interests and swipes? Favorites are kept.')) resetProfile();
              }}
            >
              Reset personalisation
            </button>
          )}
        </div>
      )}
    </div>
  );
}
