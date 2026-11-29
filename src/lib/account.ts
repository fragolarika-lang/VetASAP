// Accounts (Supabase Auth: e-mail + password, e-mail verification) and
// syncing the user's data row. Without Supabase configured everything stays local.
import { create } from 'zustand';
import type { User } from '@supabase/supabase-js';
import { appUrl, supabase } from './supabase';
import { defaultUserData, useStore, type UserData } from '../store';

interface AuthState {
  user: User | null;
  ready: boolean;
  /** true after following a password-reset link: show "set new password" */
  recovery: boolean;
  syncState: 'idle' | 'syncing' | 'error';
  lastSynced?: number;
}

export const useAuth = create<AuthState>(() => ({ user: null, ready: !supabase, recovery: false, syncState: 'idle' }));

/** Combine device and account data: newest settings win, collections are unioned. */
export function mergeUserData(local: UserData, remote: UserData): UserData {
  const base = remote.updatedAt >= local.updatedAt ? remote : local;
  const rules = new Map([...local.rules, ...remote.rules].map((r) => [r.id, r]));
  const inbox = new Map([...local.inbox, ...remote.inbox].map((i) => [i.paper.id, i]));
  return {
    ...defaultUserData(),
    ...base,
    favorites: { ...local.favorites, ...remote.favorites },
    swiped: { ...local.swiped, ...remote.swiped },
    rules: [...rules.values()],
    inbox: [...inbox.values()].sort((a, b) => b.paper.date.localeCompare(a.paper.date)).slice(0, 300),
    prefs: { ...defaultUserData().prefs, ...base.prefs },
    updatedAt: Math.max(local.updatedAt, remote.updatedAt),
  };
}

async function pull(user: User) {
  if (!supabase) return;
  useAuth.setState({ syncState: 'syncing' });
  const { data, error } = await supabase.from('user_state').select('data').eq('user_id', user.id).maybeSingle();
  if (error) {
    useAuth.setState({ syncState: 'error' });
    console.warn('VetASAP sync (pull) failed:', error.message);
    return;
  }
  const local = useStore.getState().data;
  const merged = data?.data ? mergeUserData(local, data.data as UserData) : local;
  useStore.getState().replaceUserData(merged);
  await push(user, merged);
}

async function push(user: User, d: UserData) {
  if (!supabase) return;
  useAuth.setState({ syncState: 'syncing' });
  const { error } = await supabase.from('user_state').upsert({ user_id: user.id, data: d, updated_at: new Date().toISOString() });
  if (error) {
    useAuth.setState({ syncState: 'error' });
    console.warn('VetASAP sync (push) failed:', error.message);
  } else useAuth.setState({ syncState: 'idle', lastSynced: Date.now() });
}

let started = false;

export function initAccount() {
  if (!supabase || started) return;
  started = true;

  supabase.auth.getSession().then(({ data }) => {
    useAuth.setState({ user: data.session?.user ?? null, ready: true });
    if (data.session?.user) pull(data.session.user);
  });

  supabase.auth.onAuthStateChange((event, session) => {
    const prev = useAuth.getState().user;
    useAuth.setState({ user: session?.user ?? null, ready: true });
    if (event === 'PASSWORD_RECOVERY') {
      useAuth.setState({ recovery: true });
      useStore.getState().setTab('account');
    }
    if (event === 'SIGNED_IN' && session?.user && session.user.id !== prev?.id) {
      pull(session.user);
      useStore.getState().showToast('Signed in. Your library is synced.');
    }
  });

  // Push local changes (debounced) while signed in.
  let timer: ReturnType<typeof setTimeout> | undefined;
  useStore.subscribe((s, prev) => {
    if (s.data === prev.data) return;
    const user = useAuth.getState().user;
    if (!user) return;
    clearTimeout(timer);
    timer = setTimeout(() => push(user, useStore.getState().data), 1500);
  });
}

/* ---------- auth actions (return an error message or null) ---------- */

export async function signUp(email: string, password: string): Promise<string | null> {
  if (!supabase) return 'Accounts are not configured on this server.';
  const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: appUrl() } });
  if (error) return error.message;
  // Supabase returns a user with no identities when the e-mail is already registered.
  if (data.user && data.user.identities?.length === 0) return 'An account with this e-mail already exists. Sign in instead.';
  return null;
}

export async function signIn(email: string, password: string): Promise<string | null> {
  if (!supabase) return 'Accounts are not configured on this server.';
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return /confirm/i.test(error.message) ? 'Please verify your e-mail first: open the link we sent you.' : error.message;
  return null;
}

export async function resendVerification(email: string): Promise<string | null> {
  if (!supabase) return 'Accounts are not configured on this server.';
  const { error } = await supabase.auth.resend({ type: 'signup', email, options: { emailRedirectTo: appUrl() } });
  return error?.message ?? null;
}

export async function sendPasswordReset(email: string): Promise<string | null> {
  if (!supabase) return 'Accounts are not configured on this server.';
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: appUrl() });
  return error?.message ?? null;
}

export async function setNewPassword(password: string): Promise<string | null> {
  if (!supabase) return 'Accounts are not configured on this server.';
  const { error } = await supabase.auth.updateUser({ password });
  if (!error) useAuth.setState({ recovery: false });
  return error?.message ?? null;
}

/** Permanently delete the signed-in account and its synced data. */
export async function deleteAccount(): Promise<string | null> {
  if (!supabase) return 'Accounts are not configured on this server.';
  const { error } = await supabase.rpc('delete_my_account');
  if (error) return error.message;
  await supabase.auth.signOut();
  useStore.getState().replaceUserData(defaultUserData());
  return null;
}

export async function signOut() {
  if (!supabase) return;
  await supabase.auth.signOut();
  // Do not leave one person's library on a shared device.
  useStore.getState().replaceUserData(defaultUserData());
}
