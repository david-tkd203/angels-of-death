import { useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  PlusCircle,
  Send,
} from "lucide-react";

import { resolveInternalAodChannel } from "../data/robberyRules";
import type { BitacoraStyle, CriminalAct, DiscordChannelConfig } from "../types";
import { formatCurrency, formatDurationLabel } from "../utils/formatters";

interface BitacoraPreviewProps {
  act: CriminalAct;
  channels: DiscordChannelConfig[];
  onPublishDiscord: (
    actId: number,
    options: {
      discord_channel_config_id?: number | null;
      bitacora_style?: BitacoraStyle;
      force_resend?: boolean;
      target?: "both" | "nacion_rp" | "aod_internal";
    },
  ) => Promise<void>;
  onStartNew: () => void;
}

export function BitacoraPreview({
  act,
  channels,
  onPublishDiscord,
  onStartNew,
}: BitacoraPreviewProps) {
  const defaultChannel = channels.find((c) => c.is_default) || channels[0] || null;
  const [selectedChannelId, setSelectedChannelId] = useState<number | "">(
    act.discord_channel_config || (defaultChannel ? defaultChannel.id : ""),
  );
  const [style, setStyle] = useState<BitacoraStyle>(act.bitacora_style);
  const [copied, setCopied] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const publishingRef = useRef(false);
  const [publishError, setPublishError] = useState<string | null>(null);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(act.bitacora_text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Clipboard may be unavailable in tests
    }
  };

  const internalCh = resolveInternalAodChannel(act.crime_type);

  const handlePublish = async (target: "nacion_rp" | "aod_internal") => {
    if (publishingRef.current) return;
    const alreadySent =
      target === "aod_internal" ? Boolean(act.aod_internal_published) : act.discord_published;
    if (
      alreadySent &&
      !window.confirm(
        target === "aod_internal"
          ? `Esta bitácora ya fue enviada a AOD Interno (${internalCh?.label || act.crime_type}). ¿Desea reenviarla?`
          : "Esta bitácora ya fue publicada en La Nación RP OD. ¿Desea reenviarla nuevamente?",
      )
    ) {
      return;
    }
    publishingRef.current = true;
    setPublishError(null);
    setPublishing(true);
    try {
      await onPublishDiscord(act.id, {
        discord_channel_config_id:
          target === "aod_internal"
            ? null
            : selectedChannelId === ""
              ? null
              : Number(selectedChannelId),
        bitacora_style: style,
        force_resend: alreadySent,
        target,
      });
    } catch (err) {
      setPublishError(
        err instanceof Error ? err.message : "Error al publicar en Discord.",
      );
    } finally {
      publishingRef.current = false;
      setPublishing(false);
    }
  };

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
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8, flexWrap: "wrap" }}>
            <span className={`badge ${act.is_successful ? "badge-emerald" : "badge-crimson"}`}>
              {act.is_successful ? "PROCEDIMIENTO EXITOSO" : "PROCEDIMIENTO FALLIDO"}
            </span>
            <span className="mono" style={{ fontSize: 12, color: "var(--text-muted)" }}>
              {formatDurationLabel(act.duration_seconds)} · {formatCurrency(act.dirty_money_total)}
            </span>
          </div>
          <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em" }}>
            Bitácora Formal — {act.crime_type}
          </h2>
        </div>

        <button type="button" className="btn btn-primary" onClick={onStartNew}>
          <PlusCircle size={15} />
          Nuevo acto delictual
        </button>
      </div>

      <div className="section-block">

        {act.discord_published && (
          <div className="alert-banner alert-success" style={{ marginBottom: 14 }}>
            <span style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <CheckCircle2 size={16} />
              Bitácora publicada en Discord
              {act.discord_message_id ? ` (ID: ${act.discord_message_id})` : ""}
              {act.aod_internal_published
                ? ` · También enviada a AOD Interno (canal ${act.aod_internal_channel_id})`
                : ""}
              .
            </span>
          </div>
        )}

        {act.aod_internal_last_error && !act.aod_internal_published && (
          <div className="alert-banner alert-error" style={{ marginBottom: 14 }}>
            <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <AlertTriangle size={16} />
              Aviso canal interno AOD ({act.aod_internal_channel_id}): {act.aod_internal_last_error}
            </span>
          </div>
        )}

        {(publishError || act.discord_last_error) && (
          <div className="alert-banner alert-error" style={{ marginBottom: 14 }}>
            <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <AlertTriangle size={16} />
              {publishError || act.discord_last_error}
            </span>
          </div>
        )}

        <div className="code-box" style={{ marginBottom: 16 }}>
          {act.bitacora_text}
        </div>

        {act.evidence_images.length > 0 && (
          <div style={{ marginBottom: 16 }}>
            <div
              style={{
                fontSize: 12,
                textTransform: "uppercase",
                letterSpacing: "0.05em",
                color: "var(--text-secondary)",
                fontWeight: 600,
                marginBottom: 8,
              }}
            >
              Evidencias adjuntas ({act.evidence_images.length})
            </div>
            <div className="evidence-grid">
              {act.evidence_images.map((ev) => (
                <a
                  key={ev.id}
                  href={ev.image_url}
                  target="_blank"
                  rel="noreferrer"
                  style={{ textDecoration: "none", color: "inherit" }}
                >
                  <div className="evidence-thumb">
                    <img src={ev.image_url} alt={ev.caption || "Evidencia AOD"} />
                  </div>
                  {ev.caption && (
                    <div
                      style={{
                        fontSize: 11,
                        color: "var(--text-muted)",
                        marginTop: 4,
                        textAlign: "center",
                      }}
                    >
                      {ev.caption}
                    </div>
                  )}
                </a>
              ))}
            </div>
          </div>
        )}

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            flexWrap: "wrap",
            paddingTop: 12,
            borderTop: "1px solid var(--border-subtle)",
          }}
        >
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <select
              className="select"
              style={{ width: "auto" }}
              value={style}
              onChange={(e) => setStyle(e.target.value as BitacoraStyle)}
              aria-label="Formato de bitácora"
            >
              <option value="OFFICIAL">Bitácora Oficial Formal</option>
              <option value="BANNER">Banner ASCII AOD Formal</option>
            </select>

            <select
              className="select"
              style={{ width: "auto" }}
              value={selectedChannelId}
              onChange={(e) =>
                setSelectedChannelId(e.target.value ? Number(e.target.value) : "")
              }
              aria-label="Canal de Discord"
            >
              {channels.length === 0 ? (
                <option value="">Webhook por defecto (.env)</option>
              ) : (
                channels.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    {ch.name} ({ch.delivery_mode})
                  </option>
                ))
              )}
            </select>
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="btn btn-secondary" onClick={handleCopy}>
              {copied ? <Check size={15} /> : <Copy size={15} />}
              {copied ? "Copiado al portapapeles" : "Copiar bitácora"}
            </button>
            <button
              type="button"
              className="btn btn-discord"
              onClick={() => handlePublish("nacion_rp")}
              disabled={publishing}
            >
              <Send size={15} />
              {publishing
                ? "Enviando..."
                : act.discord_published
                  ? "Reenviar a Nación RP"
                  : "Enviar a Nación RP"}
            </button>
            {internalCh && (
              <button
                type="button"
                className="btn btn-amber"
                onClick={() => handlePublish("aod_internal")}
                disabled={publishing}
                title={`Enviar al canal interno AOD #${internalCh.label} (${internalCh.channelId})`}
              >
                <Send size={15} />
                {publishing
                  ? "Enviando..."
                  : act.aod_internal_published
                    ? `Reenviar a AOD (${internalCh.label})`
                    : `Enviar a AOD (${internalCh.label})`}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
