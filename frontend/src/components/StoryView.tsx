import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Edit3,
  ImagePlus,
  Phone,
  Plus,
  RotateCw,
  Search,
  Send,
  Shield,
  Trash2,
  X,
} from "lucide-react";

import type {
  BusinessStory,
  BusinessStoryPayload,
  CriminalAct,
  DealType,
  TrustLevel,
} from "../types";
import { formatDateTime } from "../utils/formatters";

const DEAL_TYPES: { value: DealType; label: string }[] = [
  { value: "VENTA", label: "Venta" },
  { value: "COMPRA", label: "Compra" },
  { value: "INTERCAMBIO", label: "Intercambio" },
  { value: "CONTACTO", label: "Contacto / Vínculo" },
  { value: "RELATO", label: "Historia / Antecedente" },
];

const TRUST_LEVELS: { value: TrustLevel; label: string; badgeClass: string }[] = [
  { value: "CONFIABLE", label: "Confiable", badgeClass: "badge-emerald" },
  { value: "NEUTRAL", label: "En observación", badgeClass: "badge-neutral" },
  { value: "PRECAUCION", label: "Precaución / Riesgo", badgeClass: "badge-crimson" },
];

function trustBadgeClass(level: TrustLevel): string {
  return TRUST_LEVELS.find((t) => t.value === level)?.badgeClass || "badge-neutral";
}

function formatStoryForCopy(story: BusinessStory): string {
  const lines = [
    "📖 **HISTORIA Y NEGOCIOS EN LA CITY | ANGELS OF DEATH (AOD)**",
    "",
    `**Integrante AOD que reporta:** ${story.member_nickname}`,
    `**Fecha:** ${story.occurred_at || formatDateTime(story.created_at)}`,
    `**Persona / Apodo:** ${story.contact_name}`,
  ];
  if (story.related_act_code) lines.push(`**Código de delito relacionado:** ${story.related_act_code}`);
  if (story.contact_phone) lines.push(`**Teléfono IC:** ${story.contact_phone}`);
  if (story.contact_affiliation) lines.push(`**Banda / Facción:** ${story.contact_affiliation}`);
  lines.push(`**Tipo de negocio:** ${story.deal_type_label}`);
  lines.push(`**Qué vendió / negoció:** ${story.items_summary}`);
  if (story.approx_amount) lines.push(`**Monto / valor aproximado:** ${story.approx_amount}`);
  lines.push(`**Evaluación integridad OD:** ${story.trust_level_label}`);
  lines.push("", "📝 **RELATO DETALLADO**", story.story_text, "", "**ANGELS OF DEATH — AOD**");
  return lines.join("\n");
}

type StoryDiscordTarget = "historia" | "bitacora";

interface StoryViewProps {
  stories: BusinessStory[];
  acts?: CriminalAct[];
  defaultNickname: string;
  externalNotice?: { type: "ok" | "err"; text: string } | null;
  onCreateStory: (
    payload: BusinessStoryPayload,
    files: File[],
    publishTarget: StoryDiscordTarget | null,
  ) => Promise<void>;
  onUpdateStory: (
    id: number,
    payload: Partial<BusinessStoryPayload>,
    files: File[],
    republishTarget: StoryDiscordTarget | null,
  ) => Promise<void>;
  onDeleteStory: (id: number) => Promise<void>;
  onDeleteStoryImage?: (storyId: number, imageId: number) => Promise<void>;
  onPublishStoryDiscord?: (
    storyId: number,
    target: StoryDiscordTarget,
    forceResend: boolean,
  ) => Promise<void>;
}

export function StoryView({
  stories,
  acts = [],
  defaultNickname,
  externalNotice = null,
  onCreateStory,
  onUpdateStory,
  onDeleteStory,
  onDeleteStoryImage,
  onPublishStoryDiscord,
}: StoryViewProps) {
  const [search, setSearch] = useState("");
  const [trustFilter, setTrustFilter] = useState<TrustLevel | "">("");
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [editingStoryId, setEditingStoryId] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [publishingId, setPublishingId] = useState<number | null>(null);
  const publishingRef = useRef<number | null>(null);

  // Keep editingStory reactive to fresh `stories` prop (e.g. after deleting an existing photo)
  const editingStory =
    editingStoryId !== null
      ? stories.find((s) => s.id === editingStoryId) || null
      : null;

  // Form fields
  const [memberNickname, setMemberNickname] = useState(defaultNickname);
  const [relatedActCode, setRelatedActCode] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactAffiliation, setContactAffiliation] = useState("");
  const [dealType, setDealType] = useState<DealType>("VENTA");
  const [itemsSummary, setItemsSummary] = useState("");
  const [approxAmount, setApproxAmount] = useState("");
  const [storyText, setStoryText] = useState("");
  const [trustLevel, setTrustLevel] = useState<TrustLevel>("NEUTRAL");
  const [occurredAt, setOccurredAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [photoFiles, setPhotoFiles] = useState<File[]>([]);
  const [photoPreviews, setPhotoPreviews] = useState<string[]>([]);
  const [publishToDiscord, setPublishToDiscord] = useState(true);
  const [publishTarget, setPublishTarget] = useState<StoryDiscordTarget>("bitacora");
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (photoFiles.length === 0 || typeof URL.createObjectURL !== "function") {
      setPhotoPreviews([]);
      return;
    }
    const urls = photoFiles.map((f) => URL.createObjectURL(f));
    setPhotoPreviews(urls);
    return () => {
      for (const u of urls) URL.revokeObjectURL(u);
    };
  }, [photoFiles]);

  const handleAddPhotos = (fileList: FileList | null) => {
    if (!fileList) return;
    const incoming = Array.from(fileList);
    setPhotoFiles((prev) => [...prev, ...incoming].slice(0, 10));
  };

  const openCreateModal = () => {
    setEditingStoryId(null);
    setMemberNickname(defaultNickname);
    setRelatedActCode("");
    setContactName("");
    setContactPhone("");
    setContactAffiliation("");
    setDealType("VENTA");
    setItemsSummary("");
    setApproxAmount("");
    setStoryText("");
    setTrustLevel("NEUTRAL");
    setOccurredAt(new Date().toISOString().slice(0, 10));
    setPhotoFiles([]);
    setPublishToDiscord(true);
    setError(null);
    setShowModal(true);
  };

  const openEditModal = (story: BusinessStory) => {
    setEditingStoryId(story.id);
    setMemberNickname(story.member_nickname);
    setRelatedActCode(story.related_act_code || "");
    setContactName(story.contact_name);
    setContactPhone(story.contact_phone);
    setContactAffiliation(story.contact_affiliation);
    setDealType(story.deal_type);
    setItemsSummary(story.items_summary);
    setApproxAmount(story.approx_amount);
    setStoryText(story.story_text);
    setTrustLevel(story.trust_level);
    setOccurredAt(story.occurred_at || "");
    setPhotoFiles([]);
    // If not yet published to Discord, default to publishing on save
    setPublishToDiscord(!story.discord_published);
    setError(null);
    setShowModal(true);
  };

  const handleCopyStory = async (story: BusinessStory) => {
    try {
      await navigator.clipboard.writeText(formatStoryForCopy(story));
      setCopiedId(story.id);
      window.setTimeout(() => setCopiedId((c) => (c === story.id ? null : c)), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleRetryPublish = async (
    story: BusinessStory,
    target: StoryDiscordTarget,
  ) => {
    if (!onPublishStoryDiscord || publishingRef.current !== null) return;
    const targetName = target === "bitacora" ? "Bitácora" : "Historia";
    if (
      story.discord_published &&
      !window.confirm(
        `Esta historia ya fue enviada a Discord. ¿Desea enviarla al canal de ${targetName}?`,
      )
    ) {
      return;
    }
    publishingRef.current = story.id;
    setPublishingId(story.id);
    try {
      await onPublishStoryDiscord(story.id, target, story.discord_published);
    } finally {
      publishingRef.current = null;
      setPublishingId(null);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    setError(null);

    if (!contactName.trim()) {
      setError("Ingrese un nombre o apodo de referencia de la persona.");
      return;
    }
    if (!itemsSummary.trim()) {
      setError("Indique qué vendió o negoció aproximadamente.");
      return;
    }
    if (!storyText.trim()) {
      setError("Relate brevemente la historia o contexto del negocio.");
      return;
    }

    const payload: BusinessStoryPayload = {
      member_nickname: memberNickname.trim() || defaultNickname,
      related_act_code: relatedActCode.trim().toUpperCase(),
      contact_name: contactName.trim(),
      contact_phone: contactPhone.trim(),
      contact_affiliation: contactAffiliation.trim(),
      deal_type: dealType,
      items_summary: itemsSummary.trim(),
      approx_amount: approxAmount.trim(),
      story_text: storyText.trim(),
      trust_level: trustLevel,
      occurred_at: occurredAt || null,
    };

    const resolvedTarget: StoryDiscordTarget | null = publishToDiscord
      ? publishTarget
      : null;

    submittingRef.current = true;
    setSubmitting(true);
    try {
      if (editingStory) {
        await onUpdateStory(editingStory.id, payload, photoFiles, resolvedTarget);
      } else {
        await onCreateStory(payload, photoFiles, resolvedTarget);
      }
      setPhotoFiles([]);
      setShowModal(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar el registro.");
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const q = search.trim().toLowerCase();
  const filtered = stories.filter((s) => {
    if (trustFilter && s.trust_level !== trustFilter) return false;
    if (!q) return true;
    return (
      (s.related_act_code || "").toLowerCase().includes(q) ||
      s.contact_name.toLowerCase().includes(q) ||
      s.contact_phone.toLowerCase().includes(q) ||
      s.contact_affiliation.toLowerCase().includes(q) ||
      s.member_nickname.toLowerCase().includes(q) ||
      s.items_summary.toLowerCase().includes(q) ||
      s.story_text.toLowerCase().includes(q)
    );
  });

  return (
    <div>
      {/* Header */}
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
          <div className="section-eyebrow">Inteligencia interna · Canal 1491970696446742562</div>
          <h2 className="page-heading">Historia y Negocios en la Ciudad</h2>
          <p className="page-sub" style={{ maxWidth: 680 }}>
            Registro confidencial de Angels of Death MC para resguardar la integridad de la
            organización: con quién se hicieron negocios en la estadía en la city, qué se vendió
            aproximadamente, fotografías de respaldo y datos de contacto.
          </p>
        </div>

        <button type="button" className="btn btn-primary" onClick={openCreateModal}>
          <Plus size={15} />
          Contar historia / negocio
        </button>
      </div>

      {/* Filters + Search + List */}
      <div className="section-block">
        {externalNotice && (
          <div
            className={`alert-banner ${externalNotice.type === "ok" ? "alert-success" : "alert-error"}`}
            style={{ marginBottom: 14 }}
          >
            <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
              {externalNotice.type === "ok" ? (
                <CheckCircle2 size={15} />
              ) : (
                <AlertTriangle size={15} />
              )}
              {externalNotice.text}
            </span>
          </div>
        )}

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            flexWrap: "wrap",
            marginBottom: 16,
          }}
        >
          <div className="chip-row">
            <button
              type="button"
              className={`chip ${trustFilter === "" ? "selected" : ""}`}
              onClick={() => setTrustFilter("")}
            >
              Todos ({stories.length})
            </button>
            {TRUST_LEVELS.map((t) => (
              <button
                type="button"
                key={t.value}
                className={`chip ${trustFilter === t.value ? "selected" : ""}`}
                onClick={() => setTrustFilter(t.value)}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div style={{ position: "relative", minWidth: 260 }}>
            <Search
              size={14}
              style={{
                position: "absolute",
                left: 11,
                top: "50%",
                transform: "translateY(-50%)",
                color: "var(--text-muted)",
              }}
            />
            <input
              className="input"
              style={{ paddingLeft: 32 }}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar contacto, teléfono, venta o integrante..."
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <p style={{ padding: "32px 0", textAlign: "center", color: "var(--text-muted)", fontSize: 13.5 }}>
            No hay historias ni negocios registrados con este filtro.
          </p>
        ) : (
          <div style={{ borderTop: "1px solid var(--border-subtle)" }}>
            {filtered.map((story) => {
              const isOpen = expandedId === story.id;
              const isBusy = publishingId === story.id;
              return (
                <div key={story.id} className="list-row">
                  <div
                    style={{
                      padding: "16px 6px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 14,
                      flexWrap: "wrap",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedId(isOpen ? null : story.id)}
                      style={{
                        flex: 1,
                        minWidth: 240,
                        background: "transparent",
                        border: "none",
                        color: "inherit",
                        padding: 0,
                        cursor: "pointer",
                        textAlign: "left",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        {story.related_act_code && (
                          <span
                            className="badge badge-neutral mono"
                            style={{
                              fontSize: 11,
                              color: "var(--amber)",
                              borderColor: "rgba(212, 164, 78, 0.45)",
                            }}
                            title="Código de delito relacionado"
                          >
                            {story.related_act_code}
                          </span>
                        )}
                        <span style={{ fontWeight: 700, fontSize: 15 }}>{story.contact_name}</span>
                        {story.contact_affiliation && (
                          <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                            · {story.contact_affiliation}
                          </span>
                        )}
                        {story.contact_phone && (
                          <span
                            className="mono"
                            style={{
                              fontSize: 12,
                              color: "var(--text-secondary)",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 4,
                            }}
                          >
                            <Phone size={11} /> {story.contact_phone}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: 13, color: "var(--text-secondary)", marginTop: 4 }}>
                        <strong>{story.deal_type_label}:</strong> {story.items_summary}
                        {story.approx_amount ? ` (${story.approx_amount})` : ""}
                      </div>
                      <div style={{ fontSize: 11.5, color: "var(--text-muted)", marginTop: 3 }}>
                        Registrado por {story.member_nickname} ·{" "}
                        {story.occurred_at || formatDateTime(story.created_at)}
                      </div>
                    </button>

                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      {story.images && story.images.length > 0 && (
                        <span className="badge badge-neutral">
                          <Camera size={11} /> {story.images.length}
                        </span>
                      )}
                      <span className={`badge ${trustBadgeClass(story.trust_level)}`}>
                        {story.trust_level_label}
                      </span>
                      <span
                        className={`badge ${story.discord_published ? "badge-emerald" : "badge-amber"}`}
                      >
                        {story.discord_published ? "Discord" : "Pendiente"}
                      </span>

                      {story.can_edit && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => openEditModal(story)}
                          title="Editar información o agregar fotografías"
                        >
                          <Edit3 size={12} />
                          Editar
                        </button>
                      )}

                      {onPublishStoryDiscord && (
                        <>
                          <button
                            type="button"
                            className="btn btn-discord btn-sm"
                            disabled={isBusy}
                            onClick={() => handleRetryPublish(story, "historia")}
                            title="Enviar al canal de Historia (1491970696446742562)"
                          >
                            {story.discord_published ? <RotateCw size={12} /> : <Send size={12} />}
                            {isBusy ? "Enviando..." : "A Historia"}
                          </button>
                          <button
                            type="button"
                            className="btn btn-amber btn-sm"
                            disabled={isBusy}
                            onClick={() => handleRetryPublish(story, "bitacora")}
                            title="Enviar al canal de Bitácora (1509715831066722544)"
                          >
                            <Send size={12} />
                            A Bitácora
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setExpandedId(isOpen ? null : story.id)}
                        aria-label={isOpen ? "Contraer detalle" : "Ver detalle"}
                      >
                        {isOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                      </button>
                    </div>
                  </div>

                  {isOpen && (
                    <div
                      style={{
                        padding: "0 6px 18px",
                        display: "flex",
                        flexDirection: "column",
                        gap: 12,
                      }}
                    >
                      {story.discord_last_error && !story.discord_published && (
                        <div className="alert-banner alert-error">
                          <span>Error Discord: {story.discord_last_error}</span>
                        </div>
                      )}

                      <div
                        className="spec-strip"
                        style={{
                          display: "block",
                          whiteSpace: "pre-wrap",
                          lineHeight: 1.65,
                          color: "var(--text-primary)",
                          fontSize: 13.5,
                        }}
                      >
                        {story.story_text}
                      </div>

                      {story.images && story.images.length > 0 ? (
                        <div className="evidence-grid">
                          {story.images.map((img) => (
                            <div key={img.id} style={{ position: "relative" }}>
                              <a
                                href={img.image_url}
                                target="_blank"
                                rel="noreferrer"
                                className="evidence-thumb"
                                style={{ display: "block" }}
                              >
                                <img
                                  src={img.image_url}
                                  alt={img.caption || `Evidencia ${story.contact_name}`}
                                />
                              </a>
                              {story.can_edit && onDeleteStoryImage && (
                                <button
                                  type="button"
                                  onClick={() => onDeleteStoryImage(story.id, img.id)}
                                  aria-label="Eliminar fotografía"
                                  style={{
                                    position: "absolute",
                                    top: 5,
                                    right: 5,
                                    background: "rgba(7, 6, 6, 0.82)",
                                    border: "1px solid var(--border-strong)",
                                    borderRadius: 3,
                                    color: "#f8b4b8",
                                    cursor: "pointer",
                                    padding: "3px 5px",
                                    display: "inline-flex",
                                  }}
                                >
                                  <Trash2 size={11} />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                          Sin fotografías adjuntas. Puedes agregarlas desde el botón <strong>Editar</strong>.
                        </div>
                      )}

                      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleCopyStory(story)}
                        >
                          {copiedId === story.id ? <Check size={13} /> : <Copy size={13} />}
                          {copiedId === story.id ? "Copiado" : "Copiar texto"}
                        </button>
                        {story.can_edit && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => openEditModal(story)}
                          >
                            <Edit3 size={13} />
                            Editar / Fotografías
                          </button>
                        )}
                        {onPublishStoryDiscord && (
                          <>
                            <button
                              type="button"
                              className="btn btn-discord btn-sm"
                              disabled={isBusy}
                              onClick={() => handleRetryPublish(story, "historia")}
                            >
                              <RotateCw size={13} />
                              {isBusy ? "Enviando..." : "Enviar a Historia"}
                            </button>
                            <button
                              type="button"
                              className="btn btn-amber btn-sm"
                              disabled={isBusy}
                              onClick={() => handleRetryPublish(story, "bitacora")}
                            >
                              <Send size={13} />
                              Enviar a Bitácora
                            </button>
                          </>
                        )}
                        {story.can_edit && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ color: "#f87171" }}
                            onClick={() => {
                              if (
                                window.confirm(
                                  `¿Eliminar el registro con ${story.contact_name}?`,
                                )
                              ) {
                                onDeleteStory(story.id);
                              }
                            }}
                          >
                            <Trash2 size={13} />
                            Eliminar
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Create / Edit Story Modal */}
      {showModal && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="story-modal-title"
        >
          <form onSubmit={handleSubmit} className="modal-panel">
            <div className="modal-head">
              <div>
                <div className="section-eyebrow">
                  Integridad organizacional · Canal Historia 1491970696446742562
                </div>
                <h2 id="story-modal-title" className="card-title">
                  {editingStory ? "Editar historia y fotografías" : "Contar historia y negocio en la city"}
                </h2>
              </div>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setShowModal(false)}
                aria-label="Cerrar modal"
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-body" style={{ display: "flex", flexDirection: "column", gap: 15 }}>
              {error && (
                <div className="alert-banner alert-error">
                  {error}
                </div>
              )}

              <div className="grid-2">
                <div className="field">
                  <label htmlFor="story-act-select">Vincular a delito (opcional)</label>
                  <select
                    id="story-act-select"
                    className="select"
                    value={
                      acts.some((a) => a.operation_code === relatedActCode)
                        ? relatedActCode
                        : ""
                    }
                    onChange={(e) => setRelatedActCode(e.target.value)}
                  >
                    <option value="">Sin vincular a un delito específico</option>
                    {acts
                      .filter((a) => Boolean(a.operation_code))
                      .slice(0, 40)
                      .map((a) => (
                        <option key={a.id} value={a.operation_code}>
                          {a.operation_code} — {a.crime_type}
                          {a.postal_code ? ` (CP ${a.postal_code})` : ""}
                        </option>
                      ))}
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="story-act-code">Código de delito (ej. AOD-001)</label>
                  <input
                    id="story-act-code"
                    className="input mono"
                    value={relatedActCode}
                    onChange={(e) => setRelatedActCode(e.target.value.toUpperCase())}
                    placeholder="Ej. AOD-014 (opcional)"
                  />
                </div>
              </div>

              <div className="grid-2">
                <div className="field">
                  <label htmlFor="story-contact">Nombre o apodo de la persona *</label>
                  <input
                    id="story-contact"
                    className="input"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Ej. El Turco, Mateo, Desconocido (chaqueta verde)"
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="story-phone">Número de contacto IC (opcional)</label>
                  <input
                    id="story-phone"
                    className="input mono"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="Ej. 555-0194 (opcional)"
                  />
                </div>
              </div>

              <div className="grid-3">
                <div className="field">
                  <label htmlFor="story-deal-type">Tipo de negocio</label>
                  <select
                    id="story-deal-type"
                    className="select"
                    value={dealType}
                    onChange={(e) => setDealType(e.target.value as DealType)}
                  >
                    {DEAL_TYPES.map((d) => (
                      <option key={d.value} value={d.value}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="story-affiliation">Banda / Facción (opcional)</label>
                  <input
                    id="story-affiliation"
                    className="input"
                    value={contactAffiliation}
                    onChange={(e) => setContactAffiliation(e.target.value)}
                    placeholder="Ej. Independiente, Cartel..."
                  />
                </div>
                <div className="field">
                  <label htmlFor="story-date">Fecha aproximada</label>
                  <input
                    id="story-date"
                    type="date"
                    className="input mono"
                    value={occurredAt}
                    onChange={(e) => setOccurredAt(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid-2">
                <div className="field">
                  <label htmlFor="story-items">¿Qué vendió o negoció aproximadamente? *</label>
                  <input
                    id="story-items"
                    className="input"
                    value={itemsSummary}
                    onChange={(e) => setItemsSummary(e.target.value)}
                    placeholder="Ej. Aprox. 100 coca leaf, 2 pistolas, cargadores"
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="story-amount">Monto / valor aproximado (opcional)</label>
                  <input
                    id="story-amount"
                    className="input mono"
                    value={approxAmount}
                    onChange={(e) => setApproxAmount(e.target.value)}
                    placeholder="Ej. $1.800.000"
                  />
                </div>
              </div>

              <div className="field">
                <label>
                  <Shield size={11} /> Evaluación para la integridad de la OD
                </label>
                <div className="segmented">
                  {TRUST_LEVELS.map((t) => (
                    <button
                      type="button"
                      key={t.value}
                      className={`seg-btn ${
                        trustLevel === t.value
                          ? t.value === "CONFIABLE"
                            ? "active-win"
                            : t.value === "PRECAUCION"
                              ? "active-loss"
                              : "active-amber"
                          : ""
                      }`}
                      onClick={() => setTrustLevel(t.value)}
                    >
                      <span>{t.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <label htmlFor="story-text">Historia / relato detallado del trato *</label>
                <textarea
                  id="story-text"
                  className="textarea"
                  rows={4}
                  value={storyText}
                  onChange={(e) => setStoryText(e.target.value)}
                  placeholder="Cuente cómo se concretó el contacto, lugar, acuerdos, posibles riesgos o si la persona sabe algo sensible sobre la OD..."
                  required
                />
              </div>

              {/* Already-uploaded photos when editing */}
              {editingStory && editingStory.images && editingStory.images.length > 0 && (
                <div className="field">
                  <label>
                    <Camera size={11} /> Fotografías ya adjuntas ({editingStory.images.length})
                  </label>
                  <div className="evidence-grid">
                    {editingStory.images.map((img) => (
                      <div key={img.id} style={{ position: "relative" }}>
                        <a
                          href={img.image_url}
                          target="_blank"
                          rel="noreferrer"
                          className="evidence-thumb"
                          style={{ display: "block" }}
                        >
                          <img src={img.image_url} alt={img.caption || "Foto adjunta"} />
                        </a>
                        {onDeleteStoryImage && (
                          <button
                            type="button"
                            onClick={() => onDeleteStoryImage(editingStory.id, img.id)}
                            aria-label="Eliminar fotografía existente"
                            style={{
                              position: "absolute",
                              top: 4,
                              right: 4,
                              background: "rgba(7, 6, 6, 0.85)",
                              border: "1px solid var(--border-strong)",
                              borderRadius: 3,
                              color: "#f8b4b8",
                              cursor: "pointer",
                              padding: "2px 4px",
                              display: "inline-flex",
                            }}
                          >
                            <Trash2 size={11} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Upload new photos (1 or more) */}
              <div className="field">
                <label htmlFor="story-photos">
                  <ImagePlus size={11} />{" "}
                  {editingStory
                    ? "Agregar nuevas fotografías (opcional — puede adjuntar varias)"
                    : "Fotografías del negocio / entrega (opcional — puede adjuntar varias)"}
                </label>
                <input
                  id="story-photos"
                  type="file"
                  accept="image/*"
                  multiple
                  className="input"
                  style={{ fontSize: 12.5, padding: "8px 10px" }}
                  onChange={(e) => {
                    handleAddPhotos(e.target.files);
                    e.target.value = "";
                  }}
                />
                {photoFiles.length > 0 && (
                  <div className="evidence-grid" style={{ marginTop: 6 }}>
                    {photoFiles.map((file, idx) => (
                      <div key={`${file.name}-${idx}`} style={{ position: "relative" }}>
                        <div className="evidence-thumb">
                          {photoPreviews[idx] ? (
                            <img src={photoPreviews[idx]} alt={file.name} />
                          ) : (
                            <div
                              style={{
                                height: "100%",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                padding: 6,
                                fontSize: 11,
                                color: "var(--text-muted)",
                              }}
                            >
                              {file.name}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setPhotoFiles((prev) => prev.filter((_, i) => i !== idx))
                          }
                          aria-label={`Quitar ${file.name}`}
                          style={{
                            position: "absolute",
                            top: 4,
                            right: 4,
                            background: "rgba(7, 6, 6, 0.85)",
                            border: "1px solid var(--border-strong)",
                            borderRadius: 3,
                            color: "#f8b4b8",
                            cursor: "pointer",
                            padding: "2px 4px",
                            display: "inline-flex",
                          }}
                        >
                          <X size={11} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="field">
                <label htmlFor="story-member">Integrante AOD que reporta</label>
                <input
                  id="story-member"
                  className="input"
                  value={memberNickname}
                  onChange={(e) => setMemberNickname(e.target.value)}
                />
              </div>
            </div>

            <div className="modal-foot">
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <label style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12.5, color: "var(--text-primary)", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={publishToDiscord}
                    onChange={(e) => setPublishToDiscord(e.target.checked)}
                  />
                  <span>{editingStory ? "Enviar a Discord:" : "Publicar en:"}</span>
                </label>
                {publishToDiscord && (
                  <select
                    className="select"
                    value={publishTarget}
                    onChange={(e) => setPublishTarget(e.target.value as StoryDiscordTarget)}
                    style={{ width: "auto", padding: "5px 10px", fontSize: 12 }}
                    aria-label="Canal destino de Discord para la historia"
                  >
                    <option value="bitacora">Canal Bitácora (1509715831066722544)</option>
                    <option value="historia">Canal Historia (1491970696446742562)</option>
                  </select>
                )}
              </div>

              <div style={{ display: "flex", gap: 10 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowModal(false)}
                  disabled={submitting}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  <Send size={14} />
                  {submitting
                    ? "Guardando..."
                    : editingStory
                      ? "Guardar cambios"
                      : "Registrar historia"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
