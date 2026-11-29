import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AlertRule, InboxItem, Interest, InterestProfile, Paper } from './types';
import { DEFAULT_FOLLOWED } from './data/journals';
import { emptyProfile, learn } from './lib/recommender';

export type Tab = 'feed' | 'search' | 'favorites' | 'alerts' | 'account';

/** Everything that belongs to the user and is synced to their account. */
export interface UserData {
  followedJournals: string[];
  favoriteJournals: string[];
  favorites: Record<string, { paper: Paper; savedAt: string }>;
  swiped: Record<string, 1 | -1>;
  profile: InterestProfile;
  interests: Interest[];
  rules: AlertRule[];
  inbox: InboxItem[];
  alertsCheckedAt?: string;
  prefs: { researchOnly: boolean; browserNotifications: boolean; emailDigest: 'off' | 'weekly' };
  updatedAt: number;
}

export const defaultUserData = (): UserData => ({
  followedJournals: [...DEFAULT_FOLLOWED],
  favoriteJournals: [],
  favorites: {},
  swiped: {},
  profile: emptyProfile(),
  interests: [],
  rules: [],
  inbox: [],
  prefs: { researchOnly: true, browserNotifications: false, emailDigest: 'off' },
  updatedAt: 0,
});

interface UiState {
  tab: Tab;
  /** null = main (personalised) feed, otherwise a journal id */
  journalFilter: string | null;
  journalsPanelOpen: boolean;
  feedMode: 'list' | 'swipe';
  searchSeed: { q: string; nonce: number } | null;
  toast: string | null;
}

interface Actions {
  setTab: (t: Tab) => void;
  setJournalFilter: (id: string | null) => void;
  setJournalsPanelOpen: (open: boolean) => void;
  setFeedMode: (m: UiState['feedMode']) => void;
  searchFor: (q: string) => void;
  showToast: (msg: string) => void;

  toggleJournal: (id: string) => void;
  setFollowedJournals: (ids: string[]) => void;
  toggleFavoriteJournal: (id: string) => void;

  toggleFavorite: (p: Paper) => void;
  swipe: (p: Paper, dir: 1 | -1) => void;
  removeInterest: (key: string) => void;
  resetProfile: () => void;

  addRule: (r: Omit<AlertRule, 'id' | 'createdAt' | 'enabled'>) => void;
  toggleRule: (id: string) => void;
  removeRule: (id: string) => void;
  addToInbox: (items: InboxItem[], checkedAt: string) => void;
  markInboxRead: () => void;
  clearInbox: () => void;
  setPref: <K extends keyof UserData['prefs']>(k: K, v: UserData['prefs'][K]) => void;

  replaceUserData: (d: UserData) => void;
}

export type State = UiState & { data: UserData } & Actions;

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

export const useStore = create<State>()(
  persist(
    (set, get) => {
      /** Update user data and stamp it so sync knows it changed. */
      const update = (fn: (d: UserData) => Partial<UserData>) =>
        set((s) => ({ data: { ...s.data, ...fn(s.data), updatedAt: Date.now() } }));

      return {
        tab: 'feed',
        journalFilter: null,
        journalsPanelOpen: false,
        feedMode: 'list',
        searchSeed: null,
        toast: null,
        data: defaultUserData(),

        setTab: (tab) => set({ tab }),
        setJournalFilter: (journalFilter) => set({ journalFilter, tab: 'feed' }),
        setJournalsPanelOpen: (journalsPanelOpen) => set({ journalsPanelOpen }),
        setFeedMode: (feedMode) => set({ feedMode }),
        searchFor: (q) => set({ tab: 'search', searchSeed: { q, nonce: Date.now() } }),
        showToast: (toast) => {
          set({ toast });
          setTimeout(() => get().toast === toast && set({ toast: null }), 2400);
        },

        toggleJournal: (id) =>
          update((d) => ({
            followedJournals: d.followedJournals.includes(id) ? d.followedJournals.filter((x) => x !== id) : [...d.followedJournals, id],
          })),
        setFollowedJournals: (ids) => update(() => ({ followedJournals: ids })),
        toggleFavoriteJournal: (id) =>
          update((d) => ({
            favoriteJournals: d.favoriteJournals.includes(id) ? d.favoriteJournals.filter((x) => x !== id) : [...d.favoriteJournals, id],
            // starring a journal also follows it
            followedJournals: d.followedJournals.includes(id) ? d.followedJournals : [...d.followedJournals, id],
          })),

        toggleFavorite: (p) =>
          update((d) => {
            const favorites = { ...d.favorites };
            if (favorites[p.id]) {
              delete favorites[p.id];
              return { favorites, profile: learn(d.profile, p, -1) };
            }
            favorites[p.id] = { paper: p, savedAt: new Date().toISOString() };
            return { favorites, profile: learn(d.profile, p, 3) };
          }),

        swipe: (p, dir) =>
          update((d) => {
            const prev = d.swiped[p.id];
            if (prev === dir) return {};
            // undo a previous opposite swipe before applying the new one
            let profile = prev ? learn(d.profile, p, -2 * prev) : d.profile;
            profile = learn(profile, p, 2 * dir);
            const now = new Date().toISOString();
            const add: Interest[] = [];
            const topic = p.topics[0];
            if (topic) add.push({ key: 'topic:' + topic.id, label: topic.name, dir, at: now });
            for (const k of p.keywords.slice(0, dir === 1 ? 3 : 2)) add.push({ key: 'kw:' + k.toLowerCase(), label: k, dir, at: now });
            const keys = new Set(add.map((i) => i.key));
            const interests = [...add, ...d.interests.filter((i) => !keys.has(i.key))].slice(0, 80);
            return { swiped: { ...d.swiped, [p.id]: dir }, profile, interests };
          }),

        removeInterest: (key) =>
          update((d) => {
            const terms = { ...d.profile.terms };
            const topics = { ...d.profile.topics };
            if (key.startsWith('topic:')) delete topics[key.slice(6)];
            else delete terms[key];
            return { interests: d.interests.filter((i) => i.key !== key), profile: { terms, topics } };
          }),
        resetProfile: () => update(() => ({ profile: emptyProfile(), interests: [], swiped: {} })),

        addRule: (r) =>
          update((d) => ({ rules: [...d.rules, { ...r, id: uid(), enabled: true, createdAt: new Date().toISOString() }] })),
        toggleRule: (id) => update((d) => ({ rules: d.rules.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)) })),
        removeRule: (id) =>
          update((d) => ({
            rules: d.rules.filter((r) => r.id !== id),
            inbox: d.inbox
              .map((i) => ({ ...i, ruleIds: i.ruleIds.filter((x) => x !== id) }))
              .filter((i) => i.ruleIds.length > 0),
          })),
        addToInbox: (items, checkedAt) =>
          update((d) => {
            const byId = new Map(d.inbox.map((i) => [i.paper.id, i]));
            for (const it of items) {
              const ex = byId.get(it.paper.id);
              if (ex) byId.set(it.paper.id, { ...ex, ruleIds: [...new Set([...ex.ruleIds, ...it.ruleIds])] });
              else byId.set(it.paper.id, it);
            }
            const inbox = [...byId.values()].sort((a, b) => b.paper.date.localeCompare(a.paper.date) || b.receivedAt.localeCompare(a.receivedAt)).slice(0, 300);
            return { inbox, alertsCheckedAt: checkedAt };
          }),
        markInboxRead: () => update((d) => ({ inbox: d.inbox.map((i) => (i.read ? i : { ...i, read: true })) })),
        clearInbox: () => update(() => ({ inbox: [] })),
        setPref: (k, v) => update((d) => ({ prefs: { ...d.prefs, [k]: v } })),

        replaceUserData: (data) => set({ data }),
      };
    },
    {
      name: 'vetasap-v1',
      version: 1,
      partialize: (s) => ({ data: s.data }),
      merge: (persisted, current) => {
        const p = persisted as { data?: Partial<UserData> } | undefined;
        return { ...current, data: { ...defaultUserData(), ...(p?.data ?? {}), prefs: { ...defaultUserData().prefs, ...(p?.data?.prefs ?? {}) } } };
      },
    },
  ),
);

export const isFavorite = (s: State, id: string) => Boolean(s.data.favorites[id]);
