import { useState, type FormEvent } from "react";
import { AlertTriangle, LogIn, Shield, Wrench } from "lucide-react";

import { ApiError, authApi } from "../api/client";
import { useAuth } from "../context/AuthContext";

export function LoginPage() {
  const { config, authError, clearAuthError, devLogin } = useAuth();
  const [nickname, setNickname] = useState("Azazel");
  const [discordId, setDiscordId] = useState("563180352911310853");
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleDevSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();
    if (!nickname.trim()) {
      setLocalError("Debe ingresar un apodo de integrante.");
      return;
    }
    setSubmitting(true);
    try {
      await devLogin(nickname.trim(), discordId.trim() || undefined);
    } catch (err) {
      setLocalError(
        err instanceof ApiError ? err.message : "Error al iniciar sesión local.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="login-wrapper">
      <div className="login-card">
        <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 20 }}>
          <div className="brand-mark" style={{ width: 48, height: 48, fontSize: 15 }}>
            AOD
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800, letterSpacing: "0.04em" }}>
              ANGELS OF DEATH
            </h1>
            <p style={{ margin: "3px 0 0", fontSize: 13, color: "var(--text-secondary)" }}>
              Plataforma Operativa · La Nación Roleplay (GTA V)
            </p>
          </div>
        </div>

        <p style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.6, marginTop: 0 }}>
          Acceso restringido a integrantes verificados del servidor interno de{" "}
          <strong style={{ color: "var(--text-primary)" }}>Angels of Death (AOD)</strong>.
        </p>

        {(authError || localError) && (
          <div className="alert-banner alert-error" style={{ marginBottom: 16 }}>
            <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <AlertTriangle size={16} />
              {authError || localError}
            </span>
          </div>
        )}

        <a
          href={config?.discord_oauth_enabled ? authApi.getDiscordLoginUrl() : "#"}
          onClick={(e) => {
            if (!config?.discord_oauth_enabled) {
              e.preventDefault();
              setLocalError(
                "Discord OAuth2 aún no tiene credenciales configuradas en backend/.env (DISCORD_CLIENT_ID y DISCORD_CLIENT_SECRET).",
              );
            }
          }}
          className="btn btn-discord"
          style={{
            width: "100%",
            textDecoration: "none",
            padding: "12px 16px",
            opacity: config?.discord_oauth_enabled ? 1 : 0.72,
          }}
        >
          <LogIn size={17} />
          Iniciar sesión con Discord
        </a>

        <div
          style={{
            marginTop: 14,
            padding: "10px 12px",
            background: "var(--bg-input)",
            border: "1px solid var(--border-subtle)",
            borderRadius: "var(--radius-sm)",
            fontSize: 12,
            color: "var(--text-muted)",
            display: "flex",
            flexDirection: "column",
            gap: 4,
          }}
        >
          <span style={{ display: "flex", alignItems: "center", gap: 6, color: "var(--text-secondary)" }}>
            <Shield size={13} /> Validación de servidores Discord
          </span>
          <span className="mono">
            AOD Interno: {config?.aod_guild_id || "1572216667205804065"}
          </span>
          <span className="mono">
            La Nación RP OD: {config?.nacion_rp_guild_id || "1491970695306149898"}
          </span>
        </div>

        {config?.dev_auth_enabled && (
          <>
            <div className="divider">Modo desarrollo local</div>
            <form onSubmit={handleDevSubmit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div className="field">
                <label htmlFor="dev-nickname">Apodo del integrante</label>
                <input
                  id="dev-nickname"
                  className="input"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="Ej. Azazel, Penumbra, Clona"
                />
              </div>
              <div className="field">
                <label htmlFor="dev-discord-id">ID de Discord (para pruebas locales)</label>
                <input
                  id="dev-discord-id"
                  className="input mono"
                  value={discordId}
                  onChange={(e) => setDiscordId(e.target.value)}
                  placeholder="563180352911310853"
                />
              </div>
              <button type="submit" className="btn btn-secondary" disabled={submitting}>
                <Wrench size={15} />
                {submitting ? "Ingresando..." : "Ingresar en modo desarrollo"}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
