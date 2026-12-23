import { useState } from "react";
import { Check, Copy, ExternalLink, Play, Search } from "lucide-react";

import {
  GAPCAM_COMMANDS,
  GAPCAM_UNBIND_KEYS,
  KEYBINDS,
  NACION_RP_NORMATIVAS_URL,
} from "../data/commandsGuide";
import {
  ESTABLISHED_ROBBERIES,
  GENERAL_ROBBERY_NOTICE,
  OTHER_ILLEGAL_ROLES,
  QUICK_GEAR_RULES,
} from "../data/robberyRules";

interface NormativaViewProps {
  onSelectCrime: (crimeName: string) => void;
}

type GuideTab = "robberies" | "commands";

export function NormativaView({ onSelectCrime }: NormativaViewProps) {
  const [subTab, setSubTab] = useState<GuideTab>("robberies");
  const [search, setSearch] = useState("");
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  const copyCommand = async (cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmd(cmd);
      window.setTimeout(() => setCopiedCmd((curr) => (curr === cmd ? null : curr)), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const q = search.trim().toLowerCase();
  const filteredKeys = KEYBINDS.filter(
    (item) =>
      !q ||
      item.key.toLowerCase().includes(q) ||
      item.action.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q),
  );

  return (
    <div>
      {/* Minimalist header + sub-tabs + official normativas link */}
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
            Normativa y Guía — La Nación RP
          </h2>
          <div className="chip-row" style={{ marginTop: 12 }}>
            <button
              type="button"
              className={`chip ${subTab === "robberies" ? "selected" : ""}`}
              onClick={() => setSubTab("robberies")}
            >
              Robos y Roles Ilegales
            </button>
            <button
              type="button"
              className={`chip ${subTab === "commands" ? "selected" : ""}`}
              onClick={() => setSubTab("commands")}
            >
              Comandos GAPCAM y Teclas
            </button>
          </div>
        </div>

        <a
          href={NACION_RP_NORMATIVAS_URL}
          target="_blank"
          rel="noreferrer"
          className="btn btn-secondary btn-sm"
          style={{ textDecoration: "none" }}
        >
          <ExternalLink size={13} />
          Normativas oficiales (nacionroleplay.cl)
        </a>
      </div>

      {subTab === "robberies" ? (
        <>
          <div className="section-block">
            <h3 style={{ margin: "0 0 6px", fontSize: 16, fontWeight: 700 }}>
              1. Robos Establecidos
            </h3>
            <p
              style={{
                margin: "0 0 18px",
                fontSize: 13,
                color: "var(--text-secondary)",
                lineHeight: 1.55,
              }}
            >
              {GENERAL_ROBBERY_NOTICE}
            </p>

            <div className="table-wrap">
              <table className="rules-table">
                <thead>
                  <tr>
                    <th>Robo</th>
                    <th>Ladrones</th>
                    <th>Polis mín.</th>
                    <th>Calibre máx.</th>
                    <th>Rehenes</th>
                    <th>Casco</th>
                    <th>&gt;25m</th>
                    <th>Cateo</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {ESTABLISHED_ROBBERIES.map((row) => (
                    <tr key={row.name}>
                      <td style={{ fontWeight: 600, color: "var(--text-primary)" }}>{row.name}</td>
                      <td className="mono">
                        {row.minRobbers}–{row.maxRobbers}
                      </td>
                      <td className="mono">{row.minPolice}</td>
                      <td>{row.maxCaliber}</td>
                      <td>{row.hostagesLabel}</td>
                      <td>{row.helmetRule}</td>
                      <td className="mono" style={{ color: "var(--amber)", fontWeight: 600 }}>
                        {row.reinforcementsAfter25m}
                      </td>
                      <td>
                        <span
                          style={{
                            fontWeight: 600,
                            color: row.canLootDownedPolice ? "var(--emerald)" : "#fca5a5",
                          }}
                        >
                          {row.canLootDownedPolice ? "Sí" : "No"}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => onSelectCrime(row.name)}
                        >
                          <Play size={12} />
                          Usar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p style={{ margin: "12px 0 0", fontSize: 12, color: "var(--text-muted)" }}>
              * Punto 23.8: rehenes habilitados únicamente en Banco Central, Paleto, Fleeca,
              Joyería, Tiendas y Casas.
            </p>
          </div>

          <div className="section-block">
            <h3 style={{ margin: "0 0 14px", fontSize: 16, fontWeight: 700 }}>
              2. Otros Delitos y Roles Ilegales
            </h3>

            <div className="table-wrap">
              <table className="rules-table">
                <thead>
                  <tr>
                    <th>Actividad</th>
                    <th>Requisitos clave</th>
                    <th>Calibre máx.</th>
                    <th>Vestimenta / Casco</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {OTHER_ILLEGAL_ROLES.map((row) => (
                    <tr key={row.name}>
                      <td
                        style={{
                          fontWeight: 600,
                          color: "var(--text-primary)",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {row.name}
                        <div style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 400 }}>
                          {row.sectionRef}
                        </div>
                      </td>
                      <td>{row.keyRequirements}</td>
                      <td>{row.maxCaliber}</td>
                      <td>{row.clothingHelmet}</td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => onSelectCrime(row.name)}
                        >
                          <Play size={12} />
                          Usar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="section-block">
            <h3 style={{ margin: "0 0 14px", fontSize: 16, fontWeight: 700 }}>
              Reglas rápidas de Vestimenta, Bolso y Casco
            </h3>
            <div className="grid-2" style={{ gap: 24 }}>
              {QUICK_GEAR_RULES.map((item) => (
                <div
                  key={item.title}
                  style={{ borderLeft: "2px solid var(--border-strong)", paddingLeft: 14 }}
                >
                  <div style={{ fontWeight: 600, fontSize: 13.5, color: "var(--text-primary)" }}>
                    {item.title}
                  </div>
                  <p
                    style={{
                      margin: "4px 0 0",
                      fontSize: 13,
                      color: "var(--text-secondary)",
                      lineHeight: 1.5,
                    }}
                  >
                    {item.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </>
      ) : (
        <>
          {/* GAPCAM Commands */}
          <div className="section-block">
            <h3 style={{ margin: "0 0 6px", fontSize: 16, fontWeight: 700 }}>
              Comandos GAPCAM (Evidencias y Clips)
            </h3>
            <p style={{ margin: "0 0 16px", fontSize: 13, color: "var(--text-secondary)" }}>
              Utilizá estos comandos en el chat del juego para capturar evidencias sin conflicto de teclas.
            </p>

            <div style={{ borderTop: "1px solid var(--border-subtle)" }}>
              {GAPCAM_COMMANDS.map((item) => (
                <div
                  key={item.command}
                  className="list-row"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                    padding: "11px 4px",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
                    <code
                      className="mono"
                      style={{
                        fontSize: 13,
                        fontWeight: 700,
                        color: item.highlight ? "#fca5a5" : "var(--text-primary)",
                        minWidth: 145,
                      }}
                    >
                      {item.command}
                    </code>
                    <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>
                      {item.description}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => copyCommand(item.command)}
                  >
                    {copiedCmd === item.command ? <Check size={13} /> : <Copy size={13} />}
                    {copiedCmd === item.command ? "Copiado" : "Copiar"}
                  </button>
                </div>
              ))}
            </div>

            <div className="spec-strip" style={{ marginTop: 18 }}>
              <span>
                <strong>Deshabilitar teclas GAPCAM:</strong> ESC → Configuración → Asignación de
                teclas → FiveM → <code className="mono">(402studio_gapcam)</code> → quitar con{" "}
                <code className="mono">BACKSPACE</code>:
              </span>
              {GAPCAM_UNBIND_KEYS.map((k) => (
                <span key={k.key}>
                  <strong className="mono">{k.key}</strong> ({k.action})
                </span>
              ))}
            </div>
          </div>

          {/* Keybinds Reference */}
          <div className="section-block">
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                flexWrap: "wrap",
                marginBottom: 14,
              }}
            >
              <div>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
                  Teclas Principales — La Nación RP
                </h3>
                <p style={{ margin: "4px 0 0", fontSize: 12.5, color: "var(--text-muted)" }}>
                  Algunas teclas varían según trabajo, vehículo o situación.
                </p>
              </div>
              <div style={{ position: "relative", minWidth: 240 }}>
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
                  placeholder="Filtrar tecla o función..."
                />
              </div>
            </div>

            <div className="table-wrap">
              <table className="rules-table">
                <thead>
                  <tr>
                    <th>Tecla</th>
                    <th>Función</th>
                    <th>Categoría</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredKeys.map((item) => (
                    <tr key={`${item.key}-${item.action}`}>
                      <td className="mono" style={{ fontWeight: 700, color: "var(--text-primary)", whiteSpace: "nowrap" }}>
                        {item.key}
                      </td>
                      <td style={{ color: "var(--text-secondary)" }}>{item.action}</td>
                      <td>
                        <span className="badge badge-neutral">{item.category}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
