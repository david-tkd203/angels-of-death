import { useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  History,
  Search,
  Send,
  Trash2,
  XCircle,
} from "lucide-react";

import type { CriminalAct, DiscordChannelConfig, OperationsStats } from "../types";
import { formatCurrency, formatDateTime, formatDurationLabel } from "../utils/formatters";

interface HistoryViewProps {
  acts: CriminalAct[];
  stats: OperationsStats | null;
  channels: DiscordChannelConfig[];
  isAdmin: boolean;
  onPublishDiscord: (
    actId: number,
    channelId?: number | null,
    forceResend?: boolean,
  ) => Promise<void>;
  onDeleteAct: (actId: number) => Promise<void>;
}

export function HistoryView({
  acts,
  stats,
  channels,
  isAdmin,
  onPublishDiscord,
  onDeleteAct,
}: HistoryViewProps) {
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const busyRef = useRef<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(
    null,
  );

  const completedActs = acts.filter((a) => a.status === "COMPLETED");
  const filtered = completedActs.filter((act) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      act.crime_type.toLowerCase().includes(q) ||
      act.postal_code.toLowerCase().includes(q) ||
      act.participant_nicknames.some((n) => n.toLowerCase().includes(q))
    );
  });

  const handleCopy = async (act: CriminalAct) => {
    try {
      await navigator.clipboard.writeText(act.bitacora_text);
      setCopiedId(act.id);
      window.setTimeout(() => setCopiedId((curr) => (curr === act.id ? null : curr)), 2000);
    } catch {
      // Clipboard may be unavailable
    }
  };

  const handlePublish = async (act: CriminalAct) => {
    if (busyRef.current !== null) return;
    if (
      act.discord_published &&
      !window.confirm(
        "Esta bitácora ya fue publicada en Discord. ¿Desea reenviarla nuevamente?",
      )
    ) {
      return;
    }
    busyRef.current = act.id;
    setBusyId(act.id);
    setFeedback(null);
    const defaultCh = channels.find((c) => c.is_default) || channels[0] || null;
    try {
      await onPublishDiscord(
        act.id,
        defaultCh ? defaultCh.id : null,
        act.discord_published,
      );
      setFeedback({ type: "ok", text: "Bitácora enviada correctamente a Discord." });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "No se pudo publicar en Discord.",
      });
    } finally {
      busyRef.current = null;
      setBusyId(null);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {stats && (
        <div className="grid-4">
          <div className="stat-card">
            <div className="stat-label">Procedimientos finalizados</div>
            <div className="stat-value mono">{stats.total_completed}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Victorias AOD</div>
            <div className="stat-value mono" style={{ color: "var(--emerald)" }}>
              {stats.wins}
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Derrotas</div>
            <div className="stat-value mono" style={{ color: "var(--crimson)" }}>
              {stats.losses}
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Dinero sucio acumulado</div>
            <div className="stat-value mono" style={{ color: "var(--amber)", fontSize: 20 }}>
              {formatCurrency(stats.total_dirty_money)}
            </div>
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <History size={18} color="var(--crimson)" />
              Historial de Bitácoras Oficiales
            </h2>
            <p className="card-subtitle">
              Registro histórico de procedimientos de Angels of Death (AOD).
            </p>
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
              placeholder="Buscar por delito, CP o apodo..."
            />
          </div>
        </div>

        {feedback && (
          <div
            className={`alert-banner ${feedback.type === "ok" ? "alert-success" : "alert-error"}`}
            style={{ marginBottom: 14 }}
          >
            {feedback.text}
          </div>
        )}

        {filtered.length === 0 ? (
          <div
            style={{
              padding: "36px 16px",
              textAlign: "center",
              color: "var(--text-muted)",
              border: "1px dashed var(--border-subtle)",
              borderRadius: "var(--radius-md)",
            }}
          >
            No hay bitácoras finalizadas que coincidan con el filtro.
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {filtered.map((act) => {
              const isOpen = expandedId === act.id;
              return (
                <div
                  key={act.id}
                  style={{
                    background: "var(--bg-input)",
                    border: "1px solid var(--border-subtle)",
                    borderRadius: "var(--radius-md)",
                    overflow: "hidden",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setExpandedId(isOpen ? null : act.id)}
                    style={{
                      width: "100%",
                      background: "transparent",
                      border: "none",
                      color: "inherit",
                      padding: "14px 16px",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 12,
                      textAlign: "left",
                      flexWrap: "wrap",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                      {act.is_successful ? (
                        <CheckCircle2 size={18} color="var(--emerald)" />
                      ) : (
                        <XCircle size={18} color="var(--crimson)" />
                      )}
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 15 }}>
                          {act.crime_type}{" "}
                          <span className="mono" style={{ fontSize: 12, color: "var(--text-muted)" }}>
                            CP {act.postal_code}
                          </span>
                        </div>
                        <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 2 }}>
                          {formatDateTime(act.started_at)} · Integrantes:{" "}
                          {act.participant_nicknames.join(", ")} · Duración:{" "}
                          {formatDurationLabel(act.duration_seconds)}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span className="badge badge-neutral mono">
                        {formatCurrency(act.dirty_money_total)}
                      </span>
                      {act.discord_published ? (
                        <span className="badge badge-emerald">Discord OK</span>
                      ) : (
                        <span className="badge badge-amber">Pendiente Discord</span>
                      )}
                      {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </div>
                  </button>

                  {isOpen && (
                    <div
                      style={{
                        padding: "0 16px 16px",
                        borderTop: "1px solid var(--border-subtle)",
                        paddingTop: 14,
                        display: "flex",
                        flexDirection: "column",
                        gap: 12,
                      }}
                    >
                      <div className="code-box">{act.bitacora_text}</div>

                      {act.evidence_images.length > 0 && (
                        <div className="evidence-grid">
                          {act.evidence_images.map((ev) => (
                            <a
                              key={ev.id}
                              href={ev.image_url}
                              target="_blank"
                              rel="noreferrer"
                              className="evidence-thumb"
                            >
                              <img src={ev.image_url} alt={ev.caption || "Evidencia"} />
                            </a>
                          ))}
                        </div>
                      )}

                      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleCopy(act)}
                        >
                          {copiedId === act.id ? <Check size={14} /> : <Copy size={14} />}
                          {copiedId === act.id ? "Copiado" : "Copiar bitácora"}
                        </button>
                        <button
                          type="button"
                          className="btn btn-discord btn-sm"
                          disabled={busyId === act.id}
                          onClick={() => handlePublish(act)}
                        >
                          <Send size={14} />
                          {busyId === act.id
                            ? "Enviando..."
                            : act.discord_published
                              ? "Reenviar a Discord"
                              : "Publicar en Discord"}
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ color: "#f87171" }}
                            onClick={() => onDeleteAct(act.id)}
                          >
                            <Trash2 size={14} />
                            Eliminar
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
