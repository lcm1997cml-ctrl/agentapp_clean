import { useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuthStore } from '../stores/authStore';

/**
 * Call once at the root layout.
 * Restores persisted session and subscribes to auth state changes.
 */
export function useAuthBootstrap() {
  const { setSession, fetchProfile } = useAuthStore();
  const setLoading = useAuthStore((s) => s.setLoading);

  useEffect(() => {
    // Restore existing session from AsyncStorage
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session) fetchProfile();
      setLoading(false);
    });

    // Listen for future auth events (sign in, sign out, token refresh)
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      if (session) fetchProfile();
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);
}
