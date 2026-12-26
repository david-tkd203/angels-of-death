import type {
  ActEvidenceImage,
  AuditLogResponse,
  AuthConfig,
  BitacoraStyle,
  BusinessStory,
  BusinessStoryImage,
  BusinessStoryPayload,
  CriminalAct,
  DiscordBotStatus,
  DiscordChannelConfig,
  DiscordChannelConfigPayload,
  DiscordProfile,
  FinishActPayload,
  LootItem,
  MemberDirectoryResponse,
  OperationsStats,
  RetroactiveActPayload,
  StartActPayload,
} from "../types";

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) || "";

function getCsrfToken(): string {
  const match = document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : "";
}

export class ApiError extends Error {
  status: number;
  data: unknown;

  constructor(message: string, status: number, data?: unknown) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

function extractErrorMessage(data: unknown, fallback: string): string {
  if (!data || typeof data !== "object") return fallback;
  const record = data as Record<string, unknown>;
  if (typeof record.detail === "string") return record.detail;
  for (const value of Object.values(record)) {
    if (Array.isArray(value) && typeof value[0] === "string") {
      return value[0];
    }
    if (typeof value === "string") return value;
  }
  return fallback;
}

let refreshInFlight: Promise<boolean> | null = null;

async function attemptTokenRefresh(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    try {
      const headers = new Headers({ "Content-Type": "application/json" });
      const token = getCsrfToken();
      if (token) headers.set("X-CSRFToken", token);
      const res = await fetch(`${API_BASE}/api/auth/token/refresh/`, {
        method: "POST",
        headers,
        credentials: "include",
      });
      return res.ok;
    } catch {
      return false;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

const NO_REFRESH_PATHS = new Set([
  "/api/auth/token/refresh/",
  "/api/auth/logout/",
  "/api/auth/dev-login/",
  "/api/auth/csrf/",
  "/api/auth/config/",
]);

async function request<T>(
  path: string,
  init: RequestInit = {},
  allowRetry = true,
): Promise<T> {
  const method = (init.method || "GET").toUpperCase();
  const headers = new Headers(init.headers);

  const isFormData = init.body instanceof FormData;
  if (!isFormData && init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
    const token = getCsrfToken();
    if (token) headers.set("X-CSRFToken", token);
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    method,
    headers,
    credentials: "include",
  });

  if (response.status === 401 && allowRetry && !NO_REFRESH_PATHS.has(path)) {
    const refreshed = await attemptTokenRefresh();
    if (refreshed) {
      return request<T>(path, init, false);
    }
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { detail: text };
    }
  }

  if (!response.ok) {
    throw new ApiError(
      extractErrorMessage(data, `Error del servidor (${response.status})`),
      response.status,
      data,
    );
  }

  return data as T;
}

export const authApi = {
  initCsrf: () => request<{ detail: string }>("/api/auth/csrf/"),
  getConfig: () => request<AuthConfig>("/api/auth/config/"),
  getMe: () => request<DiscordProfile>("/api/auth/me/"),
  updateNickname: (nickname: string) =>
    request<DiscordProfile>("/api/auth/me/", {
      method: "PATCH",
      body: JSON.stringify({ nickname }),
    }),
  devLogin: (nickname: string, discord_id?: string) =>
    request<DiscordProfile>("/api/auth/dev-login/", {
      method: "POST",
      body: JSON.stringify({ nickname, discord_id }),
    }),
  logout: () => request<{ detail: string }>("/api/auth/logout/", { method: "POST" }),
  getMembers: (refresh = false) =>
    request<MemberDirectoryResponse>(
      `/api/auth/members/${refresh ? "?refresh=1" : ""}`,
    ),
  getBotStatus: () => request<DiscordBotStatus>("/api/auth/discord/bot-status/"),
  getAuditLogs: (params?: { category?: string; search?: string }) => {
    const query = new URLSearchParams();
    if (params?.category) query.set("category", params.category);
    if (params?.search) query.set("search", params.search);
    const qs = query.toString();
    return request<AuditLogResponse>(`/api/auth/audit-logs/${qs ? `?${qs}` : ""}`);
  },
  getDiscordLoginUrl: () => `${API_BASE}/api/auth/discord/login/`,
};

export const operationsApi = {
  getActiveAct: () =>
    request<{ active_act: CriminalAct | null }>("/api/operations/acts/active/"),
  listActs: (params?: { status?: string; search?: string }) => {
    const query = new URLSearchParams();
    if (params?.status) query.set("status", params.status);
    if (params?.search) query.set("search", params.search);
    const qs = query.toString();
    return request<CriminalAct[]>(`/api/operations/acts/${qs ? `?${qs}` : ""}`);
  },
  getStats: () => request<OperationsStats>("/api/operations/acts/stats/"),
  startAct: (payload: StartActPayload) =>
    request<CriminalAct>("/api/operations/acts/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  createRetroactiveAct: (payload: RetroactiveActPayload) =>
    request<CriminalAct>("/api/operations/acts/retroactive/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteAct: (actId: number) =>
    request<void>(`/api/operations/acts/${actId}/`, { method: "DELETE" }),
  updateAct: (
    actId: number,
    payload: Partial<{
      crime_type: string;
      postal_code: string;
      weapon_caliber: string;
      clothing_color: string;
      rival_clothing_color: string;
      vehicle_model: string;
      vehicle_color: string;
    }>,
  ) =>
    request<CriminalAct>(`/api/operations/acts/${actId}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  addLootItem: (actId: number, name: string, quantity: number) =>
    request<LootItem>(`/api/operations/acts/${actId}/loot/`, {
      method: "POST",
      body: JSON.stringify({ name, quantity }),
    }),
  updateLootItem: (actId: number, itemId: number, quantity: number) =>
    request<LootItem>(`/api/operations/acts/${actId}/loot/${itemId}/`, {
      method: "PATCH",
      body: JSON.stringify({ quantity }),
    }),
  deleteLootItem: (actId: number, itemId: number) =>
    request<void>(`/api/operations/acts/${actId}/loot/${itemId}/`, {
      method: "DELETE",
    }),
  toggleAlert133: (actId: number, used: boolean, alert_133_text?: string) =>
    request<CriminalAct>(`/api/operations/acts/${actId}/alert-133/`, {
      method: "POST",
      body: JSON.stringify({ used, alert_133_text }),
    }),
  finishAct: (actId: number, payload: FinishActPayload) =>
    request<CriminalAct>(`/api/operations/acts/${actId}/finish/`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  uploadEvidence: (actId: number, file: File, caption = "") => {
    const formData = new FormData();
    formData.append("image", file);
    if (caption) formData.append("caption", caption);
    return request<ActEvidenceImage>(`/api/operations/acts/${actId}/evidence/`, {
      method: "POST",
      body: formData,
    });
  },
  deleteEvidence: (actId: number, imageId: number) =>
    request<void>(`/api/operations/acts/${actId}/evidence/${imageId}/`, {
      method: "DELETE",
    }),
  publishDiscord: (
    actId: number,
    options?: {
      discord_channel_config_id?: number | null;
      bitacora_style?: BitacoraStyle;
      force_resend?: boolean;
      target?: "both" | "nacion_rp" | "aod_internal";
    },
  ) =>
    request<CriminalAct>(`/api/operations/acts/${actId}/publish-discord/`, {
      method: "POST",
      body: JSON.stringify(options || {}),
    }),
  listDiscordChannels: () =>
    request<DiscordChannelConfig[]>("/api/operations/discord-channels/"),
  createDiscordChannel: (payload: DiscordChannelConfigPayload) =>
    request<DiscordChannelConfig>("/api/operations/discord-channels/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateDiscordChannel: (
    id: number,
    payload: Partial<DiscordChannelConfigPayload>,
  ) =>
    request<DiscordChannelConfig>(`/api/operations/discord-channels/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteDiscordChannel: (id: number) =>
    request<void>(`/api/operations/discord-channels/${id}/`, {
      method: "DELETE",
    }),
  testDiscordChannel: (id: number) =>
    request<{ detail: string; message_id: string }>(
      `/api/operations/discord-channels/${id}/test/`,
      { method: "POST" },
    ),
  listStories: (params?: { search?: string; deal_type?: string; trust_level?: string }) => {
    const query = new URLSearchParams();
    if (params?.search) query.set("search", params.search);
    if (params?.deal_type) query.set("deal_type", params.deal_type);
    if (params?.trust_level) query.set("trust_level", params.trust_level);
    const qs = query.toString();
    return request<BusinessStory[]>(`/api/operations/stories/${qs ? `?${qs}` : ""}`);
  },
  createStory: (payload: BusinessStoryPayload) =>
    request<BusinessStory>("/api/operations/stories/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateStory: (id: number, payload: Partial<BusinessStoryPayload>) =>
    request<BusinessStory>(`/api/operations/stories/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteStory: (id: number) =>
    request<void>(`/api/operations/stories/${id}/`, { method: "DELETE" }),
  uploadStoryImage: (storyId: number, file: File, caption = "") => {
    const formData = new FormData();
    formData.append("image", file);
    if (caption) formData.append("caption", caption);
    return request<BusinessStoryImage>(`/api/operations/stories/${storyId}/images/`, {
      method: "POST",
      body: formData,
    });
  },
  deleteStoryImage: (storyId: number, imageId: number) =>
    request<void>(`/api/operations/stories/${storyId}/images/${imageId}/`, {
      method: "DELETE",
    }),
  publishStoryDiscord: (
    storyId: number,
    options?: { target?: "historia" | "bitacora"; force_resend?: boolean },
  ) =>
    request<BusinessStory>(`/api/operations/stories/${storyId}/publish-discord/`, {
      method: "POST",
      body: JSON.stringify({
        target: options?.target || "historia",
        force_resend: Boolean(options?.force_resend),
      }),
    }),
};
