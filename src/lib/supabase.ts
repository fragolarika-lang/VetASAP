import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** null when the app runs without a Supabase project (guest-only mode). */
export const supabase: SupabaseClient | null = url && key ? createClient(url, key, { auth: { persistSession: true, detectSessionInUrl: true } }) : null;

export const accountsEnabled = supabase !== null;

/** Where verification and password-reset e-mails send people back to. */
export const appUrl = () => window.location.origin + import.meta.env.BASE_URL;
