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
import { formatCurrency } from "../utils/formatters";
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
  const [weaponCaliber, setWeaponCaliber] = useState<CaliberTier>("Bajo");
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
  const [publishToDiscord, setPublishToDiscord] = useState(Boolean(defaultChannel));
  const [selectedChannelId, setSelectedChannelId] = useState<number | "">(
    defaultChannel ? defaultChannel.id : "",
  );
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

  const selectCrime = (name: string) => {
    setCrimeType(name);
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
    if (isSuccessful && (!lootPhoto || !teamPhoto)) {
      setError(
        "En caso de delito exitoso debe adjuntar las dos fotografías: la del botín obtenido y la del equipo participante.",
      );
      return;
    }

    const evidences: EvidenceUploadEntry[] = [];
    if (lootPhoto) evidences.push({ file: lootPhoto, caption: "Botín obtenido" });
    if (teamPhoto) evidences.push({ file: teamPhoto, caption: "Equipo participante" });
    for (const file of extraFiles) {
      evidences.push({ file, caption: "Evidencia adicional" });
    }

    const parsedDate = startedAtLocal ? new Date(startedAtLocal) : null;
    const startedAtIso =
      parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate.toISOString() : null;
    const parsedDuration =
      durationMinutes.trim() !== "" ? Math.max(0, Number(durationMinutes) || 0) : null;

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

  const isKnownPreset = Boolean(
    findEstablishedRobbery(crimeType) || findOtherIllegalRole(crimeType),
  );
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
      <div className="modal-panel" style={{ maxWidth: 760 }}>
        <div className="card-header">
          <div>
            <h2 id="retroactive-modal-title" className="card-title">
              Registrar Acto Delictual en Historial
            </h2>
            <p className="card-subtitle">
              Carga posterior al delito sin necesidad de entorno previo ni cronómetro en vivo.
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

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="grid-2">
            <div className="field">
              <label htmlFor="retro-crime-select">Catálogo de delitos</label>
              <select
                id="retro-crime-select"
                className="select"
                value={isKnownPreset ? crimeType : "__custom__"}
                onChange={(e) => {
                  if (e.target.value !== "__custom__") selectCrime(e.target.value);
                }}
              >
                <optgroup label="Robos Establecidos">
                  {ESTABLISHED_ROBBERIES.map((r) => (
                    <option key={r.name} value={r.name}>
                      {r.name}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Otros Delitos y Roles Ilegales">
                  {OTHER_ILLEGAL_ROLES.map((r) => (
                    <option key={r.name} value={r.name}>
                      {r.name}
                    </option>
                  ))}
                </optgroup>
                {!isKnownPreset && <option value="__custom__">Personalizado</option>}
              </select>
            </div>

            <div className="field">
              <label htmlFor="retro-crime-type">Tipo de delito</label>
              <input
                id="retro-crime-type"
                className="input"
                value={crimeType}
                onChange={(e) => setCrimeType(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid-3">
            <div className="field">
              <label htmlFor="retro-date">Fecha y hora del delito</label>
              <input
                id="retro-date"
                type="datetime-local"
                className="input mono"
                value={startedAtLocal}
                onChange={(e) => setStartedAtLocal(e.target.value)}
              />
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

          <div className="field">
            <label>Tipo de calibre</label>
            <div className="grid-3">
              {CALIBER_TIERS.map((tier) => (
                <button
                  type="button"
                  key={tier.value}
                  className={`choice-card ${weaponCaliber === tier.value ? "selected-neutral" : ""}`}
                  onClick={() => setWeaponCaliber(tier.value)}
                  style={{ padding: "8px 12px", display: "flex", justifyContent: "space-between" }}
                >
                  <strong style={{ fontSize: 13 }}>Calibre {tier.label}</strong>
                  <span style={{ fontSize: 11, opacity: 0.78 }}>{tier.hint}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Participants */}
          <div className="field">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <label htmlFor="retro-nick">Apodos de los integrantes participantes</label>
              <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                Total:{" "}
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={participantCount}
                  onChange={(e) => setParticipantCount(Math.max(1, Number(e.target.value) || 1))}
                  className="input mono"
                  style={{ width: 64, display: "inline-block", padding: "3px 6px", fontSize: 12 }}
                  aria-label="Cantidad de integrantes"
                />
              </span>
            </div>

            <div style={{ display: "flex", gap: 8 }}>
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
                placeholder="Buscar integrante de AOD o escribir apodo"
              />
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => addNickname(nicknameInput)}
              >
                <Plus size={15} />
                Agregar
              </button>
            </div>

            {nicknames.length > 0 && (
              <div className="chip-row" style={{ marginTop: 6 }}>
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
              <div className="chip-row" style={{ marginTop: 4, maxHeight: 86, overflowY: "auto" }}>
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

          {/* Outcome */}
          <div className="grid-2">
            <button
              type="button"
              className={`choice-card ${isSuccessful ? "selected-win" : ""}`}
              onClick={() => handleSuccessToggle(true)}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700 }}>
                <CheckCircle2 size={16} />
                Delito Exitoso (Victoria AOD)
              </div>
            </button>
            <button
              type="button"
              className={`choice-card ${!isSuccessful ? "selected-loss" : ""}`}
              onClick={() => handleSuccessToggle(false)}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700 }}>
                <XCircle size={16} />
                Delito Fallido (Derrota AOD)
              </div>
            </button>
          </div>

          <div className="grid-3">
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

          {/* Loot articles + Dealer */}
          <div
            style={{
              padding: "12px 0",
              borderTop: "1px solid var(--border-subtle)",
              borderBottom: "1px solid var(--border-subtle)",
              display: "flex",
              flexDirection: "column",
              gap: 12,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: 13, fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}>
                <DollarSign size={14} color="var(--emerald)" />
                Botín y Pago del Dealer
              </span>
              <span className="badge badge-emerald mono">
                Dinero sucio: {formatCurrency(computedTotal)}
              </span>
            </div>

            <div className="grid-2">
              <div className="field">
                <label htmlFor="retro-dealer-unit">Monto dealer (dinero sucio)</label>
                <input
                  id="retro-dealer-unit"
                  type="number"
                  min={0}
                  step={1000}
                  className="input mono"
                  value={dealerUnitPayout}
                  onChange={(e) => setDealerUnitPayout(Math.max(0, Number(e.target.value) || 0))}
                />
              </div>
              <div className="field">
                <label htmlFor="retro-dealer-qty">Cantidad correspondiente</label>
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

            <div className="field">
              <label>Artículos obtenidos (opcional)</label>
              <div style={{ display: "flex", gap: 8 }}>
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
                  style={{ width: 80 }}
                />
                <button type="button" className="btn btn-secondary" onClick={addLoot}>
                  <Plus size={14} />
                  Añadir
                </button>
              </div>
              {lootItems.length > 0 && (
                <div className="chip-row" style={{ marginTop: 6 }}>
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

          {/* 2 required photos on success */}
          {isSuccessful ? (
            <div className="grid-2">
              <div className="field">
                <label htmlFor="retro-photo-loot">
                  <Camera size={12} color="var(--emerald)" /> 1. Foto del botín obtenido *
                </label>
                <input
                  id="retro-photo-loot"
                  type="file"
                  accept="image/*"
                  className="input"
                  onChange={(e) => setLootPhoto(e.target.files?.[0] || null)}
                />
                {lootPreviewUrl && (
                  <div className="evidence-thumb" style={{ marginTop: 4 }}>
                    <img src={lootPreviewUrl} alt="Vista previa del botín" />
                  </div>
                )}
              </div>
              <div className="field">
                <label htmlFor="retro-photo-team">
                  <Users size={12} color="var(--emerald)" /> 2. Foto del equipo participante *
                </label>
                <input
                  id="retro-photo-team"
                  type="file"
                  accept="image/*"
                  className="input"
                  onChange={(e) => setTeamPhoto(e.target.files?.[0] || null)}
                />
                {teamPreviewUrl && (
                  <div className="evidence-thumb" style={{ marginTop: 4 }}>
                    <img src={teamPreviewUrl} alt="Vista previa del equipo" />
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="field">
              <label htmlFor="retro-extra-files">
                <ImagePlus size={12} /> Imágenes de evidencia (opcional)
              </label>
              <input
                id="retro-extra-files"
                type="file"
                accept="image/*"
                multiple
                className="input"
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
                    <Trash2 size={12} />
                  </button>
                </span>
              ))}
            </div>
          )}

          <div className="grid-2">
            <div className="field">
              <label htmlFor="retro-style">Formato de bitácora</label>
              <select
                id="retro-style"
                className="select"
                value={bitacoraStyle}
                onChange={(e) => setBitacoraStyle(e.target.value as BitacoraStyle)}
              >
                <option value="OFFICIAL">Bitácora Oficial Formal (AOD)</option>
                <option value="BANNER">Formato Banner ASCII AOD Formal</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="retro-channel">Canal destino de Discord</label>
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
                  <option value="">Sin canales configurados</option>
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
            <label htmlFor="retro-notes">Observaciones formales (opcional)</label>
            <textarea
              id="retro-notes"
              className="textarea"
              value={outcomeNotes}
              onChange={(e) => setOutcomeNotes(e.target.value)}
              rows={2}
              placeholder="Ej. Registro posterior al procedimiento."
            />
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
              <input
                type="checkbox"
                checked={alert133Used}
                onChange={(e) => setAlert133Used(e.target.checked)}
              />
              Se utilizó protocolo /133 de abatimiento de oficiales
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
              <input
                type="checkbox"
                checked={publishToDiscord}
                onChange={(e) => setPublishToDiscord(e.target.checked)}
              />
              Publicar bitácora automáticamente en Discord al guardar
            </label>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              <Send size={15} />
              {submitting ? "Guardando..." : "Guardar en historial"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
