// Alert rules: collect new papers matching keywords, authors, journals or
// topics into an inbox. Refreshed once a week: when the app is opened and the
// last check is 7+ days old. Weekly e-mails come from scripts/send-digests.mjs.
import type { AlertRule, InboxItem } from '../types';
import { ALL_JOURNAL_IDS } from '../data/journals';
import { fetchWorks, filter, isResearchPaper, orIds, PAPER_TYPES, QuotaError } from './openalex';
import { daysAgoIso, todayIso } from './text';
import { useStore } from '../store';
import { loadFeedCache } from './feedCache';
import type { Paper } from '../types';

/** Alerts refresh at most once a week. */
export const ALERT_PERIOD_MS = 7 * 24 * 60 * 60 * 1000;
/** While the app stays open, look every hour whether the weekly check is due. */
const DUE_POLL_MS = 60 * 60 * 1000;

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
  const cache = await loadFeedCache();
  const add = (paper: Paper, ruleId: string) => {
    const ex = found.get(paper.id);
    if (ex) ex.ruleIds.push(ruleId);
    else found.set(paper.id, { paper, ruleIds: [ruleId], receivedAt, read: false });
  };
  for (const rule of rules.filter((r) => r.enabled)) {
    // Keyword, journal and topic rules are matched against the shared cache for
    // free when it covers the period; author rules span every journal, so they
    // always ask OpenAlex.
    if (cache && rule.kind !== 'author' && since >= cache.oldest) {
      const needle = rule.value.toLowerCase();
      for (const p of cache.papers) {
        if (p.date < since) continue;
        if (researchOnly && !isResearchPaper(p)) continue;
        const hit =
          rule.kind === 'journal'
            ? p.journalId === rule.value
            : rule.kind === 'topic'
              ? p.topics.some((t) => t.id === rule.value)
              : `${p.title} ${p.abstract ?? ''} ${p.keywords.join(' ')}`.toLowerCase().includes(needle);
        if (hit) add(p, rule.id);
      }
      continue;
    }
    try {
      const f = ruleFilter(rule);
      const page = await fetchWorks({
        filter: filter(f.filter, PAPER_TYPES, `from_publication_date:${since}`, `to_publication_date:${todayIso()}`),
        sort: 'publication_date:desc',
        perPage: 25,
      });
      for (const paper of page.papers) {
        if (researchOnly && rule.kind !== 'author' && !isResearchPaper(paper)) continue;
        add(paper, rule.id);
      }
    } catch (e) {
      if (e instanceof QuotaError) break;
      console.warn('VetASAP alert check failed for', rule.label, e);
    }
  }
  return [...found.values()];
}

let running = false;

export async function runAlertCheck(onlyRuleIds?: string[]): Promise<number | undefined> {
  if (running) return;
  const { data, addToInbox } = useStore.getState();
  const rules = onlyRuleIds ? data.rules.filter((r) => onlyRuleIds.includes(r.id)) : data.rules;
  if (!rules.some((r) => r.enabled)) return;
  running = true;
  try {
    // Look back two days past the last weekly check: papers are often indexed
    // with an online date a little before they reach OpenAlex.
    const last = data.alertsCheckedAt ? new Date(new Date(data.alertsCheckedAt).getTime() - 2 * 86_400_000).toISOString().slice(0, 10) : undefined;
    const since = onlyRuleIds || !last ? daysAgoIso(14) : minDate(last, daysAgoIso(9));
    const items = await checkRules(rules, since);
    const known = new Set(useStore.getState().data.inbox.map((i) => i.paper.id));
    const fresh = items.filter((i) => !known.has(i.paper.id));
    // A check of one new rule does not reset the weekly clock.
    addToInbox(items, onlyRuleIds && data.alertsCheckedAt ? data.alertsCheckedAt : new Date().toISOString());
    if (fresh.length) notify(fresh.length);
    return fresh.length;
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
  if (document.visibilityState === 'visible') {
    useStore.getState().showToast(`🔔 ${count} new paper${count > 1 ? 's' : ''} in Alerts this week`);
    return;
  }
  new Notification('VetASAP', { body: `${count} new paper${count > 1 ? 's' : ''} match your alerts`, icon: import.meta.env.BASE_URL + 'icon.svg' });
}

let timer: ReturnType<typeof setInterval> | undefined;

/** When the next weekly refresh is due (ISO), or undefined if never checked. */
export function nextAlertCheck(checkedAt?: string): string | undefined {
  return checkedAt ? new Date(new Date(checkedAt).getTime() + ALERT_PERIOD_MS).toISOString() : undefined;
}

function checkIfDue() {
  const at = useStore.getState().data.alertsCheckedAt;
  if (!at || Date.now() - new Date(at).getTime() >= ALERT_PERIOD_MS) runAlertCheck();
}

export function startAlertLoop() {
  if (timer) return;
  setTimeout(checkIfDue, 4000);
  timer = setInterval(checkIfDue, DUE_POLL_MS);
}
