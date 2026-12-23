import { BookOpen, Play, Shield } from "lucide-react";

import {
  ESTABLISHED_ROBBERIES,
  GENERAL_ROBBERY_NOTICE,
  OTHER_ILLEGAL_ROLES,
  QUICK_GEAR_RULES,
} from "../data/robberyRules";

interface NormativaViewProps {
  onSelectCrime: (crimeName: string) => void;
}

export function NormativaView({ onSelectCrime }: NormativaViewProps) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* Established Robberies Table */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <BookOpen size={18} color="var(--crimson)" />
              1. Robos Establecidos (#sec-23, #sec-12, #sec-18, #sec-25)
            </h2>
            <p className="card-subtitle">{GENERAL_ROBBERY_NOTICE}</p>
          </div>
        </div>

        <div className="table-wrap">
          <table className="rules-table">
            <thead>
              <tr>
                <th>Robo</th>
                <th>Ladrones</th>
                <th>Polis mín.</th>
                <th>Calibre máx.</th>
                <th>Rehenes máx.</th>
                <th>Casco</th>
                <th>Refuerzos (&gt;25m)</th>
                <th>Cateo polis</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {ESTABLISHED_ROBBERIES.map((row) => (
                <tr key={row.name}>
                  <td style={{ fontWeight: 700, color: "var(--text-primary)" }}>{row.name}</td>
                  <td className="mono">
                    {row.minRobbers} – {row.maxRobbers}
                  </td>
                  <td className="mono">{row.minPolice}</td>
                  <td>{row.maxCaliber}</td>
                  <td>{row.hostagesLabel}</td>
                  <td>{row.helmetRule}</td>
                  <td className="mono" style={{ color: "var(--amber)", fontWeight: 700 }}>
                    {row.reinforcementsAfter25m}
                  </td>
                  <td>
                    <span
                      className={`badge ${
                        row.canLootDownedPolice ? "badge-emerald" : "badge-crimson"
                      }`}
                    >
                      {row.canLootDownedPolice ? "Sí" : "No"}
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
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
          * En el punto 23.8 los rehenes están habilitados únicamente en Banco Central, Paleto,
          Fleeca, Joyería, Tiendas y Casas.
        </p>
      </div>

      {/* Other Illegal Roles Table */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <Shield size={18} color="var(--amber)" />
              2. Otros Delitos y Roles Ilegales
            </h2>
          </div>
        </div>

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
                  <td style={{ fontWeight: 700, color: "var(--text-primary)", whiteSpace: "nowrap" }}>
                    {row.name}
                    <div style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 500 }}>
                      {row.sectionRef}
                    </div>
                  </td>
                  <td>{row.keyRequirements}</td>
                  <td>{row.maxCaliber}</td>
                  <td>{row.clothingHelmet}</td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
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

      {/* Quick Gear Rules */}
      <div className="card">
        <h3 className="card-title" style={{ marginBottom: 14 }}>
          Reglas rápidas de Vestimenta, Bolso y Casco
        </h3>
        <div className="grid-2">
          {QUICK_GEAR_RULES.map((item) => (
            <div key={item.title} className="stat-card">
              <div style={{ fontWeight: 700, fontSize: 14, color: "var(--amber)" }}>
                {item.title}
              </div>
              <p style={{ margin: "6px 0 0", fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.5 }}>
                {item.detail}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
