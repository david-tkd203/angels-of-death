import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  Backpack,
  Play,
  Plus,
  RefreshCw,
  Send,
  X,
} from "lucide-react";

import {
  CALIBER_TIERS,
  ESTABLISHED_ROBBERIES,
  OTHER_ILLEGAL_ROLES,
  caliberRank,
  findEstablishedRobbery,
  findOtherIllegalRole,
  type CaliberTier,
} from "../data/robberyRules";
import type { DiscordChannelConfig, MemberSummary, StartActPayload } from "../types";
import { buildEntornoPreview } from "../utils/formatters";

const QUICK_FAVORITES = [
  "Tiendas (24/7)",
  "Banco Estado (Fleeca)",
  "Joyería",
  "Banco Central",
  "Extracción de droga",
];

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
  const [weaponCaliber, setWeaponCaliber] = useState<CaliberTier>("Bajo");
  const [participantCount, setParticipantCount] = useState(2);
  const [nicknames, setNicknames] = useState<string[]>(
    defaultNickname ? [defaultNickname] : [],
  );
  const [nicknameInput, setNicknameInput] = useState("");
  const [clothingColor, setClothingColor] = useState("Negro y rojo (oficial AOD)");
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
    weaponCaliber === "Medio" ||
    weaponCaliber === "Alto" ||
    Boolean(establishedRule?.requiresBag);

  const caliberWarning =
    establishedRule && caliberRank(weaponCaliber) > establishedRule.maxCaliberRank
      ? `Normativa: ${establishedRule.name} permite hasta calibre ${establishedRule.maxCaliber} (seleccionaste ${weaponCaliber}).`
      : null;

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

  const isKnownPreset = Boolean(establishedRule || otherRule);

  return (
    <form onSubmit={handleSubmit}>
      {/* Minimalist Page Header */}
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
          <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em" }}>
            Nuevo Acto Delictual
          </h2>
          <p style={{ margin: "6px 0 0", fontSize: 13.5, color: "var(--text-secondary)" }}>
            Configure el entorno inicial; al enviarlo se inicia el cronómetro del procedimiento.
          </p>
        </div>
        {defaultChannel && (
          <span
            className="mono"
            style={{
              fontSize: 12,
              color: "var(--text-muted)",
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <Send size={12} color="var(--crimson)" />
            Destino: <strong style={{ color: "var(--text-secondary)" }}>{defaultChannel.name}</strong>
          </span>
        )}
      </div>

      {error && (
        <div className="alert-banner alert-error" style={{ marginTop: 18 }}>
          {error}
        </div>
      )}

      {/* Section 1: Tipo de delito + Calibre + Normativa */}
      <div className="section-block" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <div className="chip-row">
          {QUICK_FAVORITES.map((fav) => (
            <button
              type="button"
              key={fav}
              className={`chip ${crimeType === fav ? "selected" : ""}`}
              onClick={() => selectCrimePreset(fav)}
            >
              {fav}
            </button>
          ))}
        </div>

        <div className="grid-2">
          <div className="field">
            <label htmlFor="crime-select">Catálogo de delitos</label>
            <select
              id="crime-select"
              className="select"
              value={isKnownPreset ? crimeType : "__custom__"}
              onChange={(e) => {
                if (e.target.value !== "__custom__") {
                  selectCrimePreset(e.target.value);
                }
              }}
            >
              <optgroup label="Robos Establecidos">
                {ESTABLISHED_ROBBERIES.map((r) => (
                  <option key={r.name} value={r.name}>
                    {r.name} ({r.minRobbers}–{r.maxRobbers} ladrones)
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
            <label htmlFor="crime-type">Tipo de delito (editable)</label>
            <input
              id="crime-type"
              className="input"
              value={crimeType}
              onChange={(e) => setCrimeType(e.target.value)}
              placeholder="Ej. Banco Estado (Fleeca)"
              required
            />
          </div>
        </div>

        {/* Prominent Bajo / Medio / Alto Caliber Selector */}
        <div className="field">
          <label>Tipo de calibre (obligatorio en /133)</label>
          <div className="grid-3" role="radiogroup" aria-label="Tipo de calibre">
            {CALIBER_TIERS.map((tier) => {
              const selected = weaponCaliber === tier.value;
              const exceeds =
                Boolean(establishedRule) &&
                tier.rank > (establishedRule?.maxCaliberRank ?? 3);
              return (
                <button
                  type="button"
                  key={tier.value}
                  role="radio"
                  aria-checked={selected}
                  className={`choice-card ${
                    selected ? (exceeds ? "selected-loss" : "selected-neutral") : ""
                  }`}
                  onClick={() => setWeaponCaliber(tier.value)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    padding: "10px 14px",
                  }}
                >
                  <span style={{ fontWeight: 700, fontSize: 13.5 }}>
                    Calibre {tier.label}
                  </span>
                  <span style={{ fontSize: 11.5, opacity: 0.78 }}>{tier.hint}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Sleek single-line normative summary instead of boxed card */}
        {establishedRule && (
          <div className="spec-strip">
            <span>
              Ladrones: <strong>{establishedRule.minRobbers}–{establishedRule.maxRobbers}</strong>
            </span>
            <span>
              Polis mín.: <strong>{establishedRule.minPolice}</strong>
            </span>
            <span>
              Rehenes: <strong>{establishedRule.hostagesLabel}</strong>
            </span>
            <span>
              Casco: <strong>{establishedRule.helmetRule}</strong>
            </span>
            <span>
              Cateo: <strong>{establishedRule.canLootDownedPolice ? "Sí" : "No"}</strong>
            </span>
            <span>
              Refuerzos &gt;25m: <strong>{establishedRule.reinforcementsAfter25m}</strong>
            </span>
            {needsBag && (
              <span style={{ color: "var(--amber)", display: "inline-flex", alignItems: "center", gap: 5 }}>
                <Backpack size={13} /> Bolso obligatorio
              </span>
            )}
          </div>
        )}

        {otherRule && (
          <div className="spec-strip">
            <span>
              <strong>{otherRule.name}</strong> ({otherRule.sectionRef})
            </span>
            <span>{otherRule.keyRequirements}</span>
            <span>
              Calibre: <strong>{otherRule.maxCaliber}</strong>
            </span>
          </div>
        )}

        {(countWarning || caliberWarning) && (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {countWarning && (
              <div
                style={{
                  fontSize: 12.5,
                  color: "#fca5a5",
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <AlertTriangle size={14} />
                {countWarning}
              </div>
            )}
            {caliberWarning && (
              <div
                style={{
                  fontSize: 12.5,
                  color: "#fca5a5",
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <AlertTriangle size={14} />
                {caliberWarning}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Section 2: Participantes & Ubicación */}
      <div className="section-block" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <div className="grid-2">
          <div className="field">
            <label htmlFor="participant-count">Cantidad de integrantes</label>
            <input
              id="participant-count"
              type="number"
              min={1}
              max={50}
              className="input mono"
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
            <label htmlFor="nickname-input">Apodos de los integrantes participantes</label>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                {membersSource === "discord_guild"
                  ? `${members.length} en Discord AOD`
                  : `${members.length} registrados`}
              </span>
              {onRefreshMembers && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleRefresh}
                  disabled={refreshing}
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
              placeholder="Buscar integrante de AOD o escribir apodo y presionar Enter"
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
              className="chip-row"
              style={{
                marginTop: 6,
                maxHeight: 108,
                overflowY: "auto",
                paddingTop: 4,
              }}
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
          )}

          {membersWarning && (
            <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
              {membersWarning}
            </div>
          )}
        </div>
      </div>

      {/* Section 3: Vestimenta, Vehículo y Entorno */}
      <div className="section-block" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        <div className="grid-3">
          <div className="field">
            <label htmlFor="clothing-color">Color de vestimenta</label>
            <input
              id="clothing-color"
              className="input"
              value={clothingColor}
              onChange={(e) => setClothingColor(e.target.value)}
              placeholder="Ej. Vestimenta oficial AOD"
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
              placeholder="Ej. Kamacho, Kuruma"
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
          <label>Vista previa del entorno (/133)</label>
          <div className="code-box">{previewText}</div>
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", paddingTop: 4 }}>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={submitting}
            style={{ padding: "12px 24px", fontSize: 14 }}
          >
            <Play size={16} />
            {submitting
              ? "Iniciando procedimiento..."
              : "Enviar entorno e iniciar cronómetro"}
          </button>
        </div>
      </div>
    </form>
  );
}
