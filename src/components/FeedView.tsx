import { useEffect, useRef, useState } from 'react';
import { journalById, journalStyle } from '../data/journals';
import { useFeed } from '../hooks/useFeed';
import { isEmpty } from '../lib/recommender';
import { useStore } from '../store';
import { IconCards, IconList, IconRefresh } from './Icons';
import { JournalChips } from './JournalChips';
import { InstallBanner } from './InstallCard';
import { PaperCard } from './PaperCard';
import { SwipeDeck } from './SwipeDeck';

export function FeedView() {
  const journalFilter = useStore((s) => s.journalFilter);
  const followed = useStore((s) => s.data.followedJournals);
  const profile = useStore((s) => s.data.profile);
  const swiped = useStore((s) => s.data.swiped);
  const researchOnly = useStore((s) => s.data.prefs.researchOnly);
  const mode = useStore((s) => s.feedMode);
  const setMode = useStore((s) => s.setFeedMode);
  const openPanel = useStore((s) => s.setJournalsPanelOpen);
  const [showHidden, setShowHidden] = useState(false);

  const personalised = journalFilter === null;
  const journalIds = personalised ? followed : [journalFilter];
  const feed = useFeed({ journalIds, personalised, researchOnly, profile, swiped });
  const journal = journalById(journalFilter ?? undefined);

  // Infinite scroll
  const sentinel = useRef<HTMLDivElement>(null);
  const loadMore = useRef(feed.loadMore);
  loadMore.current = feed.loadMore;
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => e[0].isIntersecting && loadMore.current(), { rootMargin: '900px' });
    io.observe(el);
    return () => io.disconnect();
  }, [mode, feed.items.length > 0]);

  useEffect(() => {
    setShowHidden(false);
  }, [journalFilter]);

  return (
    <div className="feed">
      <JournalChips />
      <InstallBanner />

      <div className="feed-head">
        <div>
          <h1 className="large-title">
            {personalised ? (
              'For you'
            ) : (
              <>
                {journalStyle(journal?.id).emoji} {journal?.short}
              </>
            )}
          </h1>
          <p className="muted small">
            {personalised
              ? isEmpty(profile)
                ? 'Fresh off the press from your journals 🗞️ Star or swipe papers to teach the feed what you like.'
                : `Fresh papers, sorted by what you like ✨${feed.suggestionsCount ? ` ${feed.suggestionsCount} sniffed out from other journals.` : ''}`
              : `${journal?.name} · newest first, no algorithm.`}
          </p>
        </div>
        <div className="feed-tools">
          <div className="segmented" role="tablist" aria-label="Feed layout">
            <button role="tab" aria-selected={mode === 'list'} className={mode === 'list' ? 'on' : ''} onClick={() => setMode('list')} title="List">
              <IconList size={18} />
            </button>
            <button role="tab" aria-selected={mode === 'swipe'} className={mode === 'swipe' ? 'on' : ''} onClick={() => setMode('swipe')} title="Swipe cards">
              <IconCards size={18} />
            </button>
          </div>
          <button className="icon-btn" onClick={feed.refresh} aria-label="Refresh" title="Refresh">
            <IconRefresh size={20} />
          </button>
        </div>
      </div>

      {journalIds.length === 0 ? (
        <div className="empty">
          <span className="big-emoji">🦴</span>
          <h3>No journals selected</h3>
          <p className="muted">Pick the journals you want in your feed.</p>
          <button className="btn primary" onClick={() => openPanel(true)}>
            Choose journals
          </button>
        </div>
      ) : mode === 'swipe' ? (
        <SwipeDeck items={feed.items} loading={feed.loading} onNeedMore={feed.loadMore} />
      ) : (
        <>
          {feed.items.map((r) => (
            <PaperCard key={r.paper.id} paper={r.paper} />
          ))}

          {feed.loading && (
            <div className="skeletons" aria-label="Loading">
              <div className="dog-loader">
                <span className="dog" aria-hidden>
                  🐕
                </span>
                <span className="dog-label">Fetching fresh papers…</span>
              </div>
              {[0, 1, 2].map((i) => (
                <div key={i} className="card skeleton">
                  <div className="sk sk-meta" />
                  <div className="sk sk-title" />
                  <div className="sk sk-line" />
                  <div className="sk sk-line" />
                  <div className="sk sk-line short" />
                </div>
              ))}
            </div>
          )}

          {feed.error && (
            <div className="empty">
              <p>{feed.error}</p>
              <button className="btn" onClick={feed.refresh}>
                Try again
              </button>
            </div>
          )}

          {!feed.loading && !feed.error && feed.items.length === 0 && (
            <div className="empty">
              <span className="big-emoji">🐢</span>
              <h3>No papers yet</h3>
              <p className="muted">Nothing new here. Try another journal or turn off "Research papers only" in Account.</p>
            </div>
          )}

          {feed.hidden.length > 0 && (
            <div className="hidden-block">
              <button className="link-btn" onClick={() => setShowHidden((s) => !s)}>
                {showHidden ? 'Hide' : 'Show'} {feed.hidden.length} paper{feed.hidden.length > 1 ? 's' : ''} you see less of
              </button>
              {showHidden && feed.hidden.map((r) => <PaperCard key={r.paper.id} paper={r.paper} />)}
            </div>
          )}

          <div ref={sentinel} className="sentinel" />
          {feed.done && feed.items.length > 0 && <p className="muted small center">🐾 You reached the end. Go pet an animal.</p>}
        </>
      )}
    </div>
  );
}
