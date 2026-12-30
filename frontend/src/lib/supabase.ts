import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? "";
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? "";

const isPlaceholder = (value: string) =>
  !value ||
  value.includes("your-project-ref") ||
  value.includes("your-supabase-anon-key");

export const isSupabaseConfigured =
  !isPlaceholder(supabaseUrl) && !isPlaceholder(supabaseAnonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export function mapAuthError(error: unknown): string {
  if (!error) return "Something went wrong. Please try again.";
  const raw =
    typeof error === "object" && error !== null && "message" in error
      ? String((error as { message: unknown }).message)
      : String(error);

  const lower = raw.toLowerCase();
  if (lower.includes("invalid login credentials")) {
    return "Invalid email or password. Please double-check your credentials.";
  }
  if (lower.includes("email not confirmed")) {
    return "Please verify your email address before signing in. Check your inbox for the confirmation link.";
  }
  if (lower.includes("user already registered") || lower.includes("already exists")) {
    return "An account with this email already exists. Try signing in instead.";
  }
  if (lower.includes("password should be")) {
    return "Password must be at least 8 characters long.";
  }
  if (lower.includes("fetch") || lower.includes("network")) {
    return "Network error. Please check your internet connection and try again.";
  }
  return raw;
}
