import { useState, type FormEvent } from "react";
import { Play, Plus, Radio, RefreshCw, Send, Users, X } from "lucide-react";

import type { DiscordChannelConfig, MemberSummary, StartActPayload } from "../types";
import { buildEntornoPreview } from "../utils/formatters";

const CRIME_PRESETS = [
  "24/7",
  "Banco Fleeca",
  "Banco Central",
  "Extracción de droga",
  "Joyería",
  "Tienda de armas",
];

interface ActFormProps {
  defaultNickname: string;
  members: MemberSummary[];
  membersSource?: "discord_guild" | "local_db";
  membersWarning?: string;
  defaultChannel?: DiscordChannelConfig | null;
  onRefreshMembers?: () => Promise<void>;
  onStart: (payload: StartActPayload) => Promise<void>;
}

export function ActForm({
  defaultNickname,
  members,
  membersSource = "local_db",
  membersWarning = "",
  defaultChannel = null,
  onRefreshMembers,
  onStart,
}: ActFormProps) {
  const [crimeType, setCrimeType] = useState("24/7");
  const [participantCount, setParticipantCount] = useState(2);
  const [nicknames, setNicknames] = useState<string[]>(
    defaultNickname ? [defaultNickname] : [],
  );
  const [nicknameInput, setNicknameInput] = useState("");
  const [clothingColor, setClothingColor] = useState("Negro y rojo");
  const [vehicleModel, setVehicleModel] = useState("");
  const [vehicleColor, setVehicleColor] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo iniciar el acto delictual.",
      );
    } finally {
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
            <label htmlFor="crime-type">Tipo de delito</label>
            <div className="chip-row" style={{ marginBottom: 6 }}>
              {CRIME_PRESETS.map((preset) => (
                <button
                  type="button"
                  key={preset}
                  className={`chip ${crimeType === preset ? "selected" : ""}`}
                  onClick={() => setCrimeType(preset)}
                >
                  {preset}
                </button>
              ))}
            </div>
            <input
              id="crime-type"
              className="input"
              value={crimeType}
              onChange={(e) => setCrimeType(e.target.value)}
              placeholder="Ej. 24/7, Banco Fleeca, Banco Central, Extracción de droga"
              required
            />
          </div>

          <div className="grid-2">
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
              <label htmlFor="clothing-color">Color de vestimenta</label>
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
