import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from "react";
import { api, clearToken, getToken, setToken } from "./api";

export type Role = "teacher" | "student";

export interface User {
  id: number;
  role: Role;
  full_name: string;
  email: string;
  phone: string;
  department: string;
  is_verified: boolean;
  created_at: string;
  teacher_id?: string;
  usn?: string;
  semester?: number;
  section?: string;
}

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  notice: string;
  login: (role: Role, identifier: string, password: string, remember: boolean) => Promise<User>;
  logout: () => Promise<void>;
  clearNotice: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function restore() {
      if (!getToken()) {
        setLoading(false);
        return;
      }
      try {
        const me = await api<User>("/api/auth/me");
        if (!cancelled) setUser(me);
      } catch {
        clearToken();
      }
      if (!cancelled) setLoading(false);
    }
    restore();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    function onUnauthorized(event: Event) {
      const detail = (event as CustomEvent<string>).detail;
      clearToken();
      setUser(null);
      setNotice(detail || "Your session has ended. Please log in again.");
    }
    window.addEventListener("qrattend-unauthorized", onUnauthorized);
    return () => window.removeEventListener("qrattend-unauthorized", onUnauthorized);
  }, []);

  const login = useCallback(async (role: Role, identifier: string, password: string, remember: boolean) => {
    const result = await api<{ access_token: string; user: User }>("/api/auth/login", {
      body: { role, identifier, password, remember },
      auth: false,
    });
    setToken(result.access_token, remember);
    setNotice("");
    setUser(result.user);
    return result.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api("/api/auth/logout", { method: "POST", body: {} });
    } catch {
      // the local session is cleared either way
    }
    clearToken();
    setUser(null);
  }, []);

  const clearNotice = useCallback(() => setNotice(""), []);

  return (
    <AuthContext.Provider value={{ user, loading, notice, login, logout, clearNotice }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}

export function homePathFor(role: Role): string {
  return role === "teacher" ? "/teacher" : "/student";
}
