import type { Session, User } from "@supabase/supabase-js";
import { create } from "zustand";

import { isSupabaseConfigured, mapAuthError, supabase } from "@/lib/supabase";
import { api } from "@/services/api";
import type { AuthUser } from "@/types/auth";

interface AuthState {
  session: Session | null;
  supabaseUser: User | null;
  profile: AuthUser | null;
  loading: boolean;
  initialized: boolean;
  error: string | null;
  initialize: () => () => void;
  refreshBackendUser: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (params: { fullName: string; email: string; password: string }) => Promise<{
    needsEmailVerification: boolean;
  }>;
  signInWithGoogle: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
  signOut: () => Promise<void>;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  session: null,
  supabaseUser: null,
  profile: null,
  loading: true,
  initialized: false,
  error: null,

  initialize: () => {
    if (!isSupabaseConfigured || !supabase) {
      set({ loading: false, initialized: true, session: null, supabaseUser: null, profile: null });
      return () => undefined;
    }

    let mounted = true;

    supabase.auth.getSession().then(async ({ data, error }) => {
      if (!mounted) return;
      if (error) {
        set({ error: mapAuthError(error), loading: false, initialized: true });
        return;
      }
      set({ session: data.session, supabaseUser: data.session?.user ?? null });
      if (data.session) {
        await get().refreshBackendUser();
      }
      if (mounted) {
        set({ loading: false, initialized: true });
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (!mounted) return;
      set({ session, supabaseUser: session?.user ?? null, error: null });
      if (session) {
        await get().refreshBackendUser();
      } else {
        set({ profile: null });
      }
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  },

  refreshBackendUser: async () => {
    try {
      const user = await api.me();
      set({ profile: user });
    } catch {
      // Backend may be offline or not configured with Supabase JWKS yet; keep Supabase session honest
      set({ profile: null });
    }
  },

  signIn: async (email, password) => {
    if (!supabase) {
      throw new Error(
        "Supabase Auth is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to frontend/.env."
      );
    }
    set({ loading: true, error: null });
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw new Error(mapAuthError(error));
    } catch (err) {
      const message = mapAuthError(err);
      set({ error: message });
      throw new Error(message);
    } finally {
      set({ loading: false });
    }
  },

  signUp: async ({ fullName, email, password }) => {
    if (!supabase) {
      throw new Error(
        "Supabase Auth is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to frontend/.env."
      );
    }
    set({ loading: true, error: null });
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: fullName },
          emailRedirectTo: `${window.location.origin}/onboarding`,
        },
      });
      if (error) throw new Error(mapAuthError(error));
      return { needsEmailVerification: !data.session };
    } catch (err) {
      const message = mapAuthError(err);
      set({ error: message });
      throw new Error(message);
    } finally {
      set({ loading: false });
    }
  },

  signInWithGoogle: async () => {
    if (!supabase) {
      throw new Error(
        "Supabase Auth is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to frontend/.env."
      );
    }
    set({ error: null });
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/dashboard` },
    });
    if (error) {
      const message = mapAuthError(error);
      set({ error: message });
      throw new Error(message);
    }
  },

  sendPasswordReset: async (email) => {
    if (!supabase) {
      throw new Error(
        "Supabase Auth is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to frontend/.env."
      );
    }
    set({ loading: true, error: null });
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw new Error(mapAuthError(error));
    } catch (err) {
      const message = mapAuthError(err);
      set({ error: message });
      throw new Error(message);
    } finally {
      set({ loading: false });
    }
  },

  updatePassword: async (password) => {
    if (!supabase) {
      throw new Error("Supabase Auth is not configured yet.");
    }
    set({ loading: true, error: null });
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw new Error(mapAuthError(error));
    } catch (err) {
      const message = mapAuthError(err);
      set({ error: message });
      throw new Error(message);
    } finally {
      set({ loading: false });
    }
  },

  signOut: async () => {
    if (!supabase) {
      set({ session: null, supabaseUser: null, profile: null });
      return;
    }
    await supabase.auth.signOut();
    set({ session: null, supabaseUser: null, profile: null, error: null });
  },

  clearError: () => set({ error: null }),
}));
