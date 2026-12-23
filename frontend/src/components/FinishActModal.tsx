import { useRef, useState, type FormEvent } from "react";
import {
  CheckCircle2,
  DollarSign,
  ImagePlus,
  Send,
  Shield,
  Trash2,
  X,
  XCircle,
} from "lucide-react";

import type {
  BitacoraStyle,
  CriminalAct,
  DiscordChannelConfig,
  FinishActPayload,
  OutcomeReason,
} from "../types";
import { formatCurrency } from "../utils/formatters";

const OUTCOME_REASONS: { value: OutcomeReason; label: string; hint: string }[] = [
  {
    value: "GANARON_RINA",
    label: "Ganaron la riña",
    hint: "Se impusieron en el enfrentamiento contra las fuerzas policiales.",
  },
  {
    value: "ESCAPARON_PERSECUCION",
    label: "Escaparon de la persecución",
    hint: "Lograron evadir exitosamente a los oficiales y resguardar el botín.",
  },
  {
    value: "RESULTARON_ABATIDOS",
    label: "Resultaron abatidos",
    hint: "Los integrantes fueron abatidos durante el procedimiento.",
  },
  {
    value: "SIN_PRESENCIA_POLICIAL",
    label: "Sin presencia policial",
    hint: "No acudieron fuerzas policiales ante los llamados realizados.",
  },
  {
    value: "OTRO",
    label: "Otro motivo",
    hint: "Especificar detalle en las observaciones formales.",
  },
];

interface FinishActModalProps {
  act: CriminalAct;
  channels: DiscordChannelConfig[];
  onClose: () => void;
  onConfirm: (payload: FinishActPayload, files: File[]) => Promise<void>;
}

export function FinishActModal({
  act,
  channels,
  onClose,
  onConfirm,
}: FinishActModalProps) {
  const defaultChannel = channels.find((c) => c.is_default) || channels[0] || null;

  const [isSuccessful, setIsSuccessful] = useState(true);
  const [outcomeReason, setOutcomeReason] = useState<OutcomeReason>("GANARON_RINA");
  const [policeDipCount, setPoliceDipCount] = useState(0);
  const [policePnCount, setPolicePnCount] = useState(0);
  const [dealerUnitPayout, setDealerUnitPayout] = useState(0);
  const [dealerQuantity, setDealerQuantity] = useState(1);
  const [outcomeNotes, setOutcomeNotes] = useState("");
  const [bitacoraStyle, setBitacoraStyle] = useState<BitacoraStyle>("OFFICIAL");
  const [publishToDiscord, setPublishToDiscord] = useState(Boolean(defaultChannel));
  const [selectedChannelId, setSelectedChannelId] = useState<number | "">(
    defaultChannel ? defaultChannel.id : "",
  );
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);

  const computedTotal = Math.max(0, dealerUnitPayout) * Math.max(0, dealerQuantity);

  const handleSuccessToggle = (win: boolean) => {
    setIsSuccessful(win);
    if (win && outcomeReason === "RESULTARON_ABATIDOS") {
      setOutcomeReason("GANARON_RINA");
    } else if (!win && outcomeReason !== "RESULTARON_ABATIDOS" && outcomeReason !== "OTRO") {
      setOutcomeReason("RESULTARON_ABATIDOS");
    }
  };

  const handleFileChange = (fileList: FileList | null) => {
    if (!fileList) return;
    const incoming = Array.from(fileList);
    setSelectedFiles((prev) => [...prev, ...incoming].slice(0, 10));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    submittingRef.current = true;
    setError(null);
    setSubmitting(true);
    try {
      await onConfirm(
        {
          is_successful: isSuccessful,
          outcome_reason: outcomeReason,
          outcome_notes: outcomeNotes.trim(),
          police_dip_count: Math.max(0, policeDipCount),
          police_pn_count: Math.max(0, policePnCount),
          dealer_unit_payout: Math.max(0, dealerUnitPayout),
          dealer_quantity: Math.max(0, dealerQuantity),
          dirty_money_total: computedTotal,
          bitacora_style: bitacoraStyle,
          publish_to_discord: publishToDiscord,
          discord_channel_config_id:
            selectedChannelId === "" ? null : Number(selectedChannelId),
        },
        selectedFiles,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo finalizar el procedimiento.");
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="finish-modal-title">
      <div className="modal-panel">
        <div className="card-header">
          <div>
            <h2 id="finish-modal-title" className="card-title">
              Cerrar Procedimiento — {act.crime_type}
            </h2>
            <p className="card-subtitle">
              Registre el resultado, el motivo y el pago en dinero sucio entregado por el dealer.
            </p>
          </div>
          <button type="button" className="btn btn-ghost" onClick={onClose} aria-label="Cerrar modal">
            <X size={18} />
          </button>
        </div>

        {error && (
          <div className="alert-banner alert-error" style={{ marginBottom: 16 }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {/* Outcome toggle */}
          <div className="field">
            <label>Resultado del delito</label>
            <div className="grid-2">
              <button
                type="button"
                className={`choice-card ${isSuccessful ? "selected-win" : ""}`}
                onClick={() => handleSuccessToggle(true)}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700 }}>
                  <CheckCircle2 size={18} />
                  Delito Exitoso (Victoria AOD)
                </div>
                <div style={{ fontSize: 12, marginTop: 4, opacity: 0.85 }}>
                  El procedimiento se completó favorablemente.
                </div>
              </button>

              <button
                type="button"
                className={`choice-card ${!isSuccessful ? "selected-loss" : ""}`}
                onClick={() => handleSuccessToggle(false)}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700 }}>
                  <XCircle size={18} />
                  Delito Fallido (Derrota AOD)
                </div>
                <div style={{ fontSize: 12, marginTop: 4, opacity: 0.85 }}>
                  El procedimiento no pudo concretarse.
                </div>
              </button>
            </div>
          </div>

          {/* Outcome reason */}
          <div className="field">
            <label>Motivo de éxito o fracaso</label>
            <div className="grid-2">
              {OUTCOME_REASONS.map((item) => (
                <button
                  type="button"
                  key={item.value}
                  className={`choice-card ${
                    outcomeReason === item.value ? "selected-neutral" : ""
                  }`}
                  onClick={() => setOutcomeReason(item.value)}
                >
                  <div style={{ fontWeight: 700, fontSize: 13 }}>{item.label}</div>
                  <div style={{ fontSize: 11, marginTop: 3, opacity: 0.8 }}>{item.hint}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Police presence */}
          <div className="grid-2">
            <div className="field">
              <label htmlFor="police-dip">
                <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                  <Shield size={12} /> Oficiales D.I.P. enfrentados
                </span>
              </label>
              <input
                id="police-dip"
                type="number"
                min={0}
                className="input mono"
                value={policeDipCount}
                onChange={(e) => setPoliceDipCount(Math.max(0, Number(e.target.value) || 0))}
              />
            </div>
            <div className="field">
              <label htmlFor="police-pn">
                <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                  <Shield size={12} /> Oficiales P.N. enfrentados
                </span>
              </label>
              <input
                id="police-pn"
                type="number"
                min={0}
                className="input mono"
                value={policePnCount}
                onChange={(e) => setPolicePnCount(Math.max(0, Number(e.target.value) || 0))}
              />
            </div>
          </div>

          {/* Dealer dirty money */}
          <div
            style={{
              background: "var(--bg-input)",
              border: "1px solid var(--border-subtle)",
              borderRadius: "var(--radius-md)",
              padding: 16,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 12,
                gap: 10,
                flexWrap: "wrap",
              }}
            >
              <span style={{ fontWeight: 700, fontSize: 14, display: "flex", alignItems: "center", gap: 7 }}>
                <DollarSign size={16} color="var(--emerald)" />
                Pago del Dealer (Dinero sucio)
              </span>
              <span className="badge badge-emerald mono">
                Total: {formatCurrency(computedTotal)}
              </span>
            </div>

            <div className="grid-2">
              <div className="field">
                <label htmlFor="dealer-unit-payout">
                  ¿Cuánto entrega el dealer en dinero sucio?
                </label>
                <input
                  id="dealer-unit-payout"
                  type="number"
                  min={0}
                  step={1000}
                  className="input mono"
                  value={dealerUnitPayout}
                  onChange={(e) => setDealerUnitPayout(Math.max(0, Number(e.target.value) || 0))}
                  placeholder="Ej. 1994934"
                />
              </div>
              <div className="field">
                <label htmlFor="dealer-quantity">Cantidad correspondiente</label>
                <input
                  id="dealer-quantity"
                  type="number"
                  min={0}
                  className="input mono"
                  value={dealerQuantity}
                  onChange={(e) => setDealerQuantity(Math.max(0, Number(e.target.value) || 0))}
                  placeholder="Ej. 1"
                />
              </div>
            </div>
          </div>

          {/* Evidence images */}
          <div className="field">
            <label htmlFor="evidence-files">
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <ImagePlus size={13} /> Imágenes de evidencia (opcional, se adjuntan a Discord)
              </span>
            </label>
            <input
              id="evidence-files"
              type="file"
              accept="image/*"
              multiple
              className="input"
              onChange={(e) => handleFileChange(e.target.files)}
            />
            {selectedFiles.length > 0 && (
              <div className="chip-row" style={{ marginTop: 8 }}>
                {selectedFiles.map((file, idx) => (
                  <span key={`${file.name}-${idx}`} className="chip">
                    {file.name}
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedFiles((prev) => prev.filter((_, i) => i !== idx))
                      }
                      style={{
                        background: "none",
                        border: "none",
                        color: "#f87171",
                        cursor: "pointer",
                        padding: 0,
                        display: "inline-flex",
                      }}
                    >
                      <Trash2 size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Style & Notes */}
          <div className="grid-2">
            <div className="field">
              <label htmlFor="bitacora-style">Formato de bitácora formal</label>
              <select
                id="bitacora-style"
                className="select"
                value={bitacoraStyle}
                onChange={(e) => setBitacoraStyle(e.target.value as BitacoraStyle)}
              >
                <option value="OFFICIAL">Bitácora Oficial Formal (AOD)</option>
                <option value="BANNER">Formato Banner ASCII AOD Formal</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="discord-channel-select">Canal destino de Discord</label>
              <select
                id="discord-channel-select"
                className="select"
                value={selectedChannelId}
                onChange={(e) =>
                  setSelectedChannelId(e.target.value ? Number(e.target.value) : "")
                }
                disabled={channels.length === 0}
              >
                {channels.length === 0 ? (
                  <option value="">Sin canales configurados (solo guardar local)</option>
                ) : (
                  channels.map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      {ch.name} ({ch.delivery_mode})
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div className="field">
            <label htmlFor="outcome-notes">Observaciones formales adicionales (opcional)</label>
            <textarea
              id="outcome-notes"
              className="textarea"
              value={outcomeNotes}
              onChange={(e) => setOutcomeNotes(e.target.value)}
              placeholder="Ej. Se coordina extracción sin novedades adicionales; espera de EMS completada."
            />
          </div>

          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              fontSize: 13,
              cursor: "pointer",
              color: "var(--text-primary)",
            }}
          >
            <input
              type="checkbox"
              checked={publishToDiscord}
              onChange={(e) => setPublishToDiscord(e.target.checked)}
            />
            Publicar bitácora automáticamente en Discord al confirmar
          </label>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 6 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              <Send size={15} />
              {submitting ? "Guardando y procesando..." : "Confirmar y generar bitácora"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
