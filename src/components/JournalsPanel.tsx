import { useMemo, useState } from 'react';
import { ALL_JOURNAL_IDS, DEFAULT_FOLLOWED, JOURNAL_GROUPS, JOURNALS } from '../data/journals';
import { useStore } from '../store';
import { IconStar } from './Icons';

/** Chooses which journals feed the main screen. Star = favorite journal (pinned first in chips). */
export function JournalsPanel() {
  const followed = useStore((s) => s.data.followedJournals);
  const favs = useStore((s) => s.data.favoriteJournals);
  const toggleJournal = useStore((s) => s.toggleJournal);
  const toggleFavoriteJournal = useStore((s) => s.toggleFavoriteJournal);
  const setFollowed = useStore((s) => s.setFollowedJournals);
  const [q, setQ] = useState('');

  const groups = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return JOURNAL_GROUPS.map((g) => ({
      group: g,
      journals: JOURNALS.filter((j) => j.group === g && (!needle || j.name.toLowerCase().includes(needle) || j.short.toLowerCase().includes(needle) || j.publisher.toLowerCase().includes(needle))),
    })).filter((g) => g.journals.length);
  }, [q]);

  return (
    <div className="journals-panel">
      <div className="panel-head">
        <h2>Journals</h2>
        <span className="muted small">
          {followed.length} of {JOURNALS.length} in your feed
        </span>
      </div>
      <input className="search-input" type="search" placeholder="Find a journal or publisher" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="panel-tools">
        <button className="link-btn" onClick={() => setFollowed([...ALL_JOURNAL_IDS])}>
          All
        </button>
        <button className="link-btn" onClick={() => setFollowed([])}>
          None
        </button>
        <button className="link-btn" onClick={() => setFollowed([...DEFAULT_FOLLOWED])}>
          Top clinical (default)
        </button>
      </div>

      {groups.map(({ group, journals }) => (
        <section key={group} className="journal-group">
          <h3>{group}</h3>
          <ul className="list-group">
            {journals.map((j) => {
              const on = followed.includes(j.id);
              const fav = favs.includes(j.id);
              return (
                <li key={j.id} className="list-row">
                  <button className={`star-btn ${fav ? 'on' : ''}`} onClick={() => toggleFavoriteJournal(j.id)} aria-label={fav ? `Unstar ${j.name}` : `Star ${j.name}`} title="Favorite journal">
                    <IconStar size={18} filled={fav} />
                  </button>
                  <label className="row-label">
                    <span className="row-title">{j.name}</span>
                    <span className="row-sub">
                      {j.short} · {j.publisher}
                    </span>
                    <input type="checkbox" className="switch" checked={on} onChange={() => toggleJournal(j.id)} aria-label={`Show ${j.name} in feed`} />
                  </label>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <p className="muted small panel-foot">Journal feeds always show the newest papers first. Personalised ranking applies only to "For you".</p>
    </div>
  );
}
