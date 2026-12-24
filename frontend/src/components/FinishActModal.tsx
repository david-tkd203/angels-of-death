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

import { resolveInternalAodChannel } from "../data/robberyRules";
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

const OUTCOME_REASONS: { value: OutcomeReason; label: string }[] = [
  { value: "GANARON_RINA", label: "Ganaron la riña" },
  { value: "ESCAPARON_PERSECUCION", label: "Escaparon de la persecución" },
  { value: "RESULTARON_ABATIDOS", label: "Resultaron abatidos" },
  { value: "SIN_PRESENCIA_POLICIAL", label: "Sin presencia policial" },
  { value: "OTRO", label: "Otro motivo" },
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
  const [dirtyMoney, setDirtyMoney] = useState(0);
  const [outcomeNotes, setOutcomeNotes] = useState("");
  const [bitacoraStyle, setBitacoraStyle] = useState<BitacoraStyle>("OFFICIAL");
  const [publishToDiscord, setPublishToDiscord] = useState(true);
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
    if (selectedChannelId === "" && defaultChannel) {
      setSelectedChannelId(defaultChannel.id);
    }
  }, [defaultChannel, selectedChannelId]);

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

  const computedTotal = Math.max(0, dirtyMoney);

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

    const evidences: EvidenceUploadEntry[] = [];
    if (isSuccessful && lootPhoto) {
      evidences.push({ file: lootPhoto, caption: "Botín obtenido" });
    }
    if (isSuccessful && teamPhoto) {
      evidences.push({ file: teamPhoto, caption: "Equipo participante" });
    }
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
          dealer_unit_payout: computedTotal,
          dealer_quantity: 1,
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
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="finish-modal-title"
    >
      <form onSubmit={handleSubmit} className="modal-panel modal-panel-wide">
        {/* Sticky Header */}
        <div className="modal-head">
          <div>
            <div className="section-eyebrow">Cierre de operación · CP {act.postal_code}</div>
            <h2 id="finish-modal-title" className="card-title">
              Cerrar Procedimiento — {act.crime_type}
            </h2>
          </div>
          <button type="button" className="btn btn-ghost" onClick={onClose} aria-label="Cerrar modal">
            <X size={18} />
          </button>
        </div>

        {/* Wide 2-Column Body */}
        <div className="modal-body">
          {error && (
            <div className="alert-banner alert-error" style={{ marginBottom: 16 }}>
              {error}
            </div>
          )}

          <div className="modal-columns">
            {/* LEFT: Outcome, Police, Dealer */}
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div className="field">
                <label>Resultado del delito</label>
                <div className="segmented">
                  <button
                    type="button"
                    className={`seg-btn ${isSuccessful ? "active-win" : ""}`}
                    onClick={() => handleSuccessToggle(true)}
                    style={{ flexDirection: "row", gap: 7, padding: "11px 12px" }}
                  >
                    <CheckCircle2 size={15} />
                    <span>Delito Exitoso (Victoria AOD)</span>
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${!isSuccessful ? "active-loss" : ""}`}
                    onClick={() => handleSuccessToggle(false)}
                    style={{ flexDirection: "row", gap: 7, padding: "11px 12px" }}
                  >
                    <XCircle size={15} />
                    <span>Delito Fallido (Derrota AOD)</span>
                  </button>
                </div>
              </div>

              <div className="field">
                <label htmlFor="finish-outcome-reason">Motivo de éxito o fracaso</label>
                <select
                  id="finish-outcome-reason"
                  className="select"
                  value={outcomeReason}
                  onChange={(e) => setOutcomeReason(e.target.value as OutcomeReason)}
                >
                  {OUTCOME_REASONS.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid-2" style={{ gap: 12 }}>
                <div className="field">
                  <label htmlFor="police-dip">
                    <Shield size={11} /> Oficiales D.I.P. enfrentados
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
                    <Shield size={11} /> Oficiales P.N. enfrentados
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

              <div style={{ borderTop: "1px solid var(--border-subtle)", paddingTop: 14 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                  <span style={{ fontSize: 11.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text-secondary)", display: "inline-flex", alignItems: "center", gap: 5 }}>
                    <DollarSign size={13} color="var(--amber)" />
                    Dinero sucio obtenido
                  </span>
                  <span className="badge badge-emerald">
                    {formatCurrency(computedTotal)}
                  </span>
                </div>

                <div className="field">
                  <label htmlFor="dealer-unit-payout">
                    Monto total en dinero sucio
                  </label>
                  <input
                    id="dealer-unit-payout"
                    type="number"
                    min={0}
                    step={1}
                    className="input mono"
                    value={dirtyMoney}
                    onChange={(e) => setDirtyMoney(Math.max(0, Number(e.target.value) || 0))}
                    placeholder="Ej. 2990900"
                  />
                </div>
              </div>
            </div>

            {/* RIGHT: Already-Loaded Photos + Optional Extra Photos, Bitacora Format, Notes */}
            <div className="modal-col-divider" style={{ display: "flex", flexDirection: "column", gap: 15 }}>
              {act.evidence_images.length > 0 && (
                <div className="field">
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                    <label style={{ margin: 0 }}>
                      <Camera size={11} color="var(--emerald)" /> Fotografías ya cargadas ({act.evidence_images.length})
                    </label>
                    <span className="badge badge-emerald">Listas para Discord</span>
                  </div>
                  <div className="evidence-grid">
                    {act.evidence_images.map((ev) => (
                      <a
                        key={ev.id}
                        href={ev.image_url}
                        target="_blank"
                        rel="noreferrer"
                        className="evidence-thumb"
                        title={ev.caption || "Ver imagen completa"}
                      >
                        <img src={ev.image_url} alt={ev.caption || "Evidencia cargada"} />
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {isSuccessful ? (
                <>
                  <div className="grid-2" style={{ gap: 10 }}>
                    <div className="field">
                      <label htmlFor="photo-loot">
                        <Camera size={11} color="var(--emerald)" /> Foto botín (opcional)
                      </label>
                      <input
                        id="photo-loot"
                        type="file"
                        accept="image/*"
                        className="input"
                        style={{ fontSize: 12, padding: "7px 8px" }}
                        onChange={(e) => setLootPhoto(e.target.files?.[0] || null)}
                      />
                      {lootPhoto && (
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                          <span style={{ fontSize: 11.5, color: "var(--emerald)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            ✓ {lootPhoto.name}
                          </span>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ color: "#f87171", padding: "2px 5px" }}
                            onClick={() => setLootPhoto(null)}
                            aria-label="Quitar foto del botín"
                          >
                            <Trash2 size={11} />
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
                        <Users size={11} color="var(--emerald)" /> Foto equipo (opcional)
                      </label>
                      <input
                        id="photo-team"
                        type="file"
                        accept="image/*"
                        className="input"
                        style={{ fontSize: 12, padding: "7px 8px" }}
                        onChange={(e) => setTeamPhoto(e.target.files?.[0] || null)}
                      />
                      {teamPhoto && (
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                          <span style={{ fontSize: 11.5, color: "var(--emerald)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            ✓ {teamPhoto.name}
                          </span>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ color: "#f87171", padding: "2px 5px" }}
                            onClick={() => setTeamPhoto(null)}
                            aria-label="Quitar foto del equipo"
                          >
                            <Trash2 size={11} />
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
                      <ImagePlus size={11} /> Imágenes adicionales (opcional)
                    </label>
                    <input
                      id="extra-evidence-files"
                      type="file"
                      accept="image/*"
                      multiple
                      className="input"
                      style={{ fontSize: 12, padding: "7px 8px" }}
                      onChange={(e) => handleExtraFiles(e.target.files)}
                    />
                  </div>
                </>
              ) : (
                <div className="field">
                  <label htmlFor="extra-evidence-files">
                    <ImagePlus size={11} /> Imágenes de evidencia (opcional)
                  </label>
                  <input
                    id="extra-evidence-files"
                    type="file"
                    accept="image/*"
                    multiple
                    className="input"
                    style={{ fontSize: 12, padding: "7px 8px" }}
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
                        style={{ background: "none", border: "none", color: "#f87171", cursor: "pointer", padding: 0, display: "inline-flex" }}
                      >
                        <Trash2 size={11} />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <div className="grid-2" style={{ gap: 10 }}>
                <div className="field">
                  <label htmlFor="bitacora-style">Formato de bitácora</label>
                  <select
                    id="bitacora-style"
                    className="select"
                    value={bitacoraStyle}
                    onChange={(e) => setBitacoraStyle(e.target.value as BitacoraStyle)}
                  >
                    <option value="OFFICIAL">Bitácora Oficial (AOD)</option>
                    <option value="BANNER">Banner ASCII AOD</option>
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="discord-channel-select">Canal Discord</label>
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
                      <option value="">Canal por defecto (1509715831066722544)</option>
                    ) : (
                      channels.map((ch) => (
                        <option key={ch.id} value={ch.id}>
                          {ch.name} {ch.channel_id ? `(${ch.channel_id})` : `(${ch.delivery_mode})`}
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
                  rows={2}
                  style={{ minHeight: 62 }}
                  value={outcomeNotes}
                  onChange={(e) => setOutcomeNotes(e.target.value)}
                  placeholder="Ej. Se coordina extracción sin novedades adicionales."
                />
              </div>
            </div>
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="modal-foot">
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, color: "var(--text-primary)", cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={publishToDiscord}
              onChange={(e) => setPublishToDiscord(e.target.checked)}
            />
            <span>
              Publicar bitácora automáticamente en Discord{" "}
              <span className="mono" style={{ fontSize: 11, color: "var(--amber)" }}>
                ({defaultChannel?.channel_id || "1509715831066722544"}
                {(() => {
                  const internal = resolveInternalAodChannel(act.crime_type);
                  return internal ? ` + AOD ${internal.label}` : "";
                })()})
              </span>
            </span>
          </label>

          <div style={{ display: "flex", gap: 10 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              <Send size={14} />
              {submitting ? "Guardando y procesando..." : "Confirmar y generar bitácora"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
