import { useState, type FormEvent } from "react";
import { AlertTriangle, LogIn, Wrench } from "lucide-react";

import { ApiError, authApi } from "../api/client";
import { AodLogo } from "../components/AodLogo";
import { LoadingModal } from "../components/LoadingModal";
import { useAuth } from "../context/AuthContext";

export function LoginPage() {
  const { config, authError, clearAuthError, devLogin } = useAuth();
  const [nickname, setNickname] = useState("Azazel");
  const [discordId, setDiscordId] = useState("563180352911310853");
  const [submitting, setSubmitting] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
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
      <LoadingModal
        open={submitting || redirecting}
        title={redirecting ? "Redirigiendo a Discord..." : "Iniciando sesión..."}
        subtitle="Validando membresía en Angels of Death MC"
      />

      <div className="login-card">
        <AodLogo size={142} />

        <h1
          style={{
            margin: "20px 0 4px",
            fontSize: 24,
            fontWeight: 800,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
          }}
        >
          Angels of Death MC
        </h1>
        <p
          style={{
            margin: "0 0 28px",
            fontSize: 13,
            color: "var(--text-muted)",
            letterSpacing: "0.03em",
          }}
        >
          Central Operativa · La Nación Roleplay
        </p>

        {(authError || localError) && (
          <div
            className="alert-banner alert-error"
            style={{ width: "100%", marginBottom: 18, textAlign: "left" }}
          >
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
                "Discord OAuth2 aún no tiene credenciales configuradas en backend/.env.",
              );
              return;
            }
            setRedirecting(true);
          }}
          className="btn btn-discord"
          style={{
            width: "100%",
            textDecoration: "none",
            padding: "13px 18px",
            fontSize: 14,
            opacity: config?.discord_oauth_enabled ? 1 : 0.72,
          }}
        >
          <LogIn size={17} />
          Continuar con Discord
        </a>

        <p
          className="mono"
          style={{
            margin: "20px 0 0",
            fontSize: 11,
            color: "var(--text-muted)",
            lineHeight: 1.7,
          }}
        >
          Acceso exclusivo · Rol mínimo:{" "}
          <strong style={{ color: "var(--text-secondary)", textTransform: "capitalize" }}>
            {config?.min_role_name || "Prospecto"}
          </strong>
          <br />
          AOD {config?.aod_guild_id || "1572216667205804065"} · La Nación RP OD{" "}
          {config?.nacion_rp_guild_id || "1491970695306149898"}
        </p>

        {config?.dev_auth_enabled && (
          <>
            <div className="divider">Acceso local</div>
            <form
              onSubmit={handleDevSubmit}
              style={{
                width: "100%",
                display: "flex",
                flexDirection: "column",
                gap: 12,
                textAlign: "left",
              }}
            >
              <div className="field">
                <label htmlFor="dev-nickname">Apodo del integrante</label>
                <input
                  id="dev-nickname"
                  className="input"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="Ej. Azazel, Penumbra"
                />
              </div>
              <div className="field">
                <label htmlFor="dev-discord-id">ID de Discord</label>
                <input
                  id="dev-discord-id"
                  className="input mono"
                  value={discordId}
                  onChange={(e) => setDiscordId(e.target.value)}
                  placeholder="563180352911310853"
                />
              </div>
              <button type="submit" className="btn btn-secondary" disabled={submitting}>
                <Wrench size={14} />
                Ingresar en modo desarrollo
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
