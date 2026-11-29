import { useEffect, useMemo, useState } from 'react';
import type { Ranked } from '../lib/recommender';
import { useStore } from '../store';
import { PaperCard } from './PaperCard';

/** Tinder-style deck: one paper at a time, swipe right to follow, left for less. */
export function SwipeDeck({ items, onNeedMore, loading }: { items: Ranked[]; onNeedMore: () => void; loading: boolean }) {
  const swiped = useStore((s) => s.data.swiped);
  const [skipped, setSkipped] = useState<Set<string>>(new Set());

  const queue = useMemo(() => items.filter((r) => !swiped[r.paper.id] && !skipped.has(r.paper.id)), [items, swiped, skipped]);
  const current = queue[0];
  const next = queue[1];

  useEffect(() => {
    if (queue.length < 4 && !loading) onNeedMore();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queue.length, loading]);

  if (!current) {
    return (
      <div className="empty">
        <span className="big-emoji">{loading ? '🐕' : '🏆'}</span>
        <h3>{loading ? 'Fetching papers…' : "You're all caught up!"}</h3>
        <p className="muted">{loading ? '' : 'Every paper here has been swiped. Switch back to the list or follow more journals.'}</p>
      </div>
    );
  }

  return (
    <div className="deck">
      <p className="deck-hint muted small">👉 Swipe right for more like this · 👈 left for less. {queue.length} to go.</p>
      <div className="deck-stack">
        {next && (
          <div className="deck-under" aria-hidden>
            <PaperCard key={next.paper.id} paper={next.paper} expanded swipeable={false} />
          </div>
        )}
        <PaperCard key={current.paper.id} paper={current.paper} expanded onSwiped={() => undefined} />
      </div>
      <button className="link-btn deck-skip" onClick={() => setSkipped((s) => new Set(s).add(current.paper.id))}>
        Skip for now
      </button>
    </div>
  );
}
