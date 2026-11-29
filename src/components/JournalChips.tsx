import { useMemo } from 'react';
import type { CSSProperties } from 'react';
import { GROUP_STYLE, journalById } from '../data/journals';
import { useStore } from '../store';
import { IconSparkle } from './Icons';

/** Horizontal filter chips: "For you" (personalised main feed) + each followed journal. */
export function JournalChips() {
  const followed = useStore((s) => s.data.followedJournals);
  const favs = useStore((s) => s.data.favoriteJournals);
  const active = useStore((s) => s.journalFilter);
  const setJournalFilter = useStore((s) => s.setJournalFilter);
  const openPanel = useStore((s) => s.setJournalsPanelOpen);

  const journals = useMemo(() => {
    const list = followed.map(journalById).filter((j): j is NonNullable<typeof j> => !!j);
    return list.sort((a, b) => Number(favs.includes(b.id)) - Number(favs.includes(a.id)) || a.short.localeCompare(b.short));
  }, [followed, favs]);

  return (
    <nav className="chips" aria-label="Filter by journal">
      <button className={`chip foryou ${active === null ? 'active' : ''}`} onClick={() => setJournalFilter(null)}>
        <IconSparkle size={14} /> For you
      </button>
      {journals.map((j) => (
        <button
          key={j.id}
          className={`chip ${active === j.id ? 'active' : ''}`}
          onClick={() => setJournalFilter(j.id)}
          title={j.name}
          style={{ '--chip': GROUP_STYLE[j.group].color } as CSSProperties}
        >
          <span className="chip-emoji" aria-hidden>
            {GROUP_STYLE[j.group].emoji}
          </span>
          {favs.includes(j.id) && <span className="chip-star">★</span>}
          {j.short}
        </button>
      ))}
      <button className="chip ghost" onClick={() => openPanel(true)}>
        ✏️ Edit journals
      </button>
    </nav>
  );
}
