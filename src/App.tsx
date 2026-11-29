import { useEffect, useState } from 'react';
import { useStore, type Tab } from './store';
import { initAccount, useAuth } from './lib/account';
import { startAlertLoop } from './lib/alerts';
import { initInstall } from './lib/install';
import { FeedView } from './components/FeedView';
import { SearchView } from './components/SearchView';
import { FavoritesView } from './components/FavoritesView';
import { AlertsView } from './components/AlertsView';
import { AccountView } from './components/AccountView';
import { JournalsPanel } from './components/JournalsPanel';
import { FxLayer } from './components/FxLayer';
import { IconBell, IconClose, IconFeed, IconSearch, IconSidebar, IconStar, IconUser } from './components/Icons';

const TABS: { id: Tab; label: string; Icon: typeof IconFeed }[] = [
  { id: 'feed', label: 'Feed', Icon: IconFeed },
  { id: 'search', label: 'Search', Icon: IconSearch },
  { id: 'favorites', label: 'Favorites', Icon: IconStar },
  { id: 'alerts', label: 'Alerts', Icon: IconBell },
  { id: 'account', label: 'Account', Icon: IconUser },
];

function useIsDesktop() {
  const q = '(min-width: 1024px)';
  const [desktop, setDesktop] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const on = () => setDesktop(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return desktop;
}

export default function App() {
  const tab = useStore((s) => s.tab);
  const setTab = useStore((s) => s.setTab);
  const panelOpen = useStore((s) => s.journalsPanelOpen);
  const setPanelOpen = useStore((s) => s.setJournalsPanelOpen);
  const toast = useStore((s) => s.toast);
  const unread = useStore((s) => s.data.inbox.filter((i) => !i.read).length);
  const user = useAuth((s) => s.user);
  const desktop = useIsDesktop();

  useEffect(() => {
    initAccount();
    initInstall();
    startAlertLoop();
    // Installed app on phones: lock to portrait where the browser allows it.
    const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
    if (window.matchMedia('(display-mode: standalone)').matches) o?.lock?.('portrait').catch(() => undefined);
  }, []);

  // On desktop the Journals panel is always visible in the sidebar.
  useEffect(() => {
    if (desktop && panelOpen) {
      setPanelOpen(false);
      document.querySelector<HTMLInputElement>('.sidebar .search-input')?.focus();
    }
  }, [desktop, panelOpen, setPanelOpen]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [tab]);

  const view = { feed: <FeedView />, search: <SearchView />, favorites: <FavoritesView />, alerts: <AlertsView />, account: <AccountView /> }[tab];

  const navButton = (t: (typeof TABS)[number], cls: string) => (
    <button key={t.id} className={`${cls} ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)} aria-current={tab === t.id ? 'page' : undefined}>
      <span className="nav-icon">
        <t.Icon size={cls === 'tab' ? 24 : 20} />
        {t.id === 'alerts' && unread > 0 && <span className="nav-badge">{unread > 99 ? '99+' : unread}</span>}
      </span>
      <span className="nav-label">{t.id === 'account' && user ? 'Account' : t.label}</span>
    </button>
  );

  return (
    <div className="app">
      {desktop && (
        <aside className="sidebar">
          <div className="brand">
            <img src={import.meta.env.BASE_URL + 'icon.svg'} alt="" width={30} height={30} />
            <span>VetASAP</span>
          </div>
          <nav className="side-nav">{TABS.map((t) => navButton(t, 'side-item'))}</nav>
          <JournalsPanel />
        </aside>
      )}

      <div className="main-col">
        {!desktop && (
          <header className="topbar">
            <button className="icon-btn" onClick={() => setPanelOpen(true)} aria-label="Journals">
              <IconSidebar />
            </button>
            <div className="brand small">
              <img src={import.meta.env.BASE_URL + 'icon.svg'} alt="" width={24} height={24} />
              <span>VetASAP</span>
            </div>
            <button className="icon-btn" onClick={() => setTab('search')} aria-label="Search">
              <IconSearch />
            </button>
          </header>
        )}
        <main className="content">{view}</main>
      </div>

      {!desktop && <nav className="tabbar">{TABS.map((t) => navButton(t, 'tab'))}</nav>}

      {!desktop && panelOpen && (
        <div className="drawer-backdrop" onClick={() => setPanelOpen(false)}>
          <aside className="drawer" onClick={(e) => e.stopPropagation()} aria-label="Journals panel">
            <button className="icon-btn drawer-close" onClick={() => setPanelOpen(false)} aria-label="Close">
              <IconClose />
            </button>
            <JournalsPanel />
          </aside>
        </div>
      )}

      <div className="rotate-overlay" role="alert">
        <div>
          <div className="rotate-phone" />
          <p>VetASAP works in portrait. Please rotate your phone.</p>
        </div>
      </div>

      <FxLayer />

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
