import { useRef, useState, type FormEvent } from "react";
import {
  CheckCircle2,
  Plus,
  Send,
  Settings,
  Shield,
  Trash2,
} from "lucide-react";

import type {
  DeliveryMode,
  DiscordChannelConfig,
  DiscordChannelConfigPayload,
  ServerType,
} from "../types";

const SERVER_DEFAULTS: Record<ServerType, { label: string; guildId: string }> = {
  AOD_INTERNAL: {
    label: "Angels of Death (Interno)",
    guildId: "1572216667205804065",
  },
  NACION_RP: {
    label: "La Nación Roleplay OD",
    guildId: "1491970695306149898",
  },
  CUSTOM: {
    label: "Otro servidor",
    guildId: "",
  },
};

interface DiscordConfigViewProps {
  channels: DiscordChannelConfig[];
  isAdmin: boolean;
  onCreateChannel: (payload: DiscordChannelConfigPayload) => Promise<void>;
  onDeleteChannel: (id: number) => Promise<void>;
  onTestChannel: (id: number) => Promise<string>;
}

export function DiscordConfigView({
  channels,
  isAdmin,
  onCreateChannel,
  onDeleteChannel,
  onTestChannel,
}: DiscordConfigViewProps) {
  const [name, setName] = useState("Bitácora OD 2 AOD");
  const [serverType, setServerType] = useState<ServerType>("NACION_RP");
  const [guildId, setGuildId] = useState("1491970695306149898");
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>("BOT");
  const [webhookUrl, setWebhookUrl] = useState("");
  const [channelId, setChannelId] = useState("1509715831066722544");
  const [isDefault, setIsDefault] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [testingId, setTestingId] = useState<number | null>(null);
  const testingRef = useRef<number | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ type: "ok" | "err"; text: string } | null>(
    null,
  );

  const handleServerChange = (next: ServerType) => {
    setServerType(next);
    setGuildId(SERVER_DEFAULTS[next].guildId);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    submittingRef.current = true;
    setStatusMsg(null);
    setSubmitting(true);
    try {
      await onCreateChannel({
        name: name.trim(),
        server_type: serverType,
        guild_id: guildId.trim(),
        delivery_mode: deliveryMode,
        webhook_url: deliveryMode === "WEBHOOK" ? webhookUrl.trim() : "",
        channel_id: deliveryMode === "BOT" ? channelId.trim() : "",
        is_default: isDefault,
        is_active: true,
      });
      setWebhookUrl("");
      setChannelId("");
      setStatusMsg({ type: "ok", text: "Canal de Discord guardado correctamente." });
    } catch (err) {
      setStatusMsg({
        type: "err",
        text: err instanceof Error ? err.message : "No se pudo guardar la configuración.",
      });
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleTest = async (id: number) => {
    if (testingRef.current !== null) return;
    testingRef.current = id;
    setTestingId(id);
    setStatusMsg(null);
    try {
      const msg = await onTestChannel(id);
      setStatusMsg({ type: "ok", text: msg });
    } catch (err) {
      setStatusMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Falló el envío de prueba a Discord.",
      });
    } finally {
      testingRef.current = null;
      setTestingId(null);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <Settings size={18} color="var(--discord)" />
              Integración con Discord (Paso 1 OAuth2 · Paso 2 Webhooks / Bot)
            </h2>
            <p className="card-subtitle">
              Configure los canales donde se publicarán automáticamente las bitácoras formales y evidencias.
            </p>
          </div>
          <span className="badge badge-neutral mono">AOD: 1572216667205804065</span>
        </div>

        <div className="grid-2" style={{ marginBottom: 16 }}>
          <div className="stat-card">
            <div className="stat-label">Servidor Interno Angels of Death</div>
            <div className="mono" style={{ marginTop: 6, fontSize: 15, fontWeight: 700 }}>
              1572216667205804065
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Servidor La Nación Roleplay OD</div>
            <div className="mono" style={{ marginTop: 6, fontSize: 15, fontWeight: 700 }}>
              1491970695306149898
            </div>
          </div>
        </div>

        {statusMsg && (
          <div
            className={`alert-banner ${statusMsg.type === "ok" ? "alert-success" : "alert-error"}`}
            style={{ marginBottom: 16 }}
          >
            {statusMsg.text}
          </div>
        )}

        <h3 style={{ margin: "0 0 10px", fontSize: 14, color: "var(--text-secondary)" }}>
          Canales configurados ({channels.length})
        </h3>

        {channels.length === 0 ? (
          <div
            style={{
              padding: "20px 14px",
              textAlign: "center",
              color: "var(--text-muted)",
              fontSize: 13,
              border: "1px dashed var(--border-subtle)",
              borderRadius: "var(--radius-sm)",
              marginBottom: 18,
            }}
          >
            Todavía no hay canales de Discord registrados. Agregue un Webhook o Bot abajo.
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 20 }}>
            {channels.map((ch) => (
              <div
                key={ch.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                  padding: "12px 14px",
                  background: "var(--bg-input)",
                  border: "1px solid var(--border-subtle)",
                  borderRadius: "var(--radius-sm)",
                  flexWrap: "wrap",
                }}
              >
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <strong style={{ fontSize: 14 }}>{ch.name}</strong>
                    {ch.is_default && (
                      <span className="badge badge-emerald">
                        <CheckCircle2 size={12} /> Por defecto
                      </span>
                    )}
                    <span className="badge badge-neutral">{ch.delivery_mode}</span>
                  </div>
                  <div className="mono" style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
                    Servidor: {ch.guild_id || "Personalizado"}
                    {ch.delivery_mode === "BOT" && ch.channel_id
                      ? ` · Canal ID: ${ch.channel_id}`
                      : ch.has_webhook
                        ? " · Webhook activo"
                        : ""}
                  </div>
                </div>

                {isAdmin && (
                  <div style={{ display: "flex", gap: 8 }}>
                    <button
                      type="button"
                      className="btn btn-discord btn-sm"
                      disabled={testingId === ch.id}
                      onClick={() => handleTest(ch.id)}
                    >
                      <Send size={13} />
                      {testingId === ch.id ? "Probando..." : "Probar conexión"}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ color: "#f87171" }}
                      onClick={() => onDeleteChannel(ch.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {isAdmin ? (
          <form
            onSubmit={handleSubmit}
            style={{
              paddingTop: 18,
              borderTop: "1px solid var(--border-subtle)",
              display: "flex",
              flexDirection: "column",
              gap: 14,
            }}
          >
            <h3 style={{ margin: 0, fontSize: 15, display: "flex", alignItems: "center", gap: 8 }}>
              <Shield size={16} color="var(--crimson)" />
              Agregar canal de destino (Solo Administrador AOD)
            </h3>

            <div className="grid-3">
              <div className="field">
                <label htmlFor="ch-name">Nombre del destino</label>
                <input
                  id="ch-name"
                  className="input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej. Bitácoras AOD"
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="ch-server">Servidor</label>
                <select
                  id="ch-server"
                  className="select"
                  value={serverType}
                  onChange={(e) => handleServerChange(e.target.value as ServerType)}
                >
                  <option value="AOD_INTERNAL">Angels of Death (Interno)</option>
                  <option value="NACION_RP">La Nación Roleplay</option>
                  <option value="CUSTOM">Otro servidor</option>
                </select>
              </div>

              <div className="field">
                <label htmlFor="ch-guild">ID del Servidor (Guild ID)</label>
                <input
                  id="ch-guild"
                  className="input mono"
                  value={guildId}
                  onChange={(e) => setGuildId(e.target.value)}
                />
              </div>
            </div>

            <div className="grid-2">
              <div className="field">
                <label htmlFor="ch-mode">Modo de envío</label>
                <select
                  id="ch-mode"
                  className="select"
                  value={deliveryMode}
                  onChange={(e) => setDeliveryMode(e.target.value as DeliveryMode)}
                >
                  <option value="WEBHOOK">Webhook de Discord (Recomendado)</option>
                  <option value="BOT">Bot de Discord (Channel ID + DISCORD_BOT_TOKEN)</option>
                </select>
              </div>

              {deliveryMode === "WEBHOOK" ? (
                <div className="field">
                  <label htmlFor="ch-webhook">URL del Webhook de Discord</label>
                  <input
                    id="ch-webhook"
                    type="url"
                    className="input mono"
                    value={webhookUrl}
                    onChange={(e) => setWebhookUrl(e.target.value)}
                    placeholder="https://discord.com/api/webhooks/..."
                    required
                  />
                </div>
              ) : (
                <div className="field">
                  <label htmlFor="ch-channel-id">ID del Canal de Discord</label>
                  <input
                    id="ch-channel-id"
                    className="input mono"
                    value={channelId}
                    onChange={(e) => setChannelId(e.target.value)}
                    placeholder="Ej. 1572216667205804099"
                    required
                  />
                </div>
              )}
            </div>

            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
              <input
                type="checkbox"
                checked={isDefault}
                onChange={(e) => setIsDefault(e.target.checked)}
              />
              Establecer como canal predeterminado para publicación de bitácoras
            </label>

            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                <Plus size={16} />
                {submitting ? "Guardando..." : "Guardar canal de Discord"}
              </button>
            </div>
          </form>
        ) : (
          <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
            Solo los administradores de Angels of Death pueden agregar o modificar Webhooks y canales de Discord.
          </div>
        )}
      </div>
    </div>
  );
}
