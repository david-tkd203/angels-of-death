import { useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  Crosshair,
  Edit3,
  FileSearch,
  History,
  LogOut,
  Settings,
  ShieldCheck,
} from "lucide-react";

import { authApi, operationsApi } from "../api/client";
import { ActForm } from "../components/ActForm";
import { AuditLogView } from "../components/AuditLogView";
import { BitacoraPreview } from "../components/BitacoraPreview";
import { DiscordConfigView } from "../components/DiscordConfigView";
import { FinishActModal } from "../components/FinishActModal";
import { HistoryView } from "../components/HistoryView";
import { LiveOperationPanel } from "../components/LiveOperationPanel";
import { NormativaView } from "../components/NormativaView";
import { useAuth } from "../context/AuthContext";
import type {
  BitacoraStyle,
  CriminalAct,
  DiscordChannelConfig,
  DiscordChannelConfigPayload,
  FinishActPayload,
  MemberSummary,
  OperationsStats,
  StartActPayload,
} from "../types";

type TabKey = "operation" | "history" | "normativa" | "discord" | "audit";

export function DashboardPage() {
  const { user, logout, updateNickname } = useAuth();
  const [tab, setTab] = useState<TabKey>("operation");
  const [selectedPresetCrime, setSelectedPresetCrime] = useState<string | undefined>(
    undefined,
  );
  const [activeAct, setActiveAct] = useState<CriminalAct | null>(null);
  const [lastCompletedAct, setLastCompletedAct] = useState<CriminalAct | null>(null);
  const [acts, setActs] = useState<CriminalAct[]>([]);
  const [stats, setStats] = useState<OperationsStats | null>(null);
  const [channels, setChannels] = useState<DiscordChannelConfig[]>([]);
  const [members, setMembers] = useState<MemberSummary[]>([]);
  const [membersSource, setMembersSource] = useState<"discord_guild" | "local_db">("local_db");
  const [membersWarning, setMembersWarning] = useState("");
  const [showFinishModal, setShowFinishModal] = useState(false);
  const [editingNick, setEditingNick] = useState(false);
  const [nickDraft, setNickDraft] = useState(user?.display_nickname || "");
  const [loadingData, setLoadingData] = useState(true);

  const loadAll = useCallback(async () => {
    try {
      const [activeRes, listRes, statsRes, chRes, memRes] = await Promise.all([
        operationsApi.getActiveAct(),
        operationsApi.listActs(),
        operationsApi.getStats(),
        operationsApi.listDiscordChannels(),
        authApi.getMembers(),
      ]);
      setActiveAct(activeRes.active_act);
      setActs(listRes);
      setStats(statsRes);
      setChannels(chRes);
      setMembers(memRes.members);
      setMembersSource(memRes.source);
      setMembersWarning(memRes.warning);
    } finally {
      setLoadingData(false);
    }
  }, []);

  const handleRefreshMembers = async () => {
    const memRes = await authApi.getMembers(true);
    setMembers(memRes.members);
    setMembersSource(memRes.source);
    setMembersWarning(memRes.warning);
  };

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    setNickDraft(user?.display_nickname || "");
  }, [user?.display_nickname]);

  const handleStartAct = async (payload: StartActPayload) => {
    const created = await operationsApi.startAct(payload);
    setActiveAct(created);
    setLastCompletedAct(null);
    await loadAll();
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

  const handleConfirmFinish = async (payload: FinishActPayload, files: File[]) => {
    if (!activeAct) return;
    for (const file of files) {
      await operationsApi.uploadEvidence(activeAct.id, file);
    }
    const finished = await operationsApi.finishAct(activeAct.id, payload);
    setShowFinishModal(false);
    setActiveAct(null);
    setLastCompletedAct(finished);
    await loadAll();
  };

  const handlePublishDiscord = async (
    actId: number,
    options?: {
      discord_channel_config_id?: number | null;
      bitacora_style?: BitacoraStyle;
      force_resend?: boolean;
    },
  ) => {
    const updated = await operationsApi.publishDiscord(actId, options);
    if (lastCompletedAct?.id === actId) {
      setLastCompletedAct(updated);
    }
    await loadAll();
  };

  const handleDeleteAct = async (actId: number) => {
    await operationsApi.deleteAct(actId);
    if (lastCompletedAct?.id === actId) {
      setLastCompletedAct(null);
    }
    await loadAll();
  };

  const handleCreateChannel = async (payload: DiscordChannelConfigPayload) => {
    await operationsApi.createDiscordChannel(payload);
    await loadAll();
  };

  const handleDeleteChannel = async (id: number) => {
    await operationsApi.deleteDiscordChannel(id);
    await loadAll();
  };

  const handleTestChannel = async (id: number) => {
    const res = await operationsApi.testDiscordChannel(id);
    return res.detail;
  };

  const handleSaveNick = async () => {
    if (!nickDraft.trim()) return;
    await updateNickname(nickDraft.trim());
    setEditingNick(false);
    await loadAll();
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <div className="brand-mark">AOD</div>
            <div>
              <h1 className="brand-title">Angels of Death</h1>
              <p className="brand-sub">La Nación Roleplay · Central Operativa</p>
            </div>
          </div>

          <nav className="nav-tabs" aria-label="Secciones principales">
            <button
              type="button"
              className={`nav-tab ${tab === "operation" ? "active" : ""}`}
              onClick={() => setTab("operation")}
            >
              <Crosshair size={15} />
              Acto Delictual
              {activeAct && <span className="pulse-dot" />}
            </button>
            <button
              type="button"
              className={`nav-tab ${tab === "history" ? "active" : ""}`}
              onClick={() => setTab("history")}
            >
              <History size={15} />
              Historial ({stats?.total_completed ?? 0})
            </button>
            <button
              type="button"
              className={`nav-tab ${tab === "normativa" ? "active" : ""}`}
              onClick={() => setTab("normativa")}
            >
              <BookOpen size={15} />
              Normativa
            </button>
            <button
              type="button"
              className={`nav-tab ${tab === "discord" ? "active" : ""}`}
              onClick={() => setTab("discord")}
            >
              <Settings size={15} />
              Discord
            </button>
            {user?.is_aod_admin && (
              <button
                type="button"
                className={`nav-tab ${tab === "audit" ? "active" : ""}`}
                onClick={() => setTab("audit")}
              >
                <FileSearch size={15} />
                Auditoría
              </button>
            )}
          </nav>

          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {editingNick ? (
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <input
                  className="input"
                  style={{ width: 140, padding: "6px 10px", fontSize: 13 }}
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
                className="btn btn-secondary btn-sm"
                onClick={() => setEditingNick(true)}
                title="Editar apodo"
              >
                {user?.is_aod_admin && <ShieldCheck size={14} color="var(--amber)" />}
                <span>{user?.display_nickname}</span>
                <Edit3 size={12} color="var(--text-muted)" />
              </button>
            )}

            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={logout}
              title="Cerrar sesión"
            >
              <LogOut size={15} />
            </button>
          </div>
        </div>
      </header>

      <main className="main-container">
        {loadingData ? (
          <div className="card" style={{ textAlign: "center", padding: 48, color: "var(--text-secondary)" }}>
            Cargando central operativa de Angels of Death...
          </div>
        ) : (
          <>
            {tab === "operation" && (
              <>
                {activeAct ? (
                  <LiveOperationPanel
                    act={activeAct}
                    onAddLoot={handleAddLoot}
                    onUpdateLoot={handleUpdateLoot}
                    onDeleteLoot={handleDeleteLoot}
                    onToggleAlert133={handleToggleAlert133}
                    onOpenFinishModal={() => setShowFinishModal(true)}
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
                    members={members}
                    membersSource={membersSource}
                    membersWarning={membersWarning}
                    defaultChannel={channels.find((c) => c.is_default) || channels[0] || null}
                    onRefreshMembers={handleRefreshMembers}
                    onStart={handleStartAct}
                  />
                )}
              </>
            )}

            {tab === "history" && (
              <HistoryView
                acts={acts}
                stats={stats}
                channels={channels}
                isAdmin={Boolean(user?.is_aod_admin)}
                onPublishDiscord={(actId, channelId, forceResend) =>
                  handlePublishDiscord(actId, {
                    discord_channel_config_id: channelId,
                    force_resend: forceResend,
                  })
                }
                onDeleteAct={handleDeleteAct}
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
                onDeleteChannel={handleDeleteChannel}
                onTestChannel={handleTestChannel}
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
    </div>
  );
}
