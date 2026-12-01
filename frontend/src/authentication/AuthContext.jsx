import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import { isSupabaseConfigured, setRememberMe, supabase } from '../services/supabaseClient';

export const AuthContext = createContext(null);

const NOT_CONFIGURED = { message: 'Supabase is not configured. Check your .env file.' };

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [recovery, setRecovery] = useState(false);

  useEffect(() => {
    if (!supabase) return undefined;

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next);
      if (event === 'PASSWORD_RECOVERY') setRecovery(true);
      if (event === 'SIGNED_OUT') setRecovery(false);
      setLoading(false);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  const signIn = useCallback(async ({ email, password, remember }) => {
    if (!supabase) return { error: NOT_CONFIGURED };
    setRememberMe(remember);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error };
  }, []);

  const signUp = useCallback(async ({ fullName, email, password }) => {
    if (!supabase) return { error: NOT_CONFIGURED };
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName }, emailRedirectTo: `${window.location.origin}/login` },
    });
    if (error) return { error };
    // With email confirmation on, an existing address returns a user with no identities.
    if (data.user && data.user.identities?.length === 0) {
      return { error: { message: 'An account with this email already exists.' } };
    }
    return { error: null, needsConfirmation: !data.session };
  }, []);

  const resendConfirmation = useCallback(async (email) => {
    if (!supabase) return { error: NOT_CONFIGURED };
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo: `${window.location.origin}/login` },
    });
    return { error };
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
  }, []);

  const resetPassword = useCallback(async (email) => {
    if (!supabase) return { error: NOT_CONFIGURED };
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    return { error };
  }, []);

  const updatePassword = useCallback(async (password) => {
    if (!supabase) return { error: NOT_CONFIGURED };
    const { error } = await supabase.auth.updateUser({ password });
    if (!error) setRecovery(false);
    return { error };
  }, []);

  const value = useMemo(
    () => ({
      session,
      user: session?.user ?? null,
      loading,
      recovery,
      signIn,
      signUp,
      signOut,
      resendConfirmation,
      resetPassword,
      updatePassword,
    }),
    [session, loading, recovery, signIn, signUp, signOut, resendConfirmation, resetPassword, updatePassword],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
