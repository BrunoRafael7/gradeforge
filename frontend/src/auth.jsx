import { createContext, useContext, useEffect, useState } from "react";
import { api, clearSession, hasRefresh, refresh, setLogoutHandler, setSession } from "./api";

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLogoutHandler(() => setUser(null));
    (async () => {
      if (hasRefresh()) {
        try { await refresh(); setUser(await api("auth/me")); } catch { clearSession(); }
      }
      setLoading(false);
    })();
  }, []);

  const finishLogin = (resp) => { setSession(resp); setUser(resp.user); };
  const logout = async () => {
    const token = sessionStorage.getItem("ev_refresh");
    try { await api("auth/logout", { method: "POST", body: { refresh: token } }); } catch { /* ignora */ }
    clearSession();
    setUser(null);
  };
  return <AuthCtx.Provider value={{ user, loading, finishLogin, logout, setUser }}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);
