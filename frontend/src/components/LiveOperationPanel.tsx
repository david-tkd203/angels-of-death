import { useEffect, useState, type DragEvent, type FormEvent } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  Flag,
  ImagePlus,
  Maximize2,
  Minus,
  Plus,
  Trash2,
  Users,
  Video,
  X,
} from "lucide-react";

import {
  CALIBER_TIERS,
  ESTABLISHED_ROBBERIES,
  OTHER_ILLEGAL_ROLES,
  findEstablishedRobbery,
  findOtherIllegalRole,
} from "../data/robberyRules";
import type { ActEvidenceImage, CriminalAct, MemberSummary, UpdateActPayload } from "../types";
import { formatStopwatch, isGangWarCrime } from "../utils/formatters";

const QUICK_LOOT = ["Lingotes de oro", "Coca leaf", "Joyas", "Bolsas de dinero"];

interface LiveOperationPanelProps {
  act: CriminalAct;
  members?: MemberSummary[];
  autoCopiedNotice?: boolean;
  onAddLoot: (name: string, quantity: number) => Promise<void>;
  onUpdateLoot: (itemId: number, quantity: number) => Promise<void>;
  onDeleteLoot: (itemId: number) => Promise<void>;
  onToggleAlert133: (used: boolean, text: string) => Promise<void>;
  onUploadEvidence?: (files: File[], caption: string) => Promise<void>;
  onDeleteEvidence?: (imageId: number) => Promise<void>;
  onUpdateAct?: (payload: UpdateActPayload) => Promise<void>;
  onOpenFinishModal: () => void;
  onDiscardAct?: () => Promise<void>;
}

export function LiveOperationPanel({
  act,
  members = [],
  autoCopiedNotice = false,
  onAddLoot,
  onUpdateLoot,
  onDeleteLoot,
  onToggleAlert133,
  onUploadEvidence,
  onDeleteEvidence,
  onUpdateAct,
  onOpenFinishModal,
  onDiscardAct,
}: LiveOperationPanelProps) {
  const [elapsedSeconds, setElapsedSeconds] = useState(() =>
    Math.max(0, Math.floor((Date.now() - Date.parse(act.started_at)) / 1000)),
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [lootName, setLootName] = useState("");
  const [lootQty, setLootQty] = useState(1);
  const [lootBusy, setLootBusy] = useState(false);
  const [alert133Draft, setAlert133Draft] = useState(act.alert_133_text);
  const [alertBusy, setAlertBusy] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<ActEvidenceImage | null>(null);
  const [editingCrime, setEditingCrime] = useState(false);
  const [crimeDraft, setCrimeDraft] = useState(act.crime_type);
  const [cpDraft, setCpDraft] = useState(act.postal_code);
  const [caliberDraft, setCaliberDraft] = useState(act.weapon_caliber || "Bajo");
  const [vehicleModelDraft, setVehicleModelDraft] = useState(act.vehicle_model || "");
  const [vehicleColorDraft, setVehicleColorDraft] = useState(act.vehicle_color || "");
  const [clothingDraft, setClothingDraft] = useState(act.clothing_color || "Negro y rojo");
  const [rivalClothingDraft, setRivalClothingDraft] = useState(act.rival_clothing_color || "");
  const [nicknamesDraft, setNicknamesDraft] = useState<string[]>(act.participant_nicknames || []);
  const [participantCountDraft, setParticipantCountDraft] = useState(act.participant_count || 1);
  const [nickInputDraft, setNickInputDraft] = useState("");
  const [savingCrime, setSavingCrime] = useState(false);

  useEffect(() => {
    setCrimeDraft(act.crime_type);
    setCpDraft(act.postal_code);
    setCaliberDraft(act.weapon_caliber || "Bajo");
    setVehicleModelDraft(act.vehicle_model || "");
    setVehicleColorDraft(act.vehicle_color || "");
    setClothingDraft(act.clothing_color || "Negro y rojo");
    setRivalClothingDraft(act.rival_clothing_color || "");
    setNicknamesDraft(act.participant_nicknames || []);
    setParticipantCountDraft(act.participant_count || 1);
  }, [
    act.crime_type,
    act.postal_code,
    act.weapon_caliber,
    act.vehicle_model,
    act.vehicle_color,
    act.clothing_color,
    act.rival_clothing_color,
    act.participant_nicknames,
    act.participant_count,
  ]);

  useEffect(() => {
    setAlert133Draft(act.alert_133_text);
  }, [act.alert_133_text]);

  useEffect(() => {
    const compute = () =>
      Math.max(0, Math.floor((Date.now() - Date.parse(act.started_at)) / 1000));
    setElapsedSeconds(compute());
    const interval = window.setInterval(() => setElapsedSeconds(compute()), 1000);
    return () => window.clearInterval(interval);
  }, [act.started_at]);

  // Allow Ctrl+V pasting of screenshots directly during an active operation
  useEffect(() => {
    if (!onUploadEvidence) return;
    const handlePaste = (event: ClipboardEvent) => {
      const items = event.clipboardData?.items;
      if (!items) return;
      const imageFiles: File[] = [];
      for (const item of Array.from(items)) {
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) imageFiles.push(file);
        }
      }
      if (imageFiles.length > 0) {
        event.preventDefault();
        void handleFilesUpload(imageFiles, "Captura del procedimiento");
      }
    };
    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onUploadEvidence, act.id]);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 2200);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleLootSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!lootName.trim() || lootQty < 1) return;
    setLootBusy(true);
    try {
      await onAddLoot(lootName.trim(), lootQty);
      setLootName("");
      setLootQty(1);
    } finally {
      setLootBusy(false);
    }
  };

  const handleActivate133 = async () => {
    setAlertBusy(true);
    try {
      await onToggleAlert133(true, alert133Draft);
      await copyText("133", alert133Draft);
    } finally {
      setAlertBusy(false);
    }
  };

  const handleDeactivate133 = async () => {
    setAlertBusy(true);
    try {
      await onToggleAlert133(false, alert133Draft);
    } finally {
      setAlertBusy(false);
    }
  };

  const handleFilesUpload = async (fileList: File[] | FileList | null, caption: string) => {
    if (!onUploadEvidence || !fileList) return;
    const files = Array.from(fileList).filter((f) => f.type.startsWith("image/") || f.name);
    if (files.length === 0) return;
    setPhotoError(null);
    setUploadingPhoto(true);
    try {
      await onUploadEvidence(files.slice(0, 10), caption);
    } catch (err) {
      setPhotoError(
        err instanceof Error ? err.message : "No se pudo subir la fotografía.",
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files?.length) {
      void handleFilesUpload(e.dataTransfer.files, "Evidencia del procedimiento");
    }
  };

  const addLiveNickname = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    if (nicknamesDraft.some((n) => n.toLowerCase() === clean.toLowerCase())) {
      setNickInputDraft("");
      return;
    }
    const next = [...nicknamesDraft, clean];
    setNicknamesDraft(next);
    if (next.length > participantCountDraft) setParticipantCountDraft(next.length);
    setNickInputDraft("");
  };

  const handleSaveLiveCrime = async () => {
    if (!onUpdateAct || !crimeDraft.trim()) return;
    const finalNicks =
      nickInputDraft.trim() &&
      !nicknamesDraft.some((n) => n.toLowerCase() === nickInputDraft.trim().toLowerCase())
        ? [...nicknamesDraft, nickInputDraft.trim()]
        : nicknamesDraft;
    if (finalNicks.length === 0) return;

    const draftGangWar = isGangWarCrime(crimeDraft);
    setSavingCrime(true);
    try {
      await onUpdateAct({
        crime_type: crimeDraft.trim(),
        postal_code: cpDraft.trim(),
        weapon_caliber: caliberDraft.trim(),
        clothing_color: clothingDraft.trim(),
        rival_clothing_color: draftGangWar ? rivalClothingDraft.trim() : "",
        vehicle_model: draftGangWar ? "" : vehicleModelDraft.trim(),
        vehicle_color: draftGangWar ? "" : vehicleColorDraft.trim(),
        participant_nicknames: finalNicks,
        participant_count: Math.max(participantCountDraft, finalNicks.length),
      });
      setNickInputDraft("");
      setEditingCrime(false);
    } finally {
      setSavingCrime(false);
    }
  };

  const liveMemberSuggestions = members
    .filter((m) => !nicknamesDraft.some((n) => n.toLowerCase() === m.display_nickname.toLowerCase()))
    .filter((m) => {
      const q = nickInputDraft.trim().toLowerCase();
      if (!q) return true;
      return (
        m.display_nickname.toLowerCase().includes(q) ||
        m.discord_username.toLowerCase().includes(q)
      );
    })
    .slice(0, 8);

  const isKnownCrimeDraft = Boolean(
    findEstablishedRobbery(crimeDraft) || findOtherIllegalRole(crimeDraft),
  );

  const isGangWar = isGangWarCrime(act.crime_type);
  const robberyRule = findEstablishedRobbery(act.crime_type);
  const past10Min = elapsedSeconds >= 600;
  const past25Min = elapsedSeconds >= 1500;
  const remainingTo25Min = Math.max(0, 1500 - elapsedSeconds);
  const photoCount = act.evidence_images?.length || 0;

  return (
    <div>
      {autoCopiedNotice && (
        <div className="alert-banner alert-success" style={{ marginBottom: 16 }}>
          <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <CheckCircle2 size={15} />
            Entorno /133 copiado al portapapeles. Pégalo en el chat del juego (T).
          </span>
        </div>
      )}

      {/* Live Stopwatch Header */}
      <div className="stopwatch-hero">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8, flexWrap: "wrap" }}>
            <span className="pulse-dot crimson" />
            {act.operation_code && (
              <button
                type="button"
                className="badge badge-amber mono"
                onClick={() => copyText("opcode", act.operation_code)}
                title="Clic para copiar código de operación"
                style={{ cursor: "pointer", fontSize: 11.5, fontWeight: 700 }}
              >
                {copiedKey === "opcode" ? `✓ ${act.operation_code}` : act.operation_code}
              </button>
            )}
            <span
              className="mono"
              style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: "0.08em", color: "#f8b4b8" }}
            >
              EN CURSO · CP {act.postal_code}
            </span>
            {act.weapon_caliber && (
              <span className="badge badge-amber">Calibre {act.weapon_caliber}</span>
            )}
            <span className={`badge ${photoCount > 0 ? "badge-emerald" : "badge-neutral"}`}>
              <Camera size={11} />
              {photoCount === 0
                ? "Sin fotos cargadas"
                : `${photoCount} ${photoCount === 1 ? "foto lista" : "fotos listas"}`}
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <h2 className="page-heading" style={{ fontSize: 30 }}>
              {act.crime_type}
            </h2>
            {onUpdateAct && !editingCrime && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setEditingCrime(true)}
                title="Modificar delito, vehículo, integrantes, CP o calibre en vivo y actualizar /133"
              >
                <Edit3 size={12} />
                Editar en vivo (auto / equipo / delito)
              </button>
            )}
          </div>

          {editingCrime && onUpdateAct && (
            <div
              style={{
                marginTop: 12,
                padding: "14px 16px",
                background: "var(--bg-surface)",
                border: "1px solid var(--border-strong)",
                borderLeft: "2px solid var(--crimson)",
                borderRadius: "var(--radius-sm)",
                display: "flex",
                flexDirection: "column",
                gap: 12,
                maxWidth: 720,
              }}
            >
              <div className="grid-3" style={{ gap: 10 }}>
                <div className="field">
                  <label htmlFor="live-crime-select">Tipo de delito</label>
                  <select
                    id="live-crime-select"
                    className="select"
                    value={isKnownCrimeDraft ? crimeDraft : "__custom__"}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === "__custom__") {
                        setCrimeDraft("");
                      } else {
                        setCrimeDraft(val);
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
                  <label htmlFor="live-cp-edit">CP</label>
                  <input
                    id="live-cp-edit"
                    className="input mono"
                    value={cpDraft}
                    onChange={(e) => setCpDraft(e.target.value)}
                  />
                </div>

                <div className="field">
                  <label htmlFor="live-caliber-edit">Calibre</label>
                  <select
                    id="live-caliber-edit"
                    className="select"
                    value={
                      CALIBER_TIERS.some((t) => t.value === caliberDraft)
                        ? caliberDraft
                        : "Bajo"
                    }
                    onChange={(e) => setCaliberDraft(e.target.value)}
                  >
                    {CALIBER_TIERS.map((t) => (
                      <option key={t.value} value={t.value}>
                        Calibre {t.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {!isKnownCrimeDraft && (
                <div className="field">
                  <label htmlFor="live-crime-custom">Nombre personalizado</label>
                  <input
                    id="live-crime-custom"
                    className="input"
                    value={crimeDraft}
                    onChange={(e) => setCrimeDraft(e.target.value)}
                    placeholder="Ej. Robo a Casa"
                  />
                </div>
              )}

              {/* Live Vehicle & Clothing Change */}
              {isGangWarCrime(crimeDraft) ? (
                <div className="grid-2" style={{ gap: 10 }}>
                  <div className="field">
                    <label htmlFor="live-cloth-gw">Vestimenta propia</label>
                    <input
                      id="live-cloth-gw"
                      className="input"
                      value={clothingDraft}
                      onChange={(e) => setClothingDraft(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="live-rival-gw">Vestimenta banda rival</label>
                    <input
                      id="live-rival-gw"
                      className="input"
                      value={rivalClothingDraft}
                      onChange={(e) => setRivalClothingDraft(e.target.value)}
                    />
                  </div>
                </div>
              ) : (
                <div className="grid-3" style={{ gap: 10 }}>
                  <div className="field">
                    <label htmlFor="live-veh-model">Vehículo (cambio en vivo)</label>
                    <input
                      id="live-veh-model"
                      className="input"
                      value={vehicleModelDraft}
                      onChange={(e) => setVehicleModelDraft(e.target.value)}
                      placeholder="Ej. Kamacho"
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="live-veh-color">Color del vehículo</label>
                    <input
                      id="live-veh-color"
                      className="input"
                      value={vehicleColorDraft}
                      onChange={(e) => setVehicleColorDraft(e.target.value)}
                      placeholder="Ej. Negro mate"
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="live-cloth">Vestimenta</label>
                    <input
                      id="live-cloth"
                      className="input"
                      value={clothingDraft}
                      onChange={(e) => setClothingDraft(e.target.value)}
                    />
                  </div>
                </div>
              )}

              {/* Live Participants Change */}
              <div className="field">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <label>Integrantes en el procedimiento ({nicknamesDraft.length})</label>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}>
                    <span style={{ color: "var(--text-muted)" }}>Total:</span>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      className="input mono"
                      style={{ width: 62, padding: "4px 7px" }}
                      value={participantCountDraft}
                      onChange={(e) =>
                        setParticipantCountDraft(Math.max(1, Number(e.target.value) || 1))
                      }
                    />
                  </div>
                </div>

                <div style={{ display: "flex", gap: 6 }}>
                  <input
                    className="input"
                    value={nickInputDraft}
                    onChange={(e) => setNickInputDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addLiveNickname(nickInputDraft);
                      }
                    }}
                    placeholder="Agregar integrante AOD o escribir apodo..."
                  />
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => addLiveNickname(nickInputDraft)}
                  >
                    <Plus size={13} />
                  </button>
                </div>

                <div className="chip-row" style={{ marginTop: 6 }}>
                  {nicknamesDraft.map((nick) => (
                    <span key={nick} className="chip active">
                      {nick}
                      <button
                        type="button"
                        onClick={() =>
                          setNicknamesDraft((prev) => prev.filter((n) => n !== nick))
                        }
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

                {liveMemberSuggestions.length > 0 && (
                  <div className="chip-row" style={{ marginTop: 4 }}>
                    {liveMemberSuggestions.map((m) => (
                      <button
                        key={m.discord_id}
                        type="button"
                        className="chip"
                        style={{ cursor: "pointer", fontSize: 11 }}
                        onClick={() => addLiveNickname(m.display_nickname)}
                      >
                        + {m.display_nickname}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setCrimeDraft(act.crime_type);
                    setCpDraft(act.postal_code);
                    setCaliberDraft(act.weapon_caliber || "Bajo");
                    setVehicleModelDraft(act.vehicle_model || "");
                    setVehicleColorDraft(act.vehicle_color || "");
                    setClothingDraft(act.clothing_color || "Negro y rojo");
                    setRivalClothingDraft(act.rival_clothing_color || "");
                    setNicknamesDraft(act.participant_nicknames || []);
                    setParticipantCountDraft(act.participant_count || 1);
                    setNickInputDraft("");
                    setEditingCrime(false);
                  }}
                  disabled={savingCrime}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleSaveLiveCrime}
                  disabled={savingCrime || !crimeDraft.trim() || nicknamesDraft.length === 0}
                >
                  <Check size={13} />
                  {savingCrime ? "Actualizando..." : "Aplicar cambios y actualizar /133"}
                </button>
              </div>
            </div>
          )}
          <p style={{ margin: "6px 0 0", fontSize: 13, color: "var(--text-secondary)" }}>
            {act.participant_nicknames.join(", ")}
            {isGangWar
              ? ` · Banda AOD (${act.clothing_color || "Rojo"}) vs Banda rival (${act.rival_clothing_color || "N/A"})`
              : ` · ${act.vehicle_model} (${act.vehicle_color}) · ${act.clothing_color}`}
          </p>

          {robberyRule && (
            <div
              style={{
                marginTop: 12,
                display: "flex",
                gap: 16,
                flexWrap: "wrap",
                fontSize: 12,
                color: "var(--text-muted)",
              }}
            >
              <span>
                Rehenes máx.: <strong style={{ color: "var(--text-primary)" }}>{robberyRule.hostagesLabel}</strong>
              </span>
              <span>
                Casco: <strong style={{ color: "var(--text-primary)" }}>{robberyRule.helmetRule}</strong>
              </span>
              <span>
                Cateo polis:{" "}
                <strong style={{ color: robberyRule.canLootDownedPolice ? "var(--emerald)" : "#f8b4b8" }}>
                  {robberyRule.canLootDownedPolice ? "Sí" : "No"}
                </strong>
              </span>
              {past25Min ? (
                <span style={{ color: "#f8b4b8", fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 4 }}>
                  <AlertTriangle size={12} /> &gt;25m Refuerzos ({robberyRule.reinforcementsAfter25m})
                </span>
              ) : (
                <span className="mono" style={{ color: past10Min ? "var(--amber)" : "var(--text-secondary)" }}>
                  Refuerzos ({robberyRule.reinforcementsAfter25m}) en {formatStopwatch(remainingTo25Min)}
                </span>
              )}
            </div>
          )}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 20, flexWrap: "wrap" }}>
          <div style={{ textAlign: "right" }}>
            <div
              className="mono"
              style={{
                fontSize: 10.5,
                textTransform: "uppercase",
                letterSpacing: "0.1em",
                color: "var(--text-muted)",
                display: "flex",
                alignItems: "center",
                justifyContent: "flex-end",
                gap: 5,
                marginBottom: 4,
              }}
            >
              <Clock size={11} /> Duración
            </div>
            <div className="stopwatch-digits" data-testid="live-stopwatch">
              {formatStopwatch(elapsedSeconds)}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={onOpenFinishModal}
              style={{ padding: "12px 22px", fontSize: 13.5 }}
            >
              <Flag size={15} />
              Delito terminado
            </button>
            {onDiscardAct && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ color: "var(--text-muted)", fontSize: 11.5 }}
                onClick={() => {
                  if (
                    window.confirm(
                      "¿Cancelar y descartar este procedimiento en curso sin guardarlo en el historial?",
                    )
                  ) {
                    onDiscardAct();
                  }
                }}
              >
                <X size={12} />
                Cancelar procedimiento
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Entorno copy line */}
      <div className="section-block">
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 10,
            gap: 10,
            flexWrap: "wrap",
          }}
        >
          <span className="section-eyebrow" style={{ margin: 0 }}>
            {isGangWar
              ? "Entorno único (/133 Guerra de Bandas) y captura rápida"
              : "Entorno inicial (/133) y captura rápida"}
          </span>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => copyText("gapcamsnap", "/gapcamsnap")}
              title="Copiar comando GAPCAM para foto a Discord"
            >
              {copiedKey === "gapcamsnap" ? <Check size={13} /> : <Camera size={13} />}
              {copiedKey === "gapcamsnap" ? "Copiado" : "/gapcamsnap"}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => copyText("gapcamclip", "/gapcamclip")}
              title="Copiar comando GAPCAM para clip de video"
            >
              {copiedKey === "gapcamclip" ? <Check size={13} /> : <Video size={13} />}
              {copiedKey === "gapcamclip" ? "Copiado" : "/gapcamclip"}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => copyText("entorno", act.entorno_text)}
            >
              {copiedKey === "entorno" ? <Check size={13} /> : <Copy size={13} />}
              {copiedKey === "entorno" ? "Copiado" : "Copiar /133 inicial"}
            </button>
          </div>
        </div>
        <div className="code-box">{act.entorno_text}</div>
      </div>

      {/* Pre-Finish Evidence Upload Stage (load photos BEFORE pressing Delito terminado) */}
      <div className="section-block">
        <div
          style={{
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "space-between",
            gap: 12,
            marginBottom: 12,
            flexWrap: "wrap",
          }}
        >
          <div>
            <div className="section-eyebrow">Paso previo al cierre · Arrastra, elige o pega con Ctrl+V</div>
            <h3 className="card-title" style={{ fontSize: 18 }}>
              Evidencia Fotográfica del Procedimiento
            </h3>
          </div>
          <span className="mono" style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
            {photoCount} {photoCount === 1 ? "imagen cargada" : "imágenes cargadas"} · Se adjuntan automáticamente al terminar
          </span>
        </div>

        {photoError && (
          <div className="alert-banner alert-error" style={{ marginBottom: 12 }}>
            {photoError}
          </div>
        )}

        <div
          className={`evidence-stage ${dragging ? "dragging" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
        >
          <div className="evidence-upload-actions">
            <label className="evidence-slot-btn">
              <span className="evidence-slot-icon">
                <Camera size={16} color="var(--emerald)" />
              </span>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700 }}>Foto del Botín</div>
                <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                  {uploadingPhoto ? "Subiendo..." : "Cargar evidencia del botín"}
                </div>
              </div>
              <input
                type="file"
                accept="image/*"
                aria-label="Cargar foto del botín antes de terminar"
                disabled={uploadingPhoto}
                onChange={(e) => {
                  void handleFilesUpload(e.target.files, "Botín obtenido");
                  e.target.value = "";
                }}
              />
            </label>

            <label className="evidence-slot-btn">
              <span className="evidence-slot-icon">
                <Users size={16} color="var(--amber)" />
              </span>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700 }}>Foto del Equipo</div>
                <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                  {uploadingPhoto ? "Subiendo..." : "Integrantes AOD en operativo"}
                </div>
              </div>
              <input
                type="file"
                accept="image/*"
                aria-label="Cargar foto del equipo antes de terminar"
                disabled={uploadingPhoto}
                onChange={(e) => {
                  void handleFilesUpload(e.target.files, "Equipo participante");
                  e.target.value = "";
                }}
              />
            </label>

            <label className="evidence-slot-btn">
              <span className="evidence-slot-icon">
                <ImagePlus size={16} color="var(--crimson)" />
              </span>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700 }}>Evidencia Adicional</div>
                <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                  {uploadingPhoto ? "Subiendo..." : "Seleccionar una o varias fotos"}
                </div>
              </div>
              <input
                type="file"
                accept="image/*"
                multiple
                aria-label="Cargar evidencias adicionales antes de terminar"
                disabled={uploadingPhoto}
                onChange={(e) => {
                  void handleFilesUpload(e.target.files, "Evidencia adicional");
                  e.target.value = "";
                }}
              />
            </label>
          </div>

          {photoCount > 0 ? (
            <div className="evidence-gallery-lg">
              {act.evidence_images.map((ev) => (
                <div key={ev.id} className="evidence-card-lg">
                  <img
                    src={ev.image_url}
                    alt={ev.caption || "Evidencia del procedimiento"}
                    onClick={() => setLightboxImage(ev)}
                  />
                  <div className="evidence-card-actions">
                    <button
                      type="button"
                      className="evidence-icon-btn"
                      onClick={() => setLightboxImage(ev)}
                      title="Ver en tamaño completo"
                      aria-label="Ampliar fotografía"
                    >
                      <Maximize2 size={13} />
                    </button>
                    {onDeleteEvidence && (
                      <button
                        type="button"
                        className="evidence-icon-btn danger"
                        onClick={() => onDeleteEvidence(ev.id)}
                        title="Eliminar fotografía"
                        aria-label={`Eliminar ${ev.caption || "fotografía"}`}
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                  <div className="evidence-card-bar">
                    <span className="evidence-card-caption">
                      {ev.caption || "Evidencia AOD"}
                    </span>
                    <span className="badge badge-emerald" style={{ fontSize: 10 }}>
                      Lista
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p
              style={{
                margin: "14px 0 0",
                fontSize: 12.5,
                color: "var(--text-muted)",
                textAlign: "center",
              }}
            >
              Sube aquí las capturas antes de presionar <strong>Delito terminado</strong> (también podés pegar una captura directo con <span className="mono">Ctrl+V</span>).
            </p>
          )}
        </div>
      </div>

      {/* Clean 2-column open workspace */}
      <div className="section-block grid-2" style={{ gap: 36 }}>
        {/* Left: Artículos */}
        <div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: 12,
            }}
          >
            <h3 className="card-title" style={{ fontSize: 16 }}>
              Artículos del delito
            </h3>
            <span className="mono" style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
              {act.loot_items.length} ítems
            </span>
          </div>

          <div className="chip-row" style={{ marginBottom: 12 }}>
            {QUICK_LOOT.map((item) => (
              <button
                type="button"
                key={item}
                className="chip"
                onClick={() => setLootName(item)}
              >
                + {item}
              </button>
            ))}
          </div>

          <form onSubmit={handleLootSubmit} style={{ display: "flex", gap: 8, marginBottom: 16 }}>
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
              style={{ width: 82 }}
              aria-label="Cantidad del artículo"
            />
            <button type="submit" className="btn btn-secondary" disabled={lootBusy}>
              <Plus size={15} />
              Añadir
            </button>
          </form>

          {act.loot_items.length === 0 ? (
            <p style={{ fontSize: 13, color: "var(--text-muted)", margin: "12px 0" }}>
              Sin artículos registrados todavía.
            </p>
          ) : (
            <div>
              {act.loot_items.map((item) => (
                <div
                  key={item.id}
                  className="list-row"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                    padding: "10px 4px",
                  }}
                >
                  <span style={{ fontWeight: 500, fontSize: 14 }}>{item.name}</span>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() =>
                        item.quantity > 1 && onUpdateLoot(item.id, item.quantity - 1)
                      }
                      disabled={item.quantity <= 1}
                      aria-label={`Restar ${item.name}`}
                    >
                      <Minus size={13} />
                    </button>
                    <span className="mono" style={{ minWidth: 26, textAlign: "center", fontWeight: 700, fontSize: 13 }}>
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => onUpdateLoot(item.id, item.quantity + 1)}
                      aria-label={`Sumar ${item.name}`}
                    >
                      <Plus size={13} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => onDeleteLoot(item.id)}
                      aria-label={`Eliminar ${item.name}`}
                      style={{ color: "#f87171" }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: /133 Paralelo (standard) OR Single /133 Gang War reminder */}
        {isGangWar ? (
          <div>
            <h3 className="card-title" style={{ fontSize: 16, marginBottom: 12 }}>
              Protocolo Guerra de Bandas (#sec-21)
            </h3>
            <div className="spec-strip" style={{ flexDirection: "column", alignItems: "flex-start", gap: 8 }}>
              <span>
                <strong>Entorno único /133:</strong> en Guerra de Bandas se envía solo el /133 inicial (sin segundo /133 de abatimiento).
              </span>
              <span>
                <strong>Regla clave:</strong> enfrentamiento 1 vs 1, sin policía ni 3ras ODs, rol previo obligatorio.
              </span>
              <span>
                <strong>Cierre:</strong> cateo permitido; el bando ganador queda obligado a dar atención médica.
              </span>
            </div>
          </div>
        ) : (
          <div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 12,
              }}
            >
              <h3 className="card-title" style={{ fontSize: 16 }}>
                Protocolo paralelo /133
              </h3>
              {act.alert_133_used ? (
                <span className="badge badge-amber">
                  <CheckCircle2 size={11} /> Activado
                </span>
              ) : (
                <span className="mono" style={{ fontSize: 11, color: "var(--text-muted)" }}>
                  OPCIONAL
                </span>
              )}
            </div>

            <textarea
              id="alert-133-text"
              className="textarea mono"
              value={alert133Draft}
              onChange={(e) => setAlert133Draft(e.target.value)}
              rows={4}
              style={{ marginBottom: 12, fontSize: 12.5 }}
            />

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn btn-amber"
                onClick={handleActivate133}
                disabled={alertBusy}
              >
                <AlertOctagon size={15} />
                {act.alert_133_used ? "Actualizar y copiar /133" : "Activar y copiar /133"}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => copyText("133", alert133Draft)}
              >
                {copiedKey === "133" ? <Check size={14} /> : <Copy size={14} />}
                {copiedKey === "133" ? "Copiado" : "Copiar"}
              </button>
              {act.alert_133_used && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={handleDeactivate133}
                  disabled={alertBusy}
                >
                  Desactivar
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Fullscreen Lightbox Modal */}
      {lightboxImage && (
        <div
          className="lightbox-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Vista ampliada de fotografía"
          onClick={() => setLightboxImage(null)}
        >
          <img
            src={lightboxImage.image_url}
            alt={lightboxImage.caption || "Evidencia ampliada"}
            className="lightbox-img"
            onClick={(e) => e.stopPropagation()}
          />
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span className="badge badge-neutral">
              {lightboxImage.caption || "Evidencia AOD"}
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setLightboxImage(null)}
            >
              <X size={13} />
              Cerrar vista
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
