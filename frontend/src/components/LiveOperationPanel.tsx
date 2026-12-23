import { useEffect, useState, type FormEvent } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Flag,
  Minus,
  Plus,
  Trash2,
  Video,
} from "lucide-react";

import { findEstablishedRobbery } from "../data/robberyRules";
import type { CriminalAct } from "../types";
import { formatStopwatch } from "../utils/formatters";

const QUICK_LOOT = ["Lingotes de oro", "Coca leaf", "Joyas", "Bolsas de dinero"];

interface LiveOperationPanelProps {
  act: CriminalAct;
  onAddLoot: (name: string, quantity: number) => Promise<void>;
  onUpdateLoot: (itemId: number, quantity: number) => Promise<void>;
  onDeleteLoot: (itemId: number) => Promise<void>;
  onToggleAlert133: (used: boolean, text: string) => Promise<void>;
  onOpenFinishModal: () => void;
}

export function LiveOperationPanel({
  act,
  onAddLoot,
  onUpdateLoot,
  onDeleteLoot,
  onToggleAlert133,
  onOpenFinishModal,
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

  const robberyRule = findEstablishedRobbery(act.crime_type);
  const past10Min = elapsedSeconds >= 600;
  const past25Min = elapsedSeconds >= 1500;
  const remainingTo25Min = Math.max(0, 1500 - elapsedSeconds);

  return (
    <div>
      {/* Minimalist Live Stopwatch Header */}
      <div className="stopwatch-hero">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
            <span className="pulse-dot crimson" />
            <span style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: "0.08em", color: "#fca5a5" }}>
              EN CURSO · CP {act.postal_code}
            </span>
            {act.weapon_caliber && (
              <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                · {act.weapon_caliber}
              </span>
            )}
          </div>
          <h2 style={{ margin: 0, fontSize: 26, fontWeight: 800, letterSpacing: "-0.02em" }}>
            {act.crime_type}
          </h2>
          <p style={{ margin: "6px 0 0", fontSize: 13, color: "var(--text-secondary)" }}>
            {act.participant_nicknames.join(", ")} · {act.vehicle_model} ({act.vehicle_color}) ·{" "}
            {act.clothing_color}
          </p>

          {robberyRule && (
            <div style={{ marginTop: 12, display: "flex", gap: 14, flexWrap: "wrap", fontSize: 12, color: "var(--text-muted)" }}>
              <span>Rehenes máx.: <strong style={{ color: "var(--text-primary)" }}>{robberyRule.hostagesLabel}</strong></span>
              <span>Casco: <strong style={{ color: "var(--text-primary)" }}>{robberyRule.helmetRule}</strong></span>
              <span>Cateo polis: <strong style={{ color: robberyRule.canLootDownedPolice ? "var(--emerald)" : "#fca5a5" }}>{robberyRule.canLootDownedPolice ? "Sí" : "No"}</strong></span>
              {past25Min ? (
                <span style={{ color: "#fca5a5", fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 4 }}>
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

        <div style={{ display: "flex", alignItems: "center", gap: 24, flexWrap: "wrap" }}>
          <div style={{ textAlign: "right" }}>
            <div
              style={{
                fontSize: 11,
                textTransform: "uppercase",
                letterSpacing: "0.08em",
                color: "var(--text-muted)",
                display: "flex",
                alignItems: "center",
                justifyContent: "flex-end",
                gap: 5,
                marginBottom: 4,
              }}
            >
              <Clock size={12} /> Duración
            </div>
            <div className="stopwatch-digits" data-testid="live-stopwatch">
              {formatStopwatch(elapsedSeconds)}
            </div>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            onClick={onOpenFinishModal}
            style={{ padding: "13px 22px", fontSize: 14 }}
          >
            <Flag size={16} />
            Delito terminado
          </button>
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
          }}
        >
          <span style={{ fontSize: 12, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text-muted)" }}>
            Entorno inicial y captura rápida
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

      {/* Clean 2-column open workspace */}
      <div className="section-block grid-2" style={{ gap: 32 }}>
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
            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>
              Artículos del delito
            </h3>
            <span className="mono" style={{ fontSize: 12, color: "var(--text-muted)" }}>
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

        {/* Right: /133 Paralelo */}
        <div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: 12,
            }}
          >
            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>
              Protocolo paralelo /133
            </h3>
            {act.alert_133_used ? (
              <span className="badge badge-amber">
                <CheckCircle2 size={12} /> Activado
              </span>
            ) : (
              <span style={{ fontSize: 12, color: "var(--text-muted)" }}>Opcional</span>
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
      </div>
    </div>
  );
}
