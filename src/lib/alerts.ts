// Alert rules: collect new papers matching keywords, authors, journals or
// topics into an inbox. Checked when the app opens and every 30 minutes while
// it stays open. (Alerts while the app is closed need a server job; see README.)
import type { AlertRule, InboxItem } from '../types';
import { ALL_JOURNAL_IDS } from '../data/journals';
import { fetchWorks, filter, isResearchPaper, orIds, PAPER_TYPES, QuotaError } from './openalex';
import { daysAgoIso, todayIso } from './text';
import { useStore } from '../store';

const INTERVAL_MS = 30 * 60 * 1000;

function ruleFilter(rule: AlertRule): { filter: string; search?: string } {
  const catalog = `primary_location.source.id:${orIds(ALL_JOURNAL_IDS)}`;
  switch (rule.kind) {
    case 'keyword':
      return { filter: filter(catalog, `title_and_abstract.search:${JSON.stringify(rule.value)}`) };
    case 'author':
      // any journal: you want every new paper by someone you follow
      return { filter: filter(`authorships.author.id:${rule.value}`) };
    case 'journal':
      return { filter: filter(`primary_location.source.id:${rule.value}`) };
    case 'topic':
      return { filter: filter(catalog, `topics.id:${rule.value}`) };
  }
}

export async function checkRules(rules: AlertRule[], since: string): Promise<InboxItem[]> {
  const found = new Map<string, InboxItem>();
  const receivedAt = new Date().toISOString();
  const researchOnly = useStore.getState().data.prefs.researchOnly;
  for (const rule of rules.filter((r) => r.enabled)) {
    try {
      const f = ruleFilter(rule);
      const page = await fetchWorks({
        filter: filter(f.filter, PAPER_TYPES, `from_publication_date:${since}`, `to_publication_date:${todayIso()}`),
        sort: 'publication_date:desc',
        perPage: 25,
      });
      for (const paper of page.papers) {
        if (researchOnly && rule.kind !== 'author' && !isResearchPaper(paper)) continue;
        const ex = found.get(paper.id);
        if (ex) ex.ruleIds.push(rule.id);
        else found.set(paper.id, { paper, ruleIds: [rule.id], receivedAt, read: false });
      }
    } catch (e) {
      if (e instanceof QuotaError) break;
      console.warn('VetASAP alert check failed for', rule.label, e);
    }
  }
  return [...found.values()];
}

let running = false;

export async function runAlertCheck(onlyRuleIds?: string[]) {
  if (running) return;
  const { data, addToInbox } = useStore.getState();
  const rules = onlyRuleIds ? data.rules.filter((r) => onlyRuleIds.includes(r.id)) : data.rules;
  if (!rules.some((r) => r.enabled)) return;
  running = true;
  try {
    // Look back a few days past the last check: papers are often indexed
    // with an online date a little before they reach OpenAlex.
    const last = data.alertsCheckedAt?.slice(0, 10);
    const since = onlyRuleIds || !last ? daysAgoIso(14) : minDate(last, daysAgoIso(4));
    const items = await checkRules(rules, since);
    const known = new Set(useStore.getState().data.inbox.map((i) => i.paper.id));
    const fresh = items.filter((i) => !known.has(i.paper.id));
    addToInbox(items, new Date().toISOString());
    if (fresh.length) notify(fresh.length);
  } finally {
    running = false;
  }
}

function minDate(a: string, b: string) {
  return a < b ? a : b;
}

function notify(count: number) {
  const { prefs } = useStore.getState().data;
  if (!prefs.browserNotifications || typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  if (document.visibilityState === 'visible') return;
  new Notification('VetASAP', { body: `${count} new paper${count > 1 ? 's' : ''} match your alerts`, icon: import.meta.env.BASE_URL + 'icon.svg' });
}

let timer: ReturnType<typeof setInterval> | undefined;

export function startAlertLoop() {
  if (timer) return;
  setTimeout(() => runAlertCheck(), 4000);
  // Only while the tab is visible (saves the user's OpenAlex allowance),
  // unless they asked for browser notifications.
  timer = setInterval(() => {
    if (document.visibilityState === 'visible' || useStore.getState().data.prefs.browserNotifications) runAlertCheck();
  }, INTERVAL_MS);
}
