import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { AlertKind } from '../types';
import { JOURNALS } from '../data/journals';
import { autocomplete, type Suggestion } from '../lib/openalex';
import { nextAlertCheck, runAlertCheck } from '../lib/alerts';
import { relativeDate } from '../lib/text';
import { useStore } from '../store';
import { centerOf, emitFx } from '../lib/fx';
import { useAuth } from '../lib/account';
import { accountsEnabled } from '../lib/supabase';
import { PaperCard } from './PaperCard';
import { IconBell, IconRefresh, IconTrash } from './Icons';

const KINDS: { id: AlertKind; label: string; hint: string }[] = [
  { id: 'keyword', label: 'Keyword', hint: 'Words in the title or abstract, e.g. "feline hyperthyroidism"' },
  { id: 'author', label: 'Author', hint: 'Every new paper by this person, in any journal' },
  { id: 'journal', label: 'Journal', hint: 'Every new paper in this journal' },
  { id: 'topic', label: 'Topic', hint: 'A research topic, e.g. "Canine cardiology"' },
];

export function AlertsView() {
  const rules = useStore((s) => s.data.rules);
  const inbox = useStore((s) => s.data.inbox);
  const checkedAt = useStore((s) => s.data.alertsCheckedAt);
  const notifOn = useStore((s) => s.data.prefs.browserNotifications);
  const digest = useStore((s) => s.data.prefs.emailDigest);
  const user = useAuth((s) => s.user);
  const { addRule, toggleRule, removeRule, markInboxRead, clearInbox, setPref, showToast } = useStore.getState();

  const [kind, setKind] = useState<AlertKind>('keyword');
  const [text, setText] = useState('');
  const [picked, setPicked] = useState<Suggestion | null>(null);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [journalId, setJournalId] = useState(JOURNALS[0].id);
  const [checking, setChecking] = useState(false);
  const [filterRule, setFilterRule] = useState<string | null>(null);

  // Mark as read when leaving the tab, so new items stay highlighted while viewing.
  useEffect(() => () => markInboxRead(), [markInboxRead]);

  useEffect(() => {
    if ((kind !== 'author' && kind !== 'topic') || picked?.label === text) return setSuggestions([]);
    const ctrl = new AbortController();
    const t = setTimeout(() => autocomplete(kind === 'author' ? 'authors' : 'topics', text, ctrl.signal).then(setSuggestions).catch(() => undefined), 250);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [text, kind, picked]);

  const add = async (e: FormEvent) => {
    e.preventDefault();
    let rule: { kind: AlertKind; label: string; value: string } | null = null;
    if (kind === 'keyword' && text.trim()) rule = { kind, label: text.trim(), value: text.trim() };
    if (kind === 'journal') {
      const j = JOURNALS.find((x) => x.id === journalId)!;
      rule = { kind, label: j.name, value: j.id };
    }
    if ((kind === 'author' || kind === 'topic') && picked) rule = { kind, label: picked.label, value: picked.id };
    if (!rule) return showToast(kind === 'keyword' ? 'Type a keyword first' : `Pick a ${kind} from the list`);
    if (rules.some((r) => r.kind === rule!.kind && r.value.toLowerCase() === rule!.value.toLowerCase())) return showToast('You already have this alert');
    addRule(rule);
    const b = centerOf((e.nativeEvent as SubmitEvent).submitter ?? (e.currentTarget as HTMLFormElement).querySelector('button[type=submit]'));
    emitFx({ kind: 'woof', x: b.x, y: b.y - 20, text: 'Woof! Alert set' });
    setText('');
    setPicked(null);
    setChecking(true);
    // check just the new rule straight away
    setTimeout(async () => {
      const id = useStore.getState().data.rules.at(-1)?.id;
      await runAlertCheck(id ? [id] : undefined);
      setChecking(false);
    }, 0);
  };

  const enableNotifications = async () => {
    if (notifOn) return setPref('browserNotifications', false);
    if (typeof Notification === 'undefined') return showToast('This browser does not support notifications');
    const perm = await Notification.requestPermission();
    if (perm === 'granted') setPref('browserNotifications', true);
    else showToast('Notifications were blocked in the browser settings');
  };

  const shown = useMemo(() => (filterRule ? inbox.filter((i) => i.ruleIds.includes(filterRule)) : inbox), [inbox, filterRule]);
  const ruleLabel = (id: string) => rules.find((r) => r.id === id)?.label;

  return (
    <div className="alerts-view">
      <h1 className="large-title">Alerts</h1>
      <p className="muted small">VetASAP collects new papers that match your rules once a week, and can e-mail them to you every Monday.</p>

      <form className="rule-form card-plain" onSubmit={add}>
        <div className="segmented wide">
          {KINDS.map((k) => (
            <button
              type="button"
              key={k.id}
              className={kind === k.id ? 'on' : ''}
              onClick={() => {
                setKind(k.id);
                setText('');
                setPicked(null);
              }}
            >
              {k.label}
            </button>
          ))}
        </div>
        <p className="muted small">{KINDS.find((k) => k.id === kind)!.hint}</p>
        <div className="rule-input">
          {kind === 'journal' ? (
            <select value={journalId} onChange={(e) => setJournalId(e.target.value)}>
              {JOURNALS.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.name}
                </option>
              ))}
            </select>
          ) : (
            <div className="search-box">
              <input
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  setPicked(null);
                }}
                placeholder={kind === 'keyword' ? 'Keyword or phrase' : kind === 'author' ? 'Start typing a name…' : 'Start typing a topic…'}
              />
              {suggestions.length > 0 && (
                <ul className="suggestions">
                  {suggestions.map((s) => (
                    <li key={s.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setPicked(s);
                          setText(s.label);
                          setSuggestions([]);
                        }}
                      >
                        <strong>{s.label}</strong>
                        {s.hint && <span className="muted small"> · {s.hint.slice(0, 80)}</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <button className="btn primary" type="submit">
            Add alert
          </button>
        </div>
      </form>

      {rules.length > 0 && (
        <section>
          <h3 className="section-title">Your rules</h3>
          <ul className="list-group">
            {rules.map((r) => (
              <li key={r.id} className="list-row">
                <label className="row-label">
                  <span className="row-title">{r.label}</span>
                  <span className="row-sub">
                    {KINDS.find((k) => k.id === r.kind)!.label} · {inbox.filter((i) => i.ruleIds.includes(r.id)).length} papers
                  </span>
                  <input type="checkbox" className="switch" checked={r.enabled} onChange={() => toggleRule(r.id)} aria-label={`Enable alert ${r.label}`} />
                </label>
                <button className="icon-btn" onClick={() => removeRule(r.id)} aria-label={`Delete alert ${r.label}`}>
                  <IconTrash size={18} />
                </button>
              </li>
            ))}
          </ul>
          <div className="alerts-tools">
            <button
              className="btn"
              disabled={checking}
              onClick={async () => {
                setChecking(true);
                await runAlertCheck();
                setChecking(false);
              }}
            >
              <IconRefresh size={18} /> {checking ? 'Checking…' : 'Check now'}
            </button>
            <button className={`btn ${notifOn ? 'primary' : ''}`} onClick={enableNotifications}>
              <IconBell size={18} /> {notifOn ? 'Browser notifications on' : 'Notify me in this browser'}
            </button>
            {checkedAt && (
              <span className="muted small">
                Updated {relativeDate(checkedAt.slice(0, 10)).toLowerCase()} · next weekly update{' '}
                {new Date(nextAlertCheck(checkedAt)!).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}
              </span>
            )}
          </div>
        </section>
      )}

      {rules.length > 0 && (
        <section>
          <h3 className="section-title">📬 E-mail me new matches</h3>
          <div className="card-plain digest-card">
            {accountsEnabled && user ? (
              <>
                <p className="muted small">Even when the app is closed. Sent to {user.email}.</p>
                <div className="segmented wide">
                  {(['off', 'weekly'] as const).map((f) => (
                    <button
                      key={f}
                      className={digest === f ? 'on' : ''}
                      onClick={() => {
                        setPref('emailDigest', f);
                        if (f !== 'off') showToast('📬 Weekly digest on: every Monday morning');
                      }}
                    >
                      {f === 'off' ? 'Off' : 'Every Monday'}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <p className="muted small" style={{ margin: 0 }}>
                {accountsEnabled ? 'Sign in (Account tab) to get your alerts by e-mail, even when the app is closed.' : 'E-mail alerts need accounts, which are not set up on this server yet.'}
              </p>
            )}
          </div>
        </section>
      )}

      <section>
        <div className="inbox-head">
          <h3 className="section-title">Inbox ({inbox.length})</h3>
          {inbox.length > 0 && (
            <button className="link-btn" onClick={() => confirm('Clear all collected papers?') && clearInbox()}>
              Clear
            </button>
          )}
        </div>
        {rules.length > 1 && inbox.length > 0 && (
          <div className="chips small">
            <button className={`chip ${filterRule === null ? 'active' : ''}`} onClick={() => setFilterRule(null)}>
              All
            </button>
            {rules.map((r) => (
              <button key={r.id} className={`chip ${filterRule === r.id ? 'active' : ''}`} onClick={() => setFilterRule(r.id)}>
                {r.label}
              </button>
            ))}
          </div>
        )}
        {shown.length === 0 ? (
          <p className="muted">{rules.length ? (checking ? 'Checking for papers…' : 'No matching papers yet.') : 'Add a rule above to start collecting papers.'}</p>
        ) : (
          shown.map((i) => (
            <div key={i.paper.id} className={`inbox-item ${i.read ? '' : 'unread'}`}>
              <p className="inbox-why small">
                {!i.read && <span className="unread-dot" />}Matched: {i.ruleIds.map(ruleLabel).filter(Boolean).join(', ')}
              </p>
              <PaperCard paper={i.paper} />
            </div>
          ))
        )}
      </section>
    </div>
  );
}
