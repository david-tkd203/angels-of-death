import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDownUp,
  CheckCircle2,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
} from "lucide-react";

import type { GuildRoleSummary, MemberSummary } from "../types";

type AccessFilter = "authorized" | "all" | "restricted";
type SortMode = "rank" | "name";

interface MembersViewProps {
  members: MemberSummary[];
  restrictedMembers: MemberSummary[];
  roles: GuildRoleSummary[];
  minRoleName: string;
  source: "discord_guild" | "local_db";
  warning: string;
  onRefreshMembers: () => Promise<void>;
}

function getMemberTopPosition(member: MemberSummary): number {
  const first = member.discord_roles?.[0];
  return first ? first.position : -1;
}

function getInitials(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9\s]/g, " ").trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return (cleaned.slice(0, 2) || "OD").toUpperCase();
}

export function MembersView({
  members,
  restrictedMembers,
  roles,
  minRoleName,
  source,
  warning,
  onRefreshMembers,
}: MembersViewProps) {
  const [search, setSearch] = useState("");
  const [accessFilter, setAccessFilter] = useState<AccessFilter>("authorized");
  const [selectedRoleId, setSelectedRoleId] = useState<string>("");
  const [sortMode, setSortMode] = useState<SortMode>("rank");
  const [refreshing, setRefreshing] = useState(false);

  const allPool = useMemo(() => {
    const map = new Map<string, MemberSummary>();
    for (const m of members) map.set(m.discord_id, m);
    for (const m of restrictedMembers) {
      if (!map.has(m.discord_id)) map.set(m.discord_id, m);
    }
    return Array.from(map.values());
  }, [members, restrictedMembers]);

  const filteredMembers = useMemo(() => {
    const base =
      accessFilter === "authorized"
        ? members
        : accessFilter === "restricted"
          ? restrictedMembers
          : allPool;

    const q = search.trim().toLowerCase();

    const list = base.filter((m) => {
      if (selectedRoleId) {
        const hasRole = (m.discord_roles || []).some((r) => r.id === selectedRoleId);
        if (!hasRole) return false;
      }
      if (!q) return true;
      const inName = (m.display_nickname || "").toLowerCase().includes(q);
      const inUser = (m.discord_username || "").toLowerCase().includes(q);
      const inId = (m.discord_id || "").toLowerCase().includes(q);
      const inRoles = (m.discord_roles || []).some((r) =>
        r.name.toLowerCase().includes(q),
      );
      return inName || inUser || inId || inRoles;
    });

    return [...list].sort((a, b) => {
      if (sortMode === "rank") {
        if (a.is_aod_admin !== b.is_aod_admin) return a.is_aod_admin ? -1 : 1;
        const diff = getMemberTopPosition(b) - getMemberTopPosition(a);
        if (diff !== 0) return diff;
      }
      return (a.display_nickname || "").localeCompare(b.display_nickname || "", "es", {
        sensitivity: "base",
      });
    });
  }, [accessFilter, allPool, members, restrictedMembers, search, selectedRoleId, sortMode]);

  const activeRoles = useMemo(
    () => roles.filter((r) => (r.member_count ?? 0) > 0),
    [roles],
  );

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefreshMembers();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div>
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
          <div className="section-eyebrow">Nómina · Discord Angels of Death</div>
          <h2 className="page-heading" style={{ margin: 0 }}>
            Integrantes y Roles
          </h2>
          <p style={{ margin: "6px 0 0", fontSize: 13.5, color: "var(--text-secondary)" }}>
            Usuarios sincronizados del servidor interno de AOD, apodos en servidor y jerarquía de roles.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={handleRefresh}
          disabled={refreshing}
        >
          <RefreshCw size={13} />
          {refreshing ? "Sincronizando..." : "Sincronizar Discord"}
        </button>
      </div>

      <div className="section-block" style={{ paddingTop: 14, paddingBottom: 14 }}>
        <div className="spec-strip mono">
          <span>
            Con acceso ({minRoleName || "Prospecto"}+):{" "}
            <strong style={{ color: "var(--emerald)" }}>{members.length}</strong>
          </span>
          <span>
            Sin rol mínimo:{" "}
            <strong style={{ color: restrictedMembers.length > 0 ? "var(--amber)" : "var(--text-secondary)" }}>
              {restrictedMembers.length}
            </strong>
          </span>
          <span>
            Total servidor: <strong>{allPool.length}</strong>
          </span>
          <span>
            Origen:{" "}
            <strong>{source === "discord_guild" ? "Discord en vivo" : "Base local"}</strong>
          </span>
        </div>

        {warning && (
          <div className="alert-banner alert-error" style={{ marginTop: 12 }}>
            <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <AlertTriangle size={15} />
              {warning}
            </span>
          </div>
        )}
      </div>

      <div className="section-block" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            flexWrap: "wrap",
          }}
        >
          <div style={{ position: "relative", flex: "1 1 260px", maxWidth: 420 }}>
            <Search
              size={14}
              style={{
                position: "absolute",
                left: 11,
                top: "50%",
                transform: "translateY(-50%)",
                color: "var(--text-muted)",
                pointerEvents: "none",
              }}
            />
            <input
              type="text"
              className="input"
              style={{ paddingLeft: 34, width: "100%" }}
              placeholder="Buscar por nombre, @usuario, ID o rol..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <div className="segmented" role="tablist" aria-label="Filtro de acceso">
              <button
                type="button"
                className={accessFilter === "authorized" ? "active" : ""}
                onClick={() => setAccessFilter("authorized")}
              >
                Activos ({members.length})
              </button>
              <button
                type="button"
                className={accessFilter === "all" ? "active" : ""}
                onClick={() => setAccessFilter("all")}
              >
                Todos ({allPool.length})
              </button>
              {restrictedMembers.length > 0 && (
                <button
                  type="button"
                  className={accessFilter === "restricted" ? "active" : ""}
                  onClick={() => setAccessFilter("restricted")}
                >
                  Sin acceso ({restrictedMembers.length})
                </button>
              )}
            </div>

            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setSortMode((prev) => (prev === "rank" ? "name" : "rank"))}
              title="Cambiar orden"
            >
              <ArrowDownUp size={13} />
              {sortMode === "rank" ? "Orden: Jerarquía" : "Orden: A–Z"}
            </button>
          </div>
        </div>

        {activeRoles.length > 0 && (
          <div className="chip-row" style={{ marginTop: 2 }}>
            <button
              type="button"
              className={`chip ${selectedRoleId === "" ? "active" : ""}`}
              onClick={() => setSelectedRoleId("")}
              style={{ cursor: "pointer" }}
            >
              Todos los roles
            </button>
            {activeRoles.map((role) => {
              const isSelected = selectedRoleId === role.id;
              return (
                <button
                  key={role.id}
                  type="button"
                  className={`chip ${isSelected ? "active" : ""}`}
                  onClick={() => setSelectedRoleId(isSelected ? "" : role.id)}
                  style={{
                    cursor: "pointer",
                    borderColor: isSelected
                      ? role.color || "var(--crimson)"
                      : role.color
                        ? `${role.color}66`
                        : undefined,
                    color: isSelected
                      ? "var(--text-primary)"
                      : role.color || "var(--text-secondary)",
                  }}
                >
                  {role.name}
                  <span className="mono" style={{ opacity: 0.7, fontSize: 10.5 }}>
                    {role.member_count}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="section-block" style={{ paddingTop: 12 }}>
        {filteredMembers.length === 0 ? (
          <div style={{ padding: "28px 0", textAlign: "center", color: "var(--text-muted)" }}>
            <Users size={26} style={{ opacity: 0.45, marginBottom: 8 }} />
            <p style={{ margin: 0, fontSize: 13.5 }}>
              No se encontraron integrantes con los filtros seleccionados.
            </p>
          </div>
        ) : (
          <div style={{ borderTop: "1px solid var(--border-subtle)" }}>
            {filteredMembers.map((member) => {
              const memberRoles = member.discord_roles || [];
              const hasAccess = member.is_aod_admin || member.has_required_role !== false;
              return (
                <div
                  key={member.discord_id}
                  className="list-row member-directory-row"
                >
                  {/* Column 1: Avatar + Server Nickname + Discord Username */}
                  <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                    {member.avatar_url ? (
                      <img
                        src={member.avatar_url}
                        alt={member.display_nickname}
                        style={{
                          width: 36,
                          height: 36,
                          borderRadius: "50%",
                          objectFit: "cover",
                          border: "1px solid var(--border-subtle)",
                          flexShrink: 0,
                        }}
                      />
                    ) : (
                      <div
                        className="mono"
                        style={{
                          width: 36,
                          height: 36,
                          borderRadius: "50%",
                          background: "var(--bg-elevated)",
                          border: "1px solid var(--border-subtle)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: 12,
                          fontWeight: 700,
                          color: "var(--text-secondary)",
                          flexShrink: 0,
                        }}
                      >
                        {getInitials(member.display_nickname)}
                      </div>
                    )}

                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                          fontWeight: 600,
                          fontSize: 14,
                          color: "var(--text-primary)",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
                          {member.display_nickname}
                        </span>
                        {member.is_aod_admin && (
                          <span
                            className="badge badge-amber"
                            style={{ fontSize: 10, padding: "2px 6px", flexShrink: 0 }}
                            title="Administrador único de la plataforma"
                          >
                            <ShieldCheck size={10} />
                            Admin
                          </span>
                        )}
                      </div>
                      <div
                        className="mono"
                        style={{
                          fontSize: 11.5,
                          color: "var(--text-muted)",
                          marginTop: 2,
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        @{member.discord_username} · {member.discord_id}
                      </div>
                    </div>
                  </div>

                  {/* Column 2: Discord Roles */}
                  <div className="chip-row" style={{ gap: 6 }}>
                    {memberRoles.length > 0 ? (
                      memberRoles.map((role) => (
                        <span
                          key={role.id}
                          className="chip"
                          style={{
                            fontSize: 11.5,
                            padding: "3px 9px",
                            borderColor: role.color ? `${role.color}88` : "var(--border-subtle)",
                            color: role.color || "var(--text-secondary)",
                          }}
                        >
                          <span
                            style={{
                              width: 7,
                              height: 7,
                              borderRadius: "50%",
                              background: role.color || "var(--text-muted)",
                              display: "inline-block",
                              flexShrink: 0,
                            }}
                          />
                          {role.name}
                        </span>
                      ))
                    ) : (
                      <span style={{ fontSize: 12, color: "var(--text-muted)", fontStyle: "italic" }}>
                        Sin roles asignados en AOD
                      </span>
                    )}
                  </div>

                  {/* Column 3: Platform Access Status */}
                  <div style={{ justifySelf: "end" }}>
                    {hasAccess ? (
                      <span className="badge badge-emerald" style={{ fontSize: 11 }}>
                        <CheckCircle2 size={11} />
                        Acceso OK
                      </span>
                    ) : (
                      <span className="badge badge-neutral" style={{ fontSize: 11, opacity: 0.72 }}>
                        <Lock size={11} />
                        Sin rol mínimo
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
