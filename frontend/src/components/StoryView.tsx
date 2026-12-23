import { useRef, useState, type FormEvent } from "react";
import {
  ChevronDown,
  ChevronUp,
  Edit3,
  Phone,
  Plus,
  Search,
  Shield,
  Trash2,
  X,
} from "lucide-react";

import type {
  BusinessStory,
  BusinessStoryPayload,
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

interface StoryViewProps {
  stories: BusinessStory[];
  defaultNickname: string;
  onCreateStory: (payload: BusinessStoryPayload) => Promise<void>;
  onUpdateStory: (id: number, payload: Partial<BusinessStoryPayload>) => Promise<void>;
  onDeleteStory: (id: number) => Promise<void>;
}

export function StoryView({
  stories,
  defaultNickname,
  onCreateStory,
  onUpdateStory,
  onDeleteStory,
}: StoryViewProps) {
  const [search, setSearch] = useState("");
  const [trustFilter, setTrustFilter] = useState<TrustLevel | "">("");
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [editingStory, setEditingStory] = useState<BusinessStory | null>(null);

  // Form fields
  const [memberNickname, setMemberNickname] = useState(defaultNickname);
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactAffiliation, setContactAffiliation] = useState("");
  const [dealType, setDealType] = useState<DealType>("VENTA");
  const [itemsSummary, setItemsSummary] = useState("");
  const [approxAmount, setApproxAmount] = useState("");
  const [storyText, setStoryText] = useState("");
  const [trustLevel, setTrustLevel] = useState<TrustLevel>("NEUTRAL");
  const [occurredAt, setOccurredAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);

  const openCreateModal = () => {
    setEditingStory(null);
    setMemberNickname(defaultNickname);
    setContactName("");
    setContactPhone("");
    setContactAffiliation("");
    setDealType("VENTA");
    setItemsSummary("");
    setApproxAmount("");
    setStoryText("");
    setTrustLevel("NEUTRAL");
    setOccurredAt(new Date().toISOString().slice(0, 10));
    setError(null);
    setShowModal(true);
  };

  const openEditModal = (story: BusinessStory) => {
    setEditingStory(story);
    setMemberNickname(story.member_nickname);
    setContactName(story.contact_name);
    setContactPhone(story.contact_phone);
    setContactAffiliation(story.contact_affiliation);
    setDealType(story.deal_type);
    setItemsSummary(story.items_summary);
    setApproxAmount(story.approx_amount);
    setStoryText(story.story_text);
    setTrustLevel(story.trust_level);
    setOccurredAt(story.occurred_at || "");
    setError(null);
    setShowModal(true);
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

    submittingRef.current = true;
    setSubmitting(true);
    try {
      if (editingStory) {
        await onUpdateStory(editingStory.id, payload);
      } else {
        await onCreateStory(payload);
      }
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
      {/* Minimalist header */}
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
          <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em" }}>
            Historia y Negocios en la Ciudad
          </h2>
          <p style={{ margin: "6px 0 0", fontSize: 13.5, color: "var(--text-secondary)", maxWidth: 680 }}>
            Registro confidencial de Angels of Death MC para resguardar la integridad de la
            organización: con quién se hicieron negocios en la estadía en la city, qué se vendió
            aproximadamente y datos de contacto.
          </p>
        </div>

        <button type="button" className="btn btn-primary" onClick={openCreateModal}>
          <Plus size={15} />
          Contar historia / negocio
        </button>
      </div>

      {/* Filters + Search */}
      <div className="section-block">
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
              return (
                <div key={story.id} className="list-row">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isOpen ? null : story.id)}
                    style={{
                      width: "100%",
                      background: "transparent",
                      border: "none",
                      color: "inherit",
                      padding: "16px 6px",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 14,
                      textAlign: "left",
                      flexWrap: "wrap",
                    }}
                  >
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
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
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <span className={`badge ${trustBadgeClass(story.trust_level)}`}>
                        {story.trust_level_label}
                      </span>
                      {isOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                    </div>
                  </button>

                  {isOpen && (
                    <div
                      style={{
                        padding: "0 6px 18px",
                        display: "flex",
                        flexDirection: "column",
                        gap: 12,
                      }}
                    >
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

                      {story.can_edit && (
                        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => openEditModal(story)}
                          >
                            <Edit3 size={13} />
                            Editar
                          </button>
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
                        </div>
                      )}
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
          <div className="modal-panel">
            <div className="card-header">
              <div>
                <h2 id="story-modal-title" className="card-title">
                  {editingStory ? "Editar historia / negocio" : "Contar historia y negocio en la city"}
                </h2>
                <p className="card-subtitle">
                  Deje constancia de con quién negoció y qué se movió para cuidar la integridad de la OD.
                </p>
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

            {error && (
              <div className="alert-banner alert-error" style={{ marginBottom: 14 }}>
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 15 }}>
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
                <div className="grid-3">
                  {TRUST_LEVELS.map((t) => (
                    <button
                      type="button"
                      key={t.value}
                      className={`choice-card ${
                        trustLevel === t.value
                          ? t.value === "CONFIABLE"
                            ? "selected-win"
                            : t.value === "PRECAUCION"
                              ? "selected-loss"
                              : "selected-neutral"
                          : ""
                      }`}
                      onClick={() => setTrustLevel(t.value)}
                      style={{ textAlign: "center", padding: "9px 10px", fontWeight: 600, fontSize: 13 }}
                    >
                      {t.label}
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

              <div className="field">
                <label htmlFor="story-member">Integrante AOD que reporta</label>
                <input
                  id="story-member"
                  className="input"
                  value={memberNickname}
                  onChange={(e) => setMemberNickname(e.target.value)}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowModal(false)}
                  disabled={submitting}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? "Guardando..." : editingStory ? "Guardar cambios" : "Registrar historia"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
