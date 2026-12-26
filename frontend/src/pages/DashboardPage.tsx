import { useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  Crosshair,
  Edit3,
  FileSearch,
  History,
  LogOut,
  Map as MapIcon,
  ScrollText,
  Settings,
  ShieldCheck,
  Users,
} from "lucide-react";

import { authApi, operationsApi } from "../api/client";
import { ActForm } from "../components/ActForm";
import { AodLogo } from "../components/AodLogo";
import { AuditLogView } from "../components/AuditLogView";
import { BitacoraPreview } from "../components/BitacoraPreview";
import { DiscordConfigView } from "../components/DiscordConfigView";
import { EditActModal } from "../components/EditActModal";
import {
  FinishActModal,
  type EvidenceUploadEntry,
} from "../components/FinishActModal";
import { HistoryView } from "../components/HistoryView";
import { LiveOperationPanel } from "../components/LiveOperationPanel";
import { LoadingModal } from "../components/LoadingModal";
import { MembersView } from "../components/MembersView";
import { NormativaView } from "../components/NormativaView";
import { RetroactiveActModal } from "../components/RetroactiveActModal";
import { StoryView } from "../components/StoryView";
import {
  TacticalMapView,
  type MapCrimeLaunchPayload,
} from "../components/TacticalMapView";
import type { CaliberTier } from "../data/robberyRules";
import { useAuth } from "../context/AuthContext";
import type {
  ActEvidenceImage,
  BitacoraStyle,
  BusinessStory,
  BusinessStoryPayload,
  CriminalAct,
  DiscordChannelConfig,
  DiscordChannelConfigPayload,
  FinishActPayload,
  GuildRoleSummary,
  MemberSummary,
  OperationsStats,
  RetroactiveActPayload,
  StartActPayload,
  UpdateActPayload,
} from "../types";

type TabKey = "operation" | "map" | "history" | "stories" | "members" | "normativa" | "discord" | "audit";

interface LoadingOverlayState {
  title: string;
  subtitle?: string;
}

export function DashboardPage() {
  const { user, logout, updateNickname } = useAuth();
  const [tab, setTab] = useState<TabKey>("operation");
  const [selectedPresetCrime, setSelectedPresetCrime] = useState<string | undefined>(
    undefined,
  );
  const [selectedPresetPostal, setSelectedPresetPostal] = useState<string | undefined>(
    undefined,
  );
  const [selectedPresetCaliber, setSelectedPresetCaliber] = useState<CaliberTier | undefined>(
    undefined,
  );
  const [mapFocusPostal, setMapFocusPostal] = useState<string | null>(null);
  const [activeAct, setActiveAct] = useState<CriminalAct | null>(null);
  const [autoCopiedEntorno, setAutoCopiedEntorno] = useState(false);
  const [lastCompletedAct, setLastCompletedAct] = useState<CriminalAct | null>(null);
  const [acts, setActs] = useState<CriminalAct[]>([]);
  const [stats, setStats] = useState<OperationsStats | null>(null);
  const [channels, setChannels] = useState<DiscordChannelConfig[]>([]);
  const [stories, setStories] = useState<BusinessStory[]>([]);
  const [members, setMembers] = useState<MemberSummary[]>([]);
  const [restrictedMembers, setRestrictedMembers] = useState<MemberSummary[]>([]);
  const [guildRoles, setGuildRoles] = useState<GuildRoleSummary[]>([]);
  const [minRoleName, setMinRoleName] = useState("Prospecto");
  const [membersSource, setMembersSource] = useState<"discord_guild" | "local_db">("local_db");
  const [membersWarning, setMembersWarning] = useState("");
  const [showFinishModal, setShowFinishModal] = useState(false);
  const [showRetroactiveModal, setShowRetroactiveModal] = useState(false);
  const [editingActId, setEditingActId] = useState<number | null>(null);
  const [historyNotice, setHistoryNotice] = useState<{ type: "ok" | "err"; text: string } | null>(
    null,
  );
  const [storyNotice, setStoryNotice] = useState<{ type: "ok" | "err"; text: string } | null>(
    null,
  );
  const [highlightActId, setHighlightActId] = useState<number | null>(null);
  const [editingNick, setEditingNick] = useState(false);
  const [nickDraft, setNickDraft] = useState(user?.display_nickname || "");
  const [loadingData, setLoadingData] = useState(true);
  const [overlay, setOverlay] = useState<LoadingOverlayState | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [activeRes, listRes, statsRes, chRes, memRes, storyRes] = await Promise.all([
        operationsApi.getActiveAct(),
        operationsApi.listActs(),
        operationsApi.getStats(),
        operationsApi.listDiscordChannels(),
        authApi.getMembers(),
        operationsApi.listStories(),
      ]);
      setActiveAct(activeRes.active_act);
      setActs(listRes);
      setStats(statsRes);
      setChannels(chRes);
      setStories(storyRes);
      setMembers(memRes.members);
      setRestrictedMembers(memRes.restricted_members || []);
      setGuildRoles(memRes.roles || []);
      setMinRoleName(memRes.min_role_name || "Prospecto");
      setMembersSource(memRes.source);
      setMembersWarning(memRes.warning);
    } finally {
      setLoadingData(false);
    }
  }, []);

  const handleRefreshMembers = async () => {
    setOverlay({
      title: "Sincronizando integrantes...",
      subtitle: "Consultando el servidor interno de Angels of Death MC",
    });
    try {
      const memRes = await authApi.getMembers(true);
      setMembers(memRes.members);
      setRestrictedMembers(memRes.restricted_members || []);
      setGuildRoles(memRes.roles || []);
      setMinRoleName(memRes.min_role_name || "Prospecto");
      setMembersSource(memRes.source);
      setMembersWarning(memRes.warning);
    } finally {
      setOverlay(null);
    }
  };

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    setNickDraft(user?.display_nickname || "");
  }, [user?.display_nickname]);

  const handleStartAct = async (payload: StartActPayload, copied: boolean) => {
    setOverlay({
      title: "Iniciando procedimiento...",
      subtitle: "Generando entorno /133 y activando cronómetro",
    });
    try {
      const created = await operationsApi.startAct(payload);
      setActiveAct(created);
      setAutoCopiedEntorno(copied);
      setLastCompletedAct(null);
      await loadAll();
    } finally {
      setOverlay(null);
    }
  };

  const handleDiscardActiveAct = async () => {
    if (!activeAct) return;
    setOverlay({ title: "Descartando procedimiento en curso..." });
    try {
      await operationsApi.deleteAct(activeAct.id);
      setActiveAct(null);
      setAutoCopiedEntorno(false);
      await loadAll();
    } finally {
      setOverlay(null);
    }
  };

  const handleAddLoot = async (name: string, quantity: number) => {
    if (!activeAct) return;
    const item = await operationsApi.addLootItem(activeAct.id, name, quantity);
    setActiveAct((prev) =>
      prev ? { ...prev, loot_items: [...prev.loot_items, item] } : prev,
    );
  };

  const handleUpdateLoot = async (itemId: number, quantity: number) => {
    if (!activeAct) return;
    const updated = await operationsApi.updateLootItem(activeAct.id, itemId, quantity);
    setActiveAct((prev) =>
      prev
        ? {
            ...prev,
            loot_items: prev.loot_items.map((i) => (i.id === itemId ? updated : i)),
          }
        : prev,
    );
  };

  const handleDeleteLoot = async (itemId: number) => {
    if (!activeAct) return;
    await operationsApi.deleteLootItem(activeAct.id, itemId);
    setActiveAct((prev) =>
      prev
        ? { ...prev, loot_items: prev.loot_items.filter((i) => i.id !== itemId) }
        : prev,
    );
  };

  const handleToggleAlert133 = async (used: boolean, text: string) => {
    if (!activeAct) return;
    const updated = await operationsApi.toggleAlert133(activeAct.id, used, text);
    setActiveAct(updated);
  };

  const handleUpdateActiveAct = async (payload: UpdateActPayload) => {
    if (!activeAct) return;
    setOverlay({
      title: "Actualizando procedimiento en vivo...",
      subtitle: "Regenerando entorno /133 y normativa",
    });
    try {
      const updated = await operationsApi.updateAct(activeAct.id, payload);
      setActiveAct(updated);
      try {
        if (navigator.clipboard?.writeText && updated.entorno_text) {
          await navigator.clipboard.writeText(updated.entorno_text);
          setAutoCopiedEntorno(true);
        }
      } catch {
        // Clipboard unavailable
      }
    } finally {
      setOverlay(null);
    }
  };

  const handleUpdateHistoryAct = async (actId: number, payload: UpdateActPayload) => {
    setOverlay({
      title: "Guardando modificaciones...",
      subtitle: "Regenerando bitácora formal y actualizando historial",
    });
    setHistoryNotice(null);
    try {
      const updated = await operationsApi.updateAct(actId, payload);
      setHistoryNotice({
        type: "ok",
        text: `Procedimiento ${updated.operation_code || `#${updated.id}`} actualizado correctamente.`,
      });
      setHighlightActId(updated.id);
      await loadAll();
    } finally {
      setOverlay(null);
    }
  };

  const handleAddLootForAct = async (actId: number, name: string, quantity: number) => {
    await operationsApi.addLootItem(actId, name, quantity);
    await loadAll();
  };

  const handleUpdateLootForAct = async (actId: number, itemId: number, quantity: number) => {
    await operationsApi.updateLootItem(actId, itemId, quantity);
    await loadAll();
  };

  const handleDeleteLootForAct = async (actId: number, itemId: number) => {
    await operationsApi.deleteLootItem(actId, itemId);
    await loadAll();
  };

  const handleUploadEvidenceForAct = async (actId: number, files: File[], caption: string) => {
    setOverlay({ title: "Subiendo fotografía(s)..." });
    try {
      for (const file of files) {
        await operationsApi.uploadEvidence(actId, file, caption);
      }
      await loadAll();
    } finally {
      setOverlay(null);
    }
  };

  const handleDeleteEvidenceForAct = async (actId: number, imageId: number) => {
    setOverlay({ title: "Eliminando fotografía..." });
    try {
      await operationsApi.deleteEvidence(actId, imageId);
      await loadAll();
    } finally {
      setOverlay(null);
    }
  };

  const handleUploadLiveEvidence = async (files: File[], caption: string) => {
    if (!activeAct || files.length === 0) return;
    setOverlay({
      title: "Subiendo fotografía(s)...",
      subtitle: `Adjuntando ${files.length} imagen(es) al procedimiento en curso`,
    });
    try {
      const uploaded: ActEvidenceImage[] = [];
      for (const file of files) {
        const ev = await operationsApi.uploadEvidence(activeAct.id, file, caption);
        uploaded.push(ev);
      }
      setActiveAct((prev) =>
        prev
          ? { ...prev, evidence_images: [...prev.evidence_images, ...uploaded] }
          : prev,
      );
    } finally {
      setOverlay(null);
    }
  };

  const handleDeleteLiveEvidence = async (imageId: number) => {
    if (!activeAct) return;
    setOverlay({ title: "Eliminando fotografía..." });
    try {
      await operationsApi.deleteEvidence(activeAct.id, imageId);
      setActiveAct((prev) =>
        prev
          ? {
              ...prev,
              evidence_images: prev.evidence_images.filter((ev) => ev.id !== imageId),
            }
          : prev,
      );
    } finally {
      setOverlay(null);
    }
  };

  const handleConfirmFinish = async (
    payload: FinishActPayload,
    evidences: EvidenceUploadEntry[],
  ) => {
    if (!activeAct) return;
    setOverlay({
      title: payload.publish_to_discord
        ? "Generando y publicando bitácora..."
        : "Finalizando procedimiento...",
      subtitle:
        evidences.length > 0
          ? `Subiendo ${evidences.length} imagen(es) de evidencia y cerrando registro`
          : "Guardando bitácora oficial de Angels of Death MC",
    });
    try {
      for (const entry of evidences) {
        await operationsApi.uploadEvidence(activeAct.id, entry.file, entry.caption);
      }
      const finished = await operationsApi.finishAct(activeAct.id, payload);
      setShowFinishModal(false);
      setActiveAct(null);
      setAutoCopiedEntorno(false);
      setLastCompletedAct(finished);
      await loadAll();
    } finally {
      setOverlay(null);
    }
  };

  const handleConfirmRetroactive = async (
    payload: RetroactiveActPayload,
    evidences: EvidenceUploadEntry[],
  ) => {
    setOverlay({
      title: payload.publish_to_discord
        ? "Guardando y publicando en Discord..."
        : "Guardando acto en historial...",
      subtitle:
        evidences.length > 0
          ? `Subiendo ${evidences.length} foto(s) y enviando bitácora a Discord`
          : "Registrando procedimiento y generando bitácora oficial AOD",
    });
    try {
      const shouldPublish = payload.publish_to_discord;
      let finalAct = await operationsApi.createRetroactiveAct({
        ...payload,
        publish_to_discord: shouldPublish && evidences.length === 0,
      });

      for (const entry of evidences) {
        await operationsApi.uploadEvidence(finalAct.id, entry.file, entry.caption);
      }

      let publishErr: string | null = null;
      if (shouldPublish && evidences.length > 0) {
        try {
          finalAct = await operationsApi.publishDiscord(finalAct.id, {
            discord_channel_config_id: payload.discord_channel_config_id,
            bitacora_style: payload.bitacora_style,
            force_resend: false,
          });
        } catch (err) {
          publishErr =
            err instanceof Error
              ? err.message
              : "No se pudo publicar en Discord.";
        }
      }

      setShowRetroactiveModal(false);
      setHighlightActId(finalAct.id);

      if (shouldPublish) {
        if (finalAct.discord_published) {
          setHistoryNotice({
            type: "ok",
            text: `Acto registrado en historial y publicado en la bitácora de Discord${finalAct.discord_message_id ? ` (ID ${finalAct.discord_message_id})` : ""}.`,
          });
        } else {
          setHistoryNotice({
            type: "err",
            text: `Acto guardado en historial, pero falló el envío a Discord: ${publishErr || finalAct.discord_last_error || "Verifique el bot y el canal 1509715831066722544."}`,
          });
        }
      } else {
        setHistoryNotice({
          type: "ok",
          text: "Acto delictual registrado correctamente en el historial.",
        });
      }

      await loadAll();
    } finally {
      setOverlay(null);
    }
  };

  const handlePublishDiscord = async (
    actId: number,
    options?: {
      discord_channel_config_id?: number | null;
      bitacora_style?: BitacoraStyle;
      force_resend?: boolean;
      target?: "both" | "nacion_rp" | "aod_internal";
    },
  ) => {
    setOverlay({
      title:
        options?.target === "aod_internal"
          ? "Enviando al Discord interno de AOD..."
          : options?.target === "nacion_rp"
            ? "Enviando a La Nación RP OD..."
            : "Publicando en Discord...",
      subtitle: "Enviando bitácora formal y evidencias adjuntas",
    });
    try {
      const updated = await operationsApi.publishDiscord(actId, options);
      if (lastCompletedAct?.id === actId) {
        setLastCompletedAct(updated);
      }
      await loadAll();
    } finally {
      setOverlay(null);
    }
  };

  const handleDeleteAct = async (actId: number) => {
    setOverlay({ title: "Eliminando registro..." });
    try {
      await operationsApi.deleteAct(actId);
      if (lastCompletedAct?.id === actId) {
        setLastCompletedAct(null);
      }
      await loadAll();
    } finally {
      setOverlay(null);
    }
  };

  const handleCreateChannel = async (payload: DiscordChannelConfigPayload) => {
    setOverlay({ title: "Guardando canal de Discord..." });
    try {
      await operationsApi.createDiscordChannel(payload);
      await loadAll();
    } finally {
      setOverlay(null);
    }
  };

  const handleUpdateChannel = async (
    id: number,
    payload: Partial<DiscordChannelConfigPayload>,
  ) => {
    setOverlay({ title: "Actualizando canal de Discord..." });
    try {
      await operationsApi.updateDiscordChannel(id, payload);
      await loadAll();
    } finally {
      setOverlay(null);
    }
  };

  const handleDeleteChannel = async (id: number) => {
    setOverlay({ title: "Eliminando canal..." });
    try {
      await operationsApi.deleteDiscordChannel(id);
      await loadAll();
    } finally {
      setOverlay(null);
    }
  };

  const handleTestChannel = async (id: number) => {
    setOverlay({
      title: "Probando conexión con Discord...",
      subtitle: "Enviando mensaje de verificación al canal",
    });
    try {
      const res = await operationsApi.testDiscordChannel(id);
      return res.detail;
    } finally {
      setOverlay(null);
    }
  };

  const handleSaveNick = async () => {
    if (!nickDraft.trim()) return;
    setOverlay({ title: "Actualizando apodo..." });
    try {
      await updateNickname(nickDraft.trim());
      setEditingNick(false);
      await loadAll();
    } finally {
      setOverlay(null);
    }
  };

  const handleCreateStory = async (
    payload: BusinessStoryPayload,
    files: File[] = [],
    publishTarget: "historia" | "bitacora" | null = "historia",
  ) => {
    setOverlay({
      title: publishTarget
        ? `Guardando y publicando en canal ${publishTarget === "bitacora" ? "Bitácora" : "Historia"}...`
        : "Guardando historia y negocio...",
      subtitle:
        files.length > 0
          ? `Subiendo ${files.length} fotografía(s) de respaldo`
          : undefined,
    });
    setStoryNotice(null);
    try {
      const created = await operationsApi.createStory(payload);
      for (const file of files) {
        await operationsApi.uploadStoryImage(created.id, file);
      }
      if (publishTarget) {
        const channelLabel =
          publishTarget === "bitacora"
            ? "Bitácora (1509715831066722544)"
            : "Historia (1491970696446742562)";
        try {
          const published = await operationsApi.publishStoryDiscord(created.id, {
            target: publishTarget,
            force_resend: false,
          });
          setStoryNotice({
            type: "ok",
            text: `Historia registrada y publicada en ${channelLabel}${published.discord_message_id ? ` · ID ${published.discord_message_id}` : ""}.`,
          });
        } catch (err) {
          setStoryNotice({
            type: "err",
            text: `Historia guardada, pero falló el envío a ${channelLabel}: ${err instanceof Error ? err.message : "Error de conexión"}.`,
          });
        }
      } else {
        setStoryNotice({
          type: "ok",
          text: "Historia registrada correctamente en la plataforma.",
        });
      }
      await loadAll();
    } finally {
      setOverlay(null);
    }
  };

  const handleUpdateStory = async (
    id: number,
    payload: Partial<BusinessStoryPayload>,
    files: File[] = [],
    republishTarget: "historia" | "bitacora" | null = null,
  ) => {
    setOverlay({
      title: republishTarget
        ? `Actualizando y enviando a ${republishTarget === "bitacora" ? "Bitácora" : "Historia"}...`
        : "Actualizando registro...",
      subtitle:
        files.length > 0
          ? `Subiendo ${files.length} fotografía(s) nueva(s)`
          : undefined,
    });
    setStoryNotice(null);
    try {
      const updated = await operationsApi.updateStory(id, payload);
      for (const file of files) {
        await operationsApi.uploadStoryImage(id, file);
      }
      if (republishTarget) {
        const channelLabel =
          republishTarget === "bitacora"
            ? "Bitácora (1509715831066722544)"
            : "Historia (1491970696446742562)";
        try {
          const published = await operationsApi.publishStoryDiscord(id, {
            target: republishTarget,
            force_resend: updated.discord_published,
          });
          setStoryNotice({
            type: "ok",
            text: `Historia actualizada y enviada a ${channelLabel}${published.discord_message_id ? ` · ID ${published.discord_message_id}` : ""}.`,
          });
        } catch (err) {
          setStoryNotice({
            type: "err",
            text: `Cambios guardados, pero falló el envío a ${channelLabel}: ${err instanceof Error ? err.message : "Error de conexión"}.`,
          });
        }
      } else {
        setStoryNotice({
          type: "ok",
          text: "Historia y fotografías actualizadas correctamente.",
        });
      }
      await loadAll();
    } finally {
      setOverlay(null);
    }
  };

  const handlePublishStoryDiscord = async (
    storyId: number,
    target: "historia" | "bitacora",
    forceResend: boolean,
  ) => {
    const channelLabel =
      target === "bitacora"
        ? "Bitácora (1509715831066722544)"
        : "Historia (1491970696446742562)";
    setOverlay({
      title: `Enviando historia a ${target === "bitacora" ? "Bitácora" : "Historia"}...`,
      subtitle: `Publicando relato y fotografías en ${channelLabel}`,
    });
    setStoryNotice(null);
    try {
      const published = await operationsApi.publishStoryDiscord(storyId, {
        target,
        force_resend: forceResend,
      });
      setStoryNotice({
        type: "ok",
        text: `Historia enviada correctamente a ${channelLabel}${published.discord_message_id ? ` · ID ${published.discord_message_id}` : ""}.`,
      });
      await loadAll();
    } catch (err) {
      setStoryNotice({
        type: "err",
        text: err instanceof Error ? err.message : `No se pudo publicar en ${channelLabel}.`,
      });
      await loadAll();
    } finally {
      setOverlay(null);
    }
  };

  const handleDeleteStoryImage = async (storyId: number, imageId: number) => {
    setOverlay({ title: "Eliminando fotografía..." });
    try {
      await operationsApi.deleteStoryImage(storyId, imageId);
      await loadAll();
    } finally {
      setOverlay(null);
    }
  };

  const handleDeleteStory = async (id: number) => {
    setOverlay({ title: "Eliminando registro..." });
    try {
      await operationsApi.deleteStory(id);
      await loadAll();
    } finally {
      setOverlay(null);
    }
  };

  const currentOpStep = activeAct ? 2 : lastCompletedAct ? 3 : 1;

  return (
    <div className="app-shell">
      <LoadingModal
        open={loadingData || Boolean(overlay)}
        title={overlay?.title || "Cargando central operativa..."}
        subtitle={
          overlay?.subtitle || "Conectando con Angels of Death MC · La Nación RP"
        }
      />

      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <AodLogo size={38} />
            <div>
              <h1 className="brand-title">Angels of Death MC</h1>
              <p className="brand-sub">La Nación Roleplay</p>
            </div>
          </div>

          <nav className="nav-tabs" aria-label="Secciones principales">
            <button
              type="button"
              className={`nav-tab ${tab === "operation" ? "active" : ""}`}
              onClick={() => setTab("operation")}
            >
              <Crosshair size={14} />
              Acto Delictual
              {activeAct && <span className="pulse-dot" />}
            </button>
            <button
              type="button"
              className={`nav-tab ${tab === "map" ? "active" : ""}`}
              onClick={() => setTab("map")}
            >
              <MapIcon size={14} />
              Mapa
            </button>
            <button
              type="button"
              className={`nav-tab ${tab === "history" ? "active" : ""}`}
              onClick={() => setTab("history")}
            >
              <History size={14} />
              Historial ({stats?.total_completed ?? 0})
            </button>
            <button
              type="button"
              className={`nav-tab ${tab === "stories" ? "active" : ""}`}
              onClick={() => setTab("stories")}
            >
              <ScrollText size={14} />
              Historia ({stories.length})
            </button>
            <button
              type="button"
              className={`nav-tab ${tab === "members" ? "active" : ""}`}
              onClick={() => setTab("members")}
            >
              <Users size={14} />
              Integrantes ({members.length})
            </button>
            <button
              type="button"
              className={`nav-tab ${tab === "normativa" ? "active" : ""}`}
              onClick={() => setTab("normativa")}
            >
              <BookOpen size={14} />
              Normativa
            </button>
            <button
              type="button"
              className={`nav-tab ${tab === "discord" ? "active" : ""}`}
              onClick={() => setTab("discord")}
            >
              <Settings size={14} />
              Discord
            </button>
            {user?.is_aod_admin && (
              <button
                type="button"
                className={`nav-tab ${tab === "audit" ? "active" : ""}`}
                onClick={() => setTab("audit")}
              >
                <FileSearch size={14} />
                Auditoría
              </button>
            )}
          </nav>

          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            {editingNick ? (
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <input
                  className="input"
                  style={{ width: 136, padding: "5px 9px", fontSize: 13 }}
                  value={nickDraft}
                  onChange={(e) => setNickDraft(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSaveNick()}
                />
                <button type="button" className="btn btn-primary btn-sm" onClick={handleSaveNick}>
                  OK
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setEditingNick(true)}
                title="Editar apodo"
                style={{ color: "var(--text-primary)" }}
              >
                {user?.is_aod_admin && <ShieldCheck size={13} color="var(--amber)" />}
                <span>{user?.display_nickname}</span>
                {user?.highest_role_name && (
                  <span
                    className="badge badge-neutral"
                    style={{
                      fontSize: 10,
                      padding: "2px 7px",
                      borderColor: user.discord_roles?.[0]?.color || undefined,
                      color: user.discord_roles?.[0]?.color || "var(--text-secondary)",
                    }}
                  >
                    {user.highest_role_name}
                  </span>
                )}
                <Edit3 size={11} color="var(--text-muted)" />
              </button>
            )}

            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={logout}
              title="Cerrar sesión"
            >
              <LogOut size={14} />
            </button>
          </div>
        </div>
      </header>

      <main className="main-container">
        {!loadingData && (
          <>
            {tab === "operation" && (
              <>
                <div className="step-ribbon" aria-label="Etapas del procedimiento">
                  <div className={`step-item ${currentOpStep === 1 ? "active" : "done"}`}>
                    <span className="step-num">01</span>
                    <span>Entorno /133</span>
                  </div>
                  <div className={`step-item ${currentOpStep === 2 ? "active" : currentOpStep > 2 ? "done" : ""}`}>
                    <span className="step-num">02</span>
                    <span>En curso · Botín y /133</span>
                  </div>
                  <div className={`step-item ${currentOpStep === 3 ? "active" : ""}`}>
                    <span className="step-num">03</span>
                    <span>Bitácora y Discord</span>
                  </div>
                </div>

                {activeAct ? (
                  <LiveOperationPanel
                    act={activeAct}
                    members={members}
                    autoCopiedNotice={autoCopiedEntorno}
                    onAddLoot={handleAddLoot}
                    onUpdateLoot={handleUpdateLoot}
                    onDeleteLoot={handleDeleteLoot}
                    onToggleAlert133={handleToggleAlert133}
                    onUploadEvidence={handleUploadLiveEvidence}
                    onDeleteEvidence={handleDeleteLiveEvidence}
                    onUpdateAct={handleUpdateActiveAct}
                    onOpenFinishModal={() => setShowFinishModal(true)}
                    onDiscardAct={handleDiscardActiveAct}
                  />
                ) : lastCompletedAct ? (
                  <BitacoraPreview
                    act={lastCompletedAct}
                    channels={channels}
                    onPublishDiscord={handlePublishDiscord}
                    onStartNew={() => setLastCompletedAct(null)}
                  />
                ) : (
                  <ActForm
                    defaultNickname={user?.display_nickname || ""}
                    initialCrimeType={selectedPresetCrime}
                    initialPostalCode={selectedPresetPostal}
                    initialCaliber={selectedPresetCaliber}
                    members={members}
                    membersSource={membersSource}
                    membersWarning={membersWarning}
                    defaultChannel={channels.find((c) => c.is_default) || channels[0] || null}
                    onRefreshMembers={handleRefreshMembers}
                    onOpenMapAtPostal={(cp) => {
                      if (cp) setMapFocusPostal(cp);
                      setTab("map");
                    }}
                    onStart={handleStartAct}
                  />
                )}
              </>
            )}

            {tab === "map" && (
              <TacticalMapView
                activeAct={activeAct}
                acts={acts}
                focusPostalCode={mapFocusPostal}
                onClearFocusPostal={() => setMapFocusPostal(null)}
                onLaunchCrime={(payload: MapCrimeLaunchPayload) => {
                  setSelectedPresetCrime(payload.crimeType);
                  setSelectedPresetPostal(payload.postalCode);
                  setSelectedPresetCaliber(payload.caliber);
                  setLastCompletedAct(null);
                  setTab("operation");
                }}
                onUpdateActiveActPostal={async (postalCode: string) => {
                  await handleUpdateActiveAct({ postal_code: postalCode });
                }}
              />
            )}

            {tab === "history" && (
              <HistoryView
                acts={acts}
                stats={stats}
                channels={channels}
                isAdmin={Boolean(user?.is_aod_admin)}
                externalNotice={historyNotice}
                highlightActId={highlightActId}
                onPublishDiscord={(actId, channelId, forceResend, target) =>
                  handlePublishDiscord(actId, {
                    discord_channel_config_id: channelId,
                    force_resend: forceResend,
                    target,
                  })
                }
                onEditAct={(act) => {
                  setHistoryNotice(null);
                  setEditingActId(act.id);
                }}
                onDeleteAct={handleDeleteAct}
                onOpenRetroactiveModal={() => {
                  setHistoryNotice(null);
                  setShowRetroactiveModal(true);
                }}
              />
            )}

            {tab === "stories" && (
              <StoryView
                stories={stories}
                acts={acts}
                defaultNickname={user?.display_nickname || ""}
                externalNotice={storyNotice}
                onCreateStory={handleCreateStory}
                onUpdateStory={handleUpdateStory}
                onDeleteStory={handleDeleteStory}
                onDeleteStoryImage={handleDeleteStoryImage}
                onPublishStoryDiscord={handlePublishStoryDiscord}
              />
            )}

            {tab === "members" && (
              <MembersView
                members={members}
                restrictedMembers={restrictedMembers}
                roles={guildRoles}
                minRoleName={minRoleName}
                source={membersSource}
                warning={membersWarning}
                onRefreshMembers={handleRefreshMembers}
              />
            )}

            {tab === "normativa" && (
              <NormativaView
                onSelectCrime={(crimeName) => {
                  setSelectedPresetCrime(crimeName);
                  setLastCompletedAct(null);
                  setTab("operation");
                }}
              />
            )}

            {tab === "discord" && (
              <DiscordConfigView
                channels={channels}
                isAdmin={Boolean(user?.is_aod_admin)}
                onCreateChannel={handleCreateChannel}
                onUpdateChannel={handleUpdateChannel}
                onDeleteChannel={handleDeleteChannel}
                onTestChannel={handleTestChannel}
                onRefreshMembers={handleRefreshMembers}
              />
            )}

            {tab === "audit" && user?.is_aod_admin && <AuditLogView />}
          </>
        )}
      </main>

      {showFinishModal && activeAct && (
        <FinishActModal
          act={activeAct}
          channels={channels}
          onClose={() => setShowFinishModal(false)}
          onConfirm={handleConfirmFinish}
        />
      )}

      {showRetroactiveModal && (
        <RetroactiveActModal
          defaultNickname={user?.display_nickname || ""}
          members={members}
          channels={channels}
          onClose={() => setShowRetroactiveModal(false)}
          onConfirm={handleConfirmRetroactive}
        />
      )}

      {editingActId !== null && (() => {
        const targetAct = acts.find((a) => a.id === editingActId);
        if (!targetAct) return null;
        return (
          <EditActModal
            act={targetAct}
            members={members}
            onClose={() => setEditingActId(null)}
            onSave={handleUpdateHistoryAct}
            onAddLoot={handleAddLootForAct}
            onUpdateLoot={handleUpdateLootForAct}
            onDeleteLoot={handleDeleteLootForAct}
            onUploadEvidence={handleUploadEvidenceForAct}
            onDeleteEvidence={handleDeleteEvidenceForAct}
          />
        );
      })()}
    </div>
  );
}
