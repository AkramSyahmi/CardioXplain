// Who is logged in (UC-100), and page guards by role.
import { createContext, useContext, useEffect, useState } from "react";
import { t } from "./i18n.jsx";
import { Navigate } from "react-router";
import { TOKEN_KEY, apiRequest, clearToken, getToken, setToken } from "./api.js";
import Layout from "./components/Layout.jsx";

const AuthContext = createContext(null);

export function homeFor(user) {
  return user?.role === "admin" ? "/admin" : "/dashboard";
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(getToken()));
  const [notice, setNotice] = useState(null); // { kind: "info" | "error", text }

  useEffect(() => {
    // Restore a saved login when the page is opened or refreshed.
    if (getToken()) {
      apiRequest("/auth/me")
        .then((data) => setUser(data.user))
        // api.js already forgets the token on a 401; any other failure (server down) keeps the login
        .catch((err) => {
          if (err.status !== 401) setNotice({ kind: "error", text: err.message });
        })
        .finally(() => setLoading(false));
    }
    // api.js fires this on any 401 (login expired, password changed, account deactivated or deleted).
    const onLogout = () => {
      setUser(null);
      // The server gives one answer for every reason, so do not guess that the session "expired".
      setNotice({ kind: "info", text: "You have been signed out. Please sign in again to continue." });
    };
    // The role changed (a 403), or another tab signed in or out: every tab shares one login, so show the account it is for.
    const onChange = () => {
      if (!getToken()) setUser(null);
      else apiRequest("/auth/me").then((data) => setUser(data.user)).catch(() => {});
    };
    const onStorage = (event) => { if (event.key === TOKEN_KEY || event.key === null) onChange(); };
    window.addEventListener("auth:logout", onLogout);
    window.addEventListener("auth:changed", onChange);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("auth:logout", onLogout);
      window.removeEventListener("auth:changed", onChange);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  async function login(email, password) {
    const data = await apiRequest("/auth/login", { method: "POST", body: { email, password } });
    setToken(data.token);
    setUser(data.user);
    setNotice(null);
    return data.user;
  }

  function register(form) {
    return apiRequest("/auth/register", { method: "POST", body: form });
  }

  async function acceptPrivacy(version) {
    const data = await apiRequest("/auth/privacy-consent", { method: "POST", body: { privacy_accepted: true, privacy_version: version } });
    setUser(data.user);
  }

  function logout() {
    // The server ends this login too. Signing out here never waits for it, so it also works offline.
    apiRequest("/auth/logout", { method: "POST" }).catch(() => {});
    clearToken();
    setUser(null);
    setNotice(null);
  }

  return (
    <AuthContext.Provider value={{ user, loading, notice, login, register, logout, acceptPrivacy }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}

/** Shows the page (inside the main layout) only to a logged-in user with the given role. */
export function ProtectedRoute({ role, children }) {
  const { user, loading } = useAuth();
  if (loading) return <p>{t("Loading...")}</p>;
  if (!user) return <Navigate to="/login" replace />;
  if (role && user.role !== role) return <Navigate to={homeFor(user)} replace />;
  return <Layout key={user.user_id}>{children}</Layout>; // key: another account never inherits a filled-in page
}
