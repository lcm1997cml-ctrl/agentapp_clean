import { create } from 'zustand';
import type { Session, User as SupabaseUser } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type { User } from '../types/client';

interface AuthState {
  session: Session | null;
  supabaseUser: SupabaseUser | null;
  profile: User | null;
  isLoading: boolean;
  error: string | null;

  // Actions
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, fullName: string) => Promise<void>;
  signOut: () => Promise<void>;
  setSession: (session: Session | null) => void;
  setLoading: (loading: boolean) => void;
  fetchProfile: () => Promise<void>;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  session: null,
  supabaseUser: null,
  profile: null,
  isLoading: true,
  error: null,

  setLoading: (loading) => set({ isLoading: loading }),

  setSession: (session) => {
    set({ session, supabaseUser: session?.user ?? null });
  },

  fetchProfile: async () => {
    const { supabaseUser } = get();
    if (!supabaseUser) return;

    try {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('id', supabaseUser.id)
        .single();

      if (error) throw error;
      set({ profile: data });
    } catch (err) {
      console.error('[AuthStore] fetchProfile error:', err);
    }
  },

  signIn: async (email, password) => {
    set({ isLoading: true, error: null });
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;

      set({ session: data.session, supabaseUser: data.user });
      await get().fetchProfile();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : '登入失敗，請重試';
      set({ error: message });
      throw err;
    } finally {
      set({ isLoading: false });
    }
  },

  signUp: async (email, password, fullName) => {
    set({ isLoading: true, error: null });
    try {
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) throw error;
      if (!data.user) throw new Error('User creation failed');

      // Create user profile in public.users
      const { error: profileError } = await supabase.from('users').insert({
        id: data.user.id,
        email,
        full_name: fullName,
      });
      if (profileError) throw profileError;

      set({ session: data.session, supabaseUser: data.user });
      await get().fetchProfile();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : '註冊失敗，請重試';
      set({ error: message });
      throw err;
    } finally {
      set({ isLoading: false });
    }
  },

  signOut: async () => {
    set({ isLoading: true, error: null });
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      set({ session: null, supabaseUser: null, profile: null });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : '登出失敗';
      set({ error: message });
    } finally {
      set({ isLoading: false });
    }
  },

  clearError: () => set({ error: null }),
}));
