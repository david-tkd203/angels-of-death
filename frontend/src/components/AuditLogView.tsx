import { useCallback, useEffect, useState } from "react";
import {
  ExternalLink,
  FileSearch,
  RefreshCw,
  Search,
  ShieldCheck,
} from "lucide-react";

import { authApi } from "../api/client";
import type { AuditLogEntry } from "../types";
import { formatDateTime } from "../utils/formatters";

type CategoryFilter = "" | "operations" | "discord" | "auth";

const CATEGORY_TABS: { value: CategoryFilter; label: string }[] = [
  { value: "", label: "Todos" },
  { value: "operations", label: "Operaciones" },
  { value: "discord", label: "Discord" },
  { value: "auth", label: "Accesos / Auth" },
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
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <FileSearch size={18} color="var(--amber)" />
              Registro de Auditoría y Logs del Sistema
            </h2>
            <p className="card-subtitle">
              Acceso exclusivo para administradores autorizados de Angels of Death (AOD).
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <a
              href="/admin/"
              target="_blank"
              rel="noreferrer"
              className="btn btn-secondary btn-sm"
              style={{ textDecoration: "none" }}
            >
              <ExternalLink size={13} />
              Panel Django Admin
            </a>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={fetchLogs}
              disabled={loading}
            >
              <RefreshCw size={13} />
              {loading ? "Actualizando..." : "Actualizar"}
            </button>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            flexWrap: "wrap",
            marginBottom: 16,
            padding: "10px 14px",
            background: "var(--bg-input)",
            border: "1px solid var(--border-subtle)",
            borderRadius: "var(--radius-sm)",
            fontSize: 12,
          }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: 7, color: "var(--text-secondary)" }}>
            <ShieldCheck size={14} color="var(--emerald)" />
            Administradores con acceso completo:
            <strong className="mono" style={{ color: "var(--text-primary)" }}>
              {adminIds.join(" · ") || "563180352911310853 · 1095390976446578829"}
            </strong>
          </span>
          <span className="badge badge-neutral mono">{total} eventos registrados</span>
        </div>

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
              size={15}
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
              style={{ paddingLeft: 34 }}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por usuario, ID o detalle..."
            />
          </div>
        </div>

        {error && (
          <div className="alert-banner alert-error" style={{ marginBottom: 14 }}>
            {error}
          </div>
        )}

        {logs.length === 0 ? (
          <div
            style={{
              padding: "32px 16px",
              textAlign: "center",
              color: "var(--text-muted)",
              border: "1px dashed var(--border-subtle)",
              borderRadius: "var(--radius-md)",
            }}
          >
            {loading ? "Cargando eventos..." : "No hay registros de auditoría para este filtro."}
          </div>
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
