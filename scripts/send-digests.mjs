// E-mail digests: alerts that reach users while the app is closed.
//
// Runs every Monday in GitHub Actions (.github/workflows/digests.yml). For every
// signed-in user who turned on the weekly e-mail in Alerts, it checks
// their alert rules against OpenAlex and e-mails the new matches via Resend.
//
// Needs these GitHub Actions secrets (Settings → Secrets and variables → Actions):
//   SUPABASE_URL               https://<project>.supabase.co
//   SUPABASE_SERVICE_ROLE_KEY  Supabase "service_role" / secret key. Server only!
//   RESEND_API_KEY             from resend.com
//   DIGEST_FROM                e.g. "VetASAP <alerts@yourdomain.com>"
// and optionally:
//   APP_URL                    e.g. https://fragolarika-lang.github.io/VetASAP/
//   OPENALEX_API_KEY           free key from openalex.org
//
// Without the required secrets the script explains what is missing and exits
// successfully, so the scheduled workflow never shows as failing.
import { readFile } from 'node:fs/promises';

const env = (k) => process.env[k]?.trim() || '';
// keep only https://<project>.supabase.co, even if a longer dashboard URL was pasted
const SUPABASE_URL = (() => {
  const raw = env('SUPABASE_URL');
  try {
    return raw ? new URL(raw.includes('://') ? raw : `https://${raw}`).origin : '';
  } catch {
    return '';
  }
})();
const SERVICE_KEY = env('SUPABASE_SERVICE_ROLE_KEY');
const RESEND_KEY = env('RESEND_API_KEY');
const FROM = env('DIGEST_FROM');
const APP_URL = env('APP_URL') || 'https://fragolarika-lang.github.io/VetASAP/';
const OA_KEY = env('OPENALEX_API_KEY');
const DRY_RUN = process.argv.includes('--dry-run');

// --dry-run lists who would get an e-mail without sending: no Resend needed.
const required = { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY, ...(DRY_RUN ? {} : { RESEND_API_KEY: RESEND_KEY, DIGEST_FROM: FROM }) };
const missing = Object.entries(required)
  .filter(([, v]) => !v)
  .map(([k]) => k);
if (missing.length) {
  console.log(`E-mail digests are not configured yet (missing: ${missing.join(', ')}). Skipping.`);
  process.exit(0);
}

const catalog = await readFile(new URL('../src/data/journals.ts', import.meta.url), 'utf8');
const JOURNAL_IDS = [...catalog.matchAll(/id: '(S\d+)'/g)].map((m) => m[1]);
const JOURNAL_SHORT = Object.fromEntries([...catalog.matchAll(/id: '(S\d+)', name: '([^']+)', short: '([^']+)'/g)].map((m) => [m[1], m[3]]));

/* ---------------- Supabase (service role: bypasses row level security) ---------------- */

const sbHeaders = { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json' };

async function sb(path, init = {}) {
  const res = await fetch(SUPABASE_URL + path, { ...init, headers: { ...sbHeaders, ...(init.headers ?? {}) } });
  if (!res.ok) throw new Error(`Supabase ${path} → ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

async function listUsers() {
  const users = [];
  for (let page = 1; page < 50; page++) {
    const data = await sb(`/auth/v1/admin/users?page=${page}&per_page=500`);
    const batch = data.users ?? data;
    users.push(...batch);
    if (batch.length < 500) break;
  }
  return users;
}

/* ---------------- OpenAlex ---------------- */

function abstractText(index) {
  if (!index) return '';
  const words = [];
  for (const [w, ps] of Object.entries(index)) for (const p of ps) words[p] = w;
  return words.filter(Boolean).join(' ');
}

async function oa(filter) {
  const url = new URL('https://api.openalex.org/works');
  url.searchParams.set('filter', filter);
  url.searchParams.set('sort', 'publication_date:desc');
  url.searchParams.set('per_page', '25');
  url.searchParams.set('select', 'id,doi,display_name,publication_date,authorships,primary_location,abstract_inverted_index');
  if (OA_KEY) url.searchParams.set('api_key', OA_KEY);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`OpenAlex ${res.status}`);
  return (await res.json()).results;
}

function ruleFilter(rule, since, today) {
  const base = `type:article|review,from_publication_date:${since},to_publication_date:${today}`;
  const catalogF = `primary_location.source.id:${JOURNAL_IDS.join('|')}`;
  switch (rule.kind) {
    case 'keyword':
      return `${base},${catalogF},title_and_abstract.search:${JSON.stringify(rule.value)}`;
    case 'author':
      return `${base},authorships.author.id:${rule.value}`;
    case 'journal':
      return `${base},primary_location.source.id:${rule.value}`;
    case 'topic':
      return `${base},${catalogF},topics.id:${rule.value}`;
    default:
      return null;
  }
}

const isResearch = (w) => (w.authorships?.length ?? 0) >= 2 && abstractText(w.abstract_inverted_index).split(/\s+/).length >= 120;

/* ---------------- e-mail ---------------- */

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function renderEmail(items) {
  const rows = items
    .map(({ w, rules }) => {
      const sid = w.primary_location?.source?.id?.split('/').pop();
      const journal = JOURNAL_SHORT[sid] ?? w.primary_location?.source?.display_name ?? '';
      const authors = (w.authorships ?? []).slice(0, 3).map((a) => a.author.display_name).join(', ') + ((w.authorships?.length ?? 0) > 3 ? ' et al.' : '');
      const link = w.doi ?? w.primary_location?.landing_page_url ?? APP_URL;
      return `<tr><td style="padding:14px 0;border-bottom:1px solid #eee">
        <div style="font-size:12px;color:#0b8f7f;font-weight:700;text-transform:uppercase">${esc(journal)} · ${esc(w.publication_date)}</div>
        <a href="${esc(link)}" style="display:block;margin:4px 0;font-size:16px;font-weight:700;color:#1c1c1e;text-decoration:none">${esc(w.display_name)}</a>
        <div style="font-size:13px;color:#5f5f66">${esc(authors)}</div>
        <div style="font-size:12px;color:#8e8e93;margin-top:4px">Matched: ${esc(rules.join(', '))}</div>
      </td></tr>`;
    })
    .join('');
  return `<!doctype html><html><body style="margin:0;background:#f6f5fb;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
  <table width="100%" style="max-width:600px;background:#fff;border-radius:16px;padding:24px" cellpadding="0" cellspacing="0">
    <tr><td style="font-size:22px;font-weight:800;color:#ff7a59">VetASAP 🐾</td></tr>
    <tr><td style="font-size:15px;color:#3a3a3c;padding:6px 0 10px">${items.length} new paper${items.length > 1 ? 's' : ''} matching your alerts this week.</td></tr>
    ${rows}
    <tr><td style="padding-top:18px;font-size:12px;color:#8e8e93">
      <a href="${esc(APP_URL)}" style="color:#0b8f7f">Open VetASAP</a> · To stop these e-mails, open Alerts in the app and set e-mail digest to Off.
    </td></tr>
  </table></td></tr></table></body></html>`;
}

async function sendEmail(to, subject, html) {
  if (DRY_RUN) {
    console.log(`[dry run] would e-mail ${to}: ${subject}`);
    return;
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${RESEND_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: FROM, to: [to], subject, html }),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 300)}`);
}

/* ---------------- main ---------------- */

const now = new Date();
const today = now.toISOString().slice(0, 10);

const [users, states, logs] = await Promise.all([
  listUsers(),
  sb('/rest/v1/user_state?select=user_id,data'),
  sb('/rest/v1/digest_log?select=user_id,last_sent,sent_ids'),
]);
const emailById = new Map(users.filter((u) => u.email_confirmed_at || u.confirmed_at).map((u) => [u.id, u.email]));
const logById = new Map(logs.map((l) => [l.user_id, l]));

let sent = 0;
for (const { user_id, data } of states) {
  const frequency = data?.prefs?.emailDigest ?? 'off';
  const email = emailById.get(user_id);
  const rules = (data?.rules ?? []).filter((r) => r.enabled);
  if (frequency === 'off' || !email || !rules.length) continue;

  const log = logById.get(user_id);
  const windowDays = 7;
  const lastSent = log?.last_sent ? new Date(log.last_sent) : new Date(now.getTime() - windowDays * 86_400_000);
  // look back two extra days: papers often reach OpenAlex after their online date
  const since = new Date(lastSent.getTime() - 2 * 86_400_000).toISOString().slice(0, 10);
  const already = new Set(log?.sent_ids ?? []);
  const researchOnly = data?.prefs?.researchOnly !== false;

  const found = new Map();
  for (const rule of rules) {
    const f = ruleFilter(rule, since, today);
    if (!f) continue;
    try {
      for (const w of await oa(f)) {
        const id = w.id.split('/').pop();
        if (already.has(id)) continue;
        if (researchOnly && rule.kind !== 'author' && !isResearch(w)) continue;
        const entry = found.get(id) ?? { w, rules: [] };
        entry.rules.push(rule.label);
        found.set(id, entry);
      }
    } catch (e) {
      console.warn(`rule "${rule.label}" failed: ${e.message}`);
    }
  }

  const items = [...found.values()].sort((a, b) => b.w.publication_date.localeCompare(a.w.publication_date)).slice(0, 30);
  if (!items.length) continue;

  try {
    await sendEmail(email, `🐾 ${items.length} new paper${items.length > 1 ? 's' : ''} this week on VetASAP`, renderEmail(items));
    sent++;
    if (!DRY_RUN) {
      const sentIds = [...items.map(({ w }) => w.id.split('/').pop()), ...already].slice(0, 500);
      await sb('/rest/v1/digest_log', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates' },
        body: JSON.stringify({ user_id, last_sent: now.toISOString(), sent_ids: sentIds }),
      });
    }
  } catch (e) {
    console.warn(`could not e-mail user ${user_id}: ${e.message}`);
  }
}

console.log(`Digests done: ${sent} e-mail${sent === 1 ? '' : 's'} sent.`);
