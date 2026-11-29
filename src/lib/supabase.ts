import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Supabase's dashboard also shows longer addresses such as
 * https://<project>.supabase.co/rest/v1/ — and copy-paste often adds spaces.
 * The client needs just the project origin, so keep only that.
 */
export function cleanSupabaseUrl(raw?: string): string | undefined {
  const s = raw?.trim();
  if (!s) return undefined;
  try {
    return new URL(s.includes('://') ? s : `https://${s}`).origin;
  } catch {
    return undefined;
  }
}

const url = cleanSupabaseUrl(import.meta.env.VITE_SUPABASE_URL as string | undefined);
const key = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();

/** null when the app runs without a Supabase project (guest-only mode). */
export const supabase: SupabaseClient | null = url && key ? createClient(url, key, { auth: { persistSession: true, detectSessionInUrl: true } }) : null;

export const accountsEnabled = supabase !== null;

/** Where verification and password-reset e-mails send people back to. */
export const appUrl = () => window.location.origin + import.meta.env.BASE_URL;
