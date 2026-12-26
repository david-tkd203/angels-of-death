import { useRef, useState, type FormEvent } from "react";
import { AlertTriangle, CheckCircle2, Edit3, Plus, RefreshCw, Save, Send, Trash2, Users, X } from "lucide-react";

import { AOD_INTERNAL_CHANNELS } from "../data/robberyRules";
import { authApi } from "../api/client";
import type {
  DeliveryMode,
  DiscordBotStatus,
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
  onUpdateChannel?: (id: number, payload: Partial<DiscordChannelConfigPayload>) => Promise<void>;
  onDeleteChannel: (id: number) => Promise<void>;
  onTestChannel: (id: number) => Promise<string>;
  onRefreshMembers?: () => Promise<void>;
}

export function DiscordConfigView({
  channels,
  isAdmin,
  onCreateChannel,
  onUpdateChannel,
  onDeleteChannel,
  onTestChannel,
  onRefreshMembers,
}: DiscordConfigViewProps) {
  const [botStatus, setBotStatus] = useState<DiscordBotStatus | null>(null);
  const [diagnosing, setDiagnosing] = useState(false);
  const [editingChannelId, setEditingChannelId] = useState<number | null>(null);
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

  const startEditChannel = (ch: DiscordChannelConfig) => {
    setEditingChannelId(ch.id);
    setName(ch.name);
    setServerType(ch.server_type);
    setGuildId(ch.guild_id);
    setDeliveryMode(ch.delivery_mode);
    setWebhookUrl(ch.webhook_url || "");
    setChannelId(ch.channel_id || "");
    setIsDefault(ch.is_default);
    setStatusMsg(null);
  };

  const cancelEditChannel = () => {
    setEditingChannelId(null);
    setName("Bitácora OD 2 AOD");
    setServerType("NACION_RP");
    setGuildId("1491970695306149898");
    setDeliveryMode("BOT");
    setWebhookUrl("");
    setChannelId("1509715831066722544");
    setIsDefault(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    submittingRef.current = true;
    setStatusMsg(null);
    setSubmitting(true);
    try {
      const payload: DiscordChannelConfigPayload = {
        name: name.trim(),
        server_type: serverType,
        guild_id: guildId.trim(),
        delivery_mode: deliveryMode,
        webhook_url: deliveryMode === "WEBHOOK" ? webhookUrl.trim() : "",
        channel_id: deliveryMode === "BOT" ? channelId.trim() : "",
        is_default: isDefault,
        is_active: true,
      };
      if (editingChannelId !== null && onUpdateChannel) {
        await onUpdateChannel(editingChannelId, payload);
        setStatusMsg({ type: "ok", text: "Canal de Discord actualizado correctamente." });
        cancelEditChannel();
      } else {
        await onCreateChannel(payload);
        setWebhookUrl("");
        setChannelId("");
        setStatusMsg({ type: "ok", text: "Canal de Discord guardado correctamente." });
      }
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

  const handleDiagnoseBot = async () => {
    setDiagnosing(true);
    setStatusMsg(null);
    try {
      const diag = await authApi.getBotStatus();
      setBotStatus(diag);
      if (diag.members_intent_ok && onRefreshMembers) {
        await onRefreshMembers();
      }
    } catch (err) {
      setStatusMsg({
        type: "err",
        text: err instanceof Error ? err.message : "No se pudo consultar el estado del Bot.",
      });
    } finally {
      setDiagnosing(false);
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
    <div>
      <div className="section-block">
        <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em" }}>
          Integración con Discord
        </h2>
        <p style={{ margin: "6px 0 14px", fontSize: 13.5, color: "var(--text-secondary)" }}>
          Canales configurados para el envío automático de bitácoras formales y evidencias.
        </p>
        <div className="spec-strip mono">
          <span>
            AOD Interno: <strong>1572216667205804065</strong>
          </span>
          <span>
            La Nación RP OD: <strong>1491970695306149898</strong>
          </span>
          <span>
            Bitácora: <strong>1509715831066722544</strong>
          </span>
          <span>
            Historia: <strong>1491970696446742562</strong>
          </span>
        </div>
      </div>

      {isAdmin && (
        <div className="section-block" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              flexWrap: "wrap",
            }}
          >
            <div>
              <h3 className="card-title" style={{ fontSize: 16 }}>
                <Users size={15} color="var(--amber)" />
                Extracción de integrantes y diagnóstico del Bot
              </h3>
              <p className="card-subtitle">
                Verifica el token del Bot, los servidores donde está unido y el permiso Server Members Intent.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleDiagnoseBot}
              disabled={diagnosing}
            >
              <RefreshCw size={13} />
              {diagnosing ? "Consultando Discord..." : "Diagnosticar Bot y sincronizar"}
            </button>
          </div>

          {botStatus && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div className="spec-strip">
                <span>
                  Token:{" "}
                  <strong style={{ color: botStatus.token_valid ? "var(--emerald)" : "#f8b4b8" }}>
                    {botStatus.token_valid
                      ? `Válido (@${botStatus.bot_user?.username || "bot"})`
                      : "Inválido / vacío"}
                  </strong>
                </span>
                <span>
                  En servidor AOD:{" "}
                  <strong style={{ color: botStatus.in_aod_guild ? "var(--emerald)" : "#f8b4b8" }}>
                    {botStatus.in_aod_guild ? "Sí" : "No"}
                  </strong>
                </span>
                <span>
                  Server Members Intent:{" "}
                  <strong style={{ color: botStatus.members_intent_ok ? "var(--emerald)" : "#f8b4b8" }}>
                    {botStatus.members_intent_ok
                      ? `Activo (${botStatus.members_count} integrantes)`
                      : "Bloqueado / error"}
                  </strong>
                </span>
              </div>

              {botStatus.guilds.length > 0 && (
                <div className="mono" style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                  Servidores donde está el Bot:{" "}
                  {botStatus.guilds.map((g) => `${g.name} (${g.id})`).join(" · ")}
                </div>
              )}

              {botStatus.channels_check && botStatus.channels_check.length > 0 && (
                <div className="spec-strip" style={{ flexDirection: "column", alignItems: "flex-start", gap: 6 }}>
                  {botStatus.channels_check.map((ch) => (
                    <span key={ch.channel_id} className="mono" style={{ fontSize: 12 }}>
                      {ch.label} ({ch.channel_id}):{" "}
                      {ch.accessible ? (
                        <strong style={{ color: "var(--emerald)" }}>
                          OK · #{ch.name} [{ch.type_name}]
                        </strong>
                      ) : (
                        <strong style={{ color: "#f8b4b8" }}>
                          BLOQUEADO · {ch.error}
                        </strong>
                      )}
                    </span>
                  ))}
                </div>
              )}

              {botStatus.error && (
                <div className="alert-banner alert-error">
                  <span style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                    <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
                    <span>{botStatus.error}</span>
                  </span>
                </div>
              )}

              {botStatus.roles && botStatus.roles.length > 0 && (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <div className="mono" style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                    Roles de acceso en AOD ({botStatus.roles_count ?? botStatus.roles.length}) ·{" "}
                    Rol mínimo detectado:{" "}
                    <strong style={{ color: botStatus.min_role_matched ? "var(--emerald)" : "var(--amber)" }}>
                      {botStatus.min_role_matched
                        ? `${botStatus.min_role_matched.name} (pos. ${botStatus.min_role_matched.position})`
                        : `«${botStatus.min_role_name || "prospecto"}» no encontrado (se exige cualquier rol AOD)`}
                    </strong>
                  </div>
                  <div className="chip-row">
                    {botStatus.roles.map((role) => (
                      <span
                        key={role.id}
                        className="chip"
                        title={`ID: ${role.id} · Posición: ${role.position}`}
                        style={{
                          borderColor: role.meets_minimum
                            ? role.color || "rgba(34, 197, 94, 0.5)"
                            : "var(--border-subtle)",
                          color: role.meets_minimum
                            ? role.color || "var(--text-primary)"
                            : "var(--text-muted)",
                          opacity: role.meets_minimum ? 1 : 0.55,
                        }}
                      >
                        {role.meets_minimum ? "✓ " : "✕ "}
                        {role.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {botStatus.members_intent_ok && botStatus.sample_members.length > 0 && (
                <div className="chip-row">
                  {botStatus.sample_members.map((nick) => (
                    <span key={nick} className="chip">
                      {nick}
                    </span>
                  ))}
                  {botStatus.members_count > botStatus.sample_members.length && (
                    <span className="chip">
                      +{botStatus.members_count - botStatus.sample_members.length} más
                    </span>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {statusMsg && (
        <div
          className={`alert-banner ${statusMsg.type === "ok" ? "alert-success" : "alert-error"}`}
          style={{ marginTop: 18 }}
        >
          {statusMsg.text}
        </div>
      )}

      <div className="section-block">
        <h3 style={{ margin: "0 0 12px", fontSize: 14, fontWeight: 600, color: "var(--text-secondary)" }}>
          Canales activos ({channels.length})
        </h3>

        {channels.length === 0 ? (
          <p style={{ fontSize: 13.5, color: "var(--text-muted)", margin: 0 }}>
            Todavía no hay canales de Discord registrados.
          </p>
        ) : (
          <div style={{ borderTop: "1px solid var(--border-subtle)" }}>
            {channels.map((ch) => (
              <div
                key={ch.id}
                className="list-row"
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                  padding: "14px 4px",
                  flexWrap: "wrap",
                }}
              >
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <strong style={{ fontSize: 14.5 }}>{ch.name}</strong>
                    {ch.is_default && (
                      <span className="badge badge-emerald">
                        <CheckCircle2 size={11} /> Por defecto
                      </span>
                    )}
                    <span className="badge badge-neutral">{ch.delivery_mode}</span>
                  </div>
                  <div className="mono" style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 3 }}>
                    Servidor {ch.guild_id || "Personalizado"}
                    {ch.delivery_mode === "BOT" && ch.channel_id
                      ? ` · Canal ${ch.channel_id}`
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
                    {onUpdateChannel && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => startEditChannel(ch)}
                        title="Modificar canal de Discord"
                      >
                        <Edit3 size={13} />
                        Editar
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ color: "#f87171" }}
                      onClick={() => {
                        if (window.confirm(`¿Eliminar el canal de Discord "${ch.name}"?`)) {
                          onDeleteChannel(ch.id);
                        }
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {isAdmin ? (
        <form
          onSubmit={handleSubmit}
          className="section-block"
          style={{ display: "flex", flexDirection: "column", gap: 16 }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>
              {editingChannelId !== null ? "Editar canal de destino" : "Agregar canal de destino"}
            </h3>
            {editingChannelId !== null && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={cancelEditChannel}>
                <X size={13} /> Cancelar edición
              </button>
            )}
          </div>

          <div className="grid-3">
            <div className="field">
              <label htmlFor="ch-name">Nombre del destino</label>
              <input
                id="ch-name"
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Bitácora OD 2 AOD"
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
                <option value="NACION_RP">La Nación Roleplay OD</option>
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
                <option value="BOT">Bot de Discord (Channel ID + DISCORD_BOT_TOKEN)</option>
                <option value="WEBHOOK">Webhook de Discord</option>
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
                  placeholder="Ej. 1509715831066722544"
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

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            {editingChannelId !== null && (
              <button type="button" className="btn btn-ghost" onClick={cancelEditChannel}>
                Cancelar
              </button>
            )}
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {editingChannelId !== null ? <Save size={15} /> : <Plus size={15} />}
              {submitting
                ? "Guardando..."
                : editingChannelId !== null
                  ? "Guardar cambios"
                  : "Guardar canal"}
            </button>
          </div>
        </form>
      ) : (
        <div className="section-block" style={{ fontSize: 13, color: "var(--text-muted)" }}>
          Solo los administradores de Angels of Death MC pueden modificar canales de Discord.
        </div>
      )}

      {/* Automatic internal AOD per-crime channel routing table */}
      <div className="section-block">
        <div className="section-eyebrow">Espejo automático · Servidor interno AOD (1572216667205804065)</div>
        <h3 className="card-title" style={{ fontSize: 16, marginBottom: 6 }}>
          Bitácoras separadas por delito ({AOD_INTERNAL_CHANNELS.length} canales)
        </h3>
        <p className="card-subtitle" style={{ marginBottom: 14 }}>
          Cada bitácora publicada se envía automáticamente tanto a La Nación RP OD como a su canal
          correspondiente dentro del Discord interno de Angels of Death.
        </p>
        <div className="table-wrap">
          <table className="rules-table">
            <thead>
              <tr>
                <th>Tipo de procedimiento</th>
                <th>Canal Discord interno AOD</th>
              </tr>
            </thead>
            <tbody>
              {AOD_INTERNAL_CHANNELS.map((ch) => (
                <tr key={ch.channelId}>
                  <td style={{ color: "var(--text-primary)", fontWeight: 600 }}>{ch.label}</td>
                  <td className="mono">{ch.channelId}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
