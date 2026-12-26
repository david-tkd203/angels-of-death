import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Edit3,
  Plus,
  RotateCw,
  Search,
  Send,
  Trash2,
  XCircle,
} from "lucide-react";

import { resolveInternalAodChannel } from "../data/robberyRules";
import type { CriminalAct, DiscordChannelConfig, OperationsStats } from "../types";
import { formatCurrency, formatDateTime, formatDurationLabel } from "../utils/formatters";

type ActDiscordTarget = "both" | "nacion_rp" | "aod_internal";

interface HistoryViewProps {
  acts: CriminalAct[];
  stats: OperationsStats | null;
  channels: DiscordChannelConfig[];
  isAdmin: boolean;
  externalNotice?: { type: "ok" | "err"; text: string } | null;
  highlightActId?: number | null;
  onPublishDiscord: (
    actId: number,
    channelId?: number | null,
    forceResend?: boolean,
    target?: ActDiscordTarget,
  ) => Promise<void>;
  onEditAct?: (act: CriminalAct) => void;
  onDeleteAct: (actId: number) => Promise<void>;
  onOpenRetroactiveModal: () => void;
}

export function HistoryView({
  acts,
  stats,
  channels,
  isAdmin,
  externalNotice = null,
  highlightActId = null,
  onPublishDiscord,
  onEditAct,
  onDeleteAct,
  onOpenRetroactiveModal,
}: HistoryViewProps) {
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState<number | null>(highlightActId);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const busyRef = useRef<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(
    null,
  );

  useEffect(() => {
    if (highlightActId) {
      setExpandedId(highlightActId);
    }
  }, [highlightActId]);

  const completedActs = acts.filter((a) => a.status === "COMPLETED");
  const filtered = completedActs.filter((act) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      (act.operation_code || "").toLowerCase().includes(q) ||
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

  const handlePublishTarget = async (act: CriminalAct, target: ActDiscordTarget) => {
    if (busyRef.current !== null) return;
    const internal = resolveInternalAodChannel(act.crime_type);
    const alreadySent =
      target === "aod_internal"
        ? Boolean(act.aod_internal_published)
        : target === "nacion_rp"
          ? act.discord_published
          : act.discord_published;

    if (
      alreadySent &&
      !window.confirm(
        target === "aod_internal"
          ? `Esta bitácora ya fue enviada al canal interno AOD (${internal?.label || act.crime_type}). ¿Desea reenviarla?`
          : "Esta bitácora ya fue publicada en La Nación RP OD. ¿Desea reenviarla nuevamente?",
      )
    ) {
      return;
    }

    const opKey = `${act.id}:${target}`;
    busyRef.current = opKey;
    setBusyKey(opKey);
    setFeedback(null);
    const defaultCh = channels.find((c) => c.is_default) || channels[0] || null;
    try {
      await onPublishDiscord(
        act.id,
        target === "aod_internal" ? null : defaultCh ? defaultCh.id : null,
        alreadySent,
        target,
      );
      setFeedback({
        type: "ok",
        text:
          target === "aod_internal"
            ? `Bitácora enviada correctamente a AOD Interno: ${internal?.label || act.crime_type} (${internal?.channelId || ""}).`
            : "Bitácora enviada correctamente al canal de La Nación RP OD.",
      });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "No se pudo publicar en Discord.",
      });
    } finally {
      busyRef.current = null;
      setBusyKey(null);
    }
  };

  const activeBanner = feedback || externalNotice;

  return (
    <div>
      {stats && (
        <div className="kpi-strip">
          <div className="kpi-item">
            <div className="stat-label">Procedimientos</div>
            <div className="stat-value">{stats.total_completed}</div>
          </div>
          <div className="kpi-item">
            <div className="stat-label">Victorias AOD</div>
            <div className="stat-value" style={{ color: "var(--emerald)" }}>
              {stats.wins}
            </div>
          </div>
          <div className="kpi-item">
            <div className="stat-label">Derrotas</div>
            <div className="stat-value" style={{ color: "var(--crimson)" }}>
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
            alignItems: "flex-end",
            justifyContent: "space-between",
            gap: 14,
            flexWrap: "wrap",
            marginBottom: 18,
          }}
        >
          <div>
            <div className="section-eyebrow">Archivo operativo · AOD MC</div>
            <h2 className="page-heading">Historial de Bitácoras</h2>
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
                placeholder="Buscar por código (AOD-001), delito, CP o apodo..."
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

        {activeBanner && (
          <div
            className={`alert-banner ${activeBanner.type === "ok" ? "alert-success" : "alert-error"}`}
            style={{ marginBottom: 14 }}
          >
            <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
              {activeBanner.type === "ok" ? (
                <CheckCircle2 size={15} />
              ) : (
                <AlertTriangle size={15} />
              )}
              {activeBanner.text}
            </span>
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
              const internalCh = resolveInternalAodChannel(act.crime_type);
              const busyNacion = busyKey === `${act.id}:nacion_rp`;
              const busyInternal = busyKey === `${act.id}:aod_internal`;
              const anyBusy = busyKey !== null;

              return (
                <div key={act.id} className="list-row">
                  <div
                    style={{
                      padding: "14px 6px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 12,
                      flexWrap: "wrap",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedId(isOpen ? null : act.id)}
                      style={{
                        flex: 1,
                        minWidth: 220,
                        background: "transparent",
                        border: "none",
                        color: "inherit",
                        padding: 0,
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: 12,
                        textAlign: "left",
                      }}
                    >
                      {act.is_successful ? (
                        <CheckCircle2 size={17} color="var(--emerald)" style={{ flexShrink: 0 }} />
                      ) : (
                        <XCircle size={17} color="var(--crimson)" style={{ flexShrink: 0 }} />
                      )}
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontWeight: 600, fontSize: 14.5 }}>
                          {act.operation_code && (
                            <span className="badge badge-neutral mono" style={{ fontSize: 11, color: "var(--amber)", borderColor: "rgba(212, 164, 78, 0.45)" }}>
                              {act.operation_code}
                            </span>
                          )}
                          <span>{act.crime_type}</span>
                          {act.postal_code && (
                            <span className="mono" style={{ fontSize: 12, color: "var(--text-muted)" }}>
                              · CP {act.postal_code}
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
                          {formatDateTime(act.started_at)} · {act.participant_nicknames.join(", ")} ·{" "}
                          {formatDurationLabel(act.duration_seconds)}
                        </div>
                      </div>
                    </button>

                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <span className="mono" style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", marginRight: 4 }}>
                        {formatCurrency(act.dirty_money_total)}
                      </span>

                      <span className={`badge ${act.discord_published ? "badge-emerald" : "badge-amber"}`}>
                        {act.discord_published ? "Nación RP ✓" : "Nación RP"}
                      </span>

                      {internalCh && (
                        <span
                          className={`badge ${act.aod_internal_published ? "badge-emerald" : "badge-neutral"}`}
                          title={`Canal interno AOD: ${internalCh.channelId}`}
                        >
                          {act.aod_internal_published ? `AOD ${internalCh.label} ✓` : `AOD ${internalCh.label}`}
                        </span>
                      )}

                      {/* Direct Send / Resend button to La Nación RP OD */}
                      <button
                        type="button"
                        className="btn btn-discord btn-sm"
                        disabled={anyBusy}
                        onClick={() => handlePublishTarget(act, "nacion_rp")}
                        title="Enviar o reenviar al canal de Bitácora en La Nación RP OD (1509715831066722544)"
                      >
                        {act.discord_published ? <RotateCw size={12} /> : <Send size={12} />}
                        {busyNacion
                          ? "Enviando..."
                          : act.discord_published
                            ? "Reenviar Nación RP"
                            : "A Nación RP"}
                      </button>

                      {/* Direct Send / Resend button to corresponding internal AOD crime channel */}
                      {internalCh && (
                        <button
                          type="button"
                          className="btn btn-amber btn-sm"
                          disabled={anyBusy}
                          onClick={() => handlePublishTarget(act, "aod_internal")}
                          title={`Enviar al canal interno AOD #${internalCh.label} (${internalCh.channelId})`}
                        >
                          {act.aod_internal_published ? <RotateCw size={12} /> : <Send size={12} />}
                          {busyInternal
                            ? "Enviando..."
                            : act.aod_internal_published
                              ? `Reenviar ${internalCh.label}`
                              : `A AOD: ${internalCh.label}`}
                        </button>
                      )}

                      {onEditAct && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => onEditAct(act)}
                          title="Editar datos, vehículo, integrantes, botín o fotos de este delito"
                        >
                          <Edit3 size={12} />
                          Editar
                        </button>
                      )}

                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setExpandedId(isOpen ? null : act.id)}
                        aria-label={isOpen ? "Contraer detalle" : "Ver detalle"}
                      >
                        {isOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                      </button>
                    </div>
                  </div>

                  {isOpen && (
                    <div
                      style={{
                        padding: "0 6px 18px",
                        display: "flex",
                        flexDirection: "column",
                        gap: 12,
                      }}
                    >
                      {act.discord_last_error && !act.discord_published && (
                        <div className="alert-banner alert-error">
                          <span>Error La Nación RP: {act.discord_last_error}</span>
                        </div>
                      )}
                      {act.aod_internal_last_error && !act.aod_internal_published && (
                        <div className="alert-banner alert-error">
                          <span>
                            Error AOD Interno ({act.aod_internal_channel_id}): {act.aod_internal_last_error}
                          </span>
                        </div>
                      )}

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
                          disabled={anyBusy}
                          onClick={() => handlePublishTarget(act, "nacion_rp")}
                        >
                          <Send size={13} />
                          {busyNacion
                            ? "Enviando..."
                            : act.discord_published
                              ? "Reenviar a Nación RP"
                              : "Enviar a Nación RP"}
                        </button>
                        {internalCh && (
                          <button
                            type="button"
                            className="btn btn-amber btn-sm"
                            disabled={anyBusy}
                            onClick={() => handlePublishTarget(act, "aod_internal")}
                          >
                            <Send size={13} />
                            {busyInternal
                              ? "Enviando..."
                              : act.aod_internal_published
                                ? `Reenviar a AOD (${internalCh.label})`
                                : `Enviar a AOD (${internalCh.label})`}
                          </button>
                        )}
                        {onEditAct && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => onEditAct(act)}
                          >
                            <Edit3 size={13} />
                            Editar delito
                          </button>
                        )}
                        {isAdmin && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ color: "#f87171" }}
                            onClick={() => {
                              if (
                                window.confirm(
                                  `¿Eliminar definitivamente el procedimiento ${act.operation_code || `#${act.id}`} (${act.crime_type})?`,
                                )
                              ) {
                                onDeleteAct(act.id);
                              }
                            }}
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
