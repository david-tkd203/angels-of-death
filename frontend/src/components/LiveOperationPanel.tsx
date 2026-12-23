import { useEffect, useState, type FormEvent } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Flag,
  Minus,
  Package,
  Plus,
  ShieldAlert,
  Trash2,
} from "lucide-react";

import { findEstablishedRobbery } from "../data/robberyRules";
import type { CriminalAct } from "../types";
import { formatStopwatch } from "../utils/formatters";

const QUICK_LOOT = ["Lingotes de oro", "Coca leaf", "Joyas", "Bolsas de dinero", "Relojes"];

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
      // Fallback ignored in headless environments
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
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* Live Timer Hero */}
      <div className="stopwatch-hero">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8, flexWrap: "wrap" }}>
            <span className="pulse-dot crimson" />
            <span className="badge badge-crimson">PROCEDIMIENTO EN CURSO</span>
            <span className="badge badge-neutral mono">CP {act.postal_code}</span>
            {act.weapon_caliber && (
              <span className="badge badge-amber">Calibre: {act.weapon_caliber}</span>
            )}
          </div>
          <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800 }}>{act.crime_type}</h2>
          <p style={{ margin: "6px 0 0", fontSize: 13, color: "var(--text-secondary)" }}>
            <strong>Integrantes ({act.participant_count}):</strong>{" "}
            {act.participant_nicknames.join(", ")} ·{" "}
            <strong>Vehículo:</strong> {act.vehicle_model} ({act.vehicle_color}) ·{" "}
            <strong>Vestimenta:</strong> {act.clothing_color}
          </p>
          {robberyRule && (
            <div className="chip-row" style={{ marginTop: 10 }}>
              <span className="badge badge-neutral">
                Rehenes máx.: {robberyRule.hostagesLabel}
              </span>
              <span className="badge badge-neutral">
                Casco: {robberyRule.helmetRule}
              </span>
              <span
                className={`badge ${
                  robberyRule.canLootDownedPolice ? "badge-emerald" : "badge-crimson"
                }`}
              >
                Cateo polis: {robberyRule.canLootDownedPolice ? "Sí" : "No"}
              </span>
              {past25Min ? (
                <span className="badge badge-crimson">
                  <AlertTriangle size={12} /> &gt;25 MIN — Refuerzos policiales habilitados (
                  {robberyRule.reinforcementsAfter25m})
                </span>
              ) : (
                <span className={`badge ${past10Min ? "badge-amber" : "badge-neutral"} mono`}>
                  Refuerzos ({robberyRule.reinforcementsAfter25m}) en{" "}
                  {formatStopwatch(remainingTo25Min)}
                </span>
              )}
            </div>
          )}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 20, flexWrap: "wrap" }}>
          <div style={{ textAlign: "right" }}>
            <div
              style={{
                fontSize: 11,
                textTransform: "uppercase",
                letterSpacing: "0.08em",
                color: "var(--text-secondary)",
                display: "flex",
                alignItems: "center",
                justifyContent: "flex-end",
                gap: 5,
                marginBottom: 4,
              }}
            >
              <Clock size={12} /> Tiempo transcurrido
            </div>
            <div className="stopwatch-digits" data-testid="live-stopwatch">
              {formatStopwatch(elapsedSeconds)}
            </div>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            onClick={onOpenFinishModal}
            style={{ padding: "14px 22px", fontSize: 15 }}
          >
            <Flag size={18} />
            Delito terminado
          </button>
        </div>
      </div>

      {/* Initial Entorno Copy Box */}
      <div className="card">
        <div className="card-header" style={{ marginBottom: 12 }}>
          <div>
            <h3 className="card-title">Entorno inicial del procedimiento</h3>
            <p className="card-subtitle">
              Copie y envíe este entorno en el chat de La Nación Roleplay.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => copyText("entorno", act.entorno_text)}
          >
            {copiedKey === "entorno" ? <Check size={14} /> : <Copy size={14} />}
            {copiedKey === "entorno" ? "Copiado" : "Copiar /entorno"}
          </button>
        </div>
        <div className="code-box">{act.entorno_text}</div>
      </div>

      {/* Parallel panels: Live Loot + Optional /133 */}
      <div className="grid-2">
        {/* Live Loot Articles */}
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">
                <Package size={18} color="var(--emerald)" />
                Artículos entregados por el delito
              </h3>
              <p className="card-subtitle">
                Registre los artículos y cantidades mientras se desarrolla el procedimiento.
              </p>
            </div>
            <span className="badge badge-neutral">{act.loot_items.length} ítems</span>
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
              style={{ width: 90 }}
              aria-label="Cantidad del artículo"
            />
            <button type="submit" className="btn btn-emerald" disabled={lootBusy}>
              <Plus size={16} />
              Añadir
            </button>
          </form>

          {act.loot_items.length === 0 ? (
            <div
              style={{
                padding: "20px 14px",
                textAlign: "center",
                color: "var(--text-muted)",
                fontSize: 13,
                border: "1px dashed var(--border-subtle)",
                borderRadius: "var(--radius-sm)",
              }}
            >
              Aún no se han registrado artículos en este procedimiento.
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {act.loot_items.map((item) => (
                <div
                  key={item.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                    padding: "10px 12px",
                    background: "var(--bg-input)",
                    border: "1px solid var(--border-subtle)",
                    borderRadius: "var(--radius-sm)",
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{item.name}</div>
                    <div className="mono" style={{ fontSize: 12, color: "var(--text-muted)" }}>
                      Cantidad: {item.quantity}
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() =>
                        item.quantity > 1 && onUpdateLoot(item.id, item.quantity - 1)
                      }
                      disabled={item.quantity <= 1}
                      aria-label={`Restar ${item.name}`}
                    >
                      <Minus size={13} />
                    </button>
                    <span className="mono" style={{ minWidth: 28, textAlign: "center", fontWeight: 700 }}>
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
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
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Parallel Optional /133 Panel */}
        <div
          className="card"
          style={{
            borderColor: act.alert_133_used
              ? "rgba(245, 158, 11, 0.55)"
              : "var(--border-subtle)",
          }}
        >
          <div className="card-header">
            <div>
              <h3 className="card-title">
                <ShieldAlert size={18} color="var(--amber)" />
                Entorno paralelo /133 (Opcional)
              </h3>
              <p className="card-subtitle">
                Indica que los sujetos descendieron del vehículo y comenzarán a abatir oficiales.
              </p>
            </div>
            {act.alert_133_used ? (
              <span className="badge badge-amber">
                <CheckCircle2 size={13} /> ACTIVADO
              </span>
            ) : (
              <span className="badge badge-neutral">No utilizado</span>
            )}
          </div>

          <div className="field" style={{ marginBottom: 14 }}>
            <label htmlFor="alert-133-text">Texto del /133</label>
            <textarea
              id="alert-133-text"
              className="textarea mono"
              value={alert133Draft}
              onChange={(e) => setAlert133Draft(e.target.value)}
              rows={4}
            />
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn btn-amber"
              onClick={handleActivate133}
              disabled={alertBusy}
            >
              <AlertOctagon size={16} />
              {act.alert_133_used ? "Actualizar y copiar /133" : "Activar y copiar /133"}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => copyText("133", alert133Draft)}
            >
              {copiedKey === "133" ? <Check size={15} /> : <Copy size={15} />}
              {copiedKey === "133" ? "Copiado" : "Solo copiar"}
            </button>
            {act.alert_133_used && (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={handleDeactivate133}
                disabled={alertBusy}
              >
                Marcar como no utilizado
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
