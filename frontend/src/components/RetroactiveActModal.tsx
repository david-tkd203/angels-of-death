import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Camera,
  CheckCircle2,
  DollarSign,
  ImagePlus,
  Plus,
  Send,
  Shield,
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
  DiscordChannelConfig,
  MemberSummary,
  OutcomeReason,
  RetroactiveActPayload,
} from "../types";
import { formatCurrency, isGangWarCrime } from "../utils/formatters";
import type { EvidenceUploadEntry } from "./FinishActModal";

const OUTCOME_REASONS: { value: OutcomeReason; label: string }[] = [
  { value: "GANARON_RINA", label: "Ganaron la riña" },
  { value: "ESCAPARON_PERSECUCION", label: "Escaparon de la persecución" },
  { value: "RESULTARON_ABATIDOS", label: "Resultaron abatidos" },
  { value: "SIN_PRESENCIA_POLICIAL", label: "Sin presencia policial" },
  { value: "OTRO", label: "Otro motivo" },
];

function toLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

interface RetroactiveActModalProps {
  defaultNickname: string;
  members: MemberSummary[];
  channels: DiscordChannelConfig[];
  onClose: () => void;
  onConfirm: (
    payload: RetroactiveActPayload,
    evidences: EvidenceUploadEntry[],
  ) => Promise<void>;
}

export function RetroactiveActModal({
  defaultNickname,
  members,
  channels,
  onClose,
  onConfirm,
}: RetroactiveActModalProps) {
  const defaultChannel = channels.find((c) => c.is_default) || channels[0] || null;

  const [crimeType, setCrimeType] = useState("Tiendas (24/7)");
  const [customMode, setCustomMode] = useState(false);
  const [weaponCaliber, setWeaponCaliber] = useState<CaliberTier>("Bajo");
  const [clothingColor, setClothingColor] = useState("Negro y rojo (oficial AOD)");
  const [rivalClothingColor, setRivalClothingColor] = useState("");
  const [vehicleModel, setVehicleModel] = useState("");
  const [vehicleColor, setVehicleColor] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [startedAtLocal, setStartedAtLocal] = useState(() => toLocalDateTimeInput(new Date()));
  const [durationMinutes, setDurationMinutes] = useState<string>("");
  const [participantCount, setParticipantCount] = useState(2);
  const [nicknames, setNicknames] = useState<string[]>(
    defaultNickname ? [defaultNickname] : [],
  );
  const [nicknameInput, setNicknameInput] = useState("");
  const [alert133Used, setAlert133Used] = useState(false);

  const [isSuccessful, setIsSuccessful] = useState(true);
  const [outcomeReason, setOutcomeReason] = useState<OutcomeReason>("GANARON_RINA");
  const [policeDipCount, setPoliceDipCount] = useState(0);
  const [policePnCount, setPolicePnCount] = useState(0);
  const [dealerUnitPayout, setDealerUnitPayout] = useState(0);
  const [dealerQuantity, setDealerQuantity] = useState(1);

  const [lootItems, setLootItems] = useState<{ name: string; quantity: number }[]>([]);
  const [lootName, setLootName] = useState("");
  const [lootQty, setLootQty] = useState(1);

  const [lootPhoto, setLootPhoto] = useState<File | null>(null);
  const [teamPhoto, setTeamPhoto] = useState<File | null>(null);
  const [extraFiles, setExtraFiles] = useState<File[]>([]);
  const [lootPreviewUrl, setLootPreviewUrl] = useState<string | null>(null);
  const [teamPreviewUrl, setTeamPreviewUrl] = useState<string | null>(null);

  const [outcomeNotes, setOutcomeNotes] = useState("");
  const [bitacoraStyle, setBitacoraStyle] = useState<BitacoraStyle>("OFFICIAL");
  // Always default to true so "Guardar en historial" also posts to Discord bitacora channel
  const [publishToDiscord, setPublishToDiscord] = useState(true);
  const [selectedChannelId, setSelectedChannelId] = useState<number | "">(
    defaultChannel ? defaultChannel.id : "",
  );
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

  const computedTotal = Math.max(0, dealerUnitPayout) * Math.max(0, dealerQuantity);

  const selectCrime = (name: string) => {
    setCustomMode(false);
    setCrimeType(name);
    if (isGangWarCrime(name)) {
      setClothingColor("Rojo");
    } else if (clothingColor === "Rojo") {
      setClothingColor("Negro y rojo (oficial AOD)");
    }
    const est = findEstablishedRobbery(name);
    if (est) {
      setWeaponCaliber(est.defaultCaliber);
      setParticipantCount((curr) =>
        curr < est.minRobbers ? est.minRobbers : curr > est.maxRobbers ? est.maxRobbers : curr,
      );
      return;
    }
    const other = findOtherIllegalRole(name);
    if (other) {
      setWeaponCaliber(other.defaultCaliber);
    }
  };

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

  const addLoot = () => {
    const clean = lootName.trim();
    if (!clean || lootQty < 1) return;
    setLootItems((prev) => [...prev, { name: clean, quantity: lootQty }]);
    setLootName("");
    setLootQty(1);
  };

  const handleSuccessToggle = (win: boolean) => {
    setIsSuccessful(win);
    setError(null);
    if (win && outcomeReason === "RESULTARON_ABATIDOS") {
      setOutcomeReason("GANARON_RINA");
    } else if (!win && outcomeReason !== "RESULTARON_ABATIDOS" && outcomeReason !== "OTRO") {
      setOutcomeReason("RESULTARON_ABATIDOS");
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    setError(null);

    const finalNicknames = [...nicknames];
    if (nicknameInput.trim()) {
      const pending = nicknameInput.trim();
      if (!finalNicknames.some((n) => n.toLowerCase() === pending.toLowerCase())) {
        finalNicknames.push(pending);
      }
    }

    if (!crimeType.trim()) {
      setError("Debe especificar el tipo de delito.");
      return;
    }
    if (finalNicknames.length === 0) {
      setError("Debe ingresar al menos un apodo de los integrantes participantes.");
      return;
    }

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

    const parsedDate = startedAtLocal ? new Date(startedAtLocal) : null;
    const startedAtIso =
      parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate.toISOString() : null;
    const parsedDuration =
      durationMinutes.trim() !== "" ? Math.max(0, Number(durationMinutes) || 0) : null;

    const isGangWar = isGangWarCrime(crimeType);
    submittingRef.current = true;
    setSubmitting(true);
    try {
      await onConfirm(
        {
          crime_type: crimeType.trim(),
          postal_code: postalCode.trim(),
          participant_count: Math.max(participantCount, finalNicknames.length),
          participant_nicknames: finalNicknames,
          weapon_caliber: weaponCaliber,
          clothing_color: clothingColor.trim(),
          rival_clothing_color: isGangWar ? rivalClothingColor.trim() : "",
          vehicle_model: isGangWar ? "" : vehicleModel.trim(),
          vehicle_color: isGangWar ? "" : vehicleColor.trim(),
          started_at: startedAtIso,
          duration_minutes: parsedDuration,
          alert_133_used: alert133Used,
          is_successful: isSuccessful,
          outcome_reason: outcomeReason,
          outcome_notes: outcomeNotes.trim(),
          police_dip_count: Math.max(0, policeDipCount),
          police_pn_count: Math.max(0, policePnCount),
          dealer_unit_payout: Math.max(0, dealerUnitPayout),
          dealer_quantity: Math.max(0, dealerQuantity),
          dirty_money_total: computedTotal,
          loot_items: lootItems,
          bitacora_style: bitacoraStyle,
          publish_to_discord: publishToDiscord,
          discord_channel_config_id:
            selectedChannelId === "" ? null : Number(selectedChannelId),
        },
        evidences,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo registrar el acto delictual.");
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const isGangWar = isGangWarCrime(crimeType);
  const isKnownPreset =
    !customMode && Boolean(findEstablishedRobbery(crimeType) || findOtherIllegalRole(crimeType));
  const query = nicknameInput.trim().toLowerCase();
  const availableMembers = members.filter((m) => {
    if (nicknames.some((n) => n.toLowerCase() === m.display_nickname.toLowerCase())) {
      return false;
    }
    if (!query) return true;
    return (
      m.display_nickname.toLowerCase().includes(query) ||
      m.discord_username.toLowerCase().includes(query)
    );
  });

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="retroactive-modal-title"
    >
      <form
        onSubmit={handleSubmit}
        className="modal-panel modal-panel-wide"
      >
        {/* Sticky Header */}
        <div className="modal-head">
          <div>
            <div className="section-eyebrow">Registro posterior · Sin entorno ni cronómetro</div>
            <h2 id="retroactive-modal-title" className="card-title">
              Registrar Acto Delictual en Historial
            </h2>
          </div>
          <button type="button" className="btn btn-ghost" onClick={onClose} aria-label="Cerrar modal">
            <X size={18} />
          </button>
        </div>

        {/* Wide 2-Column Scrollable Body */}
        <div className="modal-body">
          {error && (
            <div className="alert-banner alert-error" style={{ marginBottom: 16 }}>
              {error}
            </div>
          )}

          <div className="modal-columns">
            {/* LEFT COLUMN: Operation, Caliber, Participants, Loot Items */}
            <div style={{ display: "flex", flexDirection: "column", gap: 15 }}>
              <div className="grid-2" style={{ gap: 12 }}>
                <div className="field">
                  <label htmlFor="retro-crime-select">Tipo de delito</label>
                  <select
                    id="retro-crime-select"
                    className="select"
                    value={isKnownPreset ? crimeType : "__custom__"}
                    onChange={(e) => {
                      if (e.target.value === "__custom__") {
                        setCustomMode(true);
                        setCrimeType("");
                      } else {
                        selectCrime(e.target.value);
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
                    <option value="__custom__">Otro delito (personalizado)...</option>
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="retro-cp">CP (opcional)</label>
                  <input
                    id="retro-cp"
                    className="input mono"
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    placeholder="Ej. 7050"
                  />
                </div>
              </div>

              {!isKnownPreset && (
                <div className="field">
                  <label htmlFor="retro-crime-type">Nombre personalizado del delito</label>
                  <input
                    id="retro-crime-type"
                    className="input"
                    value={crimeType}
                    onChange={(e) => setCrimeType(e.target.value)}
                    placeholder="Ej. Asalto en ruta norte"
                    required
                  />
                </div>
              )}

              <div className="grid-2" style={{ gap: 12 }}>
                <div className="field">
                  <label htmlFor="retro-date">Fecha y hora</label>
                  <input
                    id="retro-date"
                    type="datetime-local"
                    className="input mono"
                    value={startedAtLocal}
                    onChange={(e) => setStartedAtLocal(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="retro-duration">Duración en min (opcional)</label>
                  <input
                    id="retro-duration"
                    type="number"
                    min={0}
                    max={600}
                    className="input mono"
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(e.target.value)}
                    placeholder="Ej. 15"
                  />
                </div>
              </div>

              {/* Clean Segmented Caliber Selector */}
              <div className="field">
                <label>Tipo de calibre</label>
                <div className="segmented" role="radiogroup" aria-label="Tipo de calibre">
                  {CALIBER_TIERS.map((tier) => (
                    <button
                      type="button"
                      key={tier.value}
                      role="radio"
                      aria-checked={weaponCaliber === tier.value}
                      className={`seg-btn ${weaponCaliber === tier.value ? "active-amber" : ""}`}
                      onClick={() => setWeaponCaliber(tier.value)}
                    >
                      <span>{tier.label}</span>
                      <small>{tier.hint}</small>
                    </button>
                  ))}
                </div>
              </div>

              {/* Vehicle & Clothing (or Gang colors for Guerra de Bandas) */}
              {isGangWar ? (
                <div className="grid-2" style={{ gap: 10 }}>
                  <div className="field">
                    <label htmlFor="retro-clothing">Vestimenta nuestra banda</label>
                    <input
                      id="retro-clothing"
                      className="input"
                      value={clothingColor}
                      onChange={(e) => setClothingColor(e.target.value)}
                      placeholder="Ej. Rojo"
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="retro-rival-clothing">Color de la otra banda</label>
                    <input
                      id="retro-rival-clothing"
                      className="input"
                      value={rivalClothingColor}
                      onChange={(e) => setRivalClothingColor(e.target.value)}
                      placeholder="Ej. Azul, Verde..."
                    />
                  </div>
                </div>
              ) : (
                <div className="grid-3" style={{ gap: 10 }}>
                  <div className="field">
                    <label htmlFor="retro-vehicle-model">Modelo del vehículo</label>
                    <input
                      id="retro-vehicle-model"
                      className="input"
                      value={vehicleModel}
                      onChange={(e) => setVehicleModel(e.target.value)}
                      placeholder="Ej. Suburban, Kamacho"
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="retro-vehicle-color">Color del vehículo</label>
                    <input
                      id="retro-vehicle-color"
                      className="input"
                      value={vehicleColor}
                      onChange={(e) => setVehicleColor(e.target.value)}
                      placeholder="Ej. Rojo, Negro mate"
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="retro-clothing">Vestimenta</label>
                    <input
                      id="retro-clothing"
                      className="input"
                      value={clothingColor}
                      onChange={(e) => setClothingColor(e.target.value)}
                      placeholder="Ej. Negro y rojo"
                    />
                  </div>
                </div>
              )}

              {/* Participants */}
              <div className="field">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <label htmlFor="retro-nick">Integrantes participantes</label>
                  <span className="mono" style={{ fontSize: 11, color: "var(--text-muted)" }}>
                    Total:{" "}
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={participantCount}
                      onChange={(e) => setParticipantCount(Math.max(1, Number(e.target.value) || 1))}
                      className="input mono"
                      style={{ width: 58, display: "inline-block", padding: "3px 6px", fontSize: 12 }}
                      aria-label="Cantidad de integrantes"
                    />
                  </span>
                </div>

                <div style={{ display: "flex", gap: 6 }}>
                  <input
                    id="retro-nick"
                    className="input"
                    value={nicknameInput}
                    onChange={(e) => setNicknameInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addNickname(nicknameInput);
                      }
                    }}
                    placeholder="Buscar integrante AOD o escribir apodo"
                  />
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => addNickname(nicknameInput)}
                  >
                    <Plus size={14} />
                    Agregar
                  </button>
                </div>

                {nicknames.length > 0 && (
                  <div className="chip-row" style={{ marginTop: 4 }}>
                    {nicknames.map((name) => (
                      <span key={name} className="chip selected" style={{ cursor: "default" }}>
                        {name}
                        <button
                          type="button"
                          onClick={() => setNicknames((prev) => prev.filter((n) => n !== name))}
                          aria-label={`Quitar ${name}`}
                          style={{ background: "none", border: "none", color: "inherit", cursor: "pointer", padding: 0, display: "inline-flex" }}
                        >
                          <X size={12} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                {availableMembers.length > 0 && (
                  <div className="chip-row" style={{ marginTop: 3, maxHeight: 74, overflowY: "auto" }}>
                    {availableMembers.map((m) => (
                      <button
                        type="button"
                        key={m.discord_id}
                        className="chip"
                        onClick={() => addNickname(m.display_nickname)}
                      >
                        + {m.display_nickname}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Optional Loot Articles */}
              <div className="field">
                <label>Artículos obtenidos (opcional)</label>
                <div style={{ display: "flex", gap: 6 }}>
                  <input
                    className="input"
                    value={lootName}
                    onChange={(e) => setLootName(e.target.value)}
                    placeholder="Ej. Lingotes de oro, Coca leaf..."
                    style={{ flex: 1 }}
                  />
                  <input
                    type="number"
                    min={1}
                    className="input mono"
                    value={lootQty}
                    onChange={(e) => setLootQty(Math.max(1, Number(e.target.value) || 1))}
                    style={{ width: 68 }}
                    aria-label="Cantidad del artículo"
                  />
                  <button type="button" className="btn btn-secondary btn-sm" onClick={addLoot}>
                    <Plus size={14} />
                  </button>
                </div>
                {lootItems.length > 0 && (
                  <div className="chip-row" style={{ marginTop: 4 }}>
                    {lootItems.map((it, idx) => (
                      <span key={`${it.name}-${idx}`} className="chip">
                        {it.quantity}× {it.name}
                        <button
                          type="button"
                          onClick={() => setLootItems((prev) => prev.filter((_, i) => i !== idx))}
                          style={{ background: "none", border: "none", color: "#f87171", cursor: "pointer", padding: 0, display: "inline-flex" }}
                        >
                          <X size={12} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* RIGHT COLUMN: Outcome, Dealer, Optional Photos, Discord */}
            <div className="modal-col-divider" style={{ display: "flex", flexDirection: "column", gap: 15 }}>
              {/* Outcome Segmented Control */}
              <div className="field">
                <label>Resultado del procedimiento</label>
                <div className="segmented">
                  <button
                    type="button"
                    className={`seg-btn ${isSuccessful ? "active-win" : ""}`}
                    onClick={() => handleSuccessToggle(true)}
                    style={{ flexDirection: "row", gap: 7, padding: "10px 12px" }}
                  >
                    <CheckCircle2 size={14} />
                    <span>Victoria AOD</span>
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${!isSuccessful ? "active-loss" : ""}`}
                    onClick={() => handleSuccessToggle(false)}
                    style={{ flexDirection: "row", gap: 7, padding: "10px 12px" }}
                  >
                    <XCircle size={14} />
                    <span>Derrota AOD</span>
                  </button>
                </div>
              </div>

              {/* Reason + Police */}
              <div style={{ display: "grid", gridTemplateColumns: "1.8fr 0.7fr 0.7fr", gap: 10 }}>
                <div className="field">
                  <label htmlFor="retro-reason">Motivo</label>
                  <select
                    id="retro-reason"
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
                  <label htmlFor="retro-dip">
                    <Shield size={11} /> D.I.P.
                  </label>
                  <input
                    id="retro-dip"
                    type="number"
                    min={0}
                    className="input mono"
                    value={policeDipCount}
                    onChange={(e) => setPoliceDipCount(Math.max(0, Number(e.target.value) || 0))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="retro-pn">
                    <Shield size={11} /> P.N.
                  </label>
                  <input
                    id="retro-pn"
                    type="number"
                    min={0}
                    className="input mono"
                    value={policePnCount}
                    onChange={(e) => setPolicePnCount(Math.max(0, Number(e.target.value) || 0))}
                  />
                </div>
              </div>

              {/* Dealer Payout */}
              <div style={{ borderTop: "1px solid var(--border-subtle)", paddingTop: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                  <span style={{ fontSize: 11.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text-secondary)", display: "inline-flex", alignItems: "center", gap: 5 }}>
                    <DollarSign size={13} color="var(--amber)" />
                    Pago del Dealer
                  </span>
                  <span className="badge badge-emerald">
                    {formatCurrency(computedTotal)}
                  </span>
                </div>
                <div className="grid-2" style={{ gap: 10 }}>
                  <div className="field">
                    <label htmlFor="retro-dealer-unit">Dinero sucio (unitario)</label>
                    <input
                      id="retro-dealer-unit"
                      type="number"
                      min={0}
                      step={1}
                      className="input mono"
                      value={dealerUnitPayout}
                      onChange={(e) => setDealerUnitPayout(Math.max(0, Number(e.target.value) || 0))}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="retro-dealer-qty">Cantidad</label>
                    <input
                      id="retro-dealer-qty"
                      type="number"
                      min={0}
                      className="input mono"
                      value={dealerQuantity}
                      onChange={(e) => setDealerQuantity(Math.max(0, Number(e.target.value) || 0))}
                    />
                  </div>
                </div>
              </div>

              {/* Optional Evidence Photos */}
              {isSuccessful ? (
                <div className="grid-2" style={{ gap: 10 }}>
                  <div className="field">
                    <label htmlFor="retro-photo-loot">
                      <Camera size={11} color="var(--emerald)" /> Foto botín (opcional)
                    </label>
                    <input
                      id="retro-photo-loot"
                      type="file"
                      accept="image/*"
                      className="input"
                      style={{ fontSize: 12, padding: "7px 8px" }}
                      onChange={(e) => setLootPhoto(e.target.files?.[0] || null)}
                    />
                    {lootPreviewUrl && (
                      <div style={{ position: "relative", marginTop: 4 }}>
                        <div className="evidence-thumb">
                          <img src={lootPreviewUrl} alt="Vista previa del botín" />
                        </div>
                        <button
                          type="button"
                          onClick={() => setLootPhoto(null)}
                          aria-label="Quitar foto del botín"
                          style={{
                            position: "absolute",
                            top: 4,
                            right: 4,
                            background: "rgba(7, 6, 6, 0.85)",
                            border: "1px solid var(--border-strong)",
                            borderRadius: 3,
                            color: "#f8b4b8",
                            cursor: "pointer",
                            padding: "2px 4px",
                            display: "inline-flex",
                          }}
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="field">
                    <label htmlFor="retro-photo-team">
                      <Users size={11} color="var(--emerald)" /> Foto equipo (opcional)
                    </label>
                    <input
                      id="retro-photo-team"
                      type="file"
                      accept="image/*"
                      className="input"
                      style={{ fontSize: 12, padding: "7px 8px" }}
                      onChange={(e) => setTeamPhoto(e.target.files?.[0] || null)}
                    />
                    {teamPreviewUrl && (
                      <div style={{ position: "relative", marginTop: 4 }}>
                        <div className="evidence-thumb">
                          <img src={teamPreviewUrl} alt="Vista previa del equipo" />
                        </div>
                        <button
                          type="button"
                          onClick={() => setTeamPhoto(null)}
                          aria-label="Quitar foto del equipo"
                          style={{
                            position: "absolute",
                            top: 4,
                            right: 4,
                            background: "rgba(7, 6, 6, 0.85)",
                            border: "1px solid var(--border-strong)",
                            borderRadius: 3,
                            color: "#f8b4b8",
                            cursor: "pointer",
                            padding: "2px 4px",
                            display: "inline-flex",
                          }}
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="field">
                  <label htmlFor="retro-extra-files">
                    <ImagePlus size={11} /> Evidencia fotográfica (opcional)
                  </label>
                  <input
                    id="retro-extra-files"
                    type="file"
                    accept="image/*"
                    multiple
                    className="input"
                    style={{ fontSize: 12, padding: "7px 8px" }}
                    onChange={(e) =>
                      setExtraFiles((prev) => [...prev, ...Array.from(e.target.files || [])].slice(0, 8))
                    }
                  />
                </div>
              )}

              {extraFiles.length > 0 && (
                <div className="chip-row">
                  {extraFiles.map((f, idx) => (
                    <span key={`${f.name}-${idx}`} className="chip">
                      {f.name}
                      <button
                        type="button"
                        onClick={() => setExtraFiles((prev) => prev.filter((_, i) => i !== idx))}
                        style={{ background: "none", border: "none", color: "#f87171", cursor: "pointer", padding: 0, display: "inline-flex" }}
                      >
                        <Trash2 size={11} />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              {/* Bitacora Style + Channel */}
              <div className="grid-2" style={{ gap: 10 }}>
                <div className="field">
                  <label htmlFor="retro-style">Formato de bitácora</label>
                  <select
                    id="retro-style"
                    className="select"
                    value={bitacoraStyle}
                    onChange={(e) => setBitacoraStyle(e.target.value as BitacoraStyle)}
                  >
                    <option value="OFFICIAL">Bitácora Oficial (AOD)</option>
                    <option value="BANNER">Banner ASCII AOD</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="retro-channel">Canal Discord</label>
                  <select
                    id="retro-channel"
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
                <label htmlFor="retro-notes">Observaciones formales (opcional)</label>
                <textarea
                  id="retro-notes"
                  className="textarea"
                  value={outcomeNotes}
                  onChange={(e) => setOutcomeNotes(e.target.value)}
                  rows={2}
                  style={{ minHeight: 58 }}
                  placeholder="Ej. Registro posterior al procedimiento."
                />
              </div>

              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, color: "var(--text-secondary)", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={alert133Used}
                  onChange={(e) => setAlert133Used(e.target.checked)}
                />
                Se utilizó protocolo /133 de abatimiento de oficiales
              </label>
            </div>
          </div>
        </div>

        {/* Sticky Footer with clear Discord publish toggle */}
        <div className="modal-foot">
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, color: "var(--text-primary)", cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={publishToDiscord}
              onChange={(e) => setPublishToDiscord(e.target.checked)}
            />
            <span>
              Publicar también en la bitácora de Discord{" "}
              <span className="mono" style={{ fontSize: 11, color: "var(--amber)" }}>
                ({defaultChannel?.channel_id || "1509715831066722544"})
              </span>
            </span>
          </label>

          <div style={{ display: "flex", gap: 10 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              <Send size={14} />
              {submitting
                ? "Guardando..."
                : publishToDiscord
                  ? "Guardar en historial y Discord"
                  : "Guardar en historial"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
