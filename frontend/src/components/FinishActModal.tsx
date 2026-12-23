import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Camera,
  CheckCircle2,
  DollarSign,
  ImagePlus,
  Send,
  Shield,
  Trash2,
  Users,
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

export interface EvidenceUploadEntry {
  file: File;
  caption: string;
}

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
  onConfirm: (
    payload: FinishActPayload,
    evidences: EvidenceUploadEntry[],
  ) => Promise<void>;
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
  const [lootPhoto, setLootPhoto] = useState<File | null>(null);
  const [teamPhoto, setTeamPhoto] = useState<File | null>(null);
  const [extraFiles, setExtraFiles] = useState<File[]>([]);
  const [lootPreviewUrl, setLootPreviewUrl] = useState<string | null>(null);
  const [teamPreviewUrl, setTeamPreviewUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!lootPhoto || typeof URL.createObjectURL !== "function") {
      setLootPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(lootPhoto);
    setLootPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [lootPhoto]);

  useEffect(() => {
    if (!teamPhoto || typeof URL.createObjectURL !== "function") {
      setTeamPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(teamPhoto);
    setTeamPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [teamPhoto]);

  const computedTotal = Math.max(0, dealerUnitPayout) * Math.max(0, dealerQuantity);

  const handleSuccessToggle = (win: boolean) => {
    setIsSuccessful(win);
    setError(null);
    if (win && outcomeReason === "RESULTARON_ABATIDOS") {
      setOutcomeReason("GANARON_RINA");
    } else if (!win && outcomeReason !== "RESULTARON_ABATIDOS" && outcomeReason !== "OTRO") {
      setOutcomeReason("RESULTARON_ABATIDOS");
    }
  };

  const handleExtraFiles = (fileList: FileList | null) => {
    if (!fileList) return;
    const incoming = Array.from(fileList);
    setExtraFiles((prev) => [...prev, ...incoming].slice(0, 8));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    setError(null);

    if (isSuccessful) {
      if (!lootPhoto || !teamPhoto) {
        setError(
          "En caso de delito exitoso debe adjuntar las dos fotografías: la del botín obtenido y la del equipo participante.",
        );
        return;
      }
    }

    const evidences: EvidenceUploadEntry[] = [];
    if (lootPhoto) evidences.push({ file: lootPhoto, caption: "Botín obtenido" });
    if (teamPhoto) evidences.push({ file: teamPhoto, caption: "Equipo participante" });
    for (const file of extraFiles) {
      evidences.push({ file, caption: "Evidencia adicional" });
    }

    submittingRef.current = true;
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
        evidences,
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
              Registre el resultado, el motivo, el pago del dealer y las fotografías de respaldo.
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
                  <CheckCircle2 size={17} />
                  Delito Exitoso (Victoria AOD)
                </div>
                <div style={{ fontSize: 12, marginTop: 4, opacity: 0.85 }}>
                  Requiere foto del botín obtenido y foto del equipo.
                </div>
              </button>

              <button
                type="button"
                className={`choice-card ${!isSuccessful ? "selected-loss" : ""}`}
                onClick={() => handleSuccessToggle(false)}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700 }}>
                  <XCircle size={17} />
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
              padding: "14px 0",
              borderTop: "1px solid var(--border-subtle)",
              borderBottom: "1px solid var(--border-subtle)",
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
              <span style={{ fontWeight: 600, fontSize: 13.5, display: "flex", alignItems: "center", gap: 6 }}>
                <DollarSign size={15} color="var(--emerald)" />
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

          {/* Required 2 photos on success: Loot + Team */}
          {isSuccessful ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div className="grid-2">
                <div className="field">
                  <label htmlFor="photo-loot">
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                      <Camera size={12} color="var(--emerald)" /> 1. Foto del botín obtenido *
                    </span>
                  </label>
                  <input
                    id="photo-loot"
                    type="file"
                    accept="image/*"
                    className="input"
                    onChange={(e) => setLootPhoto(e.target.files?.[0] || null)}
                  />
                  {lootPhoto && (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 8,
                        marginTop: 4,
                      }}
                    >
                      <span style={{ fontSize: 12, color: "var(--emerald)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        ✓ {lootPhoto.name}
                      </span>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ color: "#f87171", padding: "3px 6px" }}
                        onClick={() => setLootPhoto(null)}
                        aria-label="Quitar foto del botín"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  )}
                  {lootPreviewUrl && (
                    <div className="evidence-thumb" style={{ marginTop: 4 }}>
                      <img src={lootPreviewUrl} alt="Vista previa del botín obtenido" />
                    </div>
                  )}
                </div>

                <div className="field">
                  <label htmlFor="photo-team">
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                      <Users size={12} color="var(--emerald)" /> 2. Foto del equipo participante *
                    </span>
                  </label>
                  <input
                    id="photo-team"
                    type="file"
                    accept="image/*"
                    className="input"
                    onChange={(e) => setTeamPhoto(e.target.files?.[0] || null)}
                  />
                  {teamPhoto && (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 8,
                        marginTop: 4,
                      }}
                    >
                      <span style={{ fontSize: 12, color: "var(--emerald)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        ✓ {teamPhoto.name}
                      </span>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ color: "#f87171", padding: "3px 6px" }}
                        onClick={() => setTeamPhoto(null)}
                        aria-label="Quitar foto del equipo"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  )}
                  {teamPreviewUrl && (
                    <div className="evidence-thumb" style={{ marginTop: 4 }}>
                      <img src={teamPreviewUrl} alt="Vista previa del equipo participante" />
                    </div>
                  )}
                </div>
              </div>

              <div className="field">
                <label htmlFor="extra-evidence-files">
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                    <ImagePlus size={12} /> Imágenes adicionales (opcional)
                  </span>
                </label>
                <input
                  id="extra-evidence-files"
                  type="file"
                  accept="image/*"
                  multiple
                  className="input"
                  onChange={(e) => handleExtraFiles(e.target.files)}
                />
              </div>
            </div>
          ) : (
            <div className="field">
              <label htmlFor="extra-evidence-files">
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <ImagePlus size={13} /> Imágenes de evidencia (opcional)
                </span>
              </label>
              <input
                id="extra-evidence-files"
                type="file"
                accept="image/*"
                multiple
                className="input"
                onChange={(e) => handleExtraFiles(e.target.files)}
              />
            </div>
          )}

          {extraFiles.length > 0 && (
            <div className="chip-row">
              {extraFiles.map((file, idx) => (
                <span key={`${file.name}-${idx}`} className="chip">
                  {file.name}
                  <button
                    type="button"
                    onClick={() =>
                      setExtraFiles((prev) => prev.filter((_, i) => i !== idx))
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

          {/* Style & Channel */}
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
