// Content-based recommender for the main feed.
// Each paper becomes a bag of weighted terms (title, keywords, abstract).
// Favorites and right swipes push those terms up in the user's profile, left
// swipes push them down. Papers are ranked by freshness plus profile match.
// Journal feeds never use this: they stay strictly newest-first.
import type { InterestProfile, Paper } from '../types';
import { tokenize } from './text';

export type Vector = Map<string, number>;

const vecCache = new Map<string, Vector>();

export function vectorize(p: Paper): Vector {
  const cached = vecCache.get(p.id);
  if (cached) return cached;
  const v: Vector = new Map();
  const add = (t: string, w: number) => v.set(t, (v.get(t) ?? 0) + w);
  for (const t of tokenize(p.title)) add(t, 2);
  for (const k of p.keywords) {
    add('kw:' + k.toLowerCase(), 3);
    for (const t of tokenize(k)) add(t, 1.5);
  }
  for (const t of tokenize(p.abstract)) add(t, 0.5);
  // L2-normalize so long abstracts do not dominate
  let norm = 0;
  for (const w of v.values()) norm += w * w;
  norm = Math.sqrt(norm) || 1;
  for (const [t, w] of v) v.set(t, w / norm);
  vecCache.set(p.id, v);
  return v;
}

export const emptyProfile = (): InterestProfile => ({ terms: {}, topics: {} });

const CLAMP = 12;
const clamp = (x: number) => Math.max(-CLAMP, Math.min(CLAMP, x));

/**
 * Learn from one signal. Positive = favorite (+3) / swipe right (+2);
 * negative = swipe left (-2) / un-favorite (-1).
 */
export function learn(profile: InterestProfile, paper: Paper, signal: number): InterestProfile {
  const terms = { ...profile.terms };
  const topics = { ...profile.topics };
  const v = vectorize(paper);
  // Spread the signal so one paper moves each term by at most ~|signal|.
  let max = 0;
  for (const w of v.values()) max = Math.max(max, w);
  for (const [t, w] of v) {
    const next = clamp((terms[t] ?? 0) + signal * (w / (max || 1)));
    if (Math.abs(next) < 0.05) delete terms[t];
    else terms[t] = +next.toFixed(3);
  }
  paper.topics.forEach((t, i) => {
    const next = clamp((topics[t.id] ?? 0) + signal * (i === 0 ? 1 : 0.4));
    if (Math.abs(next) < 0.05) delete topics[t.id];
    else topics[t.id] = +next.toFixed(3);
  });
  return prune({ terms, topics });
}

/** Keep the profile small enough to sync: strongest 600 terms. */
function prune(p: InterestProfile): InterestProfile {
  const entries = Object.entries(p.terms);
  if (entries.length <= 600) return p;
  entries.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  return { ...p, terms: Object.fromEntries(entries.slice(0, 600)) };
}

export function isEmpty(p: InterestProfile) {
  return Object.keys(p.terms).length === 0 && Object.keys(p.topics).length === 0;
}

/** Raw affinity of a paper to the profile (unbounded, sign = like/dislike). */
export function affinity(p: Paper, profile: InterestProfile): number {
  let s = 0;
  for (const [t, w] of vectorize(p)) {
    const pw = profile.terms[t];
    if (pw) s += w * pw;
  }
  p.topics.forEach((t, i) => {
    const tw = profile.topics[t.id];
    if (tw) s += (i === 0 ? 0.35 : 0.15) * tw;
  });
  return s;
}

/** 1.0 today, ~0.5 after 10 days, ~0.1 after a month. */
export function freshness(dateIso: string, now = Date.now()): number {
  const ageDays = Math.max(0, (now - new Date(dateIso).getTime()) / 86_400_000);
  return Math.exp(-ageDays / 14);
}

export interface Ranked {
  paper: Paper;
  score: number;
  affinity: number;
}

/** Below this, a paper counts as "shown less" and is tucked away. */
export const HIDE_BELOW = -0.55;

export function rank(papers: Paper[], profile: InterestProfile, now = Date.now()): Ranked[] {
  const personalised = !isEmpty(profile);
  return papers
    .map((paper) => {
      const a = personalised ? Math.tanh(affinity(paper, profile) / 2) : 0;
      return { paper, affinity: a, score: freshness(paper.date, now) + 0.9 * a };
    })
    .sort((x, y) => y.score - x.score || y.paper.date.localeCompare(x.paper.date));
}

/** Strongest liked keyword phrases and topics, used to fetch similar papers. */
export function topInterests(profile: InterestProfile, n = 6) {
  const keywords = Object.entries(profile.terms)
    .filter(([t, w]) => t.startsWith('kw:') && w > 0.8)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([t]) => t.slice(3));
  const terms = Object.entries(profile.terms)
    .filter(([t, w]) => !t.startsWith('kw:') && w > 1)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([t]) => t);
  const topics = Object.entries(profile.topics)
    .filter(([, w]) => w > 1)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([t]) => t);
  return { keywords, terms, topics };
}
