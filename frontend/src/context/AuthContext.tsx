import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

import { ApiError, authApi } from "../api/client";
import type { AuthConfig, DiscordProfile } from "../types";

interface AuthContextValue {
  user: DiscordProfile | null;
  config: AuthConfig | null;
  loading: boolean;
  authError: string | null;
  clearAuthError: () => void;
  devLogin: (nickname: string, discordId?: string) => Promise<void>;
  updateNickname: (nickname: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  oauth_cancelled: "El inicio de sesión con Discord fue cancelado.",
  invalid_oauth_state: "La validación de seguridad de Discord expiró. Intente nuevamente.",
  discord_api_error: "No fue posible comunicarse con la API de Discord. Reintente en unos instantes.",
  not_aod_member:
    "Acceso denegado: su cuenta de Discord no pertenece al servidor interno de Angels of Death (AOD).",
  missing_aod_role:
    "Acceso denegado: no posee roles asignados en el servidor de Angels of Death (se requiere al menos el rol «Prospecto»).",
  role_below_prospecto:
    "Acceso denegado: su rol actual en Angels of Death es inferior al mínimo requerido («Prospecto»).",
  role_verification_unavailable:
    "No se pudieron verificar sus roles de Discord en Angels of Death. Contacte al administrador.",
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<DiscordProfile | null>(null);
  const [config, setConfig] = useState<AuthConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const refreshUser = useCallback(async () => {
    try {
      const profile = await authApi.getMe();
      setUser(profile);
    } catch (err) {
      if (err instanceof ApiError && err.status === 403 && err.message.includes("Prospecto")) {
        setAuthError(err.message);
      }
      setUser(null);
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const errCode = params.get("auth_error");
    if (errCode) {
      setAuthError(
        AUTH_ERROR_MESSAGES[errCode] || "Ocurrió un error al autenticar con Discord.",
      );
      params.delete("auth_error");
      const nextUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ""}`;
      window.history.replaceState({}, "", nextUrl);
    }

    (async () => {
      try {
        await authApi.initCsrf();
        const cfg = await authApi.getConfig();
        setConfig(cfg);
        await refreshUser();
      } catch {
        setAuthError("No se pudo conectar con el servidor backend de Angels of Death.");
      } finally {
        setLoading(false);
      }
    })();
  }, [refreshUser]);

  const devLogin = useCallback(async (nickname: string, discordId?: string) => {
    setAuthError(null);
    const profile = await authApi.devLogin(nickname, discordId);
    setUser(profile);
  }, []);

  const updateNickname = useCallback(async (nickname: string) => {
    const updated = await authApi.updateNickname(nickname);
    setUser(updated);
  }, []);

  const logout = useCallback(async () => {
    await authApi.logout();
    setUser(null);
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  return (
    <AuthContext.Provider
      value={{
        user,
        config,
        loading,
        authError,
        clearAuthError,
        devLogin,
        updateNickname,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
