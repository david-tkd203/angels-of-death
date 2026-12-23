import { useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Plus,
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
  onOpenRetroactiveModal: () => void;
}

export function HistoryView({
  acts,
  stats,
  channels,
  isAdmin,
  onPublishDiscord,
  onDeleteAct,
  onOpenRetroactiveModal,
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
      // Clipboard unavailable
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
    <div>
      {stats && (
        <div className="kpi-strip">
          <div className="kpi-item">
            <div className="stat-label">Procedimientos</div>
            <div className="stat-value mono">{stats.total_completed}</div>
          </div>
          <div className="kpi-item">
            <div className="stat-label">Victorias AOD</div>
            <div className="stat-value mono" style={{ color: "var(--emerald)" }}>
              {stats.wins}
            </div>
          </div>
          <div className="kpi-item">
            <div className="stat-label">Derrotas</div>
            <div className="stat-value mono" style={{ color: "var(--crimson)" }}>
              {stats.losses}
            </div>
          </div>
          <div className="kpi-item">
            <div className="stat-label">Dinero sucio</div>
            <div className="stat-value mono" style={{ color: "var(--amber)", fontSize: 22 }}>
              {formatCurrency(stats.total_dirty_money)}
            </div>
          </div>
        </div>
      )}

      <div className="section-block">
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 14,
            flexWrap: "wrap",
            marginBottom: 18,
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700, letterSpacing: "-0.02em" }}>
              Historial de Bitácoras
            </h2>
            <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--text-muted)" }}>
              Registro de procedimientos completados de Angels of Death MC.
            </p>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <div style={{ position: "relative", minWidth: 240 }}>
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
                placeholder="Buscar por delito, CP o apodo..."
              />
            </div>
            <button
              type="button"
              className="btn btn-primary"
              onClick={onOpenRetroactiveModal}
            >
              <Plus size={15} />
              Agregar acto delictual
            </button>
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
          <p style={{ padding: "28px 0", textAlign: "center", color: "var(--text-muted)", fontSize: 13.5 }}>
            No hay bitácoras finalizadas que coincidan con el filtro.
          </p>
        ) : (
          <div style={{ borderTop: "1px solid var(--border-subtle)" }}>
            {filtered.map((act) => {
              const isOpen = expandedId === act.id;
              return (
                <div key={act.id} className="list-row">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isOpen ? null : act.id)}
                    style={{
                      width: "100%",
                      background: "transparent",
                      border: "none",
                      color: "inherit",
                      padding: "16px 6px",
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
                        <CheckCircle2 size={17} color="var(--emerald)" />
                      ) : (
                        <XCircle size={17} color="var(--crimson)" />
                      )}
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 14.5 }}>
                          {act.crime_type}{" "}
                          <span className="mono" style={{ fontSize: 12, color: "var(--text-muted)" }}>
                            · CP {act.postal_code}
                          </span>
                        </div>
                        <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
                          {formatDateTime(act.started_at)} · {act.participant_nicknames.join(", ")} ·{" "}
                          {formatDurationLabel(act.duration_seconds)}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                      <span className="mono" style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>
                        {formatCurrency(act.dirty_money_total)}
                      </span>
                      <span className={`badge ${act.discord_published ? "badge-emerald" : "badge-amber"}`}>
                        {act.discord_published ? "Discord" : "Pendiente"}
                      </span>
                      {isOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                    </div>
                  </button>

                  {isOpen && (
                    <div
                      style={{
                        padding: "0 6px 18px",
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
                          {copiedId === act.id ? <Check size={13} /> : <Copy size={13} />}
                          {copiedId === act.id ? "Copiado" : "Copiar"}
                        </button>
                        <button
                          type="button"
                          className="btn btn-discord btn-sm"
                          disabled={busyId === act.id}
                          onClick={() => handlePublish(act)}
                        >
                          <Send size={13} />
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
                            <Trash2 size={13} />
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
