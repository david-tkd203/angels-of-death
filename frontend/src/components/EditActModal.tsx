import { useRef, useState, type FormEvent } from "react";
import {
  Camera,
  CheckCircle2,
  DollarSign,
  Minus,
  Plus,
  Save,
  Trash2,
  Users,
  X,
  XCircle,
} from "lucide-react";

import {
  CALIBER_TIERS,
  ESTABLISHED_ROBBERIES,
  OTHER_ILLEGAL_ROLES,
  findEstablishedRobbery,
  findOtherIllegalRole,
  type CaliberTier,
} from "../data/robberyRules";
import type {
  BitacoraStyle,
  CriminalAct,
  MemberSummary,
  OutcomeReason,
  UpdateActPayload,
} from "../types";
import { formatCurrency, isGangWarCrime } from "../utils/formatters";

const OUTCOME_REASONS: { value: OutcomeReason; label: string }[] = [
  { value: "GANARON_RINA", label: "Ganaron la riña" },
  { value: "ESCAPARON_PERSECUCION", label: "Escaparon de la persecución" },
  { value: "RESULTARON_ABATIDOS", label: "Resultaron abatidos" },
  { value: "SIN_PRESENCIA_POLICIAL", label: "Sin presencia policial" },
  { value: "OTRO", label: "Otro motivo" },
];

interface EditActModalProps {
  act: CriminalAct;
  members: MemberSummary[];
  onClose: () => void;
  onSave: (actId: number, payload: UpdateActPayload) => Promise<void>;
  onAddLoot: (actId: number, name: string, quantity: number) => Promise<void>;
  onUpdateLoot: (actId: number, itemId: number, quantity: number) => Promise<void>;
  onDeleteLoot: (actId: number, itemId: number) => Promise<void>;
  onUploadEvidence: (actId: number, files: File[], caption: string) => Promise<void>;
  onDeleteEvidence: (actId: number, imageId: number) => Promise<void>;
}

export function EditActModal({
  act,
  members,
  onClose,
  onSave,
  onAddLoot,
  onUpdateLoot,
  onDeleteLoot,
  onUploadEvidence,
  onDeleteEvidence,
}: EditActModalProps) {
  const [crimeType, setCrimeType] = useState(act.crime_type);
  const [customMode, setCustomMode] = useState(
    !findEstablishedRobbery(act.crime_type) && !findOtherIllegalRole(act.crime_type),
  );
  const [postalCode, setPostalCode] = useState(act.postal_code || "");
  const [weaponCaliber, setWeaponCaliber] = useState<CaliberTier>(
    CALIBER_TIERS.some((t) => t.value === act.weapon_caliber)
      ? (act.weapon_caliber as CaliberTier)
      : "Bajo",
  );
  const [clothingColor, setClothingColor] = useState(act.clothing_color || "Negro y rojo");
  const [rivalClothingColor, setRivalClothingColor] = useState(act.rival_clothing_color || "");
  const [vehicleModel, setVehicleModel] = useState(act.vehicle_model || "");
  const [vehicleColor, setVehicleColor] = useState(act.vehicle_color || "");
  const [participantCount, setParticipantCount] = useState(act.participant_count || 1);
  const [nicknames, setNicknames] = useState<string[]>(act.participant_nicknames || []);
  const [nicknameInput, setNicknameInput] = useState("");
  const [alert133Used, setAlert133Used] = useState(Boolean(act.alert_133_used));

  const [isSuccessful, setIsSuccessful] = useState(act.is_successful !== false);
  const [outcomeReason, setOutcomeReason] = useState<OutcomeReason>(
    (act.outcome_reason as OutcomeReason) || "GANARON_RINA",
  );
  const [policeDipCount, setPoliceDipCount] = useState(act.police_dip_count || 0);
  const [policePnCount, setPolicePnCount] = useState(act.police_pn_count || 0);
  const [dirtyMoney, setDirtyMoney] = useState(act.dirty_money_total || 0);
  const [durationMinutes, setDurationMinutes] = useState<string>(
    act.duration_seconds != null ? String(Math.round(act.duration_seconds / 60)) : "",
  );
  const [outcomeNotes, setOutcomeNotes] = useState(act.outcome_notes || "");
  const [bitacoraStyle, setBitacoraStyle] = useState<BitacoraStyle>(
    act.bitacora_style || "OFFICIAL",
  );

  const [lootName, setLootName] = useState("");
  const [lootQty, setLootQty] = useState(1);
  const [busySub, setBusySub] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);

  const isGangWar = isGangWarCrime(crimeType);
  const isKnownPreset =
    !customMode && Boolean(findEstablishedRobbery(crimeType) || findOtherIllegalRole(crimeType));

  const addNickname = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    if (nicknames.some((n) => n.toLowerCase() === clean.toLowerCase())) {
      setNicknameInput("");
      return;
    }
    const next = [...nicknames, clean];
    setNicknames(next);
    if (next.length > participantCount) setParticipantCount(next.length);
    setNicknameInput("");
  };

  const removeNickname = (nick: string) => {
    setNicknames((prev) => prev.filter((n) => n !== nick));
  };

  const availableSuggestions = members
    .filter((m) => !nicknames.some((n) => n.toLowerCase() === m.display_nickname.toLowerCase()))
    .filter((m) => {
      const q = nicknameInput.trim().toLowerCase();
      if (!q) return true;
      return (
        m.display_nickname.toLowerCase().includes(q) ||
        m.discord_username.toLowerCase().includes(q)
      );
    })
    .slice(0, 8);

  const handleAddLoot = async () => {
    const clean = lootName.trim();
    if (!clean || lootQty < 1 || busySub) return;
    setBusySub(true);
    try {
      await onAddLoot(act.id, clean, lootQty);
      setLootName("");
      setLootQty(1);
    } finally {
      setBusySub(false);
    }
  };

  const handleUploadPhotos = async (files: FileList | null) => {
    if (!files?.length || busySub) return;
    setBusySub(true);
    setError(null);
    try {
      await onUploadEvidence(act.id, Array.from(files).slice(0, 6), "Evidencia actualizada");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron subir las fotografías.");
    } finally {
      setBusySub(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    setError(null);

    const finalNicks =
      nicknameInput.trim() &&
      !nicknames.some((n) => n.toLowerCase() === nicknameInput.trim().toLowerCase())
        ? [...nicknames, nicknameInput.trim()]
        : nicknames;

    if (!crimeType.trim()) {
      setError("Indique el tipo de delito.");
      return;
    }
    if (finalNicks.length === 0) {
      setError("Debe mantener al menos un integrante participante.");
      return;
    }

    const parsedDuration =
      durationMinutes.trim() !== "" && !Number.isNaN(Number(durationMinutes))
        ? Math.max(0, Math.round(Number(durationMinutes) * 60))
        : undefined;

    submittingRef.current = true;
    setSubmitting(true);
    try {
      await onSave(act.id, {
        crime_type: crimeType.trim(),
        postal_code: postalCode.trim(),
        weapon_caliber: weaponCaliber,
        clothing_color: clothingColor.trim(),
        rival_clothing_color: isGangWar ? rivalClothingColor.trim() : "",
        vehicle_model: isGangWar ? "" : vehicleModel.trim(),
        vehicle_color: isGangWar ? "" : vehicleColor.trim(),
        participant_nicknames: finalNicks,
        participant_count: Math.max(participantCount, finalNicks.length),
        alert_133_used: alert133Used,
        is_successful: isSuccessful,
        outcome_reason: outcomeReason,
        outcome_notes: outcomeNotes.trim(),
        police_dip_count: Math.max(0, policeDipCount),
        police_pn_count: Math.max(0, policePnCount),
        dealer_unit_payout: Math.max(0, dirtyMoney),
        dealer_quantity: 1,
        dirty_money_total: Math.max(0, dirtyMoney),
        bitacora_style: bitacoraStyle,
        ...(parsedDuration !== undefined ? { duration_seconds: parsedDuration } : {}),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron guardar los cambios.");
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="edit-act-title">
      <form onSubmit={handleSubmit} className="modal-panel modal-panel-wide">
        <div className="modal-head">
          <div>
            <div className="section-eyebrow">
              Edición de procedimiento · {act.operation_code || `AOD-${String(act.id).padStart(3, "0")}`}
            </div>
            <h2 id="edit-act-title" className="card-title">
              Modificar Acto Delictual
            </h2>
          </div>
          <button type="button" className="btn btn-ghost" onClick={onClose} aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {error && (
            <div className="alert-banner alert-error" style={{ marginBottom: 14 }}>
              {error}
            </div>
          )}

          <div className="modal-cols">
            {/* LEFT COLUMN: Operation, vehicle, participants, loot */}
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div className="grid-2">
                <div className="field">
                  <label htmlFor="edit-crime-select">Tipo de delito</label>
                  <select
                    id="edit-crime-select"
                    className="select"
                    value={isKnownPreset ? crimeType : "__custom__"}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === "__custom__") {
                        setCustomMode(true);
                        setCrimeType("");
                      } else {
                        setCustomMode(false);
                        setCrimeType(val);
                      }
                    }}
                  >
                    <optgroup label="Robos Establecidos">
                      {ESTABLISHED_ROBBERIES.map((r) => (
                        <option key={r.name} value={r.name}>
                          {r.name}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Otros Delitos y Roles">
                      {OTHER_ILLEGAL_ROLES.map((r) => (
                        <option key={r.name} value={r.name}>
                          {r.name}
                        </option>
                      ))}
                    </optgroup>
                    <option value="__custom__">Otro (personalizado)...</option>
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="edit-cp">CP (Ubicación)</label>
                  <input
                    id="edit-cp"
                    className="input mono"
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    placeholder="Ej. 7050"
                  />
                </div>
              </div>

              {!isKnownPreset && (
                <div className="field">
                  <label htmlFor="edit-crime-custom">Nombre personalizado</label>
                  <input
                    id="edit-crime-custom"
                    className="input"
                    value={crimeType}
                    onChange={(e) => setCrimeType(e.target.value)}
                    required
                  />
                </div>
              )}

              <div className="grid-2">
                <div className="field">
                  <label htmlFor="edit-duration">Duración (minutos)</label>
                  <input
                    id="edit-duration"
                    type="number"
                    min={0}
                    className="input mono"
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>Calibre</label>
                  <div className="segmented">
                    {CALIBER_TIERS.map((tier) => (
                      <button
                        key={tier.value}
                        type="button"
                        className={weaponCaliber === tier.value ? "active" : ""}
                        onClick={() => setWeaponCaliber(tier.value)}
                      >
                        {tier.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {isGangWar ? (
                <div className="grid-2">
                  <div className="field">
                    <label htmlFor="edit-cloth">Color vestimenta propia</label>
                    <input
                      id="edit-cloth"
                      className="input"
                      value={clothingColor}
                      onChange={(e) => setClothingColor(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="edit-rival">Color banda rival</label>
                    <input
                      id="edit-rival"
                      className="input"
                      value={rivalClothingColor}
                      onChange={(e) => setRivalClothingColor(e.target.value)}
                    />
                  </div>
                </div>
              ) : (
                <div className="grid-3">
                  <div className="field">
                    <label htmlFor="edit-veh-model">Vehículo</label>
                    <input
                      id="edit-veh-model"
                      className="input"
                      value={vehicleModel}
                      onChange={(e) => setVehicleModel(e.target.value)}
                      placeholder="Ej. Kamacho"
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="edit-veh-color">Color vehículo</label>
                    <input
                      id="edit-veh-color"
                      className="input"
                      value={vehicleColor}
                      onChange={(e) => setVehicleColor(e.target.value)}
                      placeholder="Ej. Negro mate"
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="edit-cloth-std">Vestimenta</label>
                    <input
                      id="edit-cloth-std"
                      className="input"
                      value={clothingColor}
                      onChange={(e) => setClothingColor(e.target.value)}
                    />
                  </div>
                </div>
              )}

              {/* Participants */}
              <div className="field">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <label>
                    <Users size={12} style={{ verticalAlign: "-1px", marginRight: 4 }} />
                    Integrantes participantes
                  </label>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}>
                    <span style={{ color: "var(--text-muted)" }}>Total:</span>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      className="input mono"
                      style={{ width: 64, padding: "4px 8px" }}
                      value={participantCount}
                      onChange={(e) => setParticipantCount(Math.max(1, Number(e.target.value) || 1))}
                    />
                  </div>
                </div>

                <div style={{ display: "flex", gap: 6 }}>
                  <input
                    className="input"
                    value={nicknameInput}
                    onChange={(e) => setNicknameInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addNickname(nicknameInput);
                      }
                    }}
                    placeholder="Buscar integrante AOD o escribir apodo..."
                  />
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => addNickname(nicknameInput)}
                  >
                    <Plus size={13} />
                  </button>
                </div>

                <div className="chip-row" style={{ marginTop: 6 }}>
                  {nicknames.map((nick) => (
                    <span key={nick} className="chip active">
                      {nick}
                      <button
                        type="button"
                        onClick={() => removeNickname(nick)}
                        aria-label={`Quitar ${nick}`}
                        style={{
                          background: "none",
                          border: "none",
                          color: "inherit",
                          cursor: "pointer",
                          padding: 0,
                          display: "inline-flex",
                        }}
                      >
                        <X size={11} />
                      </button>
                    </span>
                  ))}
                </div>

                {availableSuggestions.length > 0 && (
                  <div className="chip-row" style={{ marginTop: 4 }}>
                    {availableSuggestions.map((m) => (
                      <button
                        key={m.discord_id}
                        type="button"
                        className="chip"
                        style={{ cursor: "pointer", fontSize: 11 }}
                        onClick={() => addNickname(m.display_nickname)}
                      >
                        + {m.display_nickname}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Inline Loot CRUD */}
              <div className="field">
                <label>Artículos del botín ({act.loot_items.length})</label>
                <div style={{ display: "flex", gap: 6 }}>
                  <input
                    className="input"
                    value={lootName}
                    onChange={(e) => setLootName(e.target.value)}
                    placeholder="Nuevo artículo (ej. Lingotes de oro)"
                  />
                  <input
                    type="number"
                    min={1}
                    className="input mono"
                    style={{ width: 72 }}
                    value={lootQty}
                    onChange={(e) => setLootQty(Math.max(1, Number(e.target.value) || 1))}
                  />
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={busySub || !lootName.trim()}
                    onClick={handleAddLoot}
                  >
                    <Plus size={13} />
                  </button>
                </div>
                {act.loot_items.length > 0 && (
                  <div style={{ borderTop: "1px solid var(--border-subtle)", marginTop: 6 }}>
                    {act.loot_items.map((item) => (
                      <div
                        key={item.id}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          padding: "6px 2px",
                          borderBottom: "1px solid var(--border-subtle)",
                          fontSize: 12.5,
                        }}
                      >
                        <span>{item.name}</span>
                        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ padding: "2px 6px" }}
                            disabled={busySub || item.quantity <= 1}
                            onClick={() => onUpdateLoot(act.id, item.id, item.quantity - 1)}
                          >
                            <Minus size={11} />
                          </button>
                          <span className="mono" style={{ minWidth: 26, textAlign: "center" }}>
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ padding: "2px 6px" }}
                            disabled={busySub}
                            onClick={() => onUpdateLoot(act.id, item.id, item.quantity + 1)}
                          >
                            <Plus size={11} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ padding: "2px 6px", color: "#f87171" }}
                            disabled={busySub}
                            onClick={() => onDeleteLoot(act.id, item.id)}
                          >
                            <Trash2 size={11} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* RIGHT COLUMN: Outcome, money, evidence, notes */}
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div className="field">
                <label>Resultado del procedimiento</label>
                <div className="segmented">
                  <button
                    type="button"
                    className={isSuccessful ? "active-win" : ""}
                    onClick={() => setIsSuccessful(true)}
                  >
                    <CheckCircle2 size={13} /> Victoria AOD
                  </button>
                  <button
                    type="button"
                    className={!isSuccessful ? "active-loss" : ""}
                    onClick={() => setIsSuccessful(false)}
                  >
                    <XCircle size={13} /> Derrota AOD
                  </button>
                </div>
              </div>

              <div className="grid-3">
                <div className="field">
                  <label htmlFor="edit-reason">Motivo</label>
                  <select
                    id="edit-reason"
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
                <div className="field">
                  <label htmlFor="edit-dip">D.I.P.</label>
                  <input
                    id="edit-dip"
                    type="number"
                    min={0}
                    className="input mono"
                    value={policeDipCount}
                    onChange={(e) => setPoliceDipCount(Math.max(0, Number(e.target.value) || 0))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="edit-pn">P.N.</label>
                  <input
                    id="edit-pn"
                    type="number"
                    min={0}
                    className="input mono"
                    value={policePnCount}
                    onChange={(e) => setPolicePnCount(Math.max(0, Number(e.target.value) || 0))}
                  />
                </div>
              </div>

              <div className="field">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <label htmlFor="edit-money">
                    <DollarSign size={12} style={{ verticalAlign: "-1px" }} /> Monto total en dinero sucio
                  </label>
                  <span className="badge badge-emerald mono">{formatCurrency(dirtyMoney)}</span>
                </div>
                <input
                  id="edit-money"
                  type="number"
                  min={0}
                  step={1}
                  className="input mono"
                  value={dirtyMoney}
                  onChange={(e) => setDirtyMoney(Math.max(0, Number(e.target.value) || 0))}
                />
              </div>

              <div className="field">
                <label htmlFor="edit-style">Formato de bitácora</label>
                <select
                  id="edit-style"
                  className="select"
                  value={bitacoraStyle}
                  onChange={(e) => setBitacoraStyle(e.target.value as BitacoraStyle)}
                >
                  <option value="OFFICIAL">Bitácora Oficial (AOD)</option>
                  <option value="BANNER">Banner ASCII (AOD)</option>
                </select>
              </div>

              <div className="field">
                <label htmlFor="edit-notes">Observaciones formales</label>
                <textarea
                  id="edit-notes"
                  className="textarea"
                  rows={3}
                  value={outcomeNotes}
                  onChange={(e) => setOutcomeNotes(e.target.value)}
                />
              </div>

              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  fontSize: 12.5,
                  color: "var(--text-secondary)",
                  cursor: "pointer",
                }}
              >
                <input
                  type="checkbox"
                  checked={alert133Used}
                  onChange={(e) => setAlert133Used(e.target.checked)}
                />
                Se utilizó protocolo /133 de abatimiento de oficiales
              </label>

              {/* Inline Evidence Photo CRUD */}
              <div className="field">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <label>
                    <Camera size={12} style={{ verticalAlign: "-1px", marginRight: 4 }} />
                    Fotografías de evidencia ({act.evidence_images.length})
                  </label>
                  <label
                    className="btn btn-secondary btn-sm"
                    style={{ cursor: "pointer", fontSize: 11 }}
                  >
                    <Plus size={12} /> Subir fotos
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      hidden
                      disabled={busySub}
                      onChange={(e) => {
                        void handleUploadPhotos(e.target.files);
                        e.target.value = "";
                      }}
                    />
                  </label>
                </div>
                {act.evidence_images.length > 0 && (
                  <div className="evidence-grid" style={{ marginTop: 6 }}>
                    {act.evidence_images.map((ev) => (
                      <div key={ev.id} style={{ position: "relative" }}>
                        <a
                          href={ev.image_url}
                          target="_blank"
                          rel="noreferrer"
                          className="evidence-thumb"
                          style={{ display: "block" }}
                        >
                          <img src={ev.image_url} alt={ev.caption || "Evidencia"} />
                        </a>
                        <button
                          type="button"
                          onClick={() => onDeleteEvidence(act.id, ev.id)}
                          aria-label="Eliminar foto"
                          disabled={busySub}
                          style={{
                            position: "absolute",
                            top: 5,
                            right: 5,
                            background: "rgba(7, 6, 6, 0.85)",
                            border: "1px solid var(--border-strong)",
                            borderRadius: 3,
                            color: "#f8b4b8",
                            cursor: "pointer",
                            padding: "3px 5px",
                            display: "inline-flex",
                          }}
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="modal-foot">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            <Save size={14} />
            {submitting ? "Guardando..." : "Guardar cambios y regenerar bitácora"}
          </button>
        </div>
      </form>
    </div>
  );
}
