import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  Backpack,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Send,
  Shield,
  Users,
  X,
} from "lucide-react";

import {
  CALIBER_OPTIONS,
  ESTABLISHED_ROBBERIES,
  OTHER_ILLEGAL_ROLES,
  findEstablishedRobbery,
  findOtherIllegalRole,
} from "../data/robberyRules";
import type { DiscordChannelConfig, MemberSummary, StartActPayload } from "../types";
import { buildEntornoPreview } from "../utils/formatters";

interface ActFormProps {
  defaultNickname: string;
  initialCrimeType?: string;
  members: MemberSummary[];
  membersSource?: "discord_guild" | "local_db";
  membersWarning?: string;
  defaultChannel?: DiscordChannelConfig | null;
  onRefreshMembers?: () => Promise<void>;
  onStart: (payload: StartActPayload) => Promise<void>;
}

export function ActForm({
  defaultNickname,
  initialCrimeType,
  members,
  membersSource = "local_db",
  membersWarning = "",
  defaultChannel = null,
  onRefreshMembers,
  onStart,
}: ActFormProps) {
  const [crimeType, setCrimeType] = useState(initialCrimeType || "Tiendas (24/7)");
  const [weaponCaliber, setWeaponCaliber] = useState("Bajo (pistolas)");
  const [participantCount, setParticipantCount] = useState(2);
  const [nicknames, setNicknames] = useState<string[]>(
    defaultNickname ? [defaultNickname] : [],
  );
  const [nicknameInput, setNicknameInput] = useState("");
  const [clothingColor, setClothingColor] = useState("Vestimenta oficial AOD (Negro y rojo)");
  const [vehicleModel, setVehicleModel] = useState("");
  const [vehicleColor, setVehicleColor] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectCrimePreset = (name: string) => {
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

  useEffect(() => {
    if (initialCrimeType) {
      selectCrimePreset(initialCrimeType);
    }
  }, [initialCrimeType]);

  const establishedRule = findEstablishedRobbery(crimeType);
  const otherRule = findOtherIllegalRole(crimeType);

  const effectiveCount = Math.max(participantCount, nicknames.length);
  const countWarning =
    establishedRule &&
    (effectiveCount < establishedRule.minRobbers ||
      effectiveCount > establishedRule.maxRobbers)
      ? `Normativa: ${establishedRule.name} permite entre ${establishedRule.minRobbers} y ${establishedRule.maxRobbers} ladrones (actual: ${effectiveCount}).`
      : null;

  const needsBag =
    weaponCaliber.toLowerCase().includes("medio") ||
    weaponCaliber.toLowerCase().includes("alto") ||
    Boolean(establishedRule?.requiresBag);

  const addNickname = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    if (nicknames.some((n) => n.toLowerCase() === clean.toLowerCase())) {
      setNicknameInput("");
      return;
    }
    const next = [...nicknames, clean];
    setNicknames(next);
    if (next.length > participantCount) {
      setParticipantCount(next.length);
    }
    setNicknameInput("");
  };

  const removeNickname = (target: string) => {
    setNicknames((prev) => prev.filter((n) => n !== target));
  };

  const handleRefresh = async () => {
    if (!onRefreshMembers) return;
    setRefreshing(true);
    try {
      await onRefreshMembers();
    } finally {
      setRefreshing(false);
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
      setError("Debe registrar al menos un apodo de los integrantes participantes.");
      return;
    }
    if (
      !clothingColor.trim() ||
      !vehicleModel.trim() ||
      !vehicleColor.trim() ||
      !postalCode.trim()
    ) {
      setError(
        "Complete vestimenta, modelo y color del vehículo, y código postal (CP).",
      );
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      await onStart({
        crime_type: crimeType.trim(),
        participant_count: Math.max(participantCount, finalNicknames.length),
        participant_nicknames: finalNicknames,
        clothing_color: clothingColor.trim(),
        vehicle_model: vehicleModel.trim(),
        vehicle_color: vehicleColor.trim(),
        postal_code: postalCode.trim(),
        weapon_caliber: weaponCaliber.trim(),
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo iniciar el acto delictual.",
      );
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const previewText = buildEntornoPreview({
    crimeType,
    participantCount: Math.max(participantCount, nicknames.length || 1),
    clothingColor,
    vehicleModel,
    vehicleColor,
    postalCode,
    weaponCaliber,
  });

  const query = nicknameInput.trim().toLowerCase();
  const availableMembers = members.filter((m) => {
    const alreadySelected = nicknames.some(
      (n) => n.toLowerCase() === m.display_nickname.toLowerCase(),
    );
    if (alreadySelected) return false;
    if (!query) return true;
    return (
      m.display_nickname.toLowerCase().includes(query) ||
      m.discord_username.toLowerCase().includes(query)
    );
  });

  return (
    <form
      onSubmit={handleSubmit}
      style={{ display: "flex", flexDirection: "column", gap: 20 }}
    >
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <Radio size={19} color="var(--crimson)" />
              Crear Entorno del Acto Delictual
            </h2>
            <p className="card-subtitle">
              Al enviar el primer entorno se iniciará automáticamente el cronómetro del procedimiento.
            </p>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            {defaultChannel && (
              <span className="badge badge-neutral mono" title="Canal predeterminado para bitácoras">
                <Send size={11} />
                {defaultChannel.name}
                {defaultChannel.channel_id ? ` · ${defaultChannel.channel_id}` : ""}
              </span>
            )}
            <span className="badge badge-crimson">Paso 1 · Entorno</span>
          </div>
        </div>

        {error && (
          <div className="alert-banner alert-error" style={{ marginBottom: 16 }}>
            {error}
          </div>
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div className="field">
            <label htmlFor="crime-type">Robos Establecidos (La Nación RP)</label>
            <div className="chip-row" style={{ marginBottom: 8 }}>
              {ESTABLISHED_ROBBERIES.map((robbery) => (
                <button
                  type="button"
                  key={robbery.name}
                  className={`chip ${crimeType === robbery.name ? "selected" : ""}`}
                  onClick={() => selectCrimePreset(robbery.name)}
                >
                  {robbery.name}
                </button>
              ))}
            </div>

            <label style={{ marginTop: 4 }}>Otros Delitos y Roles Ilegales</label>
            <div className="chip-row" style={{ marginBottom: 8 }}>
              {OTHER_ILLEGAL_ROLES.map((role) => (
                <button
                  type="button"
                  key={role.name}
                  className={`chip ${crimeType === role.name ? "selected" : ""}`}
                  onClick={() => selectCrimePreset(role.name)}
                >
                  {role.name}
                </button>
              ))}
            </div>

            <input
              id="crime-type"
              className="input"
              value={crimeType}
              onChange={(e) => setCrimeType(e.target.value)}
              placeholder="Ej. Banco Central, Banco Estado (Fleeca), Tiendas (24/7), Extracción de droga"
              required
            />
          </div>

          {/* Live Normative Card */}
          {establishedRule && (
            <div
              style={{
                background: "var(--bg-input)",
                border: "1px solid var(--border-strong)",
                borderRadius: "var(--radius-md)",
                padding: "14px 16px",
                display: "flex",
                flexDirection: "column",
                gap: 10,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  flexWrap: "wrap",
                }}
              >
                <span
                  style={{
                    fontSize: 13,
                    fontWeight: 700,
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 7,
                  }}
                >
                  <Shield size={15} color="var(--amber)" />
                  Normativa activa — {establishedRule.name}
                </span>
                <span className="badge badge-neutral" style={{ fontSize: 11 }}>
                  Espera máx. 10 min · Refuerzos &gt;25 min: {establishedRule.reinforcementsAfter25m}
                </span>
              </div>

              <div className="chip-row">
                <span className="badge badge-neutral">
                  Ladrones: {establishedRule.minRobbers}–{establishedRule.maxRobbers}
                </span>
                <span className="badge badge-neutral">
                  Polis mín.: {establishedRule.minPolice} (+1 policial)
                </span>
                <span className="badge badge-amber">
                  Calibre máx.: {establishedRule.maxCaliber}
                </span>
                <span className="badge badge-neutral">
                  Rehenes máx.: {establishedRule.hostagesLabel}
                </span>
                <span className="badge badge-neutral">
                  Casco: {establishedRule.helmetRule}
                </span>
                <span
                  className={`badge ${
                    establishedRule.canLootDownedPolice ? "badge-emerald" : "badge-crimson"
                  }`}
                >
                  Cateo a polis: {establishedRule.canLootDownedPolice ? "Sí" : "No"}
                </span>
              </div>

              {needsBag && (
                <div
                  style={{
                    fontSize: 12,
                    color: "#fcd34d",
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <Backpack size={14} />
                  Bolso obligatorio (#sec-12, 12.4) al portar armamento medio o alto + ropa oficial OD (#sec-18, 18.2).
                </div>
              )}

              {countWarning && (
                <div
                  style={{
                    fontSize: 12,
                    color: "#fca5a5",
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    fontWeight: 600,
                  }}
                >
                  <AlertTriangle size={14} />
                  {countWarning}
                </div>
              )}
            </div>
          )}

          {otherRule && (
            <div
              style={{
                background: "var(--bg-input)",
                border: "1px solid var(--border-strong)",
                borderRadius: "var(--radius-md)",
                padding: "14px 16px",
                display: "flex",
                flexDirection: "column",
                gap: 6,
                fontSize: 13,
              }}
            >
              <div style={{ fontWeight: 700, display: "flex", alignItems: "center", gap: 7 }}>
                <Shield size={15} color="var(--amber)" />
                Normativa — {otherRule.name} ({otherRule.sectionRef})
              </div>
              <div style={{ color: "var(--text-secondary)" }}>{otherRule.keyRequirements}</div>
              <div className="chip-row" style={{ marginTop: 4 }}>
                <span className="badge badge-amber">Calibre máx.: {otherRule.maxCaliber}</span>
                <span className="badge badge-neutral">{otherRule.clothingHelmet}</span>
              </div>
            </div>
          )}

          <div className="grid-3">
            <div className="field">
              <label htmlFor="participant-count">Cantidad de integrantes</label>
              <input
                id="participant-count"
                type="number"
                min={1}
                max={50}
                className="input"
                value={participantCount}
                onChange={(e) =>
                  setParticipantCount(Math.max(1, Number(e.target.value) || 1))
                }
                required
              />
            </div>
            <div className="field">
              <label htmlFor="postal-code">Código Postal (CP) de la ubicación</label>
              <input
                id="postal-code"
                className="input mono"
                value={postalCode}
                onChange={(e) => setPostalCode(e.target.value)}
                placeholder="Ej. 7050"
                required
              />
            </div>
            <div className="field">
              <label htmlFor="weapon-caliber">Calibre declarado (para /133 y entorno)</label>
              <select
                id="weapon-caliber"
                className="select"
                value={weaponCaliber}
                onChange={(e) => setWeaponCaliber(e.target.value)}
              >
                <option value="">Sin especificar</option>
                {CALIBER_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="field">
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
                flexWrap: "wrap",
              }}
            >
              <label htmlFor="nickname-input">
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <Users size={13} /> Apodos de los integrantes participantes (para bitácora formal)
                </span>
              </label>

              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span
                  className={`badge ${
                    membersSource === "discord_guild" ? "badge-emerald" : "badge-neutral"
                  }`}
                  style={{ fontSize: 11 }}
                >
                  {membersSource === "discord_guild"
                    ? `${members.length} integrantes de Discord AOD`
                    : `${members.length} registrados localmente`}
                </span>
                {onRefreshMembers && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={handleRefresh}
                    disabled={refreshing}
                    title="Sincronizar integrantes desde el servidor AOD de Discord"
                  >
                    <RefreshCw size={12} />
                    {refreshing ? "Sincronizando..." : "Sincronizar"}
                  </button>
                )}
              </div>
            </div>

            <div style={{ display: "flex", gap: 8 }}>
              <input
                id="nickname-input"
                className="input"
                value={nicknameInput}
                onChange={(e) => setNicknameInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addNickname(nicknameInput);
                  }
                }}
                placeholder="Buscar integrante de AOD o escribir apodo y presionar Agregar"
              />
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => addNickname(nicknameInput)}
              >
                <Plus size={16} />
                Agregar
              </button>
            </div>

            {nicknames.length > 0 && (
              <div className="chip-row" style={{ marginTop: 8 }}>
                {nicknames.map((name) => (
                  <span key={name} className="chip selected" style={{ cursor: "default" }}>
                    {name}
                    <button
                      type="button"
                      onClick={() => removeNickname(name)}
                      aria-label={`Quitar ${name}`}
                      style={{
                        background: "none",
                        border: "none",
                        color: "inherit",
                        cursor: "pointer",
                        padding: 0,
                        display: "inline-flex",
                      }}
                    >
                      <X size={13} />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {availableMembers.length > 0 && (
              <div
                style={{
                  marginTop: 8,
                  padding: "10px 12px",
                  background: "var(--bg-input)",
                  border: "1px solid var(--border-subtle)",
                  borderRadius: "var(--radius-sm)",
                }}
              >
                <div
                  style={{
                    fontSize: 11,
                    color: "var(--text-muted)",
                    marginBottom: 8,
                  }}
                >
                  Integrantes disponibles de Angels of Death (clic para agregar):
                </div>
                <div
                  className="chip-row"
                  style={{ maxHeight: 140, overflowY: "auto" }}
                >
                  {availableMembers.map((member) => (
                    <button
                      type="button"
                      key={member.discord_id}
                      className="chip"
                      onClick={() => addNickname(member.display_nickname)}
                      title={`@${member.discord_username}`}
                    >
                      + {member.display_nickname}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {membersWarning && (
              <div style={{ fontSize: 12, color: "var(--amber)", marginTop: 6 }}>
                {membersWarning}
              </div>
            )}
          </div>

          <div className="grid-3">
            <div className="field">
              <label htmlFor="clothing-color">Color de vestimenta (OD oficial)</label>
              <input
                id="clothing-color"
                className="input"
                value={clothingColor}
                onChange={(e) => setClothingColor(e.target.value)}
                placeholder="Ej. Vestimenta oficial AOD (Negro y rojo)"
                required
              />
            </div>
            <div className="field">
              <label htmlFor="vehicle-model">Modelo del vehículo</label>
              <input
                id="vehicle-model"
                className="input"
                value={vehicleModel}
                onChange={(e) => setVehicleModel(e.target.value)}
                placeholder="Ej. Kamacho, Kuruma, Dubsta"
                required
              />
            </div>
            <div className="field">
              <label htmlFor="vehicle-color">Color de la camioneta / vehículo</label>
              <input
                id="vehicle-color"
                className="input"
                value={vehicleColor}
                onChange={(e) => setVehicleColor(e.target.value)}
                placeholder="Ej. Negro mate"
                required
              />
            </div>
          </div>

          <div className="field">
            <label>Vista previa del entorno a enviar</label>
            <div className="code-box">{previewText}</div>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting}
              style={{ padding: "12px 22px", fontSize: 15 }}
            >
              <Play size={17} />
              {submitting
                ? "Iniciando procedimiento..."
                : "Enviar entorno e iniciar cronómetro"}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
