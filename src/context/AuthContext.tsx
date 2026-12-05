import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { supabase } from "../lib/supabase";

// ─── Types ────────────────────────────────────────────────────────────────────

export type Role = "admin" | "manager" | "staff";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  avatar: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  updatePassword: (newPassword: string) => Promise<void>;
}

// ─── Context ──────────────────────────────────────────────────────────────────

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser]       = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  // On mount — restore session from Supabase
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        setUser(buildUser(session.user));
      }
      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ? buildUser(session.user) : null);
    });

    return () => subscription.unsubscribe();
  }, []);

  const login = async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message);
    if (data.user) setUser(buildUser(data.user));
  };

  const logout = async () => {
    await supabase.auth.signOut();
    setUser(null);
  };

  const updatePassword = async (newPassword: string) => {
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw new Error(error.message);
  };

  return (
    <AuthContext.Provider value={{ user, isAuthenticated: !!user, loading, login, logout, updatePassword }}>
      {children}
    </AuthContext.Provider>
  );
}

// ─── Build AuthUser from Supabase user ────────────────────────────────────────

function buildUser(supaUser: any): AuthUser {
  const meta = supaUser.user_metadata ?? {};
  const name  = meta.name  ?? supaUser.email?.split("@")[0] ?? "User";
  const role  = (meta.role as Role) ?? "staff";
  const initials = name.split(" ").map((n: string) => n[0]).join("").slice(0, 2).toUpperCase();
  return {
    id:     supaUser.id,
    name,
    email:  supaUser.email ?? "",
    role,
    avatar: initials,
  };
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

// ─── Permission table ─────────────────────────────────────────────────────────

export const ROLE_PERMISSIONS = {
  "party:read":           ["admin", "manager", "staff"]  as Role[],
  "party:write":          ["admin", "manager"]           as Role[],
  "gauge:read":           ["admin", "manager", "staff"]  as Role[],
  "gauge:write":          ["admin", "manager"]           as Role[],
  "equipment:read":       ["admin", "manager", "staff"]  as Role[],
  "equipment:write":      ["admin", "manager"]           as Role[],
  "uncertainty:read":     ["admin", "manager", "staff"]  as Role[],
  "uncertainty:write":    ["admin", "manager"]           as Role[],
  "scope:read":           ["admin", "manager"]           as Role[],
  "scope:write":          ["admin"]                      as Role[],
  "rate:read":            ["admin", "manager"]           as Role[],
  "rate:write":           ["admin", "manager"]           as Role[],
  "firm:read":            ["admin"]                      as Role[],
  "firm:write":           ["admin"]                      as Role[],
  "employees:read":       ["admin", "manager"]           as Role[],
  "employees:write":      ["admin"]                      as Role[],
  "quotation:read":       ["admin", "manager"]           as Role[],
  "quotation:write":      ["admin", "manager"]           as Role[],
  "quotation:approve":    ["admin", "manager"]           as Role[],
  "po:read":              ["admin", "manager", "staff"]  as Role[],
  "po:write":             ["admin", "manager"]           as Role[],
  "po:approve":           ["admin", "manager"]           as Role[],
  "inward:read":          ["admin", "manager", "staff"]  as Role[],
  "inward:write":         ["admin", "manager", "staff"]  as Role[],
  "calib:read":           ["admin", "manager", "staff"]  as Role[],
  "calib:write":          ["admin", "manager", "staff"]  as Role[],
  "dispatch:read":        ["admin", "manager", "staff"]  as Role[],
  "dispatch:create":      ["admin", "manager", "staff"]  as Role[],
  "dispatch:write":       ["admin", "manager"]           as Role[],
  "invoice:read":         ["admin", "manager"]           as Role[],
  "invoice:write":        ["admin", "manager"]           as Role[],
  "receipt:read":         ["admin", "manager"]           as Role[],
  "receipt:write":        ["admin", "manager"]           as Role[],
  "reports:quotations":   ["admin", "manager"]           as Role[],
  "reports:pos":          ["admin", "manager"]           as Role[],
  "reports:certificates": ["admin", "manager", "staff"]  as Role[],
  "reports:equipment_history": ["admin", "manager", "staff"] as Role[],
  "reports:due":          ["admin", "manager", "staff"]  as Role[],
  "reports:inward":       ["admin", "manager", "staff"]  as Role[],
  "reports:pending":      ["admin", "manager", "staff"]  as Role[],
  "reports:outstanding":  ["admin", "manager"]           as Role[],
  "reports:ledger":       ["admin", "manager"]           as Role[],
  "reports:gst":          ["admin"]                      as Role[],
  "users:manage":         ["admin"]                      as Role[],
  "system:backup":        ["admin"]                      as Role[],
  "system:import":        ["admin"]                      as Role[],
} as const;

export type Permission = keyof typeof ROLE_PERMISSIONS;

export function can(role: Role, permission: Permission): boolean {
  return (ROLE_PERMISSIONS[permission] as Role[]).includes(role);
}

export function usePermission(permission: Permission): boolean {
  const { user } = useAuth();
  if (!user) return false;
  return can(user.role, permission);
}
