import * as Api from "@/lib/_core/api";
import * as Auth from "@/lib/_core/auth";
import { useCallback, useEffect, useMemo, useState } from "react";

export function useAuth() {
  const [user, setUser] = useState<Auth.User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const refresh = useCallback(async () => {
    try {
      setLoading(true); setError(null);
      const cached = await Auth.getUserInfo();
      const apiUser = await Api.getMe();
      const resolved = apiUser ?? cached;
      if (resolved) { const normalized = { ...resolved, lastSignedIn: resolved.lastSignedIn ?? new Date() } as Auth.User; await Auth.setUserInfo(normalized); setUser(normalized); } else setUser(null);
    } catch (reason) { setError(reason instanceof Error ? reason : new Error("Could not load your account")); setUser(null); }
    finally { setLoading(false); }
  }, []);
  const logout = useCallback(async () => { try { await Api.logout(); } finally { await Auth.removeSessionToken(); await Auth.clearUserInfo(); setUser(null); } }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  return { user, loading, error, isAuthenticated: useMemo(() => Boolean(user), [user]), refresh, logout };
}
