export interface AuthConfig {
  discord_oauth_enabled: boolean;
  dev_auth_enabled: boolean;
  aod_guild_id: string;
  nacion_rp_guild_id: string;
  require_aod_role?: boolean;
  min_role_name?: string;
}

export interface DiscordRoleInfo {
  id: string;
  name: string;
  position: number;
  color: string;
  meets_minimum?: boolean;
}

export interface DiscordProfile {
  discord_id: string;
  discord_username: string;
  nickname: string;
  display_nickname: string;
  avatar_url: string;
  is_aod_member: boolean;
  is_nacion_rp_member: boolean;
  is_aod_admin: boolean;
  discord_role_ids?: string[];
  discord_roles?: DiscordRoleInfo[];
  highest_role_name?: string;
  has_required_role?: boolean;
}

export interface MemberSummary {
  discord_id: string;
  discord_username: string;
  nickname: string;
  display_nickname: string;
  avatar_url: string;
  is_aod_admin: boolean;
  highest_role_name?: string;
  discord_roles?: DiscordRoleInfo[];
  has_required_role?: boolean;
}

export interface GuildRoleSummary extends DiscordRoleInfo {
  member_count?: number;
}

export interface MemberDirectoryResponse {
  members: MemberSummary[];
  restricted_members?: MemberSummary[];
  roles?: GuildRoleSummary[];
  min_role_name?: string;
  source: "discord_guild" | "local_db";
  bot_configured: boolean;
  warning: string;
}

export interface DiscordBotStatus {
  bot_configured: boolean;
  token_valid: boolean;
  bot_user: { id: string; username: string } | null;
  aod_guild_id: string;
  nacion_rp_guild_id: string;
  guilds: { id: string; name: string }[];
  in_aod_guild: boolean;
  in_nacion_rp_guild: boolean;
  members_intent_ok: boolean;
  members_count: number;
  sample_members: string[];
  roles_count?: number;
  min_role_name?: string;
  min_role_matched?: DiscordRoleInfo | null;
  roles?: DiscordRoleInfo[];
  channels_check?: {
    label: string;
    channel_id: string;
    accessible: boolean;
    name: string;
    type_name: string;
    guild_id: string;
    error: string;
  }[];
  error: string;
}

export interface LootItem {
  id: number;
  name: string;
  quantity: number;
  created_at: string;
}

export interface ActEvidenceImage {
  id: number;
  image: string;
  image_url: string;
  caption: string;
  uploaded_at: string;
}

export type ActStatus = "IN_PROGRESS" | "COMPLETED" | "CANCELLED";

export type OutcomeReason =
  | "GANARON_RINA"
  | "ESCAPARON_PERSECUCION"
  | "RESULTARON_ABATIDOS"
  | "SIN_PRESENCIA_POLICIAL"
  | "OTRO";

export type BitacoraStyle = "OFFICIAL" | "BANNER";

export interface CriminalAct {
  id: number;
  operation_code: string;
  created_by_nickname: string;
  crime_type: string;
  participant_count: number;
  participant_nicknames: string[];
  clothing_color: string;
  rival_clothing_color?: string;
  vehicle_model: string;
  vehicle_color: string;
  postal_code: string;
  weapon_caliber: string;
  entorno_text: string;
  status: ActStatus;
  started_at: string;
  ended_at: string | null;
  duration_seconds: number | null;
  alert_133_used: boolean;
  alert_133_triggered_at: string | null;
  alert_133_text: string;
  is_successful: boolean | null;
  outcome_reason: OutcomeReason | "";
  outcome_reason_label: string;
  outcome_notes: string;
  police_dip_count: number;
  police_pn_count: number;
  dealer_unit_payout: number;
  dealer_quantity: number;
  dirty_money_total: number;
  bitacora_style: BitacoraStyle;
  bitacora_text: string;
  discord_published: boolean;
  discord_published_at: string | null;
  discord_channel_config: number | null;
  discord_message_id: string;
  discord_last_error: string;
  aod_internal_published?: boolean;
  aod_internal_channel_id?: string;
  aod_internal_message_id?: string;
  aod_internal_last_error?: string;
  loot_items: LootItem[];
  evidence_images: ActEvidenceImage[];
  created_at: string;
  updated_at: string;
}

export interface StartActPayload {
  crime_type: string;
  participant_count: number;
  participant_nicknames: string[];
  clothing_color: string;
  rival_clothing_color?: string;
  vehicle_model: string;
  vehicle_color: string;
  postal_code: string;
  weapon_caliber?: string;
  bitacora_style?: BitacoraStyle;
}

export interface UpdateActPayload {
  crime_type?: string;
  postal_code?: string;
  weapon_caliber?: string;
  clothing_color?: string;
  rival_clothing_color?: string;
  vehicle_model?: string;
  vehicle_color?: string;
  participant_count?: number;
  participant_nicknames?: string[];
  alert_133_used?: boolean;
  alert_133_text?: string;
  is_successful?: boolean;
  outcome_reason?: OutcomeReason;
  outcome_notes?: string;
  police_dip_count?: number;
  police_pn_count?: number;
  dealer_unit_payout?: number;
  dealer_quantity?: number;
  dirty_money_total?: number;
  bitacora_style?: BitacoraStyle;
  duration_seconds?: number;
}

export interface FinishActPayload {
  is_successful: boolean;
  outcome_reason: OutcomeReason;
  outcome_notes: string;
  police_dip_count: number;
  police_pn_count: number;
  dealer_unit_payout: number;
  dealer_quantity: number;
  dirty_money_total?: number | null;
  bitacora_style: BitacoraStyle;
  publish_to_discord: boolean;
  discord_channel_config_id?: number | null;
}

export interface RetroactiveActPayload {
  crime_type: string;
  postal_code?: string;
  participant_count: number;
  participant_nicknames: string[];
  weapon_caliber?: string;
  clothing_color?: string;
  rival_clothing_color?: string;
  vehicle_model?: string;
  vehicle_color?: string;
  started_at?: string | null;
  duration_minutes?: number | null;
  alert_133_used?: boolean;
  is_successful: boolean;
  outcome_reason: OutcomeReason;
  outcome_notes: string;
  police_dip_count: number;
  police_pn_count: number;
  dealer_unit_payout: number;
  dealer_quantity: number;
  dirty_money_total?: number | null;
  loot_items: { name: string; quantity: number }[];
  bitacora_style: BitacoraStyle;
  publish_to_discord: boolean;
  discord_channel_config_id?: number | null;
}

export interface OperationsStats {
  in_progress: number;
  total_completed: number;
  wins: number;
  losses: number;
  total_dirty_money: number;
}

export type ServerType = "AOD_INTERNAL" | "NACION_RP" | "CUSTOM";
export type DeliveryMode = "WEBHOOK" | "BOT";

export interface DiscordChannelConfig {
  id: number;
  name: string;
  server_type: ServerType;
  guild_id: string;
  delivery_mode: DeliveryMode;
  webhook_url: string;
  channel_id: string;
  is_default: boolean;
  is_active: boolean;
  has_webhook: boolean;
  created_at: string;
  updated_at: string;
}

export interface DiscordChannelConfigPayload {
  name: string;
  server_type: ServerType;
  guild_id: string;
  delivery_mode: DeliveryMode;
  webhook_url?: string;
  channel_id?: string;
  is_default: boolean;
  is_active: boolean;
}

export interface AuditLogEntry {
  id: number;
  actor_discord_id: string;
  actor_nickname: string;
  action: string;
  target_type: string;
  target_id: string;
  summary: string;
  metadata: Record<string, unknown>;
  ip_address: string;
  created_at: string;
}

export interface SecurityStatusSummary {
  jwt_httponly_rotation: boolean;
  jwt_access_minutes: number;
  jwt_refresh_days: number;
  dedicated_jwt_key: boolean;
  field_encryption_active: boolean;
  dedicated_encryption_key: boolean;
  rate_limiting_active: boolean;
  https_cookies: boolean;
  ssl_redirect: boolean;
  hsts_seconds: number;
}

export interface AuditLogResponse {
  admin_ids: string[];
  total: number;
  security_status?: SecurityStatusSummary;
  logs: AuditLogEntry[];
}

export type DealType = "VENTA" | "COMPRA" | "INTERCAMBIO" | "CONTACTO" | "RELATO";
export type TrustLevel = "CONFIABLE" | "NEUTRAL" | "PRECAUCION";

export interface BusinessStoryImage {
  id: number;
  image: string;
  image_url: string;
  caption: string;
  uploaded_at: string;
}

export interface BusinessStory {
  id: number;
  member_nickname: string;
  related_act_code?: string;
  contact_name: string;
  contact_phone: string;
  contact_affiliation: string;
  deal_type: DealType;
  deal_type_label: string;
  items_summary: string;
  approx_amount: string;
  story_text: string;
  trust_level: TrustLevel;
  trust_level_label: string;
  occurred_at: string | null;
  can_edit: boolean;
  images: BusinessStoryImage[];
  discord_published: boolean;
  discord_published_at: string | null;
  discord_message_id: string;
  discord_last_error: string;
  created_at: string;
  updated_at: string;
}

export interface BusinessStoryPayload {
  member_nickname?: string;
  related_act_code?: string;
  contact_name: string;
  contact_phone?: string;
  contact_affiliation?: string;
  deal_type: DealType;
  items_summary: string;
  approx_amount?: string;
  story_text: string;
  trust_level: TrustLevel;
  occurred_at?: string | null;
}
