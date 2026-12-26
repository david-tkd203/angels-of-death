import { useCallback, useEffect, useState } from "react";
import { ExternalLink, RefreshCw, Search, ShieldCheck } from "lucide-react";

import { authApi } from "../api/client";
import type { AuditLogEntry, SecurityStatusSummary } from "../types";
import { formatDateTime } from "../utils/formatters";

type CategoryFilter = "" | "operations" | "discord" | "auth";

const CATEGORY_TABS: { value: CategoryFilter; label: string }[] = [
  { value: "", label: "Todos" },
  { value: "operations", label: "Operaciones" },
  { value: "discord", label: "Discord" },
  { value: "auth", label: "Accesos" },
];

function actionBadgeClass(action: string): string {
  if (action.includes("FAILED") || action.includes("DENIED") || action.includes("DELETED")) {
    return "badge-crimson";
  }
  if (action.includes("PUBLISHED") || action.includes("FINISHED")) {
    return "badge-emerald";
  }
  if (action.startsWith("DISCORD_") || action.includes("133")) {
    return "badge-amber";
  }
  return "badge-neutral";
}

export function AuditLogView() {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [adminIds, setAdminIds] = useState<string[]>([]);
  const [securityStatus, setSecurityStatus] = useState<SecurityStatusSummary | null>(null);
  const [total, setTotal] = useState(0);
  const [category, setCategory] = useState<CategoryFilter>("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authApi.getAuditLogs({
        category: category || undefined,
        search: search.trim() || undefined,
      });
      setLogs(res.logs);
      setAdminIds(res.admin_ids);
      setSecurityStatus(res.security_status || null);
      setTotal(res.total);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo cargar el registro de auditoría.",
      );
    } finally {
      setLoading(false);
    }
  }, [category, search]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  return (
    <div>
      <div
        className="section-block"
        style={{
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "space-between",
          gap: 16,
          flexWrap: "wrap",
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em" }}>
            Auditoría y Logs
          </h2>
          <p
            style={{
              margin: "6px 0 0",
              fontSize: 12.5,
              color: "var(--text-muted)",
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <ShieldCheck size={13} color="var(--emerald)" />
            Admins:{" "}
            <span className="mono" style={{ color: "var(--text-secondary)" }}>
              {adminIds.join(" · ") || "563180352911310853"}
            </span>
            · {total} eventos
          </p>
        </div>

        <div style={{ display: "flex", gap: 8 }}>
          <a
            href="/admin/"
            target="_blank"
            rel="noreferrer"
            className="btn btn-secondary btn-sm"
            style={{ textDecoration: "none" }}
          >
            <ExternalLink size={13} />
            Django Admin
          </a>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={fetchLogs}
            disabled={loading}
          >
            <RefreshCw size={13} />
            {loading ? "Cargando..." : "Actualizar"}
          </button>
        </div>
      </div>

      {securityStatus && (
        <div className="section-block" style={{ paddingTop: 14, paddingBottom: 14 }}>
          <div className="spec-strip mono" style={{ fontSize: 11.5 }}>
            <span>
              JWT HttpOnly + Rotación:{" "}
              <strong style={{ color: "var(--emerald)" }}>
                Activo ({securityStatus.jwt_access_minutes}m / {securityStatus.jwt_refresh_days}d)
              </strong>
            </span>
            <span>
              Encriptación BD (Fernet AES):{" "}
              <strong style={{ color: securityStatus.dedicated_encryption_key ? "var(--emerald)" : "var(--amber)" }}>
                {securityStatus.dedicated_encryption_key ? "Activa (clave .env)" : "Activa (derivada)"}
              </strong>
            </span>
            <span>
              Firma JWT:{" "}
              <strong style={{ color: securityStatus.dedicated_jwt_key ? "var(--emerald)" : "var(--amber)" }}>
                {securityStatus.dedicated_jwt_key ? "Clave dedicada" : "Derivada"}
              </strong>
            </span>
            <span>
              Rate Limiting:{" "}
              <strong style={{ color: securityStatus.rate_limiting_active ? "var(--emerald)" : "var(--amber)" }}>
                {securityStatus.rate_limiting_active ? "Activo" : "Inactivo"}
              </strong>
            </span>
            <span>
              Cookies Secure:{" "}
              <strong style={{ color: securityStatus.https_cookies ? "var(--emerald)" : "var(--text-secondary)" }}>
                {securityStatus.https_cookies ? "HTTPS" : "HTTP"}
              </strong>
            </span>
          </div>
        </div>
      )}

      <div className="section-block">
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            flexWrap: "wrap",
            marginBottom: 16,
          }}
        >
          <div className="chip-row">
            {CATEGORY_TABS.map((item) => (
              <button
                type="button"
                key={item.value || "all"}
                className={`chip ${category === item.value ? "selected" : ""}`}
                onClick={() => setCategory(item.value)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div style={{ position: "relative", minWidth: 260 }}>
            <Search
              size={14}
              style={{
                position: "absolute",
                left: 11,
                top: "50%",
                transform: "translateY(-50%)",
                color: "var(--text-muted)",
              }}
            />
            <input
              className="input"
              style={{ paddingLeft: 32 }}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por usuario, ID o acción..."
            />
          </div>
        </div>

        {error && (
          <div className="alert-banner alert-error" style={{ marginBottom: 14 }}>
            {error}
          </div>
        )}

        {logs.length === 0 ? (
          <p style={{ padding: "28px 0", textAlign: "center", color: "var(--text-muted)", fontSize: 13.5 }}>
            {loading ? "Cargando eventos..." : "Sin eventos registrados."}
          </p>
        ) : (
          <div className="table-wrap">
            <table className="rules-table">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Acción</th>
                  <th>Usuario</th>
                  <th>Detalle</th>
                  <th>IP / Metadata</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((entry) => (
                  <tr key={entry.id}>
                    <td className="mono" style={{ whiteSpace: "nowrap", fontSize: 12 }}>
                      {formatDateTime(entry.created_at)}
                    </td>
                    <td style={{ whiteSpace: "nowrap" }}>
                      <span className={`badge ${actionBadgeClass(entry.action)} mono`}>
                        {entry.action}
                      </span>
                    </td>
                    <td style={{ whiteSpace: "nowrap" }}>
                      <div style={{ fontWeight: 600, color: "var(--text-primary)" }}>
                        {entry.actor_nickname || "Sistema"}
                      </div>
                      {entry.actor_discord_id && (
                        <div className="mono" style={{ fontSize: 11, color: "var(--text-muted)" }}>
                          {entry.actor_discord_id}
                        </div>
                      )}
                    </td>
                    <td style={{ color: "var(--text-primary)" }}>{entry.summary}</td>
                    <td className="mono" style={{ fontSize: 11, color: "var(--text-muted)" }}>
                      {entry.ip_address && <div>IP: {entry.ip_address}</div>}
                      {Object.keys(entry.metadata || {}).length > 0 && (
                        <div style={{ maxWidth: 260, overflowWrap: "anywhere" }}>
                          {JSON.stringify(entry.metadata)}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
