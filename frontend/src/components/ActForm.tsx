import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  Backpack,
  Check,
  Copy,
  MapPin,
  Play,
  Plus,
  RefreshCw,
  Send,
  X,
} from "lucide-react";

import { describeZoneFromY, findPostalByCode } from "../data/nacionMapData";
import {
  CALIBER_TIERS,
  ESTABLISHED_ROBBERIES,
  OTHER_ILLEGAL_ROLES,
  caliberRank,
  findEstablishedRobbery,
  findOtherIllegalRole,
  resolveInternalAodChannel,
  type CaliberTier,
} from "../data/robberyRules";
import type { DiscordChannelConfig, MemberSummary, StartActPayload } from "../types";
import { buildEntornoPreview, isGangWarCrime } from "../utils/formatters";

interface ActFormProps {
  defaultNickname: string;
  initialCrimeType?: string;
  initialPostalCode?: string;
  initialCaliber?: CaliberTier;
  members: MemberSummary[];
  membersSource?: "discord_guild" | "local_db";
  membersWarning?: string;
  defaultChannel?: DiscordChannelConfig | null;
  onRefreshMembers?: () => Promise<void>;
  onOpenMapAtPostal?: (postalCode: string) => void;
  onStart: (payload: StartActPayload, autoCopiedEntorno: boolean) => Promise<void>;
}

export function ActForm({
  defaultNickname,
  initialCrimeType,
  initialPostalCode,
  initialCaliber,
  members,
  membersSource = "local_db",
  membersWarning = "",
  defaultChannel = null,
  onRefreshMembers,
  onOpenMapAtPostal,
  onStart,
}: ActFormProps) {
  const [crimeType, setCrimeType] = useState(initialCrimeType || "Tiendas (24/7)");
  const [customMode, setCustomMode] = useState(false);
  const [weaponCaliber, setWeaponCaliber] = useState<CaliberTier>("Bajo");
  const [participantCount, setParticipantCount] = useState(2);
  const [nicknames, setNicknames] = useState<string[]>(
    defaultNickname ? [defaultNickname] : [],
  );
  const [nicknameInput, setNicknameInput] = useState("");
  const [clothingColor, setClothingColor] = useState("Negro y rojo");
  const [rivalClothingColor, setRivalClothingColor] = useState("");
  const [vehicleModel, setVehicleModel] = useState("");
  const [vehicleColor, setVehicleColor] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [refreshing, setRefreshing] = useState(false);
  const [copiedPreview, setCopiedPreview] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectCrimePreset = (name: string) => {
    setCustomMode(false);
    setCrimeType(name);
    if (isGangWarCrime(name)) {
      setClothingColor("Rojo");
    } else if (clothingColor === "Rojo") {
      setClothingColor("Negro y rojo");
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

  useEffect(() => {
    if (initialCrimeType) {
      selectCrimePreset(initialCrimeType);
    }
  }, [initialCrimeType]);

  useEffect(() => {
    if (initialPostalCode) {
      setPostalCode(initialPostalCode);
    }
  }, [initialPostalCode]);

  useEffect(() => {
    if (initialCaliber) {
      setWeaponCaliber(initialCaliber);
    }
  }, [initialCaliber]);

  const matchedPostal = findPostalByCode(postalCode);
  const matchedPostalZone = matchedPostal ? describeZoneFromY(matchedPostal[2]) : null;

  const establishedRule = findEstablishedRobbery(crimeType);
  const otherRule = findOtherIllegalRole(crimeType);
  const internalChannel = resolveInternalAodChannel(crimeType);

  const effectiveCount = Math.max(participantCount, nicknames.length);
  const countWarning =
    establishedRule &&
    (effectiveCount < establishedRule.minRobbers ||
      effectiveCount > establishedRule.maxRobbers)
      ? `Normativa: ${establishedRule.name} permite ${establishedRule.minRobbers}–${establishedRule.maxRobbers} ladrones (actual: ${effectiveCount}).`
      : null;

  const needsBag =
    weaponCaliber === "Medio" ||
    weaponCaliber === "Alto" ||
    Boolean(establishedRule?.requiresBag);

  const caliberWarning =
    establishedRule && caliberRank(weaponCaliber) > establishedRule.maxCaliberRank
      ? `Normativa: ${establishedRule.name} permite hasta calibre ${establishedRule.maxCaliber} (elegido: ${weaponCaliber}).`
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

  const isGangWar = isGangWarCrime(crimeType);

  const previewText = buildEntornoPreview({
    crimeType,
    participantCount: Math.max(participantCount, nicknames.length || 1),
    clothingColor,
    rivalClothingColor,
    vehicleModel,
    vehicleColor,
    postalCode,
    weaponCaliber,
  });

  const handleCopyPreview = async () => {
    try {
      await navigator.clipboard.writeText(previewText);
      setCopiedPreview(true);
      window.setTimeout(() => setCopiedPreview(false), 2000);
    } catch {
      // Clipboard unavailable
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
    if (isGangWar) {
      if (!postalCode.trim() || !clothingColor.trim() || !rivalClothingColor.trim()) {
        setError(
          "Para Guerra de Bandas complete el código postal (CP), color de nuestra banda y color de la otra banda.",
        );
        return;
      }
    } else if (
      !clothingColor.trim() ||
      !vehicleModel.trim() ||
      !vehicleColor.trim() ||
      !postalCode.trim()
    ) {
      setError(
        "Complete código postal (CP), vestimenta, modelo y color del vehículo.",
      );
      return;
    }

    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(previewText);
        copied = true;
      }
    } catch {
      copied = false;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      await onStart(
        {
          crime_type: crimeType.trim(),
          participant_count: Math.max(participantCount, finalNicknames.length),
          participant_nicknames: finalNicknames,
          clothing_color: clothingColor.trim(),
          rival_clothing_color: isGangWar ? rivalClothingColor.trim() : "",
          vehicle_model: isGangWar ? "" : vehicleModel.trim(),
          vehicle_color: isGangWar ? "" : vehicleColor.trim(),
          postal_code: postalCode.trim(),
          weapon_caliber: weaponCaliber.trim(),
        },
        copied,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo iniciar el acto delictual.",
      );
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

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

  const isKnownPreset = !customMode && Boolean(establishedRule || otherRule);

  return (
    <form onSubmit={handleSubmit}>
      {error && (
        <div className="alert-banner alert-error" style={{ marginBottom: 18 }}>
          {error}
        </div>
      )}

      <div className="op-workspace">
        {/* LEFT COLUMN: Clean, zero-redundancy operational inputs */}
        <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
          <div>
            <div className="section-eyebrow">Despacho táctico · AOD MC</div>
            <h2 className="page-heading">Nuevo Acto Delictual</h2>
            <p className="page-sub">
              Complete los datos esenciales del entorno. Al iniciar, el texto /133 se copia
              automáticamente al portapapeles y comienza el cronómetro.
            </p>
          </div>

          {/* Crime + CP + Count */}
          <div className="grid-3">
            <div className="field" style={{ gridColumn: "span 1" }}>
              <label htmlFor="crime-select">Tipo de delito</label>
              <select
                id="crime-select"
                className="select"
                value={isKnownPreset ? crimeType : "__custom__"}
                onChange={(e) => {
                  if (e.target.value === "__custom__") {
                    setCustomMode(true);
                    setCrimeType("");
                  } else {
                    selectCrimePreset(e.target.value);
                  }
                }}
              >
                <optgroup label="Robos Establecidos">
                  {ESTABLISHED_ROBBERIES.map((r) => (
                    <option key={r.name} value={r.name}>
                      {r.name} ({r.minRobbers}–{r.maxRobbers})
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
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                <label htmlFor="postal-code">Código Postal (CP)</label>
                {onOpenMapAtPostal && (
                  <button
                    type="button"
                    onClick={() => onOpenMapAtPostal(postalCode.trim())}
                    style={{
                      background: "none",
                      border: "none",
                      color: "var(--amber)",
                      fontSize: 11,
                      fontWeight: 600,
                      cursor: "pointer",
                      padding: 0,
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 3,
                    }}
                  >
                    <MapPin size={11} />
                    {postalCode.trim() ? "Ver en mapa" : "Elegir en mapa"}
                  </button>
                )}
              </div>
              <input
                id="postal-code"
                className="input mono"
                value={postalCode}
                onChange={(e) => setPostalCode(e.target.value)}
                placeholder="Ej. 7050"
                required
              />
              {matchedPostalZone && (
                <small
                  className="mono"
                  style={{
                    fontSize: 10.5,
                    color: matchedPostalZone.isNorth ? "#f8b4b8" : "var(--text-muted)",
                    marginTop: 2,
                  }}
                >
                  {matchedPostalZone.isNorth
                    ? "▲ Zona Norte · Alto calibre y cascos OK"
                    : "● Ciudad / Sur · Bajo/Medio calibre"}
                </small>
              )}
            </div>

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
          </div>

          {!isKnownPreset && (
            <div className="field">
              <label htmlFor="crime-type">Nombre personalizado del delito</label>
              <input
                id="crime-type"
                className="input"
                value={crimeType}
                onChange={(e) => setCrimeType(e.target.value)}
                placeholder="Ej. Interceptación en ruta norte"
                required
              />
            </div>
          )}

          {/* Flat Segmented Caliber Control (no bulky cards) */}
          <div className="field">
            <label>Calibre declarado en /133</label>
            <div className="segmented" role="radiogroup" aria-label="Tipo de calibre">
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
                    className={`seg-btn ${
                      selected ? (exceeds ? "active-loss" : "active-amber") : ""
                    }`}
                    onClick={() => setWeaponCaliber(tier.value)}
                  >
                    <span>Calibre {tier.label}</span>
                    <small>{tier.hint}</small>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Clothing + Rival (Gang War) OR Clothing + Vehicle (Standard) */}
          {isGangWar ? (
            <div className="grid-2">
              <div className="field">
                <label htmlFor="clothing-color">Color de vestimenta nuestra banda (AOD)</label>
                <input
                  id="clothing-color"
                  className="input"
                  value={clothingColor}
                  onChange={(e) => setClothingColor(e.target.value)}
                  placeholder="Ej. Rojo"
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="rival-clothing-color">Color de vestimenta de la otra banda</label>
                <input
                  id="rival-clothing-color"
                  className="input"
                  value={rivalClothingColor}
                  onChange={(e) => setRivalClothingColor(e.target.value)}
                  placeholder="Ej. Azul, Verde, Morado, Negro..."
                  required
                />
              </div>
            </div>
          ) : (
            <div className="grid-3">
              <div className="field">
                <label htmlFor="clothing-color">Vestimenta</label>
                <input
                  id="clothing-color"
                  className="input"
                  value={clothingColor}
                  onChange={(e) => setClothingColor(e.target.value)}
                  placeholder="Ej. Negro y rojo"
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
          )}

          {/* Participants */}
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
              <label htmlFor="nickname-input">Apodos de los integrantes</label>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span className="mono" style={{ fontSize: 11, color: "var(--text-muted)" }}>
                  {membersSource === "discord_guild"
                    ? `${members.length} en Discord AOD`
                    : `${members.length} en lista`}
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
                placeholder="Buscar miembro AOD o escribir apodo y presionar Enter"
              />
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => addNickname(nicknameInput)}
              >
                <Plus size={14} />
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
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {availableMembers.length > 0 && (
              <div
                className="chip-row"
                style={{
                  marginTop: 4,
                  maxHeight: 92,
                  overflowY: "auto",
                  paddingTop: 2,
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
              <div
                className="alert-banner alert-error"
                style={{ marginTop: 6, padding: "8px 11px", fontSize: 12 }}
              >
                <span style={{ display: "flex", alignItems: "flex-start", gap: 7 }}>
                  <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>{membersWarning}</span>
                </span>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Sticky Live /133 Preview + Normativa + Start Action */}
        <aside className="op-aside">
          <div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 8,
              }}
            >
              <span className="section-eyebrow" style={{ margin: 0 }}>
                {isGangWar ? "Entorno único · /133 Guerra de Bandas" : "Vista previa · /133"}
              </span>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={handleCopyPreview}
              >
                {copiedPreview ? <Check size={12} /> : <Copy size={12} />}
                {copiedPreview ? "Copiado" : "Copiar"}
              </button>
            </div>
            <div className="code-box">{previewText}</div>
          </div>

          {establishedRule && (
            <div className="spec-list">
              <div className="spec-cell">
                <span>Ladrones</span>
                <strong className="mono">
                  {establishedRule.minRobbers}–{establishedRule.maxRobbers}
                </strong>
              </div>
              <div className="spec-cell">
                <span>Polis mín.</span>
                <strong className="mono">{establishedRule.minPolice}</strong>
              </div>
              <div className="spec-cell">
                <span>Rehenes máx.</span>
                <strong>{establishedRule.hostagesLabel}</strong>
              </div>
              <div className="spec-cell">
                <span>Casco</span>
                <strong>{establishedRule.helmetRule}</strong>
              </div>
              <div className="spec-cell">
                <span>Cateo a polis</span>
                <strong style={{ color: establishedRule.canLootDownedPolice ? "var(--emerald)" : "#f8b4b8" }}>
                  {establishedRule.canLootDownedPolice ? "Permitido" : "Prohibido"}
                </strong>
              </div>
              <div className="spec-cell">
                <span>Refuerzos &gt;25m</span>
                <strong className="mono">{establishedRule.reinforcementsAfter25m}</strong>
              </div>
            </div>
          )}

          {otherRule && (
            <div className="spec-strip" style={{ flexDirection: "column", alignItems: "flex-start", gap: 4 }}>
              <strong>
                {otherRule.name} ({otherRule.sectionRef})
              </strong>
              <span>{otherRule.keyRequirements}</span>
              <span>
                Calibre: <strong>{otherRule.maxCaliber}</strong>
              </span>
            </div>
          )}

          {needsBag && (
            <div
              style={{
                fontSize: 12,
                color: "var(--amber)",
                display: "flex",
                alignItems: "center",
                gap: 7,
                fontWeight: 600,
              }}
            >
              <Backpack size={14} />
              Bolso obligatorio para calibre Medio o Alto (#sec-12).
            </div>
          )}

          {(countWarning || caliberWarning) && (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {countWarning && (
                <div className="alert-banner alert-error" style={{ padding: "8px 11px", fontSize: 12 }}>
                  <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <AlertTriangle size={13} />
                    {countWarning}
                  </span>
                </div>
              )}
              {caliberWarning && (
                <div className="alert-banner alert-error" style={{ padding: "8px 11px", fontSize: 12 }}>
                  <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <AlertTriangle size={13} />
                    {caliberWarning}
                  </span>
                </div>
              )}
            </div>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: 10, paddingTop: 4 }}>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting}
              style={{ width: "100%", padding: "12px 18px", fontSize: 13.5 }}
            >
              <Play size={15} />
              {submitting
                ? "Iniciando procedimiento..."
                : "Enviar entorno e iniciar cronómetro"}
            </button>

            <div
              className="mono"
              style={{
                fontSize: 11,
                color: "var(--text-muted)",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                <Send size={11} color="var(--crimson)" />
                Bitácora:
              </span>
              <strong style={{ color: "var(--text-secondary)" }}>
                {defaultChannel
                  ? `${defaultChannel.name}${defaultChannel.channel_id ? ` · ${defaultChannel.channel_id}` : ""}`
                  : "Canal 1509715831066722544"}
              </strong>
            </div>

            {internalChannel && (
              <div
                className="mono"
                style={{
                  fontSize: 11,
                  color: "var(--text-muted)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                  <Send size={11} color="var(--amber)" />
                  AOD Interno:
                </span>
                <strong style={{ color: "var(--amber)" }}>
                  {internalChannel.label} · {internalChannel.channelId}
                </strong>
              </div>
            )}
          </div>
        </aside>
      </div>
    </form>
  );
}
